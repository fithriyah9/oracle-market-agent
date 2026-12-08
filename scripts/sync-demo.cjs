"use strict";
// Sync the demo page's data file from the agent registry and attach the
// labelled on-chain proof links for every market. Run after every agent
// rerun, before republishing the demo:
//
//   node scripts/sync-demo.cjs
//
// Proof signatures below are copied from the verified run logs
// (hidden_files/build-run-log-2026-12-05.md and the rerun records) —
// every one was confirmed finalized with err=null on devnet.
const fs = require("fs");
const path = require("path");

const PROOF = {
  // "BTC above $44500 in 24h?" — created 5 Dec, resolved NO 6 Dec.
  CpeewG1zUTYcZ22yVGckCuvXac8RuJmD2ZTkFA4mDD1b: [
    { label: "Create + seed 50 mUSDC", signature: "5Ev3eVC46ewJgrj6jRyUWhQabzS3cNVi2ChsuSCPmcXa7Tnivz1Rg3ofLPA8DFCsgbhn3k5gst5nWNyWS5EfgGXB" },
    { label: "Liquidity top-up +25 mUSDC", signature: "29fEureVT9Ervp3iL52MJzSfkjaJBMDwzcsQwhFpujo9MfN4oNmsDejfwYBuTrjfFAHM8FCPtm7iDqaqD8uhh1Y4" },
    { label: "Resolve → NO (Pyth $44,174.97)", signature: "54QNk8kFuqujoHK24GPHR4XYEtZRtfX6mEY5gA1o8fwu2oY4A17NddJvrCRVeicUkTJAMzD2rW6ykcLRgjNQDCcX" },
    { label: "Agent claims LP residuals", signature: "2mrkPq5LydaCaVKtyUxfFradccAqWv9uDCe2p6eo9tpwnjc5smVbHjkiiBeVuRspmdNvybA5jzf7oFbNuArmZE7y" },
    { label: "Agent claims winnings (NO side)", signature: "66FC1HjK6JTEaigq5bKvrtsW3ZEay4nCtEbrbnHPVJFFchGYyFBYz8uV7eUgJJjmwWMjeL7MtBZvDoRKPSk9oo8c" },
  ],
  // "BTC above $44500 in 7m?" — full lifecycle proof, 5 Dec.
  CvQpT2yJyKyRRq7yfb2wpLwJosazJeNB1q4XJk8ukqTz: [
    { label: "Create + seed 25 mUSDC", signature: "sawimcWjz1CZBoXKc1277MuPXd3wEjLEH1hKrhXMPQa53hFaJRnFb9tT4iQQqjteFBp5fMADhfsi76C4H67m2uv" },
    { label: "Trader swap 3 mUSDC → YES", signature: "2fqGaEJfLj4od8Af7UP7wnWB1oZKoybCwqTjcX7EMgPWLNP5XgbsHrYrQSJ5H1AsHuauvxjBtG3MgZEQRcsH9QM2" },
    { label: "Trader swap 3 mUSDC → NO", signature: "4nUAgjZ6Mb4PZ6NETCb7rKXAPWB7baJv4qyxMHwJHfGK1bTKEwibCUZKAncjAAT9gzDUtty6TYJEeneukniFJgRq" },
    { label: "Resolve → YES (Pyth $44,651.64)", signature: "2GK3K5meZjnEUySjr9fwqi3tq4XrcqUkBvaJApYtUBWaL1t9AHcL9LENopgNRL225bof1snaxNV2vvE76TQj8L2H" },
    { label: "Winner claims payout", signature: "3XJQHaSbhmwxNMtMyg843TyGu1XEvDScJTEEDUTsb9uusSx5ETUdJwX7rPhQpQtV4V49CsruXktWCWHe384KCNRp" },
  ],
  // "BTC above $44000 in 24h?" — created 6 Dec, standing market.
  "24jWsf2XU53cW3mCHHyBrMqKqshNEvCQPoFmH3sAfskq": [
    { label: "Create + seed 50 mUSDC", signature: "459qDGVG3sDD9wjZHSUQ6W5tVJMLu5r8YPYJf5mkoQ8GQvUnSU1Yv4R2FmLrsPCUV7chuw2idGU8Tdzm97uEDSya" },
    { label: "Liquidity top-up +25 mUSDC", signature: "5E61emdJo3H5KGrVAGGtL2g1UKWzXjwMneePwaGdS9msUX1htyFo8q7X94bB5qbw6nn6NY2S7TbxGM918ePG83UU" },
    { label: "Liquidity top-up +25 mUSDC (6 Dec 12:11 UTC)", signature: "4eBCVkUp3b8nD3AgvDKxbajeZV7ZdDEJj8gsN9wjqTCaLrcTxehmfFfR7C9euq9rsSiR9gMBoQJ5i8bHjx7jtUU6" },
    { label: "Liquidity top-up +25 mUSDC (6 Dec 12:21 UTC)", signature: "3ZUie3AZuw2aybBbnmhD24SGEuEKfD4tqTbTxVDtzKAo1GUKgJqp7yiK45yvf1ojQCDR61PTwV2kkzfJmmWanA7t" },
    { label: "Swap 3 mUSDC → YES (via this page's trade module, Node-verified)", signature: "4ZdcFoo2nfsuUyTE9PAs3JCCFSMz7sfdudAYAGCJdHutCHzcwTnQ5WrJaTsZ66AkjYaypXiXBVDxTEqzUt1ANQjr" },
  ],
  // "BTC above $47500 in 24h?" — created 7 Dec 11:44 WIB by the rerun cron.
  // Resolved NO 8 Dec 11:51 WIB (Pyth $47,153.51); LP + winnings claims
  // added 8 Dec 12:00 WIB after the lifecycle's resolve sweep (see
  // hidden_files/marathon-run-log-2026-12-08-1130.md).
  H9FtjpVU3fowRGACfVR958dHyEQUZwgNvBNq1v33w3Ni: [
    { label: "Create + seed 50 mUSDC", signature: "3bsD6CFnDwgFDEiuPKmgHGZxMFGXtwWBngAwTgwrNetiUdUKkLxwNaV5b1N1x7DxGaMhNR7YFQZLbi88AUuJuG5U" },
    { label: "Liquidity top-up +25 mUSDC", signature: "4319LevmECtKYoEgZJw2isrXDue4KY4XLkEA6uo2Vn2pe3zdL88BWf2xUbsgR6bJ7WDpnkqvNGBhNzN5WX1HWRvX" },
    { label: "Trader swap 3 mUSDC → YES", signature: "3J94YtTzKiM3GDnei6civ8ag8NxsLq3Qu61UthSDBDAFgaDZ7FJT2QNsz8T1SAovcP9TSkZLkf2kcN3Exvot1t63" },
    { label: "Trader swap 3 mUSDC → NO", signature: "2USiQjDXeLEbxFVH9vXXuvkr9MqGqTBzazKbVkqGnF6qteATTJtQ9mpULSLKDaLHKEbFHaHRECdGrknygNNSqPJf" },
    { label: "Resolve → NO (Pyth $47,153.51)", signature: "2wLJ6dLgrckc3KEmoJxHfQyfUow995pvkcTYcFHkXc5Vo51GjZjCAX5xdm99VWAMMzrKMB1WaNAfHuCbyMSKBv6U" },
    { label: "Agent claims LP residuals", signature: "5ghEN3SoXd3d66CEzjydr1Lz7aQgtjahfaCTWFHehoUYWvQ5RCeo3MtNAkBbGCAzs5EC1pJA5bWkzGtC6oESFcn6" },
    { label: "Winner claims payout", signature: "4rsCv89jtnHEWEawmD7rxSEgrxP6Pt9hmCLtdjQUS7ySfcPSbniLW8xwACG4Y8X5rqLQCQc7yCoGy64bsRaoNxxE" },
    { label: "Agent claims winnings", signature: "3u53XqEp1XKzanAVeh1mQvDpiS8LfzhrsA3FHebtNjxDXwKGamQ5JnHvcWZpR1A3dXUtHX8E3qdoyEehR9yijEEb" },
  ],
};

