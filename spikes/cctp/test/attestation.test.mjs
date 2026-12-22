import { test } from "node:test";
import assert from "node:assert/strict";
import {
  fetchAttestation, pollAttestation, fetchFeeQuote, maxFeeStellarUnits,
  messagesUrl, RateLimitError,
} from "../src/attestation.mjs";

function mockResponse(status, body) {
  return { status, ok: status >= 200 && status < 300, json: async () => body };
}

test("messages URL strips 0x and targets the source domain", () => {
  assert.equal(
    messagesUrl({ sourceDomain: 27, transactionHash: "0xabc123" }),
    "https://iris-api-sandbox.circle.com/v2/messages/27?transactionHash=abc123",
  );
});

test("404 means pending, not failure", async () => {
  const result = await fetchAttestation({
    sourceDomain: 27, transactionHash: "abc",
    fetchImpl: async () => mockResponse(404, {}),
  });
  assert.equal(result.status, "pending");
});

test("pending attestation field means pending", async () => {
  const result = await fetchAttestation({
    sourceDomain: 27, transactionHash: "abc",
    fetchImpl: async () => mockResponse(200, {
      messages: [{ status: "pending_confirmations", attestation: "PENDING", message: "0xmsg" }],
    }),
  });
  assert.equal(result.status, "pending");
});

test("complete message returns message, attestation, and forward fields", async () => {
  const result = await fetchAttestation({
    sourceDomain: 27, transactionHash: "abc",
    fetchImpl: async () => mockResponse(200, {
      messages: [{
        status: "complete", message: "0xmsg", attestation: "0xatt",
        forwardState: "COMPLETE", forwardTxHash: "0xfwd",
      }],
    }),
  });
  assert.deepEqual(result, {
    status: "ready", message: "0xmsg", attestation: "0xatt",
    forwardState: "COMPLETE", forwardTxHash: "0xfwd",
  });
});

test("429 is a hard stop", async () => {
  await assert.rejects(
    fetchAttestation({ sourceDomain: 27, transactionHash: "abc", fetchImpl: async () => mockResponse(429, {}) }),
    RateLimitError,
  );
});

test("poller waits between attempts and stops when ready", async () => {
  let calls = 0;
  const sleeps = [];
  const result = await pollAttestation({
    sourceDomain: 27, transactionHash: "abc", intervalMs: 5000, maxAttempts: 5,
    sleep: async (ms) => sleeps.push(ms),
    fetchImpl: async () => {
      calls += 1;
      if (calls < 3) return mockResponse(404, {});
      return mockResponse(200, { messages: [{ status: "complete", message: "0xm", attestation: "0xa" }] });
    },
  });
  assert.equal(result.status, "ready");
  assert.equal(result.attempts, 3);
  assert.deepEqual(sleeps, [5000, 5000]);
});

test("poller timeout reports pending, never failure", async () => {
  const result = await pollAttestation({
    sourceDomain: 27, transactionHash: "abc", intervalMs: 5000, maxAttempts: 2,
    sleep: async () => {},
    fetchImpl: async () => mockResponse(404, {}),
  });
  assert.deepEqual(result, { status: "pending", attempts: 2 });
});

test("fee quote picks the standard threshold entry", async () => {
  const quote = await fetchFeeQuote({
    sourceDomain: 27, destDomain: 6, forward: true,
    fetchImpl: async (url) => {
      assert.match(url, /\/v2\/burn\/USDC\/fees\/27\/6\?forward=true$/);
      return mockResponse(200, [
        { finalityThreshold: 1000, minimumFee: 1 },
        { finalityThreshold: 2000, minimumFee: 0, forwardFee: { med: "12345" } },
      ]);
    },
  });
  assert.equal(quote.minimumFee, 0);
});

test("max fee converts to Stellar subunits and rounds the protocol fee up", () => {
  // 10 USDC, 1 bp protocol fee is 0.001 USDC = 1000 CCTP units,
  // plus a 12345 unit forward fee, all times 10 for Stellar subunits.
  assert.equal(
    maxFeeStellarUnits({ cctpUnits: 10_000_000n, minimumFeeBps: 1, forwardFeeCctpUnits: 12_345n }),
    133_450n,
  );
  assert.equal(maxFeeStellarUnits({ cctpUnits: 1_000_000n }), 0n);
  // Fractional basis points appear in live quotes: 1.3 bps of 10 USDC is
  // 0.0013 USDC, 1300 CCTP units, 13000 Stellar subunits.
  assert.equal(maxFeeStellarUnits({ cctpUnits: 10_000_000n, minimumFeeBps: 1.3 }), 13_000n);
});
