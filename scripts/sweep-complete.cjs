"use strict";
// Sweep-complete a live market whose create+swaps already landed but whose
// driver was killed before expiry (the runtime-reap failure mode):
//   1. wait for expiry + 5s buffer
//   2. resolveExpired from Pyth (also claims agent LP residuals)
//   3. trader claims winnings, agent claims winnings (best effort)
// Usage: node scripts/sweep-complete.cjs [marketPda]
//   marketPda defaults to the single live 420s-tenor market in the registry.
// Requires HERMES_HEADERS for the Pyth read at resolution time.
// Devnet only — project wallets only.
const path = require("path");
const { PublicKey } = require("@solana/web3.js");
const clientMod = require("../src/client.cjs");
const resolver = require("../src/resolver.cjs");
const registry = require("../src/registry.cjs");

const TRADER_PATH = path.join(__dirname, "..", "data", "trader-wallet.json");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const pdaArg = process.argv[2];
  const markets = registry.list();
  const target = pdaArg
    ? markets.find((m) => m.marketPda === pdaArg)
    : markets.find((m) => m.status === "live" && m.tenorSecs === 420);
  if (!target) throw new Error("no live 420s market to sweep-complete");
  if (target.status !== "live") throw new Error(`market ${target.marketPda} is ${target.status}`);
  const marketPda = new PublicKey(target.marketPda);
  const remaining = target.expiryTs + 5 - Math.floor(Date.now() / 1000);
  if (remaining > 0) {
    console.log(`[sweep] waiting ${remaining}s for expiry of ${target.marketPda}...`);
    await sleep(remaining * 1000);
  }
  const agent = clientMod.loadKeypair();
  const trader = clientMod.loadKeypair(TRADER_PATH);
  const agentClient = clientMod.signerClient(agent);
  const traderClient = clientMod.signerClient(trader);
  await resolver.resolveExpired(agentClient, {});
  const resolved = registry.list().find((m) => m.marketPda === target.marketPda);
  console.log(`[sweep] resolved: outcome=${resolved?.outcome} resolveTx=${resolved?.resolveSignature} price=${resolved?.resolvePrice}`);
  try {
    const res = await traderClient.send.claimWinnings(marketPda);
    const sig = String(res?.signature ?? res);
    registry.update(target.marketPda, { claimWinningsSignature: sig });
    console.log(`[sweep] trader claimWinnings (tx ${sig})`);
  } catch (err) {
    console.log(`[sweep] trader claimWinnings failed: ${err.message}`);
  }
  try {
    const res = await agentClient.send.claimWinnings(marketPda);
    const sig = String(res?.signature ?? res);
    registry.update(target.marketPda, { agentClaimSignature: sig });
    console.log(`[sweep] agent claimWinnings (tx ${sig})`);
  } catch (err) {
    console.log(`[sweep] agent claimWinnings skipped: ${err.message}`);
  }
  console.log("[sweep] SUMMARY " + JSON.stringify({
    marketPda: target.marketPda,
    outcome: resolved?.outcome ?? null,
    resolveSignature: resolved?.resolveSignature ?? null,
  }));
}

main().catch((err) => { console.error("[sweep] FAILED:", err.message); process.exit(1); });
