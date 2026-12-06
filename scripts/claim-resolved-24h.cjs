"use strict";
// One-off: claim the agent's winnings on the resolved 24h market
// Cpeew...DD1b (resolved NO on 6 Dec 2026). Agent holds 74.999999 NO
// (winning side) + 74.999999 YES (worthless) from ClaimLpResiduals.
// Uses the build's signer client (HTTP-polling confirmation fix included).
const { PublicKey } = require("@solana/web3.js");
const { getAssociatedTokenAddress } = require("@solana/spl-token");
const cfg = require("../src/config.cjs");
const clientMod = require("../src/client.cjs");

const MARKET = new PublicKey("CpeewG1zUTYcZ22yVGckCuvXac8RuJmD2ZTkFA4mDD1b");
const NO_MINT = new PublicKey("4XKAzTW3uZ33U2qNpG6MV6TnkZKoZXSFqg7KTBBNhV6R");
const YES_MINT = new PublicKey("2YaGxYhLAqfSiDGMbNJkFmhZBSk1ycK2d7a6UeZ8JUFY");

async function bal(conn, owner, mint) {
  try {
    const ata = await getAssociatedTokenAddress(mint, owner);
    const v = (await conn.getTokenAccountBalance(ata)).value;
    return Number(v.amount) / 10 ** v.decimals;
  } catch { return 0; }
}

async function snapshot(conn, owner) {
  return {
    sol: (await conn.getBalance(owner)) / 1e9,
    musdc: await bal(conn, owner, cfg.usdcMint),
    no: await bal(conn, owner, NO_MINT),
    yes: await bal(conn, owner, YES_MINT),
  };
}

async function main() {
  const conn = clientMod.connection();
  const agent = clientMod.loadKeypair();
  const owner = agent.publicKey;
  console.log("agent:", owner.toString());

  const before = await snapshot(conn, owner);
  console.log("BEFORE:", JSON.stringify(before));
  if (!(before.no > 0)) throw new Error("no NO balance to claim — aborting");

  const client = clientMod.signerClient(agent);
  const res = await client.send.claimWinnings(MARKET);
  const sig = res?.signature ?? String(res);
  console.log("claimWinnings tx:", sig);

  const after = await snapshot(conn, owner);
  console.log("AFTER:", JSON.stringify(after));
  console.log("DELTA mUSDC:", (after.musdc - before.musdc).toFixed(6),
    "| DELTA NO:", (after.no - before.no).toFixed(6),
    "| DELTA SOL:", (after.sol - before.sol).toFixed(9));
}

main().catch((e) => { console.error("fatal:", e.message); process.exit(1); });
