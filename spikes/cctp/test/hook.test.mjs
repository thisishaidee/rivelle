import { test } from "node:test";
import assert from "node:assert/strict";
import { buildForwarderHookData, parseForwarderHookData, inboundBurnParams } from "../src/hook.mjs";
import { STELLAR_TESTNET } from "../src/constants.mjs";

// A C strkey stands in for the buyer passkey smart account. Using the
// official USDC SAC address here is only a format fixture, not a recipient
// recommendation.
const BUYER_ACCOUNT = STELLAR_TESTNET.usdcSac;

test("hook data follows the documented layout", () => {
  const hook = buildForwarderHookData(BUYER_ACCOUNT);
  const bytes = Buffer.from(hook.slice(2), "hex");
  assert.equal(bytes.length, 32 + 56);
  assert.ok(bytes.subarray(0, 24).every((byte) => byte === 0));
  assert.equal(bytes.readUInt32BE(24), 0);
  assert.equal(bytes.readUInt32BE(28), 56);
  assert.equal(bytes.subarray(32).toString("utf8"), BUYER_ACCOUNT);
});

test("hook data round trips through the parser", () => {
  const parsed = parseForwarderHookData(buildForwarderHookData(STELLAR_TESTNET.usdcIssuer));
  assert.equal(parsed.forwardRecipient, STELLAR_TESTNET.usdcIssuer);
  assert.equal(parsed.recipientType, "account");
  assert.equal(parsed.version, 0);
});

test("malformed recipients and framing throw before any burn", () => {
  assert.throws(() => buildForwarderHookData("not-an-address"), TypeError);
  assert.throws(() => parseForwarderHookData("0x1234"), TypeError);
  const badMagic = `0x${"ff".repeat(24)}${"00".repeat(8)}`;
  assert.throws(() => parseForwarderHookData(badMagic), TypeError);
});

test("inbound burn params set mintRecipient and destinationCaller to the forwarder", () => {
  const params = inboundBurnParams({ forwardRecipient: BUYER_ACCOUNT });
  assert.equal(params.destinationDomain, 27);
  assert.equal(params.mintRecipientBytes32, params.destinationCallerBytes32);
  assert.equal(params.mintRecipientBytes32.length, 66);
  assert.equal(parseForwarderHookData(params.hookData).forwardRecipient, BUYER_ACCOUNT);
});
