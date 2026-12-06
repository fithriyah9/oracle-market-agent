"use strict";
// Resolution watcher: pm-AMM has no built-in oracle — the market creator
// is the resolution authority. This agent fills that gap with Pyth: when
// a market expires, it compares the Pyth price against the strike stored
// in the registry and resolves the market accordingly.
const { PublicKey } = require("@solana/web3.js");
const pyth = require("./pyth.cjs");
const registry = require("./registry.cjs");

async function resolveExpired(client, { dryRun = false } = {}) {
  const now = Math.floor(Date.now() / 1000);
  for (const m of registry.list()) {
    if (m.status !== "live" || m.expiryTs > now) continue;
    const { price } = await pyth.getSpot(m.symbol);
    const outcome = price > m.strike ? "yes" : "no";
    console.log(
      `[resolver] ${dryRun ? "DRY-RUN resolve" : "resolve"} "${m.name}": ` +
        `Pyth ${m.symbol} = ${price} vs strike ${m.strike} -> ${outcome.toUpperCase()}`
    );
    if (dryRun) continue;
    const marketPda = new PublicKey(m.marketPda);
    const res = await client.send.resolveMarket(marketPda, outcome);
    registry.update(m.marketPda, {
      status: "resolved",
      outcome,
      resolvePrice: price,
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

module.exports = { resolveExpired };
