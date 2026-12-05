"use strict";
// Central configuration for the Pyth Market Agent.
// DEVNET ONLY: the collateral mint below is PREDICT's mock USDC (mUSDC).
// The same pm-AMM program id also runs on mainnet with real USDC — never
// point this config at mainnet.
const path = require("path");
const { PublicKey } = require("@solana/web3.js");

// PREDICT pm-AMM program (identical on devnet and mainnet; clusters isolated).
const PROGRAM_ID = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
// Devnet mock USDC (mUSDC), 6 decimals. Mainnet USDC is a different mint.
const USDC_MINT = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");

module.exports = {
  cluster: "devnet",
  // RPC plug-in point: set RPC_URL to the Helius devnet endpoint
  // (https://devnet.helius-rpc.com/?api-key=<KEY>) for better rate
  // limits than the public RPC. The API key lives in the Helius
  // dashboard (account honda768a@gmail.com, Free plan) — read it from
  // there at run time; never hardcode it here and never print it.
  rpcUrl: process.env.RPC_URL || "https://api.devnet.solana.com",
  programId: PROGRAM_ID,
  usdcMint: USDC_MINT,
  // Official devnet faucet for mUSDC (1,000 per claim, 1/wallet/hour).
  faucetUrl: "https://pm-amm-devnet.vercel.app/api/faucet",
  hermesUrl: process.env.HERMES_URL || "https://hermes.pyth.network",
  // Pyth feed ids, verified against Hermes GET /v2/price_feeds on 2026-12-02.
  pythFeeds: {
    "BTC/USD": "e62df6c8b4a85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43",
    "ETH/USD": "ff61491a931112ddf1bd8147cd1b641375f79f5825126d665480874634fd0ace",
    "SOL/USD": "ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d",
  },
  // Strike grid per asset (USD): new strikes snap to these steps.
  strikeGrid: { "BTC/USD": 500, "ETH/USD": 25, "SOL/USD": 1 },
  agent: {
    assets: ["BTC/USD"],
    horizonsSecs: [24 * 3600],
    seedUsdc: 50, // bootstrap liquidity per market (mUSDC, human units)
    topUpUsdc: 25, // per liquidity top-up (mUSDC, human units)
    topUpTargetUsdc: 150, // keep own markets near this recorded depth
    assumedAnnualVol: 0.6, // placeholder volatility for the seed-price model
    tickSeconds: 300,
  },
  walletPath:
    process.env.AGENT_WALLET || path.join(__dirname, "..", "devnet-wallet.json"),
  registryPath: path.join(__dirname, "..", "data", "markets.json"),
};
