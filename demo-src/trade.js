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
  VersionedTransaction,
} from "@solana/web3.js";
import { AnchorProvider } from "@anchor-lang/core";
import { PmAmmClient, i80f48ToNumber } from "@pm-amm/sdk";
import { getAssociatedTokenAddress } from "@solana/spl-token";

export const CONFIG = {
  rpcUrl: "https://api.devnet.solana.com",
  // Devnet RPC failover set (public endpoints, tried in order — all
  // verified CORS-open for browser use 2026-12-08; distinct hosts so a
  // wallet browser that blocks one hostname can still reach the chain).
  rpcUrls: [
    "https://api.devnet.solana.com",
    "https://solana-devnet.api.onfinality.io/public",
    "https://solana-devnet-rpc.publicnode.com",
    "https://devnet.solana.com",
  ],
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
// Tries each configured RPC endpoint in turn (failover) — the batch only
// fails when every endpoint fails.
export async function fetchLiveMarkets(pdas, rpcUrl = CONFIG.rpcUrl) {
  const urls = [rpcUrl, ...CONFIG.rpcUrls.filter((u) => u !== rpcUrl)];
  let lastErr;
  for (const url of urls) {
    try {
      return await fetchLiveMarketsOnce(pdas, url);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

async function fetchLiveMarketsOnce(pdas, rpcUrl) {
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

// Discover ALL markets an authority created on the pm-AMM program,
// straight from RPC (getProgramAccounts, memcmp on the authority field
// at byte offset 8 of the 443-byte Market account; the market name is a
// fixed 32-byte NUL-padded field at offset 315). Verified 2026-12-08:
// returns exactly the agent's markets (85/85 vs registry, names match).
// This is what lets the demo keep discovering markets with ZERO repo
// commits after the submission freeze — snapshot for strikes/proofs,
// chain for everything live.
export async function discoverAgentMarkets(agentWallet, rpcUrl = CONFIG.rpcUrl) {
  const urls = [rpcUrl, ...CONFIG.rpcUrls.filter((u) => u !== rpcUrl)];
  let lastErr;
  for (const url of urls) {
    try {
      const conn = connection(url);
      const accts = await withRetry(() =>
        conn.getProgramAccounts(new PublicKey(CONFIG.programId), {
          filters: [
            { dataSize: 443 },
            { memcmp: { offset: 8, bytes: agentWallet } },
          ],
        })
      );
      return accts.map(({ pubkey, account }) => {
        const data = new Uint8Array(account.data);
        let name = null;
        try {
          const raw = data.subarray(315, 347);
          const end = raw.indexOf(0);
          const bytes = end === -1 ? raw : raw.subarray(0, end);
          const decoded = new TextDecoder().decode(bytes).trim();
          if (decoded) name = decoded;
        } catch { /* name stays null */ }
        return { pda: pubkey.toString(), name };
      });
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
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

// ---------- Judge Clearing Terminal primitives ----------
// The same client calls the agent runs server-side, signed by an
// in-browser wallet: create a market as your own authority, resolve
// it, and claim. Used by the demo's Clearing Terminal section.

function clientFor(signer, rpcUrl = CONFIG.rpcUrl) {
  const conn = connection(rpcUrl);
  const provider = new AnchorProvider(conn, walletAdapterFromSigner(signer), {
    commitment: "confirmed",
  });
  return PmAmmClient.fromProvider(
    provider,
    new PublicKey(CONFIG.programId),
    new PublicKey(CONFIG.usdcMint)
  );
}

export async function createMarketWithSigner({ signer, name, durationSecs, initialPriceBps, depositUsdc, rpcUrl = CONFIG.rpcUrl }) {
  const client = clientFor(signer, rpcUrl);
  const res = await client.send.createMarket({ name, durationSecs, initialPriceBps, depositUsdc });
  return { marketPda: res.marketPda.toString(), signature: String(res.signature ?? res) };
}

export async function resolveMarketWithSigner({ signer, marketPda, outcome, rpcUrl = CONFIG.rpcUrl }) {
  const client = clientFor(signer, rpcUrl);
  const res = await client.send.resolveMarket(new PublicKey(marketPda), outcome);
  return String(res?.signature ?? res);
}

export async function claimWinningsWithSigner({ signer, marketPda, rpcUrl = CONFIG.rpcUrl }) {
  const client = clientFor(signer, rpcUrl);
  const res = await client.send.claimWinnings(new PublicKey(marketPda));
  return String(res?.signature ?? res);
}

export async function claimLpWithSigner({ signer, marketPda, rpcUrl = CONFIG.rpcUrl }) {
  const client = clientFor(signer, rpcUrl);
  const res = await client.send.claimLpResiduals(new PublicKey(marketPda));
  return String(res?.signature ?? res);
}

// Ask the gas-sponsor endpoint (blink-site/netlify/functions/sponsor.mjs)
// to drip 0.01 devnet SOL to a fresh wallet. The cluster RPC faucet is
// closed (HTTP 410), so this is the only way a zero-balance in-browser
// wallet can pay fees. Returns the endpoint's JSON body.
export async function requestGasSponsorship(sponsorUrl, pubkey) {
  const res = await fetch(sponsorUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ account: pubkey }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`sponsor refused (HTTP ${res.status})${body.message ? ": " + body.message : ""}`);
  return body;
}

// ---------- Fair value (same lognormal model the agent seeds with) ----------

// Standard normal CDF (Abramowitz & Stegun), mirroring src/markets.cjs.
export function normalCdf(x) {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const poly =
    t *
    (0.31938153 +
      t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  const tail = (Math.exp(-(x * x) / 2) / Math.sqrt(2 * Math.PI)) * poly;
  return x >= 0 ? 1 - tail : tail;
}

// P(S_T > strike) under a zero-drift lognormal, in percent (0-100).
export function fairYesPct({ spot, strike, horizonSecs, volAnnual = 0.6 }) {
  const years = Math.max(horizonSecs, 1) / (365.25 * 24 * 3600);
  const sigma = Math.max(volAnnual * Math.sqrt(years), 1e-6);
  return normalCdf(Math.log(spot / strike) / sigma) * 100;
}

// ---------- Mainnet truth layer (READ-ONLY) ----------
// The agent's own markets live on devnet, but its prices answer to
// mainnet truth. This layer proves it in the visitor's own browser:
// Velocity (the live successor of Drift Protocol v2) PerpMarket program
// accounts are fetched from the public mainnet RPC and decoded from raw
// bytes — no venue API in between — then cross-checked against Jupiter's
// mainnet price API (an independent second source).
//
// Decode offsets come from the program's deployed IDL layout; the
// PerpMarket account is exactly 1560 bytes. Verified 2026-12-08 from
// Node: names/indices/status match the layout and decoded oracle prices
// agreed with Jupiter to <0.2% on SOL/BTC/ETH.
export const MAINNET = {
  rpcUrl: "https://api.mainnet-beta.solana.com",
  // Public mainnet failover set (tried in order, each with a hard
  // timeout — the panel must degrade to its stored snapshot, never
  // hang or go blank, when every endpoint is unreachable).
  rpcUrls: [
    "https://api.mainnet-beta.solana.com",
    "https://solana-rpc.publicnode.com",
    "https://solana.drpc.org",
    "https://rpc.ankr.com/solana",
  ],
  // Stored decode of the same accounts, served next to the page.
  // Used ONLY when every live RPC fails, and always rendered with
  // its timestamp label so a judge can tell snapshot from live.
  snapshotFile: "mainnet-snapshot.json",
  velocityProgram: "vELoC1audYbSYVRXn1vPaV8Axoa9oU6BYmNGZZBDZ1P",
  markets: [
    { symbol: "SOL", name: "SOL-PERP", index: 0, mint: "So11111111111111111111111111111111111111112" },
    { symbol: "BTC", name: "BTC-PERP", index: 1, mint: "3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh" },
    { symbol: "ETH", name: "ETH-PERP", index: 2, mint: "7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs" },
  ],
};

function perpMarketPda(programId, index) {
  const seed = new TextEncoder().encode("perp_market");
  const idx = new Uint8Array([index & 0xff, (index >> 8) & 0xff]);
  return PublicKey.findProgramAddressSync([seed, idx], new PublicKey(programId))[0];
}

function dvOf(data) {
  return new DataView(data.buffer, data.byteOffset, data.byteLength);
}
const dvI64 = (dv, o) => Number(dv.getBigInt64(o, true));
const dvU64 = (dv, o) => Number(dv.getBigUint64(o, true));
const dvI128 = (dv, o) =>
  Number(dv.getBigInt64(o + 8, true) * (1n << 64n) + dv.getBigUint64(o, true));

export function decodeVelocityPerp(data, slot) {
  if (data.byteLength !== 1560) {
    throw new Error(`unexpected PerpMarket size ${data.byteLength}`);
  }
  const dv = dvOf(data);
  let name = "";
  for (let i = 424; i < 456; i++) {
    const c = data[i];
    if (c === 0) break;
    name += String.fromCharCode(c);
  }
  name = name.replace(/ +$/g, "");
  const oraclePrice = dvI64(dv, 848) / 1e6;
  const oracleTwap = dvI64(dv, 872) / 1e6;
  const markTwap = dvI64(dv, 680) / 1e6;
  const oiLong = Math.abs(dvI128(dv, 40)) / 1e9;
  const oiShort = Math.abs(dvI128(dv, 56)) / 1e9;
  const lastUpdateSlot = dvU64(dv, 1208);
  return {
    name,
    marketIndex: dv.getUint16(640, true),
    status: data[642] === 1 ? "Active" : `code ${data[642]}`,
    oraclePrice,
    oracleConf: dvI64(dv, 856) / 1e6,
    markTwap,
    bidTwap: dvI64(dv, 704) / 1e6,
    askTwap: dvI64(dv, 712) / 1e6,
    fundingPremiumPct: oracleTwap > 0 ? ((markTwap - oracleTwap) / oracleTwap) * 100 : null,
    oiLongBase: oiLong,
    oiShortBase: oiShort,
    oiTotalUsd: (oiLong + oiShort) * oraclePrice,
    users: dv.getUint32(636, true),
    ageSlots: slot - lastUpdateSlot,
  };
}

// Race a promise against a hard timeout so one blackholed endpoint
// cannot stall the failover chain (or the panel) indefinitely.
export function withTimeout(promise, ms, label = "rpc") {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// Fetch + decode the Velocity SOL/BTC/ETH perp markets from mainnet.
// Records which endpoint actually served the decode so the page's
// guarantees panel can name it (proof, not a claim).
let lastMainnetRpcUrl = null;
export async function fetchMainnetPerps(rpcUrl = MAINNET.rpcUrl, urlsOverride = null) {
  const base = urlsOverride && urlsOverride.length ? urlsOverride : MAINNET.rpcUrls;
  const urls = [rpcUrl, ...base.filter((u) => u !== rpcUrl)];
  let lastErr;
  for (const url of urls) {
    try {
      const out = await fetchMainnetPerpsOnce(url);
      lastMainnetRpcUrl = url;
      return out;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

async function fetchMainnetPerpsOnce(rpcUrl) {
  const conn = new Connection(rpcUrl, "confirmed");
  const slot = await withRetry(() =>
    withTimeout(conn.getSlot("confirmed"), 10000, `getSlot via ${rpcUrl}`)
  );
  const addrs = MAINNET.markets.map((m) => perpMarketPda(MAINNET.velocityProgram, m.index));
  const infos = await withRetry(() =>
    withTimeout(conn.getMultipleAccountsInfo(addrs, "confirmed"), 10000, `getMultipleAccountsInfo via ${rpcUrl}`)
  );
  return MAINNET.markets.map((m, i) => {
    const info = infos[i];
    if (!info) return { symbol: m.symbol, address: addrs[i].toString(), error: "account not found" };
    try {
      const decoded = decodeVelocityPerp(new Uint8Array(info.data), slot);
      if (decoded.name !== m.name || decoded.marketIndex !== m.index) {
        return { symbol: m.symbol, address: addrs[i].toString(), error: `sanity check failed (name "${decoded.name}")` };
      }
      return { symbol: m.symbol, address: addrs[i].toString(), slot, ...decoded };
    } catch (err) {
      return { symbol: m.symbol, address: addrs[i].toString(), error: err.message };
    }
  });
}

// Independent second mainnet source: Jupiter's price API (keyless).
export async function fetchJupiterPrices() {
  const ids = MAINNET.markets.map((m) => m.mint).join(",");
  const res = await fetch(`https://lite-api.jup.ag/price/v3?ids=${ids}`);
  if (!res.ok) throw new Error(`Jupiter HTTP ${res.status}`);
  const body = await res.json();
  const out = {};
  for (const m of MAINNET.markets) {
    const e = body[m.mint];
    if (e && e.usdPrice) out[m.symbol] = e.usdPrice;
  }
  return out;
}

// Load the stored mainnet snapshot (demo/mainnet-snapshot.json, served
// next to the page). Cache-busted so a redeployed snapshot is picked up
// immediately. Throws on HTTP error or malformed content — a snapshot
// is only ever rendered when it carries a timestamp and real decoded
// market rows.
export async function fetchMainnetSnapshot(url = MAINNET.snapshotFile) {
  const sep = url.includes("?") ? "&" : "?";
  const res = await fetch(url + sep + "t=" + Date.now());
  if (!res.ok) throw new Error(`snapshot HTTP ${res.status}`);
  const snap = await res.json();
  if (!snap || !snap.snapshotAt || !Array.isArray(snap.perps) || !snap.perps.length) {
    throw new Error("snapshot malformed (no timestamp or no markets)");
  }
  return snap;
}

// The mainnet panel's data decision, kept in this module so Node can
// exercise the exact logic the page runs (scripts/simulate-rpc-dead.cjs):
//   1. live decode across the failover RPC set (Jupiter cross-check is
//      best-effort — its failure never blanks the panel);
//   2. if live fails entirely (or every market row is an error), fall
//      back to the stored snapshot and say so via source:"snapshot"
//      plus the snapshot's own timestamp.
// Only when BOTH live and snapshot fail does this throw — that is the
// only path on which the page may show "unavailable".
export async function loadMainnetPanel(opts = {}) {
  const fetchPerps =
    opts.fetchPerps || (() => fetchMainnetPerps(opts.rpcUrl, opts.rpcUrls));
  const fetchJup = opts.fetchJupiter || fetchJupiterPrices;
  const loadSnap =
    opts.loadSnapshot || (() => fetchMainnetSnapshot(opts.snapshotUrl));
  let jupiter = {};
  try {
    jupiter = (await fetchJup()) || {};
  } catch {
    jupiter = {}; // second source is a cross-check, never a dependency
  }
  try {
    const perps = await fetchPerps();
    if (!perps || !perps.length || perps.every((p) => p.error)) {
      throw new Error("no decodable mainnet markets from any RPC endpoint");
    }
    return {
      source: "live",
      perps,
      jupiter,
      rpcUrls: MAINNET.rpcUrls,
      servedByRpc: lastMainnetRpcUrl,
    };
  } catch (liveErr) {
    const snap = await loadSnap();
    return {
      source: "snapshot",
      perps: snap.perps,
      jupiter: snap.jupiter || {},
      snapshotAt: snap.snapshotAt,
      rpcUrls: MAINNET.rpcUrls,
      servedByRpc: null,
      liveError: liveErr && liveErr.message ? liveErr.message : String(liveErr),
    };
  }
}

export { PublicKey, Transaction, VersionedTransaction };
