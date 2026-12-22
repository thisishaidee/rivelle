// Read only testnet probes. No keys, no transactions, no signing.
// Queries only documented public endpoints:
//   Circle Iris sandbox fee quotes for Stellar routes
//   Stellar testnet Horizon for the Circle USDC asset
//   Stellar testnet Soroban RPC health
// Run: node probes/read-only-check.mjs

import { feesUrl } from "../src/attestation.mjs";
import { STELLAR_TESTNET } from "../src/constants.mjs";

async function probe(name, url, options, summarize = (body) => body) {
  try {
    const response = await fetch(url, options);
    const text = await response.text();
    let body;
    try { body = JSON.parse(text); } catch { body = text.slice(0, 500); }
    const summary = summarize(body);
    console.log(JSON.stringify({ name, url, httpStatus: response.status, body: summary }, null, 2));
    return { name, httpStatus: response.status, body: summary };
  } catch (error) {
    console.log(JSON.stringify({ name, url, error: String(error?.cause ?? error) }, null, 2));
    return { name, error: String(error) };
  }
}

const results = [];
results.push(await probe("iris fees Stellar to Base", feesUrl({ sourceDomain: 27, destDomain: 6 })));
results.push(await probe("iris fees Stellar to Base with forwarding", feesUrl({ sourceDomain: 27, destDomain: 6, forward: true })));
results.push(await probe("iris fees Base to Stellar", feesUrl({ sourceDomain: 6, destDomain: 27 })));
results.push(await probe(
  "horizon testnet Circle USDC asset",
  `https://horizon-testnet.stellar.org/assets?asset_code=USDC&asset_issuer=${STELLAR_TESTNET.usdcIssuer}`,
  undefined,
  (body) => (body?._embedded?.records ?? []).map((record) => ({
    asset_code: record.asset_code,
    asset_issuer: record.asset_issuer,
    asset_type: record.asset_type,
    amount: record.amount,
    num_accounts: record.num_accounts,
    flags: record.flags,
  })),
));
results.push(await probe("soroban testnet RPC health", "https://soroban-testnet.stellar.org", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getHealth" }),
}));
results.push(await probe("soroban testnet latest ledger", "https://soroban-testnet.stellar.org", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "getLatestLedger" }),
}, (body) => ({
  sequence: body?.result?.sequence,
  protocolVersion: body?.result?.protocolVersion,
  id: body?.result?.id,
})));

const failures = results.filter((r) => r.error || (r.httpStatus && r.httpStatus >= 400));
console.log(`\nProbe summary: ${results.length - failures.length}/${results.length} answered without HTTP error.`);
