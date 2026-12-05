"use strict";
// Local registry of the markets this agent created. A market's strike
// price is not stored on-chain (only its name encodes it informally), so
// this file is the agent's source of truth for resolution decisions.
const fs = require("fs");
const path = require("path");
const cfg = require("./config.cjs");

function load() {
  try {
    return JSON.parse(fs.readFileSync(cfg.registryPath, "utf8"));
  } catch {
    return { markets: [] };
  }
}

function save(reg) {
  fs.mkdirSync(path.dirname(cfg.registryPath), { recursive: true });
  fs.writeFileSync(cfg.registryPath, JSON.stringify(reg, null, 2));
}

function add(record) {
  const reg = load();
  reg.markets.push(record);
  save(reg);
  return record;
}

function update(marketPda, patch) {
  const reg = load();
  const m = reg.markets.find((x) => x.marketPda === marketPda);
  if (m) Object.assign(m, patch);
  save(reg);
  return m;
}

function list() {
  return load().markets;
}

module.exports = { load, save, add, update, list };
