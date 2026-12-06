"use strict";
// Full short-lifecycle proof on devnet, end to end with real signatures:
//   0. top up the trader wallet with a little SOL from the agent wallet
//   1. agent creates a short market (Pyth strike + seed price + liquidity)
//   2. trader swaps mUSDC -> YES and mUSDC -> NO (the pool is tradable)
//   3. wait for expiry
//   4. agent resolves the market from the live Pyth price (resolver.cjs)
//      and collects its LP residuals
//   5. trader claims winnings on the winning side
//
// Usage:
//   node scripts/lifecycle.cjs [durationSecs=420] [seedUsdc=25] [tradeUsdc=3]
// Requires HERMES_HEADERS for the Pyth read at resolution time, the agent
// wallet funded with SOL + mUSDC, and the trader wallet holding mUSDC
// (data/trader-wallet.json, faucet-funded). Devnet only — no real funds.
const path = require("path");
const { PublicKey, SystemProgram, Transaction } = require("@solana/web3.js");
const { getAssociatedTokenAddress } = require("@solana/spl-token");
const cfg = require("../src/config.cjs");
const clientMod = require("../src/client.cjs");
const markets = require("../src/markets.cjs");
const resolver = require("../src/resolver.cjs");
const registry = require("../src/registry.cjs");

const DURATION_SECS = Number(process.argv[2] || 420);
const SEED_USDC = Number(process.argv[3] || 25);
const TRADE_USDC = Number(process.argv[4] || 3);
const TRADER_PATH = path.join(__dirname, "..", "data", "trader-wallet.json");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function balances(conn, owner) {
  const sol = (await conn.getBalance(owner)) / 1e9;
  let musdc = 0;
  try {
    const ata = await getAssociatedTokenAddress(cfg.usdcMint, owner);
    musdc = (await conn.getTokenAccountBalance(ata)).value.uiAmount ?? 0;
  } catch { /* no ATA yet */ }
  return { sol, musdc };
}

async function main() {
  const conn = clientMod.connection();
  const agent = clientMod.loadKeypair();
  const trader = clientMod.loadKeypair(TRADER_PATH);
  const agentClient = clientMod.signerClient(agent);
  const traderClient = clientMod.signerClient(trader);
  console.log(`[lifecycle] agent:  ${agent.publicKey.toString()}`);
  console.log(`[lifecycle] trader: ${trader.publicKey.toString()}`);

  const agentBal = await balances(conn, agent.publicKey);
  console.log("[lifecycle] agent balances:", agentBal);
  if (agentBal.sol < 0.05) {
    throw new Error(
      `agent wallet needs >= 0.05 devnet SOL for fees/rent (has ${agentBal.sol}). ` +
        "The RPC airdrop is closed cluster-wide; use https://faucet.solana.com (devnet)."
    );
  }
  if (agentBal.musdc < SEED_USDC) {
    throw new Error(`agent wallet needs >= ${SEED_USDC} mUSDC (has ${agentBal.musdc}) — run npm run fund`);
  }

  // 0. Trader needs SOL for swap fees + YES/NO token-account rent.
  const traderBal0 = await balances(conn, trader.publicKey);
  if (traderBal0.sol < 0.03) {
    const tx = new Transaction().add(
      SystemProgram.transfer({
        fromPubkey: agent.publicKey,
        toPubkey: trader.publicKey,
        lamports: Math.round(0.05 * 1e9),
      })
    );
    const sig = await conn.sendTransaction(tx, [agent]);
    await conn.confirmTransaction(sig, "confirmed");
    console.log(`[lifecycle] topped trader with 0.05 SOL (tx ${sig})`);
  }

  // 1. Create the short market.
  const plan = await markets.planMarket("BTC/USD", DURATION_SECS);
  const record = await markets.createPlannedMarket(agentClient, plan, { depositUsdc: SEED_USDC });
  const marketPda = new PublicKey(record.marketPda);
  registry.update(record.marketPda, { seedUsdc: SEED_USDC, tradeUsdc: TRADE_USDC, tenorSecs: DURATION_SECS });
  console.log(`[lifecycle] market: ${record.marketPda} expires ${new Date(record.expiryTs * 1000).toISOString()}`);

  // 2. Trader takes both sides so exactly one claim must succeed.
  await sleep(5000);
  const micro = Math.round(TRADE_USDC * 1e6);
  const sigYes = await traderClient.send.swap(marketPda, "usdcToYes", micro, 0);
  console.log(`[lifecycle] swap ${TRADE_USDC} mUSDC -> YES (tx ${sigYes})`);
  const sigNo = await traderClient.send.swap(marketPda, "usdcToNo", micro, 0);
  console.log(`[lifecycle] swap ${TRADE_USDC} mUSDC -> NO (tx ${sigNo})`);
  registry.update(record.marketPda, {
    swapYesSignature: String(sigYes?.signature ?? sigYes),
    swapNoSignature: String(sigNo?.signature ?? sigNo),
  });

  // 3. Wait for expiry (+ a small buffer for the resolver's price read).
  for (;;) {
    const remaining = record.expiryTs + 5 - Math.floor(Date.now() / 1000);
    if (remaining <= 0) break;
    console.log(`[lifecycle] waiting ${remaining}s for expiry...`);
    await sleep(Math.min(remaining, 30) * 1000);
  }

  // 4. Resolve from Pyth (also claims the agent's LP residuals).
  await resolver.resolveExpired(agentClient, {});
  const resolved = registry.list().find((m) => m.marketPda === record.marketPda);
  console.log(`[lifecycle] resolved: outcome=${resolved?.outcome} resolveTx=${resolved?.resolveSignature}`);

  // 5. Trader claims winnings on the winning side.
  let claimSig = null;
  try {
    const resClaim = await traderClient.send.claimWinnings(marketPda);
    claimSig = String(resClaim?.signature ?? resClaim);
    registry.update(record.marketPda, { claimWinningsSignature: claimSig });
    console.log(`[lifecycle] trader claimWinnings (tx ${claimSig})`);
  } catch (err) {
    console.log(`[lifecycle] trader claimWinnings failed: ${err.message}`);
  }

  // 5b. Agent claims its own winnings from the LP residuals it collected
  // (keeps the agent's mUSDC liquid across long cycle runs). Best effort:
  // the agent may hold no winning-side balance on some markets.
  try {
    const resAgentClaim = await agentClient.send.claimWinnings(marketPda);
    const agentClaimSig = String(resAgentClaim?.signature ?? resAgentClaim);
    registry.update(record.marketPda, { agentClaimSignature: agentClaimSig });
    console.log(`[lifecycle] agent claimWinnings (tx ${agentClaimSig})`);
  } catch (err) {
    console.log(`[lifecycle] agent claimWinnings skipped: ${err.message}`);
  }

  console.log("[lifecycle] agent balances after:", await balances(conn, agent.publicKey));
  console.log("[lifecycle] trader balances after:", await balances(conn, trader.publicKey));
  console.log("[lifecycle] SUMMARY " + JSON.stringify({
    marketPda: record.marketPda,
    createSignature: record.createSignature,
    swapYesSignature: String(sigYes?.signature ?? sigYes),
    swapNoSignature: String(sigNo?.signature ?? sigNo),
    outcome: resolved?.outcome ?? null,
    resolveSignature: resolved?.resolveSignature ?? null,
    claimWinningsSignature: claimSig,
  }));
}

main().catch((err) => {
  console.error("[lifecycle] fatal:", err.message);
  process.exit(1);
});
