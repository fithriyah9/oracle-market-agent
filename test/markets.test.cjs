"use strict";
// Unit tests for the pure pricing/model functions. Run: node --test test/
const test = require("node:test");
const assert = require("node:assert/strict");
const markets = require("../src/markets.cjs");

test("normalCdf: known values", () => {
  assert.ok(Math.abs(markets.normalCdf(0) - 0.5) < 1e-9);
  assert.ok(Math.abs(markets.normalCdf(1.96) - 0.975) < 1e-3);
  assert.ok(Math.abs(markets.normalCdf(-1.96) - 0.025) < 1e-3);
});

test("seedPriceBps: at-the-money is ~50%", () => {
  const bps = markets.seedPriceBps({ spot: 100, strike: 100, horizonSecs: 7 * 60 });
  assert.ok(bps > 4500 && bps < 5500, `got ${bps}`);
});

test("seedPriceBps: deep ITM approaches 100%, deep OTM approaches 0%", () => {
  assert.ok(markets.seedPriceBps({ spot: 130, strike: 100, horizonSecs: 3600 }) > 9500);
  assert.ok(markets.seedPriceBps({ spot: 70, strike: 100, horizonSecs: 3600 }) < 500);
});

test("seedPriceBps: monotonic in spot", () => {
  const a = markets.seedPriceBps({ spot: 99, strike: 100, horizonSecs: 3600 });
  const b = markets.seedPriceBps({ spot: 101, strike: 100, horizonSecs: 3600 });
  assert.ok(b > a);
});

test("seedPriceBps: clamped to [100, 9900]", () => {
  assert.ok(markets.seedPriceBps({ spot: 10000, strike: 100, horizonSecs: 864000 }) <= 9900);
  assert.ok(markets.seedPriceBps({ spot: 1, strike: 100, horizonSecs: 864000 }) >= 100);
});

test("seedPriceBps: longer horizon widens toward 50% for OTM", () => {
  const short = markets.seedPriceBps({ spot: 95, strike: 100, horizonSecs: 420 });
  const long = markets.seedPriceBps({ spot: 95, strike: 100, horizonSecs: 864000 });
  assert.ok(long > short, `long ${long} should exceed short ${short}`);
});
