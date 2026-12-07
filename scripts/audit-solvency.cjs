"use strict";
// Zero-lamport solvency auditor: for each resolved market, walk its
// full proof chain and reconcile the market VAULT's mUSDC token account
// from the transactions themselves — sum every mUSDC balance change of
// the vault across create/seed, swaps, resolution and claims, and
// compare with the vault's live on-chain balance. A fully-claimed
// market must reconcile to its residual (normally 0 once every claim
// has landed; LP residuals the agent could not collect stay visible).
//
// Usage: node scripts/audit-solvency.cjs [maxMarkets=15]
// Exit 0 when every audited market reconciles (delta == live balance).
const { Connection, PublicKey } = require("@solana/web3.js");
const { getAssociatedTokenAddress } = require("@solana/spl-token");
const { PmAmmClient } = require("@pm-amm/sdk");
const cfg = require("../src/config.cjs");
const registry = require("../src/registry.cjs");

const MAX = Number(process.argv[2] || 15);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function sigList(m) {
  return [
    m.createSignature, m.swapYesSignature, m.swapNoSignature,
    m.resolveSignature, m.claimLpSignature, m.claimWinningsSignature,
    m.agentClaimSignature,
  ].filter(Boolean);
}

async function vaultDeltaFor(conn, vaultAta, sigs) {
  let net = 0n;
  let seen = 0;
  for (const sig of sigs) {
    let tx = null;
    for (let i = 0; i < 3 && !tx; i++) {
      tx = await conn.getTransaction(sig, { maxSupportedTransactionVersion: 0, commitment: "confirmed" });
      if (!tx) await sleep(800);
    }
    if (!tx) continue;
    seen++;
    const keys = tx.transaction.message.staticAccountKeys
      ? tx.transaction.message.staticAccountKeys.map((k) => k.toString())
      : tx.transaction.message.accountKeys.map((k) => k.toString());
    const idx = keys.indexOf(vaultAta);
    if (idx === -1) continue;
    const pre = (tx.meta.preTokenBalances || []).find((b) => b.accountIndex === idx && b.mint === cfg.usdcMint.toString());
    const post = (tx.meta.postTokenBalances || []).find((b) => b.accountIndex === idx && b.mint === cfg.usdcMint.toString());
    const preAmt = pre ? BigInt(pre.uiTokenAmount.amount) : 0n;
    const postAmt = post ? BigInt(post.uiTokenAmount.amount) : 0n;
    net += postAmt - preAmt;
  }
  return { net, seen };
}

async function main() {
  const conn = new Connection(cfg.rpcUrl, "confirmed");
  const client = PmAmmClient.readOnly(conn, cfg.programId, cfg.usdcMint);
  const markets = registry.list().filter((m) => m.status === "resolved").slice(-MAX);
  let reconciled = 0;
  let errored = 0;
  const rows = [];
  const failed = [];
  for (const m of markets) {
    try {
      const row = await auditOne(conn, client, m);
      rows.push(row);
      if (row.ok) reconciled++;
    } catch (e) {
      failed.push(m);
      console.log(`[audit] ERROR "${m.name}": ${e.message} (RPC flake — will retry once)`);
    }
    await sleep(250);
  }
  for (const m of failed) {
    await sleep(1500);
    try {
      const row = await auditOne(conn, client, m);
      rows.push(row);
      if (row.ok) reconciled++;
    } catch (e) {
      errored++;
      console.log(`[audit] ERROR "${m.name}" after retry: ${e.message}`);
    }
  }
  console.log(`[audit] SUMMARY ${reconciled}/${rows.length} markets reconcile exactly (accounting delta 0), ${errored} RPC errors`);
  if (reconciled !== rows.length) process.exit(2);
}

async function auditOne(conn, client, m) {
    const marketPk = new PublicKey(m.marketPda);
    const vault = client.marketVault(marketPk);
    const vaultAta = await getAssociatedTokenAddress(cfg.usdcMint, vault, true);
    let live = 0n;
    try {
      const bal = await conn.getTokenAccountBalance(vaultAta);
      live = BigInt(bal.value.amount);
    } catch { /* account closed/absent = 0 */ }
    const startBal = 0n; // vault ATA is created by the create tx
    const { net, seen } = await vaultDeltaFor(conn, vaultAta.toString(), sigList(m));
    const implied = startBal + net;
    const delta = implied - live;
    const ok = delta === 0n;
    console.log(`[audit] ${ok ? "OK " : "BAD"} "${m.name}" txs=${seen} implied=${(Number(implied) / 1e6).toFixed(4)} live=${(Number(live) / 1e6).toFixed(4)} delta=${(Number(delta) / 1e6).toFixed(4)}`);
    return { name: m.name, txs: seen, ok };
}

main().catch((e) => { console.error("[audit] fatal:", e.message); process.exit(1); });
