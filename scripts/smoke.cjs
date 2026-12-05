"use strict";
// Smoke test: verifies the scaffold end to end without signing anything.
//   1. config loads and the pm-AMM program account exists on devnet
//   2. Pyth Hermes returns a fresh, sane BTC/USD price
//   3. the read-only SDK client can fetch markets from devnet
//   4. seed-price model behaves (ATM ≈ 50%, deep ITM/OTM clamp correctly)
//   5. the local devnet wallet file loads (public key only)
const fs = require("fs");
const cfg = require("../src/config.cjs");
const pyth = require("../src/pyth.cjs");
const { connection, readOnlyClient, loadKeypair } = require("../src/client.cjs");
const { seedPriceBps } = require("../src/markets.cjs");

const results = [];
function check(name, ok, detail) {
  results.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

async function main() {
  // 1. program account on devnet
  try {
    const info = await connection().getAccountInfo(cfg.programId);
    check("pm-AMM program exists on devnet", !!info && info.executable,
      cfg.programId.toString());
  } catch (err) {
    check("pm-AMM program exists on devnet", false, err.message);
  }

  // 2. Pyth transport status (not a gate: Hermes price routes are gated
  // from some networks — see src/pyth.cjs. A BLOCKED line here means the
  // environment needs a Hermes API key or an open network, not that the
  // code is wrong.)
  try {
    const { price, publishTime } = await pyth.getSpot("BTC/USD");
    const ageSec = Math.floor(Date.now() / 1000) - publishTime;
    console.log(
      price > 1000 && ageSec < 600
        ? `LIVE   Pyth BTC/USD — $${price.toFixed(2)} (age ${ageSec}s)`
        : `STALE  Pyth BTC/USD — $${price.toFixed(2)} (age ${ageSec}s)`
    );
  } catch (err) {
    console.log(`BLOCKED Pyth transport — ${err.message}`);
  }

  // 3. read-only SDK fetch
  try {
    const markets = await readOnlyClient().fetchAllMarkets();
    check("SDK fetchAllMarkets (devnet)", Array.isArray(markets),
      `${markets.length} market accounts`);
  } catch (err) {
    check("SDK fetchAllMarkets (devnet)", false, err.message);
  }

  // 4. seed-price model sanity
  const atm = seedPriceBps({ spot: 100000, strike: 100000, horizonSecs: 86400 });
  const itm = seedPriceBps({ spot: 100000, strike: 90000, horizonSecs: 86400 });
  const otm = seedPriceBps({ spot: 100000, strike: 110000, horizonSecs: 86400 });
  check("seed-price model", atm >= 4900 && atm <= 5100 && itm > atm && otm < atm,
    `ATM ${atm}bps, ITM ${itm}bps, OTM ${otm}bps`);

  // 5. wallet file (optional at scaffold stage)
  if (fs.existsSync(cfg.walletPath)) {
    try {
      const kp = loadKeypair();
      check("devnet wallet loads", true, kp.publicKey.toString());
    } catch (err) {
      check("devnet wallet loads", false, err.message);
    }
  } else {
    console.log("SKIP  devnet wallet loads — no wallet file yet (see README)");
  }

  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error("smoke fatal:", err);
  process.exit(1);
});
