// Verify the recorded testnet proof with no keys.
// Reads docs/proof-run.log, checks every transaction hash on Stellar
// testnet RPC and prints a plain summary. Run: node verify-proof.mjs
import { readFileSync } from "node:fs";

const log = readFileSync(new URL("../docs/proof-run.log", import.meta.url), "utf8");
const entries = [...log.matchAll(/^(\S+) status=SUCCESS tx=([0-9a-f]{64})/gm)]
  .map(m => ({ label: m[1], hash: m[2] }));
const contract = log.match(/contract=(C[A-Z2-7]{55})/)?.[1];
console.log(`contract ${contract}`);
console.log(`recorded successful transactions ${entries.length}`);
let ok = 0;
for (const { label, hash } of entries) {
  const res = await fetch("https://soroban-testnet.stellar.org", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getTransaction", params: { hash } }),
  });
  const body = await res.json();
  const status = body.result?.status ?? "UNKNOWN";
  if (status === "SUCCESS") ok++;
  console.log(`${label} ${status} https://stellar.expert/explorer/testnet/tx/${hash}`);
}
console.log(`verified ${ok} of ${entries.length}`);
if (ok !== entries.length) process.exit(1);
