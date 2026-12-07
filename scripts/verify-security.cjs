"use strict";
// Adversarial security probes against the live devnet program.
// Each probe attempts an action that MUST be rejected on-chain:
//   1. premature resolution (market not yet expired)
//   2. unauthorized resolution (signer is not the market authority)
//   3. double trader claim (winnings already claimed)
//   4. double LP-residual claim (already claimed)
// A probe PASSES when the program rejects the transaction. Outcomes are
// passed price-correctly so even an unexpected acceptance resolves a
// market honestly. Devnet only. Usage: node scripts/verify-security.cjs [longMarketPda]
const path = require("path");
const { PublicKey } = require("@solana/web3.js");
const cfg = require("../src/config.cjs");
const clientMod = require("../src/client.cjs");
const pyth = require("../src/pyth.cjs");
const registry = require("../src/registry.cjs");

const TRADER_PATH = path.join(__dirname, "..", "data", "trader-wallet.json");

async function probe(label, fn) {
  try {
    const res = await fn();
    const sig = res?.signature ?? (typeof res === "string" ? res : null);
    console.log(`[security] FAIL (accepted) ${label}${sig ? ` tx ${sig}` : ""}`);
    return { label, accepted: true, sig };
  } catch (err) {
    const msg = String(err.message || err).split("\n")[0].slice(0, 220);
    console.log(`[security] PASS (rejected) ${label}: ${msg}`);
    return { label, accepted: false, error: msg };
  }
}

async function main() {
  const agent = clientMod.loadKeypair();
  const trader = clientMod.loadKeypair(TRADER_PATH);
  const agentClient = clientMod.signerClient(agent);
  const traderClient = clientMod.signerClient(trader);

  const longPda = process.argv[2] || "DY7eirMWomT5bP8BMuzcpgdgNYwjKUF1HQsuGKM9UTNP";
  const longRec = registry.list().find((m) => m.marketPda === longPda);
  if (!longRec || longRec.status !== "live") throw new Error(`long market ${longPda} not live in registry`);
  const { price } = await pyth.getSpot(longRec.symbol);
  const honestOutcome = price > longRec.strike ? "yes" : "no";
  console.log(`[security] target live market "${longRec.name}" (expires ${new Date(longRec.expiryTs * 1000).toISOString()}), honest outcome now: ${honestOutcome}`);

  const results = [];
  results.push(await probe("premature resolution by authority", () =>
    agentClient.send.resolveMarket(new PublicKey(longPda), honestOutcome)));
  results.push(await probe("resolution by non-authority signer", () =>
    traderClient.send.resolveMarket(new PublicKey(longPda), honestOutcome)));

  const claimed = registry.list().filter((m) => m.status === "resolved" && m.claimWinningsSignature).pop();
  if (claimed) {
    console.log(`[security] target claimed market "${claimed.name}"`);
    results.push(await probe("double trader claim", () =>
      traderClient.send.claimWinnings(new PublicKey(claimed.marketPda))));
  }
  const lpClaimed = registry.list().filter((m) => m.status === "resolved" && m.claimLpSignature).pop();
  if (lpClaimed) {
    results.push(await probe("double LP-residual claim", () =>
      agentClient.send.claimLpResiduals(new PublicKey(lpClaimed.marketPda))));
  }

  const passed = results.filter((r) => !r.accepted).length;
  console.log(`[security] SUMMARY ${passed}/${results.length} probes rejected on-chain as required`);
  if (results.some((r) => r.accepted)) process.exit(2);
}

main().catch((e) => { console.error("[security] fatal:", e.message); process.exit(1); });
