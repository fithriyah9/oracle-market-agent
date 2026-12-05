"use strict";
// Pyth Market Agent — main loop.
// Each tick: (1) resolve expired markets from Pyth, (2) create new
// markets where coverage is missing, (3) top up liquidity on live ones.
// Usage:
//   node src/agent.cjs --once --dry-run   # read-only rehearsal
//   node src/agent.cjs --once             # one live tick (devnet)
//   node src/agent.cjs                    # loop every cfg.agent.tickSeconds
const cfg = require("./config.cjs");
const clientMod = require("./client.cjs");
const markets = require("./markets.cjs");
const liquidity = require("./liquidity.cjs");
const resolver = require("./resolver.cjs");

const args = new Set(process.argv.slice(2));
const DRY_RUN = args.has("--dry-run");
const ONCE = args.has("--once");

async function tick(client) {
  const stamp = new Date().toISOString();
  console.log(`\n=== tick ${stamp} ${DRY_RUN ? "(dry-run)" : ""} ===`);
  await resolver.resolveExpired(client, { dryRun: DRY_RUN });
  for (const symbol of cfg.agent.assets) {
    for (const horizonSecs of cfg.agent.horizonsSecs) {
      if (markets.hasCoverage(symbol, horizonSecs)) continue;
      const plan = await markets.planMarket(symbol, horizonSecs);
      await markets.createPlannedMarket(client, plan, { dryRun: DRY_RUN });
    }
  }
  await liquidity.runTopUps(client, { dryRun: DRY_RUN });
}

async function main() {
  let client;
  if (DRY_RUN) {
    client = clientMod.readOnlyClient();
    console.log("[agent] dry-run: read-only client, nothing will be signed");
  } else {
    const keypair = clientMod.loadKeypair();
    console.log(`[agent] signer: ${keypair.publicKey.toString()} (devnet)`);
    client = clientMod.signerClient(keypair);
  }
  await tick(client);
  if (ONCE) return;
  console.log(`[agent] looping every ${cfg.agent.tickSeconds}s — Ctrl+C to stop`);
  setInterval(() => {
    tick(client).catch((err) => console.error("[agent] tick failed:", err.message));
  }, cfg.agent.tickSeconds * 1000);
}

main().catch((err) => {
  console.error("[agent] fatal:", err);
  process.exit(1);
});
