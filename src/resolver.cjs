"use strict";
// Resolution watcher: pm-AMM has no built-in oracle — the market creator
// is the resolution authority. This agent fills that gap with Pyth: when
// a market expires, it compares the Pyth price against the strike stored
// in the registry and resolves the market accordingly.
const { PublicKey } = require("@solana/web3.js");
const pyth = require("./pyth.cjs");
const registry = require("./registry.cjs");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Confidence guard (added 2026-12-08): a resolution is only treated as
// high-confidence when the Pyth read is fresh (publishTime <= 15 s old)
// and the price clears the strike by at least 1.0x the Pyth confidence
// interval (|price - strike| >= conf). Otherwise the read is re-sampled
// up to 3 times; if it still fails, the market resolves anyway (liveness
// beats perfection for an expiring market) but the registry records
// lowConfidence: true plus the measured confidenceMarginRatio, so every
// resolution carries an auditable quality grade.
async function guardedSpot(symbol, strike) {
  let best = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const spot = await pyth.getSpot(symbol);
    const ageSecs = Math.floor(Date.now() / 1000) - spot.publishTime;
    const ratio = spot.conf > 0 ? Math.abs(spot.price - strike) / spot.conf : Infinity;
    best = { ...spot, ageSecs, confidenceMarginRatio: ratio };
    if (ageSecs <= 15 && ratio >= 1) return { ...best, lowConfidence: false };
    if (attempt < 2) await sleep(10000);
  }
  return { ...best, lowConfidence: true };
}

async function resolveExpired(client, { dryRun = false } = {}) {
  const now = Math.floor(Date.now() / 1000);
  for (const m of registry.list()) {
    if (m.status !== "live" || m.expiryTs > now) continue;
    const spot = await guardedSpot(m.symbol, m.strike);
    const { price } = spot;
    const outcome = price > m.strike ? "yes" : "no";
    console.log(
      `[resolver] ${dryRun ? "DRY-RUN resolve" : "resolve"} "${m.name}": ` +
        `Pyth ${m.symbol} = ${price} vs strike ${m.strike} -> ${outcome.toUpperCase()}` +
        ` (conf ${spot.conf}, margin ratio ${spot.confidenceMarginRatio.toFixed(2)}x, age ${spot.ageSecs}s${spot.lowConfidence ? ", LOW-CONFIDENCE" : ""})`
    );
    if (dryRun) continue;
    const marketPda = new PublicKey(m.marketPda);
    const res = await client.send.resolveMarket(marketPda, outcome);
    registry.update(m.marketPda, {
      status: "resolved",
      outcome,
      resolvePrice: price,
      resolveConf: spot.conf,
      confidenceMarginRatio: Number(spot.confidenceMarginRatio.toFixed(3)),
      lowConfidence: spot.lowConfidence,
      resolveSignature: res?.signature ?? String(res),
      resolvedAt: new Date().toISOString(),
    });
    // Best effort: collect any LP residuals the agent accrued on this market.
    try {
      const lpRes = await client.send.claimLpResiduals(marketPda);
      const lpSig = lpRes?.signature ?? (typeof lpRes === "string" ? lpRes : null);
      if (lpSig) registry.update(m.marketPda, { claimLpSignature: lpSig });
    } catch (err) {
      console.log(`[resolver] claimLpResiduals skipped for ${m.marketPda}: ${err.message}`);
    }
  }
}

module.exports = { resolveExpired, guardedSpot };
