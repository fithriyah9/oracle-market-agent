"use strict";
// Pyth price reader via the Hermes REST API (pull model, read-only).
//
// Transport status (verified 2026-12-02 from this VM): the Hermes
// price-update endpoints answer 401 "unauthorized" from this network,
// while the feed-metadata endpoint is open. Every modern Pyth read path
// funnels through Hermes, so the fix is one of:
//   (a) a Hermes API key from Pyth — pass its headers via HERMES_HEADERS
//       (a JSON object merged into every request), or
//   (b) run the agent from a network where Hermes is open.
// The legacy on-chain Pyth accounts (devnet AND mainnet) are deprecated
// and carry stale values — do not use them (tested, see research note).
// Feed ids in config.cjs are verified against the open metadata endpoint.
const cfg = require("./config.cjs");

function headers() {
  const h = { "user-agent": "oracle-market-agent/0.1 (devnet hackathon)" };
  if (process.env.HERMES_HEADERS) {
    try {
      Object.assign(h, JSON.parse(process.env.HERMES_HEADERS));
    } catch {
      throw new Error("HERMES_HEADERS is set but is not valid JSON");
    }
  }
  return h;
}

async function getLatestPrice(feedId) {
  const url = `${cfg.hermesUrl}/v2/updates/price/latest?ids[]=${feedId}`;
  const res = await fetch(url, { headers: headers() });
  if (res.status === 401 || res.status === 403) {
    throw new Error(
      `Hermes price route gated (HTTP ${res.status}) from this network — ` +
        "a Hermes API key (HERMES_HEADERS) or an open network is required; " +
        "see hidden_files research note, transport section"
    );
  }
  if (!res.ok) throw new Error(`Hermes HTTP ${res.status} for feed ${feedId}`);
  const body = await res.json();
  const entry = (body.parsed || [])[0];
  if (!entry || !entry.price) {
    throw new Error(`Hermes returned no parsed price for feed ${feedId}`);
  }
  const scale = 10 ** Number(entry.price.expo);
  return {
    price: Number(entry.price.price) * scale,
    conf: Number(entry.price.conf) * scale,
    publishTime: entry.price.publish_time,
  };
}

async function getSpot(symbol) {
  const feedId = cfg.pythFeeds[symbol];
  if (!feedId) throw new Error(`unknown symbol: ${symbol}`);
  const { price, conf, publishTime } = await getLatestPrice(feedId);
  return { symbol, price, conf, publishTime };
}

module.exports = { getLatestPrice, getSpot };
