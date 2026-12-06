"use strict";
// One-off inspection (read-only): what position tokens does the agent
// hold for the resolved 24h market Cpeew...DD1b, and what are balances?
const { PublicKey } = require("@solana/web3.js");
const { getAssociatedTokenAddress } = require("@solana/spl-token");
const cfg = require("../src/config.cjs");
const clientMod = require("../src/client.cjs");

const MARKET = new PublicKey("CpeewG1zUTYcZ22yVGckCuvXac8RuJmD2ZTkFA4mDD1b");
const TOKEN_PROGRAM = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");

async function main() {
  const conn = clientMod.connection();
  const agent = clientMod.loadKeypair();
  const owner = agent.publicKey;
  console.log("agent:", owner.toString());

  const ro = clientMod.readOnlyClient();
  const mkt = await ro.fetchMarket(MARKET);
  if (!mkt) throw new Error("market account not found");
  console.log("market keys:", Object.keys(mkt).join(","));
  console.log("market:", JSON.stringify(mkt, (k, v) => (v && v.toString && v.constructor && v.constructor.name === "PublicKey" ? v.toString() : typeof v === "bigint" ? v.toString() : v), 1).slice(0, 1500));

  const yesMint = mkt.yesMint?.toString();
  const noMint = mkt.noMint?.toString();
  console.log("yesMint:", yesMint);
  console.log("noMint:", noMint);

  const sol = (await conn.getBalance(owner)) / 1e9;
  let musdc = null;
  try {
    const ata = await getAssociatedTokenAddress(cfg.usdcMint, owner);
    musdc = (await conn.getTokenAccountBalance(ata)).value;
  } catch (e) { console.log("musdc ATA read failed:", e.message); }
  console.log("SOL:", sol);
  console.log("mUSDC:", JSON.stringify(musdc));

  const resp = await conn.getParsedTokenAccountsByOwner(owner, { programId: TOKEN_PROGRAM });
  console.log(`token accounts: ${resp.value.length}`);
  for (const { pubkey, account } of resp.value) {
    const parsed = account.data.parsed;
    const info = parsed.info;
    const amt = info.tokenAmount;
    const tag = info.mint === yesMint ? " <== YES of resolved market" : info.mint === noMint ? " <== NO of resolved market" : info.mint === cfg.usdcMint.toString() ? " (mUSDC)" : "";
    console.log(`- ${pubkey.toString()} mint=${info.mint} amount=${amt.amount} ui=${amt.uiAmount} dec=${amt.decimals}${tag}`);
  }
}

main().catch((e) => { console.error("fatal:", e.message); process.exit(1); });
