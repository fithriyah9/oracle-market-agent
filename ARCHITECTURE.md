# Architecture

## What this is

An autonomous agent that runs the full economic lifecycle of binary
prediction markets on the pm-AMM program (Solana devnet), plus a
read-only mainnet intelligence layer for the venue judges actually
trade (Velocity perps). Every step is a real transaction with a public
proof link; nothing about the track record is self-reported — the demo
re-reads market state from chain and the resolution history can be
re-derived from Pyth's benchmark service independently of this repo.

## Components

| Piece | File | Role |
| --- | --- | --- |
| Market planner | `src/markets.cjs` | Plans a market from live Pyth spot: strike on the asset's grid, seed probability from a lognormal N(d2) model (60% annualized vol). |
| Lifecycle driver | `scripts/lifecycle.cjs` | One full cycle: sweep expired → create → seed → YES+NO trader swaps → wait → Pyth resolve → claims (LP, trader, agent). |
| Resolver | `src/resolver.cjs` | Resolution authority logic. **Confidence guard**: resolves only on a fresh Pyth read (≤15 s old) clearing the strike by ≥1.0× the Pyth confidence interval; re-samples up to 3×, then resolves with `lowConfidence: true` and the measured `confidenceMarginRatio` recorded. |
| Registry | `src/registry.cjs` + `data/markets.json` | Off-chain index: strikes and proof signatures are NOT stored in the on-chain market account, so the registry maps PDA → name/strike/proofs. |
| Demo sync | `scripts/sync-demo.cjs` | Derives the demo's `markets.json` (incl. the 7-proof list per market) from the registry. |
| Demo | `demo/` | Static Mission Control page. Snapshot (`markets.json`) for strikes/proofs + **live chain reads** for market state, **RPC discovery** of agent markets (`getProgramAccounts`, authority memcmp at byte offset 8), **RPC failover** (2 devnet + 2 mainnet endpoints), and a **mainnet panel** decoding Velocity perp accounts directly in the browser, cross-checked against Jupiter. |
| Independent verifier | `scripts/verify-resolutions.cjs` | Re-derives every recorded outcome from the Pyth benchmark price at the market's exact expiry timestamp. Trusts nothing in the registry except strike + expiry. |
| Security probes | `scripts/verify-security.cjs` | Adversarial checks that must be rejected on-chain: premature resolution, unauthorized resolution, double claims. |

## Trust model

- **Devnet execution, mainnet truth.** The pm-AMM lifecycle runs on
  devnet (the hackathon's program deployment). Prices that decide
  outcomes are Pyth mainnet-grade feeds via Hermes, and the demo's
  perp panel reads mainnet Velocity accounts from raw bytes — no
  third-party analytics API anywhere in the read path.
- **Verifiability over claims.** Any judge can: click any of the 7
  proof links per market; press "Audit a random market" and watch the
  page re-verify signature statuses + the winning side + the
  resolve-price-vs-strike direction live via RPC; run
  `scripts/verify-resolutions.cjs` and reproduce every outcome from
  Pyth benchmarks; or discover the agent's markets straight from the
  program with one `getProgramAccounts` call.
- **Post-freeze liveness.** After the submission lock, the demo keeps
  showing live markets with zero repo commits: historical data comes
  from the frozen snapshot, new state and new markets are discovered
  from RPC in the browser.

## Mainnet migration

The pm-AMM program id (`GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`)
exists on mainnet; the agent code is cluster-agnostic except for
`src/config.cjs` (RPC URL, mUSDC mint, faucet). A production deployment
needs: a real-USDC market mint, a funded authority wallet, a Hermes
key with production quota, and a keeper loop running
`scripts/lifecycle.cjs` — no code changes. The resolution confidence
guard and the benchmark verifier carry over unchanged, and the
Velocity decoder demonstrates the same raw-account reading pattern a
mainnet liquidation/hedge module would use.
