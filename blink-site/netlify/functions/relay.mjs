// Relay — keyless broadcast + confirmation polling for already-signed
// devnet transactions.
//
// Why this exists: mobile wallet browsers (Solflare/Phantom in-app)
// often cannot reach public devnet RPC hosts directly ("Failed to
// fetch"), which kills the send step even when the wallet signed fine.
// The wallet's own signAndSendTransaction path is always preferred by
// the runner pages; this relay is the fallback for providers that only
// offer signTransaction. It holds NO keys and cannot alter a
// transaction — it only forwards signed bytes to devnet RPCs
// server-side and reports signature status.
//
//   POST /api/relay  { "transaction": "<base64 signed tx>" }
//     -> 200 { "signature": "<sig>" }        (broadcast accepted)
//   GET  /api/relay?sig=<signature>
//     -> 200 { "signature", "status": "finalized"|"confirmed"|"processed"|"not-found", "err": null|... }

const RPCS = [
  "https://api.devnet.solana.com",
  "https://solana-devnet.api.onfinality.io/public",
  "https://devnet.solana.com",
];

const HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept",
  "Content-Type": "application/json",
};

function json(statusCode, obj) {
  return { statusCode, headers: HEADERS, body: JSON.stringify(obj) };
}

async function rpc(method, params) {
  let lastErr;
  for (const url of RPCS) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json", "user-agent": "oracle-market-agent-relay/1.0" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error.message || JSON.stringify(data.error));
      return data.result;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

export const handler = async (event) => {
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: HEADERS, body: "" };

  if (event.httpMethod === "GET") {
    const sig = (event.queryStringParameters || {}).sig;
    if (!sig) return json(400, { message: "missing ?sig=<signature>" });
    try {
      const result = await rpc("getSignatureStatuses", [[sig], { searchTransactionHistory: true }]);
      const v = result && result.value && result.value[0];
      if (!v) return json(200, { signature: sig, status: "not-found", err: null });
      return json(200, {
        signature: sig,
        status: v.confirmationStatus || "processed",
        err: v.err || null,
      });
    } catch (err) {
      return json(502, { message: "status check failed on all devnet RPCs: " + (err && err.message ? err.message : err) });
    }
  }

  if (event.httpMethod !== "POST") return json(405, { message: "method not allowed" });

  let body;
  try {
    body = JSON.parse(event.body || "{}");
  } catch {
    return json(400, { message: "body must be JSON { transaction: \"<base64 signed tx>\" }" });
  }
  const tx = body.transaction;
  if (!tx || typeof tx !== "string") {
    return json(400, { message: "body must be { transaction: \"<base64 signed tx>\" }" });
  }
  try {
    const signature = await rpc("sendTransaction", [tx, { encoding: "base64", skipPreflight: false, maxRetries: 3 }]);
    return json(200, { signature });
  } catch (err) {
    return json(502, { message: "broadcast failed on all devnet RPCs: " + (err && err.message ? err.message : err) });
  }
};
