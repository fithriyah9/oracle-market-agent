## Pyth Market Agent — Autonomous Prediction Market Agent, Self-Hosted Blink Runner & Verified On-Chain Guarantees

An autonomous agent that **creates prediction markets on PREDICT's pm-AMM, supplies liquidity, and resolves outcomes from Pyth price feeds**—delivering the missing oracle & lifecycle layer for permissionless prediction markets on Solana.

### 30-Second Judge Quickstart
1. **Watch 90s Technical Demo (v2):** https://www.youtube.com/watch?v=nZlAHAQnI3w
2. **Execute a 1-Click Mobile/Desktop Trade (Self-Hosted Blink Runner):** https://aesthetic-praline-f56bde.netlify.app/ *(no third-party Blink host; works even when `dial.to` is down)*
3. **Inspect Live Proof Chains, Mainnet Panel & Guarantees:** https://fithriyah9.github.io/oracle-market-agent/
4. **Source Code & Audit Scripts:** https://github.com/fithriyah9/oracle-market-agent

---

### Why This Stands Out (Built for Production, Not Just Bot Loops)

- **Zero-Dependency Self-Hosted Blink Runner:** When third-party Blink host `dial.to` went down (`503 DEPLOYMENT_PAUSED`), we shipped a same-origin Solana Actions client on Netlify (plus a GitHub Pages mirror) using native wallet `signAndSendTransaction` with a server-side relay fallback. Judges and users can trade the live market (`"SOL above $60 in 288h?"`, open until Dec 20, 2026) directly in Solflare/Phantom without hitting third-party outages.
- **7 Real-User Trades Across 4 Independent Mobile Wallets Verified On-Chain:** Four separate human Solflare mobile wallets traded the live judge market through our Self-Hosted Blink Runner at **~0.00012–0.000125 SOL/tx**—demonstrating real micro-betting economics only viable on Solana and sequential AMM price movement (`+5.628643` -> `+5.436928` -> `+5.264247` -> `+5.10801 YES` for 3 mUSDC each), plus three further trades through the Custom Buy path (1 mUSDC each -> +1.67045, +1.655116, and +1.640223 YES):
  1. Wallet `7F5bnR...AvLEXH` — `Eq1DPQm3yTcVmSz6Q7La2gJTbVrPuXiJzpLzG3LwgCRevG5LsjZEU1X3zyneiBxgLe846vq5KDy2ghmnuo663VM`
  2. Wallet `79eYD3...EdUc` — `4Hf7BDQBwyo5JGQNJXwBHQggTqugNvfVRq7Wnfcpnb63iAmVSQVWzgjd9aGF5LUvsEhjeQHkbAC4rZ2m6upRNyeU`
  3. Wallet `43YaUj...mxQXg` — `4iLMcYGRjCcbPwEr5Bt34NBZMP7s9TYjoohAZQcdDYghXV5ok6KA7DoLZwBM21qVV8HHx7Gmy1tskBeyZ5QmxfzG`
  4. Wallet `C6nsXF...Dc6CS` — `3hECfsCNYq2VbkwZD4zWSGSneK9A57P6ymfbCcVDzU8jshCVMnNnDmUJagNcUerof5UTGBHUVEuK3fsLcczoiBBy`
  5. Wallet `C6nsXF...Dc6CS` (second trade, via Custom Buy) — 1 mUSDC → +1.67045 YES — `2zqcx2C1WqvvtrMKgc8VpYSw5MkPbo5iD7GU7szz7hTGqKR5x3F5ChTPFiqjuYYS95kaNezfnayMYbq66RvJfqfD`
  6. Wallet `43YaUj...mxQXg` (second trade, via Custom Buy) — 1 mUSDC → +1.655116 YES — `2PLPBTQkws3maHBJzDao6njTu1DZ9hfS8TqYZQF5f9JzPjgTKvwH3SsTCP5ezD1zGGeeguwn27xAvyuvciniZW3K`
  7. Wallet `79eYD3...EdUc` (second trade, via Custom Buy) — 1 mUSDC → +1.640223 YES — `4JA1j4qzmHhrscpPfevL7aQpHiBkSi3LVkgu1BDTimKbRcUFU4DvZxvH5vLHNsTAGS4XK5BA3CLGE643A21RKaiH`
