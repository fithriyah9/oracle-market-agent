"use strict";
// PmAmmClient construction (devnet). Two flavours: read-only (no signing)
// and signer (AnchorProvider built from the local devnet keypair).
// @anchor-lang/core is CommonJS, so this project uses require() throughout.
const fs = require("fs");
const { Connection, Keypair } = require("@solana/web3.js");
const { AnchorProvider, Wallet } = require("@anchor-lang/core");
const { PmAmmClient } = require("@pm-amm/sdk");
const cfg = require("./config.cjs");

// The public RPC websocket endpoint is unreachable from some networks
// (wss handshake fails through the egress proxy), which makes web3.js's
// default legacy confirmation strategy time out even for transactions
// that finalise in seconds. Replace confirmTransaction with an HTTP
// polling version built on getSignatureStatuses — same contract
// ({ context, value: { err } }), no websocket involved.
function patchHttpConfirm(conn) {
  const levels = { processed: 0, confirmed: 1, finalized: 2 };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  conn.confirmTransaction = async (strategy, commitment = "confirmed") => {
    const signature =
      typeof strategy === "string" ? strategy : strategy.signature;
    const want = levels[commitment] ?? 1;
    const deadline = Date.now() + 90000;
    for (;;) {
      const res = await conn.getSignatureStatuses([signature], {
        searchTransactionHistory: true,
      });
      const st = res.value[0];
      if (st) {
        if (st.err) return { context: res.context, value: { err: st.err } };
        const have = levels[st.confirmationStatus] ?? 0;
        if (have >= want) return { context: res.context, value: { err: null } };
      }
      if (Date.now() > deadline) {
        const err = new Error(
          `Transaction was not confirmed in 90 seconds (HTTP polling). Signature: ${signature}`
        );
        err.signature = signature;
        throw err;
      }
      await sleep(2000);
    }
  };
  return conn;
}

function connection() {
  return patchHttpConfirm(new Connection(cfg.rpcUrl, "confirmed"));
}

function readOnlyClient() {
  return PmAmmClient.readOnly(connection(), cfg.programId, cfg.usdcMint);
}

function loadKeypair(walletPath = cfg.walletPath) {
  const raw = JSON.parse(fs.readFileSync(walletPath, "utf8"));
  return Keypair.fromSecretKey(Uint8Array.from(raw));
}

function signerClient(keypair) {
  const provider = new AnchorProvider(connection(), new Wallet(keypair), {
    commitment: "confirmed",
  });
  return PmAmmClient.fromProvider(provider, cfg.programId, cfg.usdcMint);
}

module.exports = { connection, readOnlyClient, loadKeypair, signerClient };
