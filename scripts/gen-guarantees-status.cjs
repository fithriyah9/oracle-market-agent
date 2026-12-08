"use strict";
// Generate demo/guarantees-status.json — the demo's "Production
// Guarantees" panel data for the two checks that run server-side:
//
//   1. Solvency auditor  (scripts/audit-solvency.cjs) — reconciles the
//      vault accounting of the most recent resolved markets from their
//      own transaction chains; green only when every audited market
//      reconciles to delta 0.
//   2. Security probes   (scripts/verify-security.cjs) — adversarial
//      transactions that the live devnet program must reject; green
//      only when every probe is rejected on-chain.
//
// This script RUNS both checks fresh and records their real summaries
// with a timestamp. It never writes a green state the runs did not
// earn: a check that errors or falls short is recorded as ok:false
// with the captured output, and this script exits 2.
//
// (The panel's third row — mainnet RPC failover — is live in the
// judge's browser via PmAgent.loadMainnetPanel and needs no file.)
//
// Usage: node scripts/gen-guarantees-status.cjs [--audit-max 10]
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const auditMax = (() => {
  const i = process.argv.indexOf("--audit-max");
  return i !== -1 && process.argv[i + 1] ? String(process.argv[i + 1]) : "10";
})();

function run(script, args) {
  const res = spawnSync("node", [path.join("scripts", script), ...args], {
    cwd: ROOT,
    encoding: "utf8",
    timeout: 15 * 60 * 1000,
    maxBuffer: 16 * 1024 * 1024,
  });
  return {
    exitCode: res.status,
    out: `${res.stdout || ""}\n${res.stderr || ""}`,
    error: res.error ? String(res.error.message || res.error) : null,
  };
}

function auditSolvency() {
  const r = run("audit-solvency.cjs", [auditMax]);
  const m = r.out.match(
    /\[audit\] SUMMARY (\d+)\/(\d+) markets reconcile exactly \(accounting delta 0\), (\d+) RPC errors/
  );
  if (!m) {
    return {
      ok: false,
      script: "scripts/audit-solvency.cjs",
      exitCode: r.exitCode,
      error: r.error || "auditor summary line not found in output",
      tail: r.out.trim().split("\n").slice(-5),
    };
  }
  const reconciled = Number(m[1]);
  const audited = Number(m[2]);
  const rpcErrors = Number(m[3]);
  return {
    ok: r.exitCode === 0 && audited > 0 && reconciled === audited,
    script: "scripts/audit-solvency.cjs",
    exitCode: r.exitCode,
    reconciled,
    audited,
    rpcErrors,
    detail: `${reconciled}/${audited} most recent resolved markets reconcile exactly (accounting delta 0)`,
  };
}

function securityProbes() {
  const r = run("verify-security.cjs", []);
  const m = r.out.match(
    /\[security\] SUMMARY (\d+)\/(\d+) probes rejected on-chain as required/
  );
  const labels = [...r.out.matchAll(/\[security\] PASS \(rejected\) ([^:]+):/g)].map(
    (x) => x[1].trim()
  );
  if (!m) {
    return {
      ok: false,
      script: "scripts/verify-security.cjs",
      exitCode: r.exitCode,
      error: r.error || "security summary line not found in output",
      tail: r.out.trim().split("\n").slice(-5),
    };
  }
  const passed = Number(m[1]);
  const total = Number(m[2]);
  return {
    ok: r.exitCode === 0 && total > 0 && passed === total,
    script: "scripts/verify-security.cjs",
    exitCode: r.exitCode,
    passed,
    total,
    probes: labels,
    detail: `${passed}/${total} adversarial probes rejected on-chain (premature resolution, non-authority resolution, double claims)`,
  };
}

const status = {
  generatedAt: new Date().toISOString(),
  source:
    "Fresh runs of the repo's own checks by scripts/gen-guarantees-status.cjs. ok:true is recorded only when the underlying run itself passed; timestamps are the run time. The demo renders these two rows as 'last verified' — the mainnet failover row is live in the browser instead.",
  solvency: auditSolvency(),
  security: securityProbes(),
};

const out = path.join(ROOT, "demo", "guarantees-status.json");
fs.writeFileSync(out, JSON.stringify(status, null, 2) + "\n");
console.log("guarantees status written:", out);
console.log("  at:      ", status.generatedAt);
console.log(
  "  solvency:",
  status.solvency.ok ? "GREEN" : "NOT GREEN",
  "—",
  status.solvency.detail || status.solvency.error
);
console.log(
  "  security:",
  status.security.ok ? "GREEN" : "NOT GREEN",
  "—",
  status.security.detail || status.security.error
);
if (!status.solvency.ok || !status.security.ok) process.exit(2);
