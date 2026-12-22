import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  JsonSendStore, createSend, recordBurnSubmitted, recordBurnConfirmed,
  recordAttestationPending, recordAttestationReady, recordMintSubmitted,
  recordMintFailed, recordComplete, failSend, nextAction,
  markBurnOutcomeUnknown, clearBurnOutcomeUnknown,
} from "../src/state-machine.mjs";

const PARAMS = {
  idempotencyKey: "send-001",
  sourceAccount: "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF",
  destinationDomain: 6,
  destinationAddress: "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed",
  cctpUnits: 1_000_000n,
};

function tempStore() {
  const dir = mkdtempSync(join(tmpdir(), "rivelle-cctp-"));
  return { path: join(dir, "sends.json"), store: null };
}

test("happy path walks every state to complete", () => {
  const { path } = tempStore();
  const store = new JsonSendStore(path);
  let record = createSend(store, PARAMS);
  assert.equal(nextAction(record), "submit_burn");
  record = recordBurnSubmitted(store, "send-001", "burnhash1");
  assert.equal(nextAction(record), "check_burn_confirmation");
  record = recordBurnConfirmed(store, "send-001");
  assert.equal(nextAction(record), "poll_attestation");
  record = recordAttestationPending(store, "send-001");
  record = recordAttestationReady(store, "send-001", { message: "0xmsg", attestation: "0xatt" });
  assert.equal(nextAction(record), "submit_mint");
  record = recordMintSubmitted(store, "send-001", "0xminthash");
  assert.equal(nextAction(record), "check_mint_confirmation");
  record = recordComplete(store, "send-001");
  assert.equal(record.state, "complete");
  assert.equal(nextAction(record), "none");
});

test("same idempotency key returns the same send, different params throw", () => {
  const store = new JsonSendStore(null);
  createSend(store, PARAMS);
  recordBurnSubmitted(store, "send-001", "burnhash1");
  const again = createSend(store, PARAMS);
  assert.equal(again.state, "burn_submitted");
  assert.equal(again.burnTxHash, "burnhash1");
  assert.throws(() => createSend(store, { ...PARAMS, cctpUnits: 2_000_000n }), /different parameters/);
});

test("a second, different burn hash is refused", () => {
  const store = new JsonSendStore(null);
  createSend(store, PARAMS);
  recordBurnSubmitted(store, "send-001", "burnhash1");
  assert.throws(() => recordBurnSubmitted(store, "send-001", "burnhash2"), /burn twice|illegal transition/);
});

test("crash between steps: reload from disk never offers a second burn", () => {
  const { path } = tempStore();
  let store = new JsonSendStore(path);
  createSend(store, PARAMS);
  recordBurnSubmitted(store, "send-001", "burnhash1");

  // Simulate a crash and restart at every later step.
  store = new JsonSendStore(path);
  assert.equal(nextAction(store.get("send-001")), "check_burn_confirmation");
  recordBurnConfirmed(store, "send-001");

  store = new JsonSendStore(path);
  assert.equal(nextAction(store.get("send-001")), "poll_attestation");
  recordAttestationPending(store, "send-001");
  recordAttestationReady(store, "send-001", { message: "0xmsg", attestation: "0xatt" });

  store = new JsonSendStore(path);
  assert.equal(nextAction(store.get("send-001")), "submit_mint");
  recordMintSubmitted(store, "send-001", "0xminthash");

  store = new JsonSendStore(path);
  assert.equal(nextAction(store.get("send-001")), "check_mint_confirmation");
  assert.equal(store.get("send-001").burnTxHash, "burnhash1");
});

test("unknown burn outcome parks the send until a human resolves it", () => {
  const store = new JsonSendStore(null);
  createSend(store, PARAMS);
  const parked = markBurnOutcomeUnknown(store, "send-001");
  assert.equal(nextAction(parked), "resolve_unknown_burn_manually");
  clearBurnOutcomeUnknown(store, "send-001");
  assert.equal(nextAction(store.get("send-001")), "submit_burn");
});

test("failed after burn resumes attestation or mint, never burn", () => {
  const store = new JsonSendStore(null);
  createSend(store, PARAMS);
  recordBurnSubmitted(store, "send-001", "burnhash1");
  recordBurnConfirmed(store, "send-001");
  let record = failSend(store, "send-001", "attestation poll timed out");
  assert.equal(nextAction(record), "poll_attestation");
  record = recordAttestationPending(store, "send-001");
  record = recordAttestationReady(store, "send-001", { message: "0xmsg", attestation: "0xatt" });
  record = failSend(store, "send-001", "mint RPC down");
  assert.equal(nextAction(record), "submit_mint");
});

test("failed before burn must re-quote as a new send", () => {
  const store = new JsonSendStore(null);
  createSend(store, PARAMS);
  const record = failSend(store, "send-001", "quote expired before signing");
  assert.equal(nextAction(record), "requote_as_new_send");
});

test("mint failure returns to attestation ready with the same message", () => {
  const store = new JsonSendStore(null);
  createSend(store, PARAMS);
  recordBurnSubmitted(store, "send-001", "burnhash1");
  recordBurnConfirmed(store, "send-001");
  recordAttestationReady(store, "send-001", { message: "0xmsg", attestation: "0xatt" });
  recordMintSubmitted(store, "send-001", "0xbadmint");
  const record = recordMintFailed(store, "send-001", "mint reverted");
  assert.equal(record.state, "attestation_ready");
  assert.equal(record.message, "0xmsg");
  assert.equal(nextAction(record), "submit_mint");
});

test("forwarding service sends poll forwarding instead of minting locally", () => {
  const store = new JsonSendStore(null);
  createSend(store, { ...PARAMS, useForwardingService: true });
  recordBurnSubmitted(store, "send-001", "burnhash1");
  recordBurnConfirmed(store, "send-001");
  const record = recordAttestationReady(store, "send-001", { message: "0xmsg", attestation: "0xatt" });
  assert.equal(nextAction(record), "poll_forwarding");
  const done = recordComplete(store, "send-001", { forwardTxHash: "0xfwdhash" });
  assert.equal(done.forwardTxHash, "0xfwdhash");
});

test("illegal transitions throw", () => {
  const store = new JsonSendStore(null);
  createSend(store, PARAMS);
  assert.throws(() => recordComplete(store, "send-001"), /illegal transition/);
  assert.throws(() => recordMintSubmitted(store, "send-001", "0xx"), /illegal transition/);
});
