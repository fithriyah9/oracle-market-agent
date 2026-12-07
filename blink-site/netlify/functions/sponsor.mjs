// Gas sponsor for the Judge Clearing Terminal.
//
// POST /api/sponsor  body { account: "<fresh judge wallet pubkey>" }
//   -> { ok: true, signature, amount: 0.01 } — sends 0.01 devnet SOL
//      from the dedicated SPONSOR wallet so a brand-new in-browser
//      wallet can pay its own transaction fees. The devnet RPC faucet
//      is closed cluster-wide (HTTP 410), so sponsorship is the only
//      way a zero-balance judge wallet can transact.
//
// Safety: the sponsor is a DEDICATED devnet-only wallet holding a
// small float (0.3 SOL); its key lives ONLY in the SPONSOR_SECRET_KEY
// env var (JSON array of 64 bytes) — never in the repo. Requests are
// refused when the target already holds >= 0.005 SOL, and the sponsor
// stops when its own balance drops below 0.05 SOL.
import { Connection, Keypair, PublicKey, SystemProgram, Transaction } from "@solana/web3.js";

const RPC_URL = "https://api.devnet.solana.com";
const DRIP_LAMPORTS = 10_000_000; // 0.01 SOL
const TARGET_CAP = 5_000_000; // refuse if target already has >= 0.005 SOL
const SPONSOR_FLOOR = 50_000_000; // keep >= 0.05 SOL in the sponsor

const HEADERS = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function json(statusCode, obj) {
  return { statusCode, headers: HEADERS, body: JSON.stringify(obj) };
}

export async function handler(event) {
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: HEADERS, body: "" };
  if (event.httpMethod !== "POST") return json(405, { message: "POST only" });
  let target;
  try {
    target = new PublicKey(JSON.parse(event.body || "{}").account);
  } catch {
    return json(400, { message: "body must be { account: \"<pubkey>\" }" });
  }
  const secret = process.env.SPONSOR_SECRET_KEY;
  if (!secret) return json(500, { message: "sponsor not configured" });
  let sponsor;
  try {
    sponsor = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(secret)));
  } catch {
    return json(500, { message: "sponsor key malformed" });
  }
  try {
    const conn = new Connection(RPC_URL, "confirmed");
    const [targetBal, sponsorBal] = await Promise.all([
      conn.getBalance(target),
      conn.getBalance(sponsor.publicKey),
    ]);
    if (targetBal >= TARGET_CAP) return json(200, { ok: true, skipped: "target already funded", balance: targetBal / 1e9 });
    if (sponsorBal < SPONSOR_FLOOR + DRIP_LAMPORTS) return json(503, { message: "sponsor float exhausted" });
    const tx = new Transaction().add(SystemProgram.transfer({
      fromPubkey: sponsor.publicKey, toPubkey: target, lamports: DRIP_LAMPORTS,
    }));
    const signature = await conn.sendTransaction(tx, [sponsor]);
    await conn.confirmTransaction(signature, "confirmed");
    return json(200, { ok: true, signature, amount: DRIP_LAMPORTS / 1e9 });
  } catch (err) {
    return json(500, { message: String(err.message || err).slice(0, 200) });
  }
}
