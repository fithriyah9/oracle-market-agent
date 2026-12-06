"use strict";
// Browser/Node shared module for the Pyth Market Agent demo page.
//
// Bundled twice from this one source:
//   - browser: esbuild --bundle --platform=browser --format=iife
//     (global `PmAgent`) -> demo/trade.bundle.js, loaded by demo/index.html
//   - node:    esbuild --bundle --platform=node --format=cjs
//     -> used by scripts/test-trade-bundle.cjs to prove the exact code the
//     judge's browser runs can fetch live market state and execute a real
//     swap on the live market.
//
// Everything is devnet. Collateral is PREDICT's mock USDC (mUSDC).
import {
  Connection,
  PublicKey,
  Keypair,
  Transaction,
} from "@solana/web3.js";
import { AnchorProvider } from "@anchor-lang/core";
import { PmAmmClient, i80f48ToNumber } from "@pm-amm/sdk";
import { getAssociatedTokenAddress } from "@solana/spl-token";

export const CONFIG = {
  rpcUrl: "https://api.devnet.solana.com",
  programId: "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y",
  usdcMint: "3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ",
  faucetUrl: "https://pm-amm-devnet.vercel.app/api/faucet",
  agentWallet: "H45g3gJojtgtXvrQJrYw5aSyn3uMHZtqKPgvKAnpDw7A",
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Retry with exponential backoff — the demo feed must degrade honestly,
// never hang or die silently.
export async function withRetry(fn, { tries = 3, baseMs = 800 } = {}) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (i < tries - 1) await sleep(baseMs * 2 ** i);
    }
  }
  throw lastErr;
}

export function connection(rpcUrl = CONFIG.rpcUrl) {
  return new Connection(rpcUrl, "confirmed");
}

function readOnly(rpcUrl) {
  return PmAmmClient.readOnly(
    connection(rpcUrl),
    new PublicKey(CONFIG.programId),
    new PublicKey(CONFIG.usdcMint)
  );
}

const bnToNum = (x) => (x == null ? null : Number(x.toString()));

// Fetch DECODED live state for the given market PDAs straight from chain.
// Returns one entry per PDA; `found:false` when the account is gone.
export async function fetchLiveMarkets(pdas, rpcUrl = CONFIG.rpcUrl) {
  const client = readOnly(rpcUrl);
  const out = [];
  for (const pda of pdas) {
    const m = await withRetry(() => client.fetchMarket(new PublicKey(pda)));
    if (!m) {
      out.push({ pda, found: false });
      continue;
    }
    let yesPrice = null;
    let lpShares = null;
    try {
      // Reserves / L / LP shares are I80F48 fixed-point on-chain.
      // Implied YES price = NO reserve share of the pool (the standard
      // reserve-ratio spot price for binary pools). Verified 2026-12-06:
      // the standing market seeded at 54.62% YES read 58.9% after a
      // 3 mUSDC YES buy — direction and size check out. (The SDK's
      // priceFromReserves saturates to 0/1 on these scales; not used.)
      const ry = i80f48ToNumber(m.reserveYes);
      const rn = i80f48ToNumber(m.reserveNo);
      if (ry + rn > 0) yesPrice = rn / (ry + rn);
      lpShares = i80f48ToNumber(m.totalLpShares) / 1e6; // human mUSDC units
    } catch {
      yesPrice = null;
    }
    out.push({
      pda,
      found: true,
      resolved: !!m.resolved,
      winningSide: m.winningSide, // 1 = YES, 2 = NO (verified on-chain against the agent's recorded resolutions, 2026-12-06)
      endTs: bnToNum(m.endTs),
      startTs: bnToNum(m.startTs),
      lpShares,
      initialPriceBps: m.initialPriceBps,
      yesPrice,
    });
  }
  return out;
}

export async function musdcBalance(owner, rpcUrl = CONFIG.rpcUrl) {
  const conn = connection(rpcUrl);
  const ata = await getAssociatedTokenAddress(
    new PublicKey(CONFIG.usdcMint),
    new PublicKey(owner)
  );
  try {
    const bal = await withRetry(() => conn.getTokenAccountBalance(ata));
    return bal.value.uiAmount ?? 0;
  } catch {
    return 0; // no token account yet
  }
}

export async function solBalance(owner, rpcUrl = CONFIG.rpcUrl) {
  const conn = connection(rpcUrl);
  return (await withRetry(() => conn.getBalance(new PublicKey(owner)))) / 1e9;
}

// Claim 1,000 test mUSDC from PREDICT's official devnet faucet.
// The faucet's own wallet signs and pays — a real on-chain transfer to
// `walletAddress`, triggered by the visitor's click.
export async function claimFaucet(walletAddress) {
  const res = await fetch(CONFIG.faucetUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ wallet: walletAddress }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.ok === false) {
    throw new Error(
      `faucet refused (HTTP ${res.status})${body.error ? ": " + body.error : ""}`
    );
  }
  return body; // { ok, signature, amount, ... }
}

// A throwaway wallet generated in the visitor's browser. The secret key
// never leaves the page (memory only — gone on reload).
export function generateEphemeralWallet() {
  const kp = Keypair.generate();
  return {
    publicKey: kp.publicKey.toString(),
    keypair: kp,
  };
}

// Minimal Anchor wallet adapter over any signer object exposing
// { publicKey, signTransaction, signAllTransactions } — an injected
// browser wallet (Phantom/Solflare) or a local Keypair-backed adapter.
export function walletAdapterFromSigner(signer) {
  return {
    publicKey: signer.publicKey,
    signTransaction: (tx) => signer.signTransaction(tx),
    signAllTransactions: (txs) => signer.signAllTransactions(txs),
    payer: signer.keypair ?? undefined,
  };
}

export function keypairSigner(keypair) {
  return {
    publicKey: keypair.publicKey,
    keypair,
    signTransaction: async (tx) => {
      tx.partialSign(keypair);
      return tx;
    },
    signAllTransactions: async (txs) => {
      for (const tx of txs) tx.partialSign(keypair);
      return txs;
    },
  };
}

// Execute a REAL swap on a live pm-AMM market, signed by `signer`.
// direction: "usdcToYes" | "usdcToNo". amountMicro: mUSDC base units.
export async function swapWithSigner({
  signer,
  marketPda,
  direction,
  amountMicro,
  rpcUrl = CONFIG.rpcUrl,
  confirmConnection = null,
}) {
  const conn = confirmConnection || connection(rpcUrl);
  const provider = new AnchorProvider(conn, walletAdapterFromSigner(signer), {
    commitment: "confirmed",
  });
  const client = PmAmmClient.fromProvider(
    provider,
    new PublicKey(CONFIG.programId),
    new PublicKey(CONFIG.usdcMint)
  );
  return client.send.swap(
    new PublicKey(marketPda),
    direction,
    amountMicro,
    0 // minOutputMicro — demo trade, no slippage floor
  );
}

export { PublicKey, Transaction };
