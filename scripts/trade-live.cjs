"use strict";
// Give a live tracked market its genuine two-sided trade (trader swaps
// mUSDC -> YES and mUSDC -> NO), recording both signatures in the registry.
// Used by the marathon hourly runs for live markets missing a trade
// (e.g. the standing 24h market, which the lifecycle driver never touches).
//
// Usage: node scripts/trade-live.cjs [marketPda] [tradeUsdc=3]
//   marketPda defaults to the single live market in the registry.
// Devnet only — project wallets only, small amounts.
const path = require("path");
const { PublicKey } = require("@solana/web3.js");
const clientMod = require("../src/client.cjs");
const registry = require("../src/registry.cjs");

const TRADER_PATH = path.join(__dirname, "..", "data", "trader-wallet.json");

async function main() {
  const markets = registry.list();
  const live = markets.filter((m) => m.status === "live");
  const pdaArg = process.argv[2];
  const target = pdaArg
    ? markets.find((m) => m.marketPda === pdaArg)
    : live[0];
  if (!target) throw new Error(pdaArg ? `market ${pdaArg} not in registry` : "no live market in registry");
  if (target.status !== "live") throw new Error(`market ${target.marketPda} is ${target.status}, not live`);
  if (target.swapYesSignature && target.swapNoSignature) {
    console.log(`[trade-live] ${target.marketPda} already has both swaps — nothing to do`);
    return;
  }
  const tradeUsdc = Number(process.argv[3] || 3);
  const marketPda = new PublicKey(target.marketPda);
  const trader = clientMod.loadKeypair(TRADER_PATH);
  const traderClient = clientMod.signerClient(trader);
  const micro = Math.round(tradeUsdc * 1e6);
  const sigYes = await traderClient.send.swap(marketPda, "usdcToYes", micro, 0);
  console.log(`[trade-live] swap ${tradeUsdc} mUSDC -> YES (tx ${sigYes})`);
  const sigNo = await traderClient.send.swap(marketPda, "usdcToNo", micro, 0);
  console.log(`[trade-live] swap ${tradeUsdc} mUSDC -> NO (tx ${sigNo})`);
  registry.update(target.marketPda, {
    swapYesSignature: String(sigYes?.signature ?? sigYes),
    swapNoSignature: String(sigNo?.signature ?? sigNo),
    tradeUsdc,
  });
  console.log("[trade-live] SUMMARY " + JSON.stringify({
    marketPda: target.marketPda,
    swapYesSignature: String(sigYes?.signature ?? sigYes),
    swapNoSignature: String(sigNo?.signature ?? sigNo),
  }));
}

main().catch((err) => { console.error("[trade-live] FAILED:", err.message); process.exit(1); });
