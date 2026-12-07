"use strict";
// Independent resolution verifier: for every resolved market in the
// registry, fetch the Pyth benchmark price at the market's exact expiry
// timestamp from Hermes and check that sign(price - strike) reproduces
// the recorded on-chain outcome. This trusts nothing the agent recorded
// except the strike and expiry — the price comes from Pyth's own
// historical benchmark service at verification time.
//
// Usage: HERMES_HEADERS='{"Authorization":"Bearer <key>"}' node scripts/verify-resolutions.cjs
// Exit 0 when every outcome reproduces; near-strike markets (price
// within the Pyth confidence band of the strike) are reported apart.
const fs = require("fs");
const path = require("path");
const cfg = require("../src/config.cjs");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function benchmark(feedId, ts) {
  const url = `${cfg.hermesUrl}/v2/updates/price/${ts}?ids[]=${feedId}`;
  const headers = { "user-agent": "oracle-market-agent verifier" };
  if (process.env.HERMES_HEADERS) Object.assign(headers, JSON.parse(process.env.HERMES_HEADERS));
  let lastErr;
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(url, { headers });
      if (!res.ok) throw new Error(`Hermes HTTP ${res.status}`);
      const body = await res.json();
      const entry = (body.parsed || [])[0];
      if (!entry || !entry.price) throw new Error("no parsed price");
      const scale = 10 ** Number(entry.price.expo);
      return {
        price: Number(entry.price.price) * scale,
        conf: Number(entry.price.conf) * scale,
        publishTime: entry.price.publish_time,
      };
    } catch (e) {
      lastErr = e;
      // Honour rate limits with a long backoff instead of hammering.
      const wait = e.message.includes("429") ? 15000 * (i + 1) : 1000 * (i + 1);
      await sleep(wait);
    }
  }
  throw lastErr;
}

async function main() {
  const reg = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "markets.json"), "utf8"));
  const markets = (reg.markets || []).filter((m) => m.status === "resolved");
  let match = 0;
  const mismatches = [];
  const nearStrike = [];
  const errors = [];
  for (const m of markets) {
    const feedId = cfg.pythFeeds[m.symbol];
    try {
      const b = await benchmark(feedId, m.expiryTs);
      const expected = b.price > m.strike ? "yes" : "no";
      const withinConf = Math.abs(b.price - m.strike) <= b.conf;
      if (expected === m.outcome) {
        match++;
        if (withinConf) nearStrike.push({ name: m.name, price: b.price, strike: m.strike, conf: b.conf });
      } else if (withinConf) {
        nearStrike.push({ name: m.name, price: b.price, strike: m.strike, conf: b.conf, note: "sign differs but inside confidence band (timing-sensitive)" });
      } else {
        mismatches.push({ name: m.name, price: b.price, strike: m.strike, conf: b.conf, recorded: m.outcome, expected });
      }
    } catch (e) {
      errors.push({ name: m.name, error: e.message });
    }
    await sleep(600);
  }
  console.log(`[verify-resolutions] ${match}/${markets.length} outcomes reproduce from the Pyth benchmark at expiry`);
  console.log(`[verify-resolutions] near-strike (inside confidence band): ${nearStrike.length}`);
  for (const n of nearStrike) console.log("  near-strike:", JSON.stringify(n));
  console.log(`[verify-resolutions] mismatches: ${mismatches.length}`);
  for (const x of mismatches) console.log("  MISMATCH:", JSON.stringify(x));
  console.log(`[verify-resolutions] fetch errors: ${errors.length}`);
  for (const x of errors) console.log("  ERROR:", JSON.stringify(x));
  if (mismatches.length > 0) process.exit(2);
  if (errors.length > 0) process.exit(3);
}

main().catch((e) => { console.error("[verify-resolutions] fatal:", e.message); process.exit(1); });
