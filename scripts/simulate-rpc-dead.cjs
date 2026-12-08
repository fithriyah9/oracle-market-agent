"use strict";
// SIMULATION PROOF — the mainnet panel must never go blank.
//
// Forces EVERY mainnet RPC endpoint to a dead address (127.0.0.1:9,
// connection refused) and Jupiter to failure, then runs the exact
// panel decision the demo page runs (PmAgent.loadMainnetPanel from
// demo/trade.node.cjs — the same source the browser bundle is built
// from) with the snapshot loaded from the real demo/mainnet-snapshot.json
// on disk. Asserts the panel resolves to the SNAPSHOT — never to the
// "unavailable" state — and that the badge the page would render is
// "MAINNET: SNAPSHOT — <snapshot timestamp>".
//
// Usage: node scripts/simulate-rpc-dead.cjs
const assert = require("assert");
const fs = require("fs");
const path = require("path");

const T = require(path.join(__dirname, "..", "demo", "trade.node.cjs"));

const DEAD_RPC_URLS = [
  "http://127.0.0.1:9/dead-endpoint-a",
  "http://127.0.0.1:9/dead-endpoint-b",
  "http://127.0.0.1:9/dead-endpoint-c",
  "http://127.0.0.1:9/dead-endpoint-d",
];

(async () => {
  const snapPath = path.join(__dirname, "..", "demo", "mainnet-snapshot.json");
  const snap = JSON.parse(fs.readFileSync(snapPath, "utf8"));
  console.log("simulation: snapshot on disk from", snap.snapshotAt, `(${snap.perps.length} markets)`);
  console.log("simulation: forcing all mainnet RPC endpoints dead:", DEAD_RPC_URLS.join(", "));
  console.log("simulation: forcing Jupiter price API dead too");

  const panel = await T.loadMainnetPanel({
    rpcUrl: DEAD_RPC_URLS[0],
    rpcUrls: DEAD_RPC_URLS,
    fetchJupiter: async () => {
      throw new Error("jupiter forced dead (simulation)");
    },
    loadSnapshot: async () => snap,
  });

  assert.strictEqual(panel.source, "snapshot", "panel must fall back to snapshot when all RPC is dead");
  assert.strictEqual(panel.snapshotAt, snap.snapshotAt, "panel must carry the snapshot's stored timestamp");
  assert.ok(Array.isArray(panel.perps) && panel.perps.length >= 1, "snapshot must contain market rows");
  assert.ok(
    panel.perps.every((p) => !p.error),
    "snapshot rows must be real decoded markets, not error placeholders"
  );
  assert.ok(
    panel.perps.every((p) => typeof p.oraclePrice === "number" && p.oraclePrice > 0),
    "snapshot rows must carry real decoded oracle prices"
  );

  // The exact badge decision demo/index.html makes for this panel state.
  const badge =
    panel.source === "snapshot"
      ? "MAINNET: SNAPSHOT — " + panel.snapshotAt
      : "MAINNET: LIVE — decoded in your browser";
  assert.ok(badge.startsWith("MAINNET: SNAPSHOT — "), "badge must be the labelled snapshot badge");
  assert.ok(!badge.includes("unavailable"), "badge must never be 'unavailable' when a snapshot exists");

  console.log("simulation: live error (expected):", panel.liveError);
  console.log("simulation: rendered badge would be:", badge);
  console.log(
    "simulation: rendered rows:",
    panel.perps.map((p) => `${p.name} oracle $${p.oraclePrice}`).join(" · ")
  );
  console.log("SIMULATION PASS — all mainnet RPC dead → panel renders the labelled snapshot, never blank/unavailable.");
})().catch((err) => {
  console.error("SIMULATION FAIL:", err && err.message ? err.message : err);
  process.exit(1);
});
