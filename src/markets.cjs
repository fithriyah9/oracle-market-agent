"use strict";
// Market factory: turn a Pyth spot price into a pm-AMM binary market.
//   "BTC above $97500 in 24h?"  — strike snapped to a grid, seed price
//   from a zero-drift lognormal model, liquidity seeded in the same tx.
const cfg = require("./config.cjs");
const pyth = require("./pyth.cjs");
const registry = require("./registry.cjs");

// Standard normal CDF (Abramowitz & Stegun polynomial approximation).
function normalCdf(x) {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const poly =
    t *
    (0.31938153 +
      t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  const tail = (Math.exp(-(x * x) / 2) / Math.sqrt(2 * Math.PI)) * poly;
  return x >= 0 ? 1 - tail : tail;
}

// P(S_T > strike) under a zero-drift lognormal, in basis points,
// clamped to the range the program accepts (100..9900).
function seedPriceBps({ spot, strike, horizonSecs, volAnnual = cfg.agent.assumedAnnualVol }) {
  const years = horizonSecs / (365.25 * 24 * 3600);
  const sigma = Math.max(volAnnual * Math.sqrt(years), 1e-6);
  const p = normalCdf(Math.log(spot / strike) / sigma);
  return Math.min(9900, Math.max(100, Math.round(p * 10000)));
}

function humanHorizon(secs) {
  if (secs % 3600 === 0) return `${secs / 3600}h`;
  if (secs % 60 === 0) return `${secs / 60}m`;
  return `${secs}s`;
}

// Build a market plan from the live Pyth spot price. Pure read — no chain writes.
async function planMarket(symbol, horizonSecs) {
  const { price: spot, publishTime } = await pyth.getSpot(symbol);
  const grid = cfg.strikeGrid[symbol] || 1;
  const strike = Math.max(grid, Math.round(spot / grid) * grid);
  const base = symbol.split("/")[0];
  const name = `${base} above $${strike} in ${humanHorizon(horizonSecs)}?`;
  if (Buffer.byteLength(name, "utf8") > 64) {
    throw new Error(`market name too long (${name.length} bytes): ${name}`);
  }
  return {
    symbol,
    name,
    strike,
    spotAtPlan: spot,
    pythPublishTime: publishTime,
    horizonSecs,
    expiryTs: Math.floor(Date.now() / 1000) + horizonSecs,
    initialPriceBps: seedPriceBps({ spot, strike, horizonSecs }),
  };
}

// Create the planned market on devnet and record it in the registry.
// With dryRun, only logs what would happen.
async function createPlannedMarket(client, plan, { depositUsdc = cfg.agent.seedUsdc, dryRun = false } = {}) {
  console.log(
    `[markets] ${dryRun ? "DRY-RUN create" : "create"}: "${plan.name}" ` +
      `seed ${(plan.initialPriceBps / 100).toFixed(2)}% YES, liquidity ${depositUsdc} mUSDC`
  );
  if (dryRun) return null;
  const { marketId, marketPda, signature } = await client.send.createMarket({
    name: plan.name,
    durationSecs: plan.horizonSecs,
    initialPriceBps: plan.initialPriceBps,
    depositUsdc,
  });
  const record = {
    marketPda: marketPda.toString(),
    marketId: marketId?.toString?.() ?? String(marketId),
    name: plan.name,
    symbol: plan.symbol,
    strike: plan.strike,
    spotAtCreate: plan.spotAtPlan,
    initialPriceBps: plan.initialPriceBps,
    expiryTs: plan.expiryTs,
    liquidityUsdc: depositUsdc,
    status: "live",
    createSignature: signature,
    createdAt: new Date().toISOString(),
  };
  registry.add(record);
  console.log(`[markets] live: ${record.marketPda} (tx ${signature})`);
  return record;
}

// True if a live market for the same symbol+horizon already covers most
// of the coming window (avoids duplicate markets every tick).
function hasCoverage(symbol, horizonSecs) {
  const now = Math.floor(Date.now() / 1000);
  return registry
    .list()
    .some(
      (m) =>
        m.symbol === symbol &&
        m.status === "live" &&
        m.expiryTs > now + horizonSecs / 2
    );
}

module.exports = { normalCdf, seedPriceBps, planMarket, createPlannedMarket, hasCoverage };
