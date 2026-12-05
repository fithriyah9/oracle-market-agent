# Pyth Market Agent

An autonomous AI agent that **creates prediction markets** on PREDICT's
[pm-AMM](https://predict-pm-amm.dev), **provides their liquidity**, and
**resolves them from Pyth price feeds** — on Solana devnet.

Built for the Solana *Perps and Prediction Markets* hackathon
(main track + the PREDICT Spark pm-AMM bounty).

## Why

pm-AMM is a strong pricing engine for binary outcome tokens (uniform
loss-versus-rebalancing, unlike order books or constant-product pools),
but it ships with two gaps:

1. **Nobody creates the markets.** Markets need a creator who picks a
   question, a strike, a fair starting price and seed liquidity.
2. **There is no oracle.** Resolution is manual: the market's creator is
   its authority. PREDICT's own docs name a Pyth/Switchboard oracle
   adapter as the most-wanted missing piece.

This agent closes both gaps in one loop:

```
Pyth spot ──► pick strike ──► create pm-AMM market (seed price from a
                              lognormal model, liquidity in the same tx)
           ──► top up liquidity while the market lives
expiry ────► read Pyth again ──► resolveMarket(yes/no) ──► claim residuals
```

Example market: **"BTC above $44500 in 24h?"** — created and seeded
entirely by the agent, with every step verifiable on Solscan (devnet).

## Live proof — full run executed 5 Dec 2026 (devnet)

**Demo page:** https://fithriyah9.github.io/oracle-market-agent/

Full lifecycle market **"BTC above $44500 in 7m?"** — created, traded,
resolved and claimed in ±7 minutes:

- Create + seed 25 mUSDC:
  https://solscan.io/tx/sawimcWjz1CZBoXKc1277MuPXd3wEjLEH1hKrhXMPQa53hFaJRnFb9tT4iQQqjteFBp5fMADhfsi76C4H67m2uv?cluster=devnet
- Market account:
  https://solscan.io/account/CvQpT2yJyKyRRq7yfb2wpLwJosazJeNB1q4XJk8ukqTz?cluster=devnet
- Trader swap 3 mUSDC → YES:
  https://solscan.io/tx/2fqGaEJfLj4od8Af7UP7wnWB1oZKoybCwqTjcX7EMgPWLNP5XgbsHrYrQSJ5H1AsHuauvxjBtG3MgZEQRcsH9QM2?cluster=devnet
- Trader swap 3 mUSDC → NO:
  https://solscan.io/tx/4nUAgjZ6Mb4PZ6NETCb7rKXAPWB7baJv4qyxMHwJHfGK1bTKEwibCUZKAncjAAT9gzDUtty6TYJEeneukniFJgRq?cluster=devnet
- Resolution (Pyth BTC/USD $44,651.64 vs strike $44,500 → YES):
  https://solscan.io/tx/2GK3K5meZjnEUySjr9fwqi3tq4XrcqUkBvaJApYtUBWaL1t9AHcL9LENopgNRL225bof1snaxNV2vvE76TQj8L2H?cluster=devnet
- Winner claims payout:
  https://solscan.io/tx/3XJQHaSbhmwxNMtMyg843TyGu1XEvDScJTEEDUTsb9uusSx5ETUdJwX7rPhQpQtV4V49CsruXktWCWHe384KCNRp?cluster=devnet

Standing 24h market **"BTC above $44500 in 24h?"** — opening price
52.39% YES, 75 mUSDC liquidity (50 seed + 25 top-up), expires 6 Dec
2026 04:27 UTC; the agent resolves it from Pyth after expiry:

- Market account:
  https://solscan.io/account/CpeewG1zUTYcZ22yVGckCuvXac8RuJmD2ZTkFA4mDD1b?cluster=devnet
- Create + seed:
  https://solscan.io/tx/5Ev3eVC46ewJgrj6jRyUWhQabzS3cNVi2ChsuSCPmcXa7Tnivz1Rg3ofLPA8DFCsgbhn3k5gst5nWNyWS5EfgGXB?cluster=devnet
- Liquidity top-up (+25 mUSDC):
  https://solscan.io/tx/29fEureVT9Ervp3iL52MJzSfkjaJBMDwzcsQwhFpujo9MfN4oNmsDejfwYBuTrjfFAHM8FCPtm7iDqaqD8uhh1Y4?cluster=devnet

Key numbers from the run: 2 markets created by the agent, 100 mUSDC
total liquidity seeded/topped up, 2 swaps (3 mUSDC each side) by an
independent trader wallet, resolution from Pyth ($44,651.64 vs $44,500
strike → YES) with the winner paid out on-chain and LP residuals
claimed back by the agent.

## Devnet only — no real funds

- Program: `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y` (pm-AMM)
- Collateral: mock USDC `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ`
  (faucet-funded test money)
- The agent signs with a throwaway devnet keypair stored locally in
  `devnet-wallet.json` (git-ignored). Never use a real wallet here.

## Quick start

```bash
npm install

# 1. Create the agent's devnet wallet (one time)
node -e "const {Keypair}=require('@solana/web3.js');const fs=require('fs');fs.writeFileSync('devnet-wallet.json',JSON.stringify(Array.from(Keypair.generate().secretKey)),{mode:0o600})"

# 2. Fund it: mUSDC from the official faucet (SOL for fees via faucet.solana.com)
npm run fund

# 3. Verify the scaffold (read-only, signs nothing)
npm run smoke

# 4. Rehearse one tick without signing, then run for real
npm run agent:dry
npm run agent:once     # one live tick on devnet
npm run agent          # loop
```

## Layout

| File | Role |
| --- | --- |
| `src/config.cjs` | Program id, mUSDC mint, Pyth feed ids, agent parameters |
| `src/pyth.cjs` | Pyth Hermes REST reader |
| `src/client.cjs` | `@pm-amm/sdk` client (read-only + signer) |
| `src/markets.cjs` | Strike selection, seed-price model, market creation |
| `src/liquidity.cjs` | LP top-up policy for the agent's own markets |
| `src/resolver.cjs` | Expiry watcher: Pyth vs strike → `resolveMarket` |
| `src/registry.cjs` | Local JSON registry (strikes are not stored on-chain) |
| `src/agent.cjs` | Main loop tying it together |
| `scripts/fund.cjs` | Faucet claim + balance report |
| `scripts/smoke.cjs` | Read-only end-to-end checks |
| `demo/index.html` | Static demo page listing the agent's markets |

## Notes

- **RPC**: set `RPC_URL` to a Helius devnet endpoint
  (`https://devnet.helius-rpc.com/?api-key=<KEY>`) for better rate
  limits than the public RPC. Read the key from the Helius dashboard at
  run time — never commit or print it.
- **Pyth transport**: Hermes price endpoints are gated (HTTP 401) from
  some networks. If `npm run smoke` reports `BLOCKED Pyth transport`,
  provide a Hermes API key via the `HERMES_HEADERS` env var (JSON
  object merged into requests) or run the agent from an open network.
  Feed ids in `src/config.cjs` are verified against Hermes metadata.
- `@anchor-lang/core` is CommonJS — this project is `.cjs` throughout.
- `send.*` SDK helpers take human USDC units, except `swap`, which takes
  raw micro-units. See the SDK README in `sparkfun-labs/pm-amm`.
- Public devnet RPC is rate-limited; the agent polls on a minutes-scale
  tick and batches reads where possible.
