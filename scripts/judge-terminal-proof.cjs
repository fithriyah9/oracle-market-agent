"use strict";
// Judge Clearing Terminal — server-side proof of the exact flow the
// in-browser terminal runs: a NON-agent wallet (trader-2, "momentum")
// creates its OWN market, seeds it, an independent counterparty (the
// agent) swaps, the creator resolves it from Pyth after expiry, and
// both sides claim. If a fresh judge wallet can do the whole loop, the
// only browser-side ingredient left is gas sponsorship (see
// blink-site/netlify/functions/sponsor.mjs).
//
// Usage: node scripts/judge-terminal-proof.cjs [durationSecs=180]
// Refuses to run while another lifecycle is active or other expired
// markets are pending (the resolver sweeps all expired markets).
const path = require("path");
const { execSync } = require("child_process");
const { PublicKey, SystemProgram, Transaction } = require("@solana/web3.js");
const { getAssociatedTokenAddress } = require("@solana/spl-token");
const cfg = require("../src/config.cjs");
const clientMod = require("../src/client.cjs");
const markets = require("../src/markets.cjs");
const resolver = require("../src/resolver.cjs");
const registry = require("../src/registry.cjs");

const DURATION = Number(process.argv[2] || 180);
const JUDGE_PATH = path.join(__dirname, "..", "data", "trader-wallet-2.json");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function musdc(conn, owner) {
  try {
    const ata = await getAssociatedTokenAddress(cfg.usdcMint, owner);
    return (await conn.getTokenAccountBalance(ata)).value.uiAmount ?? 0;
  } catch { return 0; }
}

async function main() {
  try {
    const out = execSync("pgrep -f scripts/lifecycle.cjs", { encoding: "utf8" }).trim();
    if (out) throw new Error("another lifecycle is active — refusing to run");
  } catch (e) {
    if (!/another lifecycle/.test(e.message)) { /* pgrep exit 1 = no match = clear */ }
    else throw e;
  }
  const now = Math.floor(Date.now() / 1000);
  const pending = registry.list().filter((m) => m.status === "live" && m.expiryTs <= now);
  if (pending.length) throw new Error(`expired markets pending resolution: ${pending.map((m) => m.marketPda).join(",")}`);

  const conn = clientMod.connection();
  const judge = clientMod.loadKeypair(JUDGE_PATH);
  const agent = clientMod.loadKeypair();
  const judgeClient = clientMod.signerClient(judge);
  const agentClient = clientMod.signerClient(agent);
  console.log("[terminal-proof] judge (creator):", judge.publicKey.toString());
  console.log("[terminal-proof] counterparty (agent):", agent.publicKey.toString());

  // Gas: top the judge up with SOL from the agent if needed.
  const judgeSol = (await conn.getBalance(judge.publicKey)) / 1e9;
  if (judgeSol < 0.05) {
    const tx = new Transaction().add(SystemProgram.transfer({
      fromPubkey: agent.publicKey, toPubkey: judge.publicKey, lamports: Math.round(0.08 * 1e9),
    }));
    const sig = await conn.sendTransaction(tx, [agent]);
    await conn.confirmTransaction(sig, "confirmed");
    console.log("[terminal-proof] sponsored judge with 0.08 SOL (tx " + sig + ")");
  }
  const judgeMusdc0 = await musdc(conn, judge.publicKey);
  console.log("[terminal-proof] judge mUSDC before:", judgeMusdc0);
  if (judgeMusdc0 < 30) throw new Error("judge needs >= 30 mUSDC (faucet-funded)");

  // 1-2. Judge creates + seeds its own market.
  const plan = await markets.planMarket("BTC/USD", DURATION);
  const record = await markets.createPlannedMarket(judgeClient, plan, { depositUsdc: 25 });
  const marketPda = new PublicKey(record.marketPda);
  registry.update(record.marketPda, { seedUsdc: 25, tradeUsdc: 3, tenorSecs: DURATION, strategy: "judge-terminal-proof", traderWallet: agent.publicKey.toString() });
  console.log("[terminal-proof] market created by judge:", record.marketPda);

  // 3. Counterparty (agent) swaps both sides.
  await sleep(5000);
  const micro = Math.round(3 * 1e6);
  const sigYes = await agentClient.send.swap(marketPda, "usdcToYes", micro, 0);
  const sigNo = await agentClient.send.swap(marketPda, "usdcToNo", micro, 0);
  registry.update(record.marketPda, {
    swapYesSignature: String(sigYes?.signature ?? sigYes),
    swapNoSignature: String(sigNo?.signature ?? sigNo),
  });
  console.log("[terminal-proof] counterparty swaps done");

  // 4. Wait for expiry.
  for (;;) {
    const remaining = record.expiryTs + 5 - Math.floor(Date.now() / 1000);
    if (remaining <= 0) break;
    console.log(`[terminal-proof] waiting ${remaining}s for expiry...`);
    await sleep(Math.min(remaining, 30) * 1000);
  }

  // 5. Judge resolves its own market from Pyth (authority = creator).
  await resolver.resolveExpired(judgeClient, {});
  const resolved = registry.list().find((m) => m.marketPda === record.marketPda);
  console.log(`[terminal-proof] resolved by judge: outcome=${resolved?.outcome} resolveTx=${resolved?.resolveSignature}`);

  // 6. Counterparty claims winnings; judge's LP residuals were claimed
  // inside resolveExpired (claimLpResiduals by the resolver's client).
  try {
    const resClaim = await agentClient.send.claimWinnings(marketPda);
    registry.update(record.marketPda, { claimWinningsSignature: String(resClaim?.signature ?? resClaim) });
    console.log("[terminal-proof] counterparty claimWinnings ok");
  } catch (err) {
    console.log("[terminal-proof] counterparty claimWinnings failed:", err.message);
  }
  console.log("[terminal-proof] judge mUSDC after:", await musdc(conn, judge.publicKey));
  console.log("[terminal-proof] SUMMARY " + JSON.stringify({
    marketPda: record.marketPda, creator: judge.publicKey.toString(),
    outcome: resolved?.outcome ?? null, resolveSignature: resolved?.resolveSignature ?? null,
  }));
}

main().catch((e) => { console.error("[terminal-proof] fatal:", e.message); process.exit(1); });
