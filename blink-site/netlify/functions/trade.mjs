// Solana Action (Blink) for Oracle Market Agent.
//
// GET  /api/actions/trade?market=<pda>
//   -> Action metadata with one-click YES / NO trade buttons.
// GET  /api/actions/trade            (no ?market=)
//   -> Same metadata for the best currently OPEN market, selected
//      on-chain at request time: the dedicated judging-window market
//      while it is open, otherwise the open market with the longest
//      remaining life (discovered from the demo's live registry feed
//      and verified against chain state). This keeps ONE stable Blink
//      URL valid for the whole judging window — it never points at a
//      resolved market.
// POST /api/actions/trade?market=<pda>&side=yes|no&amount=<mUSDC>
// POST /api/actions/trade?side=yes|no&amount=<mUSDC>   (auto market)
//   body { account: "<judge wallet>" }
//   -> { transaction: "<base64 unsigned tx>", message }
//
// Zero-friction funding: if the requesting wallet holds less mUSDC
// than the trade amount, the handler first triggers PREDICT's
// official devnet faucet for that wallet (the faucet's own wallet
// signs and sends 1,000 test mUSDC — this endpoint holds NO keys and
// signs nothing), waits briefly for the claim to land, and only then
// builds the swap transaction. One click, no tab-switching.
//
// The swap transaction itself is built with the official @pm-amm/sdk
// instruction builder (no signing server-side): the Blink client
// (Phantom, Solflare, dial.to) shows it, the judge signs, the wallet
// submits. Devnet, matching the hackathon deployment.
import {
  Connection,
  PublicKey,
  Transaction,
  ComputeBudgetProgram,
} from "@solana/web3.js";
import {
  getAssociatedTokenAddress,
  createAssociatedTokenAccountInstruction,
} from "@solana/spl-token";
import { PmAmmClient, buildSwap } from "@pm-amm/sdk";

const RPC_URL = "https://api.devnet.solana.com";
const PROGRAM_ID = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
const MUSDC_MINT = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
const DEMO_URL = "https://fithriyah9.github.io/oracle-market-agent/";
// Dedicated judging-window standing market (created 2026-12-08, expiry
// ~2026-12-20) — the auto-active endpoint's first-choice target while
// it remains open on-chain.
const JUDGE_MARKET = new PublicKey("CLjZ8HGNccTBQgXZspSotUmf8nvitEUDof6tMHPtCKTP");
// Live registry feed published with the demo (kept fresh by the
// agent's demo sync); used only to DISCOVER candidate markets — every
// candidate is verified against chain state before it is served.
const MARKETS_JSON_URL = DEMO_URL + "markets.json";
// PREDICT's official devnet mUSDC faucet (1,000 per wallet per hour;
// the faucet's own wallet signs the mint/transfer).
const FAUCET_URL = "https://pm-amm-devnet.vercel.app/api/faucet";

const HEADERS = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, X-Action-Version, X-Blockchain-Ids",
  "X-Action-Version": "2.1.3",
  "X-Blockchain-Ids": "solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1",
};

function json(statusCode, obj) {
  return { statusCode, headers: HEADERS, body: JSON.stringify(obj) };
}

function originOf(event) {
  const proto = event.headers["x-forwarded-proto"] || "https";
  const host = event.headers.host || "localhost";
  return `${proto}://${host}`;
}

