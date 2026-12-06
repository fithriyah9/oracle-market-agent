"use strict";
// Recompute the marathon state file from the two sources of truth —
// the agent registry (data/markets.json) and the demo data file
// (demo/markets.json, which carries the clickable proof links).
// Idempotent: safe to run after every cycle and from the hourly cron.
//
//   node scripts/marathon-state.cjs
//
// Totals use the same counting rules as the published traction table:
//   swaps  = proof entries whose label mentions "swap"
//   claims = proof entries whose label mentions "claim"
// so the state totals always match what the demo page shows.
const fs = require("fs");
const path = require("path");

const buildRoot = path.join(__dirname, "..");
const statePath = path.join(
  buildRoot,
  "..",
  "..",
  "hidden_files",
  "marathon-state-2026-12-07.json"
);

function main() {
  const reg = JSON.parse(
    fs.readFileSync(path.join(buildRoot, "data", "markets.json"), "utf8")
  );
  const demo = JSON.parse(
    fs.readFileSync(path.join(buildRoot, "demo", "markets.json"), "utf8")
  );
  const proofByPda = new Map(
    (demo.markets || []).map((m) => [m.marketPda, m.proof || []])
  );

  const markets = (reg.markets || []).map((m) => {
    const proof = proofByPda.get(m.marketPda) || [];
    return {
      marketPda: m.marketPda,
      name: m.name,
      symbol: m.symbol,
      tenorSecs: m.tenorSecs ?? null,
      strike: m.strike,
      endTs: m.expiryTs,
      status: m.status,
      outcome: m.outcome ?? null,
      resolvePrice: m.resolvePrice ?? null,
      liquidityUsdc: m.liquidityUsdc ?? 0,
      proofLinks: proof.length,
      proof,
    };
  });

  const countLabel = (substr) =>
    markets.reduce(
      (n, m) =>
        n +
        m.proof.filter((p) => p.label.toLowerCase().includes(substr)).length,
      0
    );

  const totals = {
    marketsCreated: markets.length,
    marketsResolved: markets.filter((m) => m.status === "resolved").length,
    marketsLive: markets.filter((m) => m.status === "live").length,
    totalLiquidityMusdc: markets.reduce((n, m) => n + (m.liquidityUsdc || 0), 0),
    swaps: countLabel("swap"),
    claims: countLabel("claim"),
    proofLinks: markets.reduce((n, m) => n + m.proofLinks, 0),
  };

  const state = {
    updatedAt: new Date().toISOString(),
    source: "recomputed from data/markets.json + demo/markets.json",
    totals,
    markets,
  };
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2) + "\n");
  console.log(
    `[marathon-state] wrote ${statePath}: ` +
      `${totals.marketsCreated} created / ${totals.marketsResolved} resolved / ` +
      `${totals.totalLiquidityMusdc} mUSDC / ${totals.swaps} swaps / ` +
      `${totals.claims} claims / ${totals.proofLinks} proof links`
  );
}

main();
