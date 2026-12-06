"use strict";
// Prove the demo page's bundled trade module (demo-src/trade.js) works
// end-to-end from Node, using the exact code the judge's browser runs:
//   1. fetchLiveMarkets decodes all known markets from chain — the two
//      resolved ones must report the outcomes the agent recorded
//      (market 1 = NO, market 2 = YES) and the standing market must be
//      live with the registry's expiry.
//   2. claimFaucet funds a brand-new ephemeral wallet with 1,000 mUSDC
//      (the demo page's zero-setup visitor action).
//   3. swapWithSigner executes a REAL swap on the live market, signed by
//      the project's throwaway devnet trader wallet (the same signer
//      shape an injected browser wallet exposes).
//
// Usage: node scripts/test-trade-bundle.cjs [path-to-node-bundle]
// Build the node bundle first (see scripts/build-demo-bundle.sh).
const path = require("path");
const fs = require("fs");
const { Keypair } = require("@solana/web3.js");
const clientMod = require("../src/client.cjs");
const cfg = require("../src/config.cjs");

const bundlePath =
  process.argv[2] || path.join(__dirname, "..", "demo", "trade.node.cjs");
const T = require(bundlePath);

const MARKETS = [
  { pda: "CpeewG1zUTYcZ22yVGckCuvXac8RuJmD2ZTkFA4mDD1b", expect: "resolved-no" },
  { pda: "CvQpT2yJyKyRRq7yfb2wpLwJosazJeNB1q4XJk8ukqTz", expect: "resolved-yes" },
  { pda: "24jWsf2XU53cW3mCHHyBrMqKqshNEvCQPoFmH3sAfskq", expect: "live" },
];

async function main() {
  let failures = 0;
  const check = (label, ok, extra = "") => {
    console.log(`${ok ? "PASS" : "FAIL"}  ${label}${extra ? " — " + extra : ""}`);
    if (!ok) failures++;
  };

  // 1. Live market decoding.
  const live = await T.fetchLiveMarkets(MARKETS.map((m) => m.pda));
  console.log("[test] fetchLiveMarkets:", JSON.stringify(live, null, 1));
  for (let i = 0; i < MARKETS.length; i++) {
    const m = live[i];
    check(`market ${i + 1} found`, m.found === true);
    if (MARKETS[i].expect === "live") {
      check("market 3 not resolved", m.resolved === false);
      check("market 3 endTs = 1796618221", m.endTs === 1796618221, `got ${m.endTs}`);
      check(
        "market 3 yesPrice sane (0.05..0.95)",
        m.yesPrice != null && m.yesPrice > 0.05 && m.yesPrice < 0.95,
        `got ${m.yesPrice}`
      );
    } else {
      check(`market ${i + 1} resolved`, m.resolved === true);
      const want = MARKETS[i].expect === "resolved-yes" ? "yes" : "no";
      const got = m.winningSide === 1 ? "yes" : m.winningSide === 2 ? "no" : `?${m.winningSide}`;
      check(`market ${i + 1} winningSide = ${want}`, got === want, `got ${got}`);
    }
  }

  // 2. Faucet claim for a fresh ephemeral wallet (visitor action A).
  const eph = T.generateEphemeralWallet();
  const claim = await T.claimFaucet(eph.publicKey);
  check("faucet claim ok", claim.ok === true && !!claim.signature, `sig ${claim.signature}`);
  await new Promise((r) => setTimeout(r, 4000));
  const ephBal = await T.musdcBalance(eph.publicKey);
  check("ephemeral wallet holds 1000 mUSDC", ephBal === 1000, `got ${ephBal}`);

  // 3. Real swap on the live market with the trader wallet (action B path).
  const traderRaw = JSON.parse(
    fs.readFileSync(path.join(__dirname, "..", "data", "trader-wallet.json"), "utf8")
  );
  const trader = Keypair.fromSecretKey(Uint8Array.from(traderRaw));
  const before = await T.musdcBalance(trader.publicKey.toString());
  const sig = await T.swapWithSigner({
    signer: T.keypairSigner(trader),
    marketPda: MARKETS[2].pda,
    direction: "usdcToYes",
    amountMicro: 3_000_000,
    confirmConnection: clientMod.connection(), // HTTP-polling confirm (no wss on this VM)
  });
  console.log("[test] swap sig:", sig);
  const st = await clientMod
    .connection()
    .getSignatureStatuses([sig], { searchTransactionHistory: true });
  check("swap tx landed, err null", !!st.value[0] && st.value[0].err === null);
  const after = await T.musdcBalance(trader.publicKey.toString());
  check("trader mUSDC spent ~3", before - after > 2.9 && before - after < 3.1, `${before} -> ${after}`);
  console.log("[test] SWAP_TX=" + sig);
  console.log("[test] FAUCET_TX=" + claim.signature);

  if (failures) {
    console.error(`[test] ${failures} check(s) FAILED`);
    process.exit(1);
  }
  console.log("[test] ALL CHECKS PASSED");
}

main().catch((err) => {
  console.error("[test] fatal:", err.message);
  process.exit(1);
});
