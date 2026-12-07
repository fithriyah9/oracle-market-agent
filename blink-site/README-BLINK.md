# Blink (Solana Action) — deploy & share

A real Solana Action endpoint for the Oracle Market Agent: any Blink
client (Phantom, Solflare, Backpack, or X via dial.to) renders
one-click **Buy YES / Buy NO** buttons for the agent's live markets;
the endpoint builds the unsigned swap transaction server-side with the
official `@pm-amm/sdk` instruction builder, the judge's wallet signs,
and the trade executes on devnet.

**Proven locally (2026-12-08):** GET returns the Action metadata; POST
returns a transaction that passes `simulateTransaction` with
`err: null` against the live SOL 240h standing market (609,363 CU —
the endpoint sets a 1.2M CU budget and creates the judge's
mUSDC/YES/NO ATAs when missing).

## Deploy (Netlify, ~2 minutes)

The Netlify account `honda768a` is already signed up and verified.

1. Deploy this `blink-site/` folder as a new Netlify site (drag-and-drop
   the folder in the Netlify UI, or `netlify deploy --prod --dir .`
   from inside it). Netlify reads `netlify.toml`, installs
   `package.json`, and publishes `actions.json` + the function.
2. The Action URL is then:
   `https://<site>.netlify.app/api/actions/trade?market=<MARKET_PDA>`
   (the featured standing market's PDA is shown on the demo page).
3. Share/inspect links:
   - Blink inspector: https://www.dial.to/?action=solana-action:https://<site>.netlify.app/api/actions/trade%3Fmarket%3D<PDA>
   - actions.json: https://<site>.netlify.app/actions.json

## Notes

- Devnet, matching the hackathon deployment (program
  `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`, mUSDC mint
  `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ`).
- The endpoint never sees a private key; it only assembles public
  instructions. Amount is capped at 1,000 mUSDC per action.
- GET response follows the Solana Actions spec (version header
  2.1.3, devnet chain id); the three actions are two fixed 3-mUSDC
  buttons plus one parameterized button.
