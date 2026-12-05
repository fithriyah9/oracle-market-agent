"use strict";
// Fund the agent's devnet wallet from the official mUSDC faucet and
// print balances. Devnet SOL for fees comes from faucet.solana.com or
// `solana airdrop` (rate-limited) — this script only claims mUSDC.
const { getAssociatedTokenAddress } = require("@solana/spl-token");
const cfg = require("../src/config.cjs");
const { connection, loadKeypair } = require("../src/client.cjs");

async function balances(conn, owner) {
  const sol = (await conn.getBalance(owner)) / 1e9;
  let musdc = 0;
  try {
    const ata = await getAssociatedTokenAddress(cfg.usdcMint, owner);
    const bal = await conn.getTokenAccountBalance(ata);
    musdc = bal.value.uiAmount ?? 0;
  } catch {
    /* no token account yet — the faucet creates it */
  }
  return { sol, musdc };
}

async function main() {
  const keypair = loadKeypair();
  const pubkey = keypair.publicKey.toString();
  const conn = connection();
  console.log(`[fund] wallet: ${pubkey}`);
  console.log("[fund] before:", await balances(conn, keypair.publicKey));

  const res = await fetch(cfg.faucetUrl, {
    method: "POST",
    headers: { "content-type": "application/json", "user-agent": "oracle-market-agent/0.1" },
    body: JSON.stringify({ wallet: pubkey }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`[fund] faucet refused: HTTP ${res.status}`, body);
    process.exit(1);
  }
  console.log(`[fund] faucet ok: +${body.amount} mUSDC (tx ${body.signature})`);
  console.log("[fund] after:", await balances(conn, keypair.publicKey));
}

main().catch((err) => {
  console.error("[fund] fatal:", err.message);
  process.exit(1);
});
