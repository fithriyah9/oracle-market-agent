"use strict";
// Recover a market whose create tx landed on-chain but whose process
// died before registry.add ran (the M1 failure mode, 5 Dec; recurred
// 6 Dec when the marathon driver was killed mid-create).
// Rebuilds the registry record from the on-chain market account +
// the create transaction, then resolves the market from Pyth and
// collects the agent's claims. Swaps are NOT fabricated: if the
// market expired untraded, the record says so — its proof chain is
// create + resolve + claims only, and it does not count as a
// completed marathon cycle.
//
// Usage:
//   node scripts/recover-orphan.cjs <marketPda> <createSignature>
const { PublicKey } = require("@solana/web3.js");
const { decodeName } = require("@pm-amm/sdk");
const clientMod = require("../src/client.cjs");
const registry = require("../src/registry.cjs");
const resolver = require("../src/resolver.cjs");

const PDA = process.argv[2];
const CREATE_SIG = process.argv[3];
if (!PDA || !CREATE_SIG) {
  console.error("usage: recover-orphan.cjs <marketPda> <createSignature>");
  process.exit(1);
}

async function main() {
  if (registry.list().some((m) => m.marketPda === PDA)) {
    throw new Error(`market ${PDA} already in registry — nothing to recover`);
  }
  const conn = clientMod.connection();
  const ro = clientMod.readOnlyClient();
  const m = await ro.fetchMarket(new PublicKey(PDA));
  if (!m) throw new Error(`market account ${PDA} not found on-chain`);
  const name = decodeName(m.name);
  const strike = Number((name.match(/\$([\d,]+)/) || [])[1]?.replace(/,/g, ""));
  const tx = await conn.getTransaction(CREATE_SIG, {
    maxSupportedTransactionVersion: 0,
    commitment: "finalized",
  });
  const record = {
    marketPda: PDA,
    marketId: m.marketId?.toString?.() ?? String(m.marketId),
    name,
    symbol: "BTC/USD",
    strike,
    spotAtCreate: null,
    initialPriceBps: m.initialPriceBps,
    expiryTs: Number(m.endTs.toString()),
    liquidityUsdc: 25,
    seedUsdc: 25,
    tradeUsdc: 3,
    tenorSecs: Number(m.endTs.toString()) - Number(m.startTs.toString()),
    status: "live",
    createSignature: CREATE_SIG,
    createdAt: new Date(tx.blockTime * 1000).toISOString(),
    recovered:
      "Record rebuilt from on-chain state: the create+seed tx finalised but the " +
      "driver process was killed before registry.add ran. The market expired " +
      "before the trade step executed, so it carries NO swaps — proof chain is " +
      "create + resolve + claims only; not counted as a completed marathon cycle.",
  };
  registry.add(record);
  console.log("[recover] registry record rebuilt:", JSON.stringify(record));

  const agent = clientMod.loadKeypair();
  const client = clientMod.signerClient(agent);
  await resolver.resolveExpired(client, {});
  try {
    const res = await client.send.claimWinnings(new PublicKey(PDA));
    const sig = String(res?.signature ?? res);
    registry.update(PDA, { agentClaimSignature: sig });
    console.log(`[recover] agent claimWinnings (tx ${sig})`);
  } catch (err) {
    console.log(`[recover] agent claimWinnings skipped: ${err.message}`);
  }
  const after = registry.list().find((x) => x.marketPda === PDA);
  console.log("[recover] final record:", JSON.stringify(after));
}

main().catch((err) => {
  console.error("[recover] fatal:", err.message);
  process.exit(1);
});