- **Production Guarantees Verified On-Chain:**
  - **Solvency Auditor (10/10):** 10 of 10 sampled resolved markets reconciled on-chain with `delta = 0`.
  - **Adversarial Security Probes (4/4):** 4 of 4 attack vectors rejected on-chain.
  - **Unit Test Suite (6/6):** All core verification checks passing.
  - **Full Autonomous Proof Record:** 160 total markets, 155 resolved end-to-end, and 1,082 clickable on-chain proof links (creation, trades, resolution).
- **Resilient Mainnet Intelligence Panel (Never Blank, Never Fake):** Decodes live Solana Mainnet perpetual markets directly in the browser with automatic failover across 4 CORS-friendly public RPC endpoints, degrading gracefully to a clearly timestamped snapshot only if all live RPCs fail.

---

### Mainnet Readiness Path
All current trading runs transparently on **Solana Devnet with mock USDC (mUSDC)** so judges can test risk-free with zero real funds. Moving to Mainnet requires only configuration swaps without rewriting the core architecture:
1. Swap Devnet mUSDC mint (`3WQ8...MEWZ`) to native Solana Mainnet USDC and point the Actions endpoint to Mainnet RPCs.
2. Bind market creation/resolution directly to Mainnet Pyth Hermes price feed IDs (already verified live in our Mainnet decoder panel).
3. Transfer agent authority and fee parameters to a Squads multisig with bounded per-market liquidity caps.

## Judge 2-Minute Verification Path

1. **Live Demo** — https://fithriyah9.github.io/oracle-market-agent/
   (Mission Control: live markets, mainnet truth panel, solvency
   auditor, Judge Clearing Terminal — all in the browser.)
