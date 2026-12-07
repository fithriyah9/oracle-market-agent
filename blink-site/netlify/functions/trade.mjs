// Solana Action (Blink) for Oracle Market Agent.
//
// GET  /api/actions/trade?market=<pda>
//   -> Action metadata with one-click YES / NO trade buttons.
// POST /api/actions/trade?market=<pda>&side=yes|no&amount=<mUSDC>
//   body { account: "<judge wallet>" }
//   -> { transaction: "<base64 unsigned tx>", message }
//
// The transaction is built with the official @pm-amm/sdk instruction
// builder (no signing server-side): the Blink client (Phantom,
// Solflare, dial.to) shows it, the judge signs, the wallet submits.
// Devnet, matching the hackathon deployment.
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

export async function handler(event) {
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: HEADERS, body: "" };
  const q = event.queryStringParameters || {};
  const market = q.market;
  if (!market) return json(400, { message: "missing ?market=<market PDA>" });
  let marketPk;
  try {
    marketPk = new PublicKey(market);
  } catch {
    return json(400, { message: "invalid market PDA" });
  }
  const origin = originOf(event);

  if (event.httpMethod === "GET") {
    const base = `${origin}/api/actions/trade?market=${market}`;
    return json(200, {
      type: "action",
      icon: `${origin}/icon.png`,
      title: "Oracle Market Agent — trade this market",
      description:
        "One-click trade on a live pm-AMM prediction market run by the Oracle Market Agent (Solana devnet). " +
        "Full proof chain and live state: " + DEMO_URL,
      label: "Trade",
      links: {
        actions: [
          { type: "transaction", label: "Buy YES · 3 mUSDC", href: `${base}&side=yes&amount=3` },
          { type: "transaction", label: "Buy NO · 3 mUSDC", href: `${base}&side=no&amount=3` },
          {
            type: "transaction",
            label: "Buy {side} · {amount} mUSDC",
            href: `${base}&side={side}&amount={amount}`,
            parameters: [
              { name: "side", label: "Side (yes/no)", required: true, type: "text" },
              { name: "amount", label: "Amount in mUSDC", required: true, type: "number" },
            ],
          },
        ],
      },
    });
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
    const conn = new Connection(RPC_URL, "confirmed");
    const marketInfo = await conn.getAccountInfo(marketPk);
    if (!marketInfo) return json(404, { message: "market account not found on devnet" });

    const client = PmAmmClient.readOnly(conn, PROGRAM_ID, MUSDC_MINT);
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
      message: `Buy ${side.toUpperCase()} · ${amount} mUSDC on market ${market.slice(0, 8)}… (devnet)`,
    });
  } catch (err) {
    return json(500, { message: `could not build transaction: ${String(err.message || err).slice(0, 200)}` });
  }
}