// Proof links for markets created after the hand-verified batches above
// are derived from the signatures the lifecycle/resolver record in the
// registry itself — every marathon market carries its full chain without
// hand-editing this file. Labels mirror the hand-written ones exactly.
function fmtUsd(x) {
  return Number(x).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function deriveProof(m) {
  const out = [];
  if (m.createSignature) {
    out.push({
      label: `Create + seed ${m.seedUsdc ?? m.liquidityUsdc} mUSDC`,
      signature: m.createSignature,
    });
  }
  if (m.swapYesSignature) {
    out.push({
      label: `Trader swap ${m.tradeUsdc ?? 3} mUSDC → YES`,
      signature: m.swapYesSignature,
    });
  }
  if (m.swapNoSignature) {
    out.push({
      label: `Trader swap ${m.tradeUsdc ?? 3} mUSDC → NO`,
      signature: m.swapNoSignature,
    });
  }
  if (m.resolveSignature) {
    out.push({
      label: `Resolve → ${(m.outcome || "").toUpperCase()} (Pyth $${fmtUsd(m.resolvePrice)})`,
      signature: m.resolveSignature,
    });
  }
  if (m.claimLpSignature) {
    out.push({ label: "Agent claims LP residuals", signature: m.claimLpSignature });
  }
  if (m.claimWinningsSignature) {
    out.push({ label: "Winner claims payout", signature: m.claimWinningsSignature });
  }
  if (m.agentClaimSignature) {
    out.push({ label: "Agent claims winnings", signature: m.agentClaimSignature });
  }
  return out;
}

function main() {
  const regPath = path.join(__dirname, "..", "data", "markets.json");
  const outPath = path.join(__dirname, "..", "demo", "markets.json");
  const reg = JSON.parse(fs.readFileSync(regPath, "utf8"));
  const markets = (reg.markets || []).map((m) => ({
    ...m,
    proof: PROOF[m.marketPda] || deriveProof(m),
  }));
  const out = { updatedAt: new Date().toISOString(), markets };
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2) + "\n");
  console.log(
    `[sync-demo] wrote ${outPath}: ${markets.length} markets, ` +
      `${markets.reduce((n, m) => n + m.proof.length, 0)} proof links, updatedAt ${out.updatedAt}`
  );
}

main();