function decodeName(bytes) {
  try {
    return String.fromCharCode(...bytes.filter((b) => b !== 0)).trim();
  } catch {
    return "";
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Verify a candidate market directly against chain state; returns
// { pda, name, endTs } when it is unresolved and has > 1h of life
// left, otherwise null.
async function verifyOpen(client, pdaStr, now) {
  try {
    const info = await client.fetchMarket(new PublicKey(pdaStr));
    if (!info || info.resolved) return null;
    const endTs = Number(info.endTs);
    if (!(endTs > now + 3600)) return null;
    return { pda: pdaStr, name: decodeName(info.name || []), endTs };
  } catch {
    return null;
  }
}

// Auto-select the best open market: the judging-window market first,
// then any discovered market by longest remaining life. Every
// candidate is verified on-chain; discovery data alone never serves.
async function pickActiveMarket(client) {
  const now = Math.floor(Date.now() / 1000);
  const judge = await verifyOpen(client, JUDGE_MARKET.toString(), now);
  if (judge) return judge;
  let discovered = [];
  try {
    const res = await fetch(MARKETS_JSON_URL, { signal: AbortSignal.timeout(4000) });
    if (res.ok) {
      const data = await res.json();
      discovered = (data.markets || [])
        .filter((m) => m && m.marketPda && m.expiryTs > now)
        .sort((a, b) => b.expiryTs - a.expiryTs)
        .map((m) => m.marketPda);
    }
  } catch { /* discovery is best-effort; chain verification decides */ }
  for (const pdaStr of discovered.slice(0, 6)) {
    const hit = await verifyOpen(client, pdaStr, now);
    if (hit) return hit;
  }
  return null;
}

function actionMetadata(origin, market, name, endTs) {
  const base = `${origin}/api/actions/trade?market=${market}`;
  const expiryNote = endTs
    ? ` Open until ${new Date(endTs * 1000).toISOString().slice(0, 10)} (UTC).`
    : "";
  return {
    type: "action",
    icon: `${origin}/icon.png`,
    title: name ? `Oracle Market Agent — ${name}` : "Oracle Market Agent — trade this market",
    description:
      "One-click trade on a live pm-AMM prediction market run by the Oracle Market Agent (Solana devnet)." +
      expiryNote +
      " Short on test mUSDC? Just click Buy — if your wallet cannot cover the trade, the endpoint triggers a 1,000 test-mUSDC claim from the official faucet for your wallet in the same click." +
      " Full proof chain and live state: " + DEMO_URL,
    label: "Trade",
    links: {
      actions: [
        { type: "external-link", label: "1. Claim Free Test mUSDC (opens demo)", href: DEMO_URL },
        { type: "transaction", label: "Buy YES · 3 mUSDC", href: `${base}&side=yes&amount=3` },
        { type: "transaction", label: "Buy NO · 3 mUSDC", href: `${base}&side=no&amount=3` },
        {
          type: "transaction",
          label: "Custom Buy — choose side & amount",
          href: `${base}&side={side}&amount={amount}`,
          parameters: [
            { name: "side", label: "Side (yes/no)", required: true, type: "text" },
            { name: "amount", label: "Amount in mUSDC", required: true, type: "number" },
          ],
        },
      ],
    },
  };
}

export async function handler(event) {
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: HEADERS, body: "" };
  const q = event.queryStringParameters || {};
  const origin = originOf(event);
  const conn = new Connection(RPC_URL, "confirmed");
  const client = PmAmmClient.readOnly(conn, PROGRAM_ID, MUSDC_MINT);

  // Resolve the target market: explicit ?market= wins; otherwise the
  // best open market is selected on-chain (never a resolved one).
  let market = q.market || null;
  let marketName = "";
  let marketEndTs = 0;
  if (market) {
    try {
      new PublicKey(market);
    } catch {
      return json(400, { message: "invalid market PDA" });
    }
  } else {
    const picked = await pickActiveMarket(client);
    if (!picked) {
      return json(503, { message: "no open market right now — see the live demo for current markets: " + DEMO_URL });
    }
    market = picked.pda;
    marketName = picked.name;
    marketEndTs = picked.endTs;
  }
  const marketPk = new PublicKey(market);

  if (event.httpMethod === "GET") {
    return json(200, actionMetadata(origin, market, marketName, marketEndTs));
  }

  if (event.httpMethod !== "POST") return json(405, { message: "method not allowed" });

  let account;
  try {
    account = new PublicKey(JSON.parse(event.body || "{}").account);
  } catch {
    return json(400, { message: "body must be { account: \"<wallet pubkey>\" }" });
  }
  const side = (q.side || "yes").toLowerCase();
  if (side !== "yes" && side !== "no") return json(400, { message: "side must be yes or no" });
  const amount = Number(q.amount || 3);
  if (!(amount > 0) || amount > 1000) return json(400, { message: "amount must be in (0, 1000]" });
  const amountMicro = Math.round(amount * 1e6);

  try {
    const marketInfo = await conn.getAccountInfo(marketPk);
    if (!marketInfo) return json(404, { message: "market account not found on devnet" });

    // Zero-friction funding (best-effort, keyless): if the wallet
    // cannot cover the trade, trigger the official faucet claim for
    // it and give the claim a few seconds to land before building
    // the swap. The faucet's own wallet signs; we hold no keys.
    let fundedNote = "";
    try {
      const ata = await getAssociatedTokenAddress(MUSDC_MINT, account);
      let bal = 0;
      try {
        bal = Number((await conn.getTokenAccountBalance(ata)).value.amount);
      } catch { /* no ATA yet — balance is 0; the faucet creates it */ }
      if (bal < amountMicro) {
        const res = await fetch(FAUCET_URL, {
          method: "POST",
          headers: { "content-type": "application/json", "user-agent": "oracle-market-agent-blink/1.1" },
          body: JSON.stringify({ wallet: account.toString() }),
          signal: AbortSignal.timeout(15000),
        });
        if (res.ok) {
          const t0 = Date.now();
          while (Date.now() - t0 < 8000 && bal < amountMicro) {
            await sleep(1500);
            try {
              bal = Number((await conn.getTokenAccountBalance(ata)).value.amount);
            } catch { /* ATA may still be landing */ }
          }
          fundedNote = bal >= amountMicro
            ? " We first claimed 1,000 test mUSDC from the official faucet into your wallet, so this trade can settle — one click, no tab-switching."
            : " A 1,000 test-mUSDC faucet claim was triggered for your wallet and lands within seconds; if this trade cannot settle yet, click Buy once more.";
        } else {
          fundedNote = " Note: your wallet is short of test mUSDC and the official faucet could not fund it just now (it has hourly/daily caps) — claim free test mUSDC on the demo page (" + DEMO_URL + "), then click Buy again.";
        }
      }
    } catch { /* funding is best-effort; the swap build below is authoritative */ }

    // The pm-AMM swap is compute-heavy (measured ~570k CU in simulation);
    // the SDK's own send path raises the limit the same way.
    const ixs = [ComputeBudgetProgram.setComputeUnitLimit({ units: 1_200_000 })];

    // Create the judge's token accounts when missing. The pm-AMM swap
    // reads BOTH side ATAs, so create mUSDC + YES + NO ATAs as needed.
    const mints = [MUSDC_MINT, client.yesMint(marketPk), client.noMint(marketPk)];
    for (const mint of mints) {
      const ata = await getAssociatedTokenAddress(mint, account);
      const info = await conn.getAccountInfo(ata);
      if (!info) ixs.push(createAssociatedTokenAccountInstruction(account, ata, account, mint));
    }

    const swapIx = await buildSwap(client.ctx, {
      signer: account,
      market: marketPk,
      direction: side === "yes" ? "usdcToYes" : "usdcToNo",
      amountIn: amountMicro,
      minOutput: 0,
    });
    ixs.push(swapIx);

    const { blockhash } = await conn.getLatestBlockhash("confirmed");
    const tx = new Transaction({ feePayer: account, recentBlockhash: blockhash });
    tx.add(...ixs);
    const serialized = tx.serialize({ requireAllSignatures: false, verifySignatures: false });
    return json(200, {
      type: "transaction",
      transaction: Buffer.from(serialized).toString("base64"),
      message: `Buy ${side.toUpperCase()} · ${amount} mUSDC on market ${market.slice(0, 8)}… (devnet).${fundedNote}`,
    });
  } catch (err) {
    return json(500, { message: `could not build transaction: ${String(err.message || err).slice(0, 200)}` });
  }
}