2. **Live Blink** — one stable URL that always trades the best OPEN
   market (selected and verified on-chain at click time — currently
   the judging-window market "SOL above $60 in 288h?", live until
   2026-12-20):
   **[▶ Open the Live Blink — self-hosted runner, no third party](https://aesthetic-praline-f56bde.netlify.app/)**
   (a Solana Actions client served by the same Netlify site as the
   endpoint itself: it renders the card straight from our endpoint,
   the endpoint does its devnet RPC work server-side, and your wallet
   signs in place; mirror of the same runner:
   https://fithriyah9.github.io/oracle-market-agent/blink.html).
   Secondary compatibility links (optional, not required):
   [Blink via dial.to (third-party, optional)](https://www.dial.to/?action=solana-action:https%3A%2F%2Faesthetic-praline-f56bde.netlify.app%2Fapi%2Factions%2Ftrade) ·
   raw Action URL for any Blink client:
   `solana-action:https://aesthetic-praline-f56bde.netlify.app/api/actions/trade`
   Featured market, direct:
   [Blink via dial.to (third-party, optional)](https://www.dial.to/?action=solana-action:https%3A%2F%2Faesthetic-praline-f56bde.netlify.app%2Fapi%2Factions%2Ftrade%3Fmarket%3D7nm4j8w67NoZG5s3FCKEATG9PSa2e4un5sdzKTTbiiDq)
   for market `7nm4j8w67NoZG5s3FCKEATG9PSa2e4un5sdzKTTbiiDq`
   ("ETH above $1450 in 240h?").

   **External Real User Txs (8 Dec 2026):** 7 real-user trades
   across 4 independent mobile Blink wallets — four executed
   **Buy YES · 3 mUSDC** each and three more went through
   **Custom Buy** (1 mUSDC each) — in the
   judging-window market "SOL above $60 in 288h?"
   (`CLjZ8HGNccTBQgXZspSotUmf8nvitEUDof6tMHPtCKTP`) through the
   Self-Hosted Blink Runner above — network fee ~0.00012 SOL per
   tx, all finalized on devnet:
   - `7F5bnR…AvLEXH` → +5.628643 YES — [Solscan tx](https://solscan.io/tx/Eq1DPQm3yTcVmSz6Q7La2gJTbVrPuXiJzpLzG3LwgCRevG5LsjZEU1X3zyneiBxgLe846vq5KDy2ghmnuo663VM?cluster=devnet)
   - `79eYD3…FsEdUc` → +5.436928 YES — [Solscan tx](https://solscan.io/tx/4Hf7BDQBwyo5JGQNJXwBHQggTqugNvfVRq7Wnfcpnb63iAmVSQVWzgjd9aGF5LUvsEhjeQHkbAC4rZ2m6upRNyeU?cluster=devnet)
   - `43YaUj…NmxQXg` → +5.10801 YES — [Solscan tx](https://solscan.io/tx/4iLMcYGRjCcbPwEr5Bt34NBZMP7s9TYjoohAZQcdDYghXV5ok6KA7DoLZwBM21qVV8HHx7Gmy1tskBeyZ5QmxfzG?cluster=devnet)
   - `C6nsXF…LDc6CS` → +5.264247 YES — [Solscan tx](https://solscan.io/tx/3hECfsCNYq2VbkwZD4zWSGSneK9A57P6ymfbCcVDzU8jshCVMnNnDmUJagNcUerof5UTGBHUVEuK3fsLcczoiBBy?cluster=devnet)
   - `C6nsXF…LDc6CS` → +1.67045 YES (second trade, Custom Buy · 1 mUSDC) — [Solscan tx](https://solscan.io/tx/2zqcx2C1WqvvtrMKgc8VpYSw5MkPbo5iD7GU7szz7hTGqKR5x3F5ChTPFiqjuYYS95kaNezfnayMYbq66RvJfqfD?cluster=devnet)
   - `43YaUj…NmxQXg` → +1.655116 YES (second trade, Custom Buy · 1 mUSDC) — [Solscan tx](https://solscan.io/tx/2PLPBTQkws3maHBJzDao6njTu1DZ9hfS8TqYZQF5f9JzPjgTKvwH3SsTCP5ezD1zGGeeguwn27xAvyuvciniZW3K?cluster=devnet)
   - `79eYD3…FsEdUc` → +1.640223 YES (second trade, Custom Buy · 1 mUSDC) — [Solscan tx](https://solscan.io/tx/4JA1j4qzmHhrscpPfevL7aQpHiBkSi3LVkgu1BDTimKbRcUFU4DvZxvH5vLHNsTAGS4XK5BA3CLGE643A21RKaiH?cluster=devnet)
3. **Verified On-Chain Explorer Proof** — every market's create /
   swap / resolve / claim chain is clickable in the
   [demo's markets table](https://fithriyah9.github.io/oracle-market-agent/),
   under program
   [`GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y` on Solscan (devnet)](https://solscan.io/account/GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y?cluster=devnet);
   the "Audit a random market" button re-verifies a proof chain live
   via RPC in your browser.
4. **Solvency / Security Audit & Tests** —
   `node scripts/audit-solvency.cjs`, `node scripts/verify-security.cjs`,
   and the unit suite: `node --test test/markets.test.cjs` (6/6).

**Production Guarantees — status** (mirrored live at the top of the
[demo](https://fithriyah9.github.io/oracle-market-agent/#guarantees)):

- **Solvency Auditor — ✓ green.** The 10 most recent resolved markets
  reconcile exactly (accounting delta 0) against their own transaction
  chains; last verified run 2026-12-08 09:37 UTC, recorded in
  `demo/guarantees-status.json`.
- **Security Probes — ✓ green.** 4/4 adversarial probes rejected
  on-chain (premature resolution, non-authority resolution, double
  trader claim, double LP-residual claim); same verified run.
- **Mainnet RPC Failover — live in your browser.** 4 public endpoints
  in rotation with hard timeouts; if all are unreachable the
  [mainnet panel](https://fithriyah9.github.io/oracle-market-agent/#mainnet)
  renders a timestamp-labelled snapshot of the last verified decode —
  never a blank panel.

## Why This Beats Toy Bots (Production Guarantees)

Most hackathon bots demo well once, on the author's machine, and fall
over the first time a public RPC rate-limits them during judging. This
one is built — and continuously proven — to survive contact with the
real network:

- **Real mainnet oracle decode, no venue API.** The demo fetches
  Velocity (Drift v2 successor) SOL/BTC/ETH PerpMarket program
  accounts from public mainnet RPC and decodes them from raw bytes in
  the judge's own browser, then cross-checks the decoded oracle
  against Jupiter's independent price API. At the last stored decode
  (2026-12-08 09:25 UTC, mainnet slot 478940246) the two sources agreed
  to 0.03% (SOL), 0.19% (BTC) and 0.11% (ETH) — all under 0.2%.
- **The demo cannot go blank during judging (through 15 Dec).** The
  mainnet panel reads across a 4-endpoint public RPC failover set,
  each call under a hard 10-second timeout; if every endpoint is
  unreachable it renders a stored snapshot of the last verified
  decode, labelled `SNAPSHOT — <timestamp>`. Proof, not prose:
  `node scripts/simulate-rpc-dead.cjs` forces every endpoint to a dead
  address and the panel still renders the labelled snapshot.
- **Solvency auditor — green.** An independent script walks each
  resolved market's full transaction chain and reconciles the market
  vault's token balance from the transactions themselves. Latest
  verified run (2026-12-08 09:37 UTC): the 10 most recent resolved
  markets reconcile exactly, accounting delta 0, zero RPC errors
  (`node scripts/audit-solvency.cjs`).
- **Security probes — green.** Adversarial transactions the program
  must reject — premature resolution, resolution by a non-authority
  signer, double trader claim, double LP-residual claim — are fired at
  the live devnet program and rejected on-chain: 4/4, same verified
  run (`node scripts/verify-security.cjs`).
- **Distribution is one click, not another app.** A complete Solana
  Action / Blink endpoint is deployed and live: `actions.json` and
  `GET /api/actions/trade` answer HTTP 200, and the trade endpoint
  sends open CORS headers (`Access-Control-Allow-Origin: *`), so
  any Blink client (Phantom, Solflare, or our self-hosted runner at
  https://aesthetic-praline-f56bde.netlify.app/ — mirror:
  https://fithriyah9.github.io/oracle-market-agent/blink.html) renders Buy YES /
  Buy NO buttons for a live market anywhere Blinks are supported.

### Reproducible On-Chain & Failover Audits (< 15 Seconds)

Judges can verify all production guarantees locally or inspect the raw execution logs below (captured live from this repo on 8 Dec 2026):

<details>
<summary><strong>Click to expand raw audit outputs (Unit Tests 6/6, RPC Failover Simulation, Solvency 10/10, Security Probes 4/4)</strong></summary>

#### 1. Unit Test Suite (`node --test test/markets.test.cjs`)
```text
✔ normalCdf: known values (1.225839ms)
✔ seedPriceBps: at-the-money is ~50% (0.27993ms)
✔ seedPriceBps: deep ITM approaches 100%, deep OTM approaches 0% (0.176635ms)
✔ seedPriceBps: monotonic in spot (0.136245ms)
✔ seedPriceBps: clamped to [100, 9900] (0.202604ms)
✔ seedPriceBps: longer horizon widens toward 50% for OTM (0.13934ms)
ℹ tests 6
ℹ suites 0
ℹ pass 6
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 683.713553
```

#### 2. RPC Failover Simulation (`node scripts/simulate-rpc-dead.cjs`)
```text
bigint: Failed to load bindings, pure JS will be used (try npm run rebuild?)
simulation: snapshot on disk from 2026-12-08T09:25:06.570Z (3 markets)
simulation: forcing all mainnet RPC endpoints dead: http://127.0.0.1:9/dead-endpoint-a, http://127.0.0.1:9/dead-endpoint-b, http://127.0.0.1:9/dead-endpoint-c, http://127.0.0.1:9/dead-endpoint-d
simulation: forcing Jupiter price API dead too
(node:4269) [DEP0040] DeprecationWarning: The `punycode` module is deprecated. Please use a userland alternative instead.
(Use `node --trace-deprecation ...` to show where the warning was created)
simulation: live error (expected): fetch failed
simulation: rendered badge would be: MAINNET: SNAPSHOT — 2026-12-08T09:25:06.570Z
simulation: rendered rows: SOL-PERP oracle $60.199556 · BTC-PERP oracle $47938.200271 · ETH-PERP oracle $1452.219884
SIMULATION PASS — all mainnet RPC dead → panel renders the labelled snapshot, never blank/unavailable.
```

#### 3. Solvency Auditor (`node scripts/audit-solvency.cjs 10`)
```text
bigint: Failed to load bindings, pure JS will be used (try npm run rebuild?)
[audit] OK  "BTC above $48000 in 7m?" txs=7 implied=0.0000 live=0.0000 delta=0.0000
Server responded with 429 Too Many Requests.  Retrying after 500ms delay...
[audit] OK  "SOL above $60 in 7m?" txs=5 implied=0.0000 live=0.0000 delta=0.0000
[audit] OK  "BTC above $47500 in 7m?" txs=7 implied=0.0000 live=0.0000 delta=0.0000
Server responded with 429 Too Many Requests.  Retrying after 500ms delay...
[audit] OK  "BTC above $47500 in 7m?" txs=7 implied=0.0000 live=0.0000 delta=0.0000
Server responded with 429 Too Many Requests.  Retrying after 500ms delay...
[audit] OK  "BTC above $47500 in 7m?" txs=7 implied=0.0000 live=0.0000 delta=0.0000
[audit] OK  "BTC above $47500 in 7m?" txs=7 implied=0.0000 live=0.0000 delta=0.0000
Server responded with 429 Too Many Requests.  Retrying after 500ms delay...
[audit] OK  "BTC above $47500 in 7m?" txs=7 implied=0.0000 live=0.0000 delta=0.0000
Server responded with 429 Too Many Requests.  Retrying after 500ms delay...
[audit] OK  "SOL above $60 in 7m?" txs=6 implied=0.0000 live=0.0000 delta=0.0000
[audit] OK  "ETH above $1450 in 7m?" txs=6 implied=0.0000 live=0.0000 delta=0.0000
Server responded with 429 Too Many Requests.  Retrying after 500ms delay...
[audit] OK  "BTC above $48000 in 7m?" txs=7 implied=0.0000 live=0.0000 delta=0.0000
[audit] SUMMARY 10/10 markets reconcile exactly (accounting delta 0), 0 RPC errors
```

#### 4. Security Probes (`node scripts/verify-security.cjs`)
```text
bigint: Failed to load bindings, pure JS will be used (try npm run rebuild?)
[security] target live market "BTC above $47500 in 216h?" (expires 2026-12-16T22:22:18.000Z), honest outcome now: yes
[security] PASS (rejected) premature resolution by authority: Simulation failed. 
[security] PASS (rejected) resolution by non-authority signer: Simulation failed. 
[security] target claimed market "BTC above $48000 in 7m?"
[security] PASS (rejected) double trader claim: Simulation failed. 
[security] PASS (rejected) double LP-residual claim: Simulation failed. 
[security] SUMMARY 4/4 probes rejected on-chain as required
```

</details>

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

## Mission Control demo — what's new (8 Dec 2026)

The demo at https://fithriyah9.github.io/oracle-market-agent/ is now an
interactive Mission Control, not a static proof table:

- **Live standing markets.** Long-horizon markets (216h–240h, BTC/SOL/
  ETH) stay open and tradable through the whole judging window; the
  hero strip shows the featured market's live pool price next to a
  model fair value (same lognormal model the agent seeds with).
- **7-transaction proof stepper + one-click audit.** Every market
  carries its full proof chain (create+seed, YES swap, NO swap, Pyth
  resolution, LP claim, trader claim, agent claim). The **"Audit a
  random market"** button re-verifies a market's proofs live via RPC
  in your browser: signature statuses, the on-chain winning side, and
  the resolve-price-vs-strike direction.
- **Mainnet truth panel.** The demo decodes **Velocity** SOL/BTC/ETH
  perp market accounts directly from mainnet RPC — oracle price ±
  confidence, TWAPs, open interest, margins — from raw account bytes
  in the browser, cross-checked against Jupiter with the delta shown.
  No third-party analytics API anywhere in the read path.
- **Chain discovery + RPC failover.** The page discovers the agent's
  markets straight from the program (`getProgramAccounts`, authority
  memcmp) and fails over across RPC endpoints, so it keeps updating
  live with zero repo commits. Calibration (Brier score of the seed
  model vs realized outcomes) is computed in-browser from the same
  data.
- **Independent verification.** `scripts/verify-resolutions.cjs`
  re-derives every recorded outcome from the Pyth benchmark price at
  each market's exact expiry; `scripts/verify-security.cjs` runs the
  adversarial probes (premature resolution, unauthorized resolution,
  double claims) that the program must reject; the resolver itself
  enforces a Pyth confidence guard (fresh ≤15 s read, price clearing
  the strike by ≥1.0× the confidence interval, margin ratio recorded
  per resolution). Unit tests + CI in `test/` and `.github/workflows/`.
- Architecture and the mainnet migration path: `ARCHITECTURE.md`.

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

## Update — 6 Dec 2026: third market + live, interactive demo

The agent kept running after the first submission. On 6 Dec it
resolved the standing 24h market from Pyth (**$44,174.97 vs $44,500 →
NO**), claimed its LP residuals and its NO-side winnings, created the
next 24h market, and topped its liquidity up again at 12:11 UTC.

Fresh numbers, all measured on-chain 6 Dec 2026:

- **3 markets** created by the agent (2 resolved — one YES, one NO —
  1 live), **200 mUSDC** total liquidity seeded + topped up.
- Standing market **"BTC above $44000 in 24h?"** — strike $44,000,
  opening 54.62% YES, 100 mUSDC liquidity, expires 7 Dec 2026 04:37 UTC:
  - Market account:
    https://solscan.io/account/24jWsf2XU53cW3mCHHyBrMqKqshNEvCQPoFmH3sAfskq?cluster=devnet
  - Create + seed 50 mUSDC:
    https://solscan.io/tx/459qDGVG3sDD9wjZHSUQ6W5tVJMLu5r8YPYJf5mkoQ8GQvUnSU1Yv4R2FmLrsPCUV7chuw2idGU8Tdzm97uEDSya?cluster=devnet
  - Top-ups +25 + +25 mUSDC:
    https://solscan.io/tx/5E61emdJo3H5KGrVAGGtL2g1UKWzXjwMneePwaGdS9msUX1htyFo8q7X94bB5qbw6nn6NY2S7TbxGM918ePG83UU?cluster=devnet
    ·
    https://solscan.io/tx/4eBCVkUp3b8nD3AgvDKxbajeZV7ZdDEJj8gsN9wjqTCaLrcTxehmfFfR7C9euq9rsSiR9gMBoQJ5i8bHjx7jtUU6?cluster=devnet
- Resolution of the first 24h market (→ NO) + claims:
  https://solscan.io/tx/54QNk8kFuqujoHK24GPHR4XYEtZRtfX6mEY5gA1o8fwu2oY4A17NddJvrCRVeicUkTJAMzD2rW6ykcLRgjNQDCcX?cluster=devnet
  ·
  https://solscan.io/tx/66FC1HjK6JTEaigq5bKvrtsW3ZEay4nCtEbrbnHPVJFFchGYyFBYz8uV7eUgJJjmwWMjeL7MtBZvDoRKPSk9oo8c?cluster=devnet
- Agent wallet after the 6 Dec 12:11 UTC tick: 2.365047475 SOL /
  1,875.06 mUSDC (devnet).

**The demo page is now live and interactive** —
https://fithriyah9.github.io/oracle-market-agent/

- **Live feed**: the page reads market accounts directly from Solana
  devnet RPC (retry with backoff, re-check every 30 s) and shows live
  status, implied YES price from pool reserves, and live LP depth. If
  the live read ever fails, an amber **STALE** badge says so and the
  page falls back to the last verified snapshot, labelled with its
  timestamp — the feed never freezes silently.
- **Clickable proof**: every market lists labelled Solscan links for
  its create, top-up, swap, resolve and claim transactions (14 tx
  links; all verified finalized, err=null, on 6 Dec 2026).
- **Try it yourself**: (A) one click creates a throwaway in-browser
  wallet and claims 1,000 test mUSDC from PREDICT's official faucet to
  it — a real on-chain transfer; (B) connect Phantom/Solflare on
  devnet and buy YES/NO on the live market — a real swap against the
  agent's pool, signed by you. The trade module
  (`demo-src/trade.js`, bundled by `scripts/build-demo-bundle.sh`) was
  verified end-to-end from Node before shipping: swap of 3 mUSDC → YES
  on the standing market, tx
  https://solscan.io/tx/4ZdcFoo2nfsuUyTE9PAs3JCCFSMz7sfdudAYAGCJdHutCHzcwTnQ5WrJaTsZ66AkjYaypXiXBVDxTEqzUt1ANQjr?cluster=devnet
  (`node scripts/test-trade-bundle.cjs` re-runs the whole proof).

### Evening update — 6 Dec 2026: fresh tick, traction table, technical video

Another tick ran at 12:20 UTC while our technical video was being
recorded: top-up +25 mUSDC to the standing market —
https://solscan.io/tx/3ZUie3AZuw2aybBbnmhD24SGEuEKfD4tqTbTxVDtzKAo1GUKgJqp7yiK45yvf1ojQCDR61PTwV2kkzfJmmWanA7t?cluster=devnet
(finalized, err=null). Running totals now: **3 markets · 225 mUSDC
liquidity · 2 Pyth resolutions (one YES, one NO) · 3 swaps · 3 claims
· 15/15 proof transactions verified finalized via devnet RPC (6 Dec
2026)**. The standing market reads live at 125 mUSDC recorded depth
(134.59 LP shares), YES 58.9%, ending 7 Dec 04:37 UTC. The full
Claim | Evidence | Status table is in the project description on
hackathons.solana.com and in the demo page's proof lists.

**Trust model, stated plainly:** resolutions are keeper-resolved —
the agent's key signs the resolve instruction; we do not claim to be
trustless. The exact Pyth comparison price is published next to every
resolution transaction so each outcome can be re-checked against the
feed in one click.

**Judge click-path (exactly three steps):**
1. Open https://fithriyah9.github.io/oracle-market-agent/ — the
   standing market is read live from the chain (status, YES price, LP
   depth; STALE badge if a read ever fails).
2. Click "Claim 1,000 mUSDC" — a throwaway in-browser wallet is
   funded from the official PREDICT faucet (real on-chain transfer).
3. Connect Phantom/Solflare (devnet) and buy YES/NO (3 mUSDC) on the
   live market — a real swap against the agent's pool; the page links
   your Solscan tx.

**Technical video (1:16, 1080p):** a walkthrough built from the real
6 Dec runs — the full-cycle tick (resolve → create → top-up), the
demo module's live chain read, the fresh 12:20 UTC tick and its
transaction, and the 15-link proof chain. It is attached to the
hackathon submission.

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
| `scripts/sync-demo.cjs` | Registry → `demo/markets.json` + labelled proof links |
| `scripts/test-trade-bundle.cjs` | End-to-end proof of the demo trade module (live decode + faucet + real swap) |
| `scripts/build-demo-bundle.sh` | Rebuilds `demo/trade.bundle.js` from `demo-src/trade.js` (esbuild) |
| `demo/index.html` | Live demo page: on-chain feed, proof links, visitor actions |
| `demo-src/trade.js` | Shared trade/feed module bundled for the demo page |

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
