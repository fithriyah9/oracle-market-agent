"use strict";
// Liquidity manager: the agent is the market maker for its own markets.
// It seeds liquidity at creation (markets.cjs) and tops markets up toward
// a target depth while they are live.
const { PublicKey } = require("@solana/web3.js");
const cfg = require("./config.cjs");
const registry = require("./registry.cjs");

async function topUp(client, marketPda, usdc) {
  // depositLiquidity takes human units (e.g. 25 = 25 mUSDC).
  return client.send.depositLiquidity(new PublicKey(marketPda), usdc);
}

async function ownPosition(client, marketPda, owner) {
  return client.fetchLpPosition(new PublicKey(marketPda), owner);
}

// Simple policy: for each live own market whose recorded liquidity is
// below the target, add one top-up step per tick.
async function runTopUps(client, { dryRun = false } = {}) {
  const now = Math.floor(Date.now() / 1000);
  for (const m of registry.list()) {
    if (m.status !== "live" || m.expiryTs <= now) continue;
    const current = m.liquidityUsdc || 0;
    if (current >= cfg.agent.topUpTargetUsdc) continue;
    const amount = Math.min(cfg.agent.topUpUsdc, cfg.agent.topUpTargetUsdc - current);
    console.log(`[liquidity] ${dryRun ? "DRY-RUN top-up" : "top-up"} ${amount} mUSDC -> ${m.name}`);
    if (dryRun) continue;
    await topUp(client, m.marketPda, amount);
    registry.update(m.marketPda, { liquidityUsdc: current + amount });
  }
}

module.exports = { topUp, ownPosition, runTopUps };
