// Outbound send state machine: Stellar burn, attestation, destination mint.
//
// The one rule that matters: one send burns at most once. The record is
// persisted before the burn is submitted, keyed by an idempotency key.
// Once a burn transaction hash is recorded, every retry path only polls
// attestation or submits and checks the mint. There is no transition from
// any state that holds a burn hash back to a state that can burn.
//
// Crash windows and how resume handles them:
// - Crash after quote, before burn submit: record is quoted with no burn
//   hash. Resume may submit the burn, once, and records the hash first
//   thing after submission returns.
// - Crash after burn submit, before hash recorded: the dangerous window.
//   The caller must record the hash synchronously on submission. If the
//   process died inside that window, the record still says quoted, so the
//   operator must check the Stellar account history for a deposit_for_burn
//   before resuming. markBurnSubmittedUnknown exists for this: it parks
//   the send so automated retry refuses to burn until a human resolves it.
// - Crash after hash recorded, any later point: resume polls attestation
//   or mint only. Safe to retry forever.
// - Mint submitted, outcome unknown: resume checks the mint transaction
//   and the destination nonce. CCTP message nonces are single use on the
//   destination MessageTransmitter, so a second receiveMessage for the
//   same message reverts instead of minting twice.
//
// Persistence is a JSON file written atomically (temp file plus rename).
// A production build would swap the store for a database row with the same
// transitions and a unique constraint on the idempotency key.

import { mkdirSync, readFileSync, renameSync, writeFileSync, existsSync } from "node:fs";
import { dirname } from "node:path";

export const STATES = Object.freeze([
  "quoted",
  "burn_submitted",
  "burn_confirmed",
  "attestation_pending",
  "attestation_ready",
  "mint_submitted",
  "complete",
  "failed",
]);

const TRANSITIONS = Object.freeze({
  quoted: ["burn_submitted", "failed"],
  burn_submitted: ["burn_confirmed", "failed"],
  burn_confirmed: ["attestation_pending", "attestation_ready", "failed"],
  attestation_pending: ["attestation_ready", "failed"],
  attestation_ready: ["mint_submitted", "complete", "failed"],
  mint_submitted: ["complete", "attestation_ready", "failed"],
  complete: [],
  // Failed is not terminal when a burn hash exists: resume re-enters the
  // attestation or mint leg. Failed with no burn hash can only be
  // re-quoted as a brand new send with a new idempotency key.
  failed: ["attestation_pending", "attestation_ready", "mint_submitted"],
});

export class JsonSendStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.records = new Map();
    if (filePath && existsSync(filePath)) {
      const parsed = JSON.parse(readFileSync(filePath, "utf8"));
      for (const record of parsed.records ?? []) this.records.set(record.idempotencyKey, record);
    }
  }

  get(idempotencyKey) {
    const record = this.records.get(idempotencyKey);
    return record ? structuredClone(record) : null;
  }

  put(record) {
    this.records.set(record.idempotencyKey, structuredClone(record));
    this.flush();
    return structuredClone(record);
  }

  flush() {
    if (!this.filePath) return;
    mkdirSync(dirname(this.filePath), { recursive: true });
    const tempPath = `${this.filePath}.tmp`;
    writeFileSync(tempPath, JSON.stringify({ records: [...this.records.values()] }, null, 2));
    renameSync(tempPath, this.filePath);
  }
}

function fingerprint(params) {
  return JSON.stringify({
    sourceAccount: params.sourceAccount,
    destinationDomain: params.destinationDomain,
    destinationAddress: params.destinationAddress?.toLowerCase(),
    cctpUnits: String(params.cctpUnits),
    maxFeeStellarUnits: String(params.maxFeeStellarUnits ?? "0"),
    useForwardingService: Boolean(params.useForwardingService),
  });
}

/**
 * Create or fetch a send by idempotency key. Same key plus same parameters
 * returns the existing record untouched, whatever state it is in. Same key
 * with different parameters throws, because silently reusing a key for a
 * different send is how double burns happen.
 */
export function createSend(store, params) {
  if (!params.idempotencyKey) throw new TypeError("idempotencyKey is required");
  const existing = store.get(params.idempotencyKey);
  if (existing) {
    if (existing.fingerprint !== fingerprint(params)) {
      throw new Error(`idempotency key ${params.idempotencyKey} already exists with different parameters`);
    }
    return existing;
  }
  const now = new Date().toISOString();
  return store.put({
    idempotencyKey: params.idempotencyKey,
    fingerprint: fingerprint(params),
    state: "quoted",
    sourceAccount: params.sourceAccount,
    destinationDomain: params.destinationDomain,
    destinationAddress: params.destinationAddress,
    cctpUnits: String(params.cctpUnits),
    dustStellarUnits: String(params.dustStellarUnits ?? "0"),
    maxFeeStellarUnits: String(params.maxFeeStellarUnits ?? "0"),
    useForwardingService: Boolean(params.useForwardingService),
    burnTxHash: null,
    burnOutcomeUnknown: false,
    message: null,
    attestation: null,
    mintTxHash: null,
    forwardTxHash: null,
    failureReason: null,
    history: [{ state: "quoted", at: now }],
    createdAt: now,
    updatedAt: now,
  });
}

function transition(store, idempotencyKey, nextState, patch = {}) {
  const record = store.get(idempotencyKey);
  if (!record) throw new Error(`unknown send: ${idempotencyKey}`);
  const allowed = TRANSITIONS[record.state] ?? [];
  if (!allowed.includes(nextState)) {
    throw new Error(`illegal transition ${record.state} to ${nextState} for send ${idempotencyKey}`);
  }
  const now = new Date().toISOString();
  return store.put({
    ...record,
    ...patch,
    state: nextState,
    history: [...record.history, { state: nextState, at: now }],
    updatedAt: now,
  });
}

export function recordBurnSubmitted(store, idempotencyKey, burnTxHash) {
  if (!burnTxHash) throw new TypeError("burnTxHash is required");
  const record = store.get(idempotencyKey);
  if (record?.burnTxHash && record.burnTxHash !== burnTxHash) {
    throw new Error("a different burn hash is already recorded for this send, refusing to burn twice");
  }
  if (record?.state === "burn_submitted" && record.burnTxHash === burnTxHash) return record;
  return transition(store, idempotencyKey, "burn_submitted", { burnTxHash, burnOutcomeUnknown: false });
}

/**
 * Park a send whose burn may or may not have been submitted (crash inside
 * the submit window). Automated retry will refuse to burn. A human checks
 * the Stellar account, then either recordBurnSubmitted with the found hash
 * after clearing the park, or failSend with proof no burn landed.
 */
export function markBurnOutcomeUnknown(store, idempotencyKey) {
  const record = store.get(idempotencyKey);
  if (!record) throw new Error(`unknown send: ${idempotencyKey}`);
  if (record.burnTxHash) throw new Error("burn hash is already known, nothing is unknown");
  return store.put({ ...record, burnOutcomeUnknown: true, updatedAt: new Date().toISOString() });
}

export function clearBurnOutcomeUnknown(store, idempotencyKey) {
  const record = store.get(idempotencyKey);
  if (!record) throw new Error(`unknown send: ${idempotencyKey}`);
  return store.put({ ...record, burnOutcomeUnknown: false, updatedAt: new Date().toISOString() });
}

export function recordBurnConfirmed(store, idempotencyKey) {
  return transition(store, idempotencyKey, "burn_confirmed");
}

export function recordAttestationPending(store, idempotencyKey) {
  const record = store.get(idempotencyKey);
  if (record?.state === "attestation_pending") return record;
  return transition(store, idempotencyKey, "attestation_pending", { failureReason: null });
}

export function recordAttestationReady(store, idempotencyKey, { message, attestation }) {
  if (!message || !attestation) throw new TypeError("message and attestation are required");
  const record = store.get(idempotencyKey);
  if (record?.state === "attestation_ready") return record;
  return transition(store, idempotencyKey, "attestation_ready", { message, attestation, failureReason: null });
}

export function recordMintSubmitted(store, idempotencyKey, mintTxHash) {
  if (!mintTxHash) throw new TypeError("mintTxHash is required");
  const record = store.get(idempotencyKey);
  if (record?.state === "mint_submitted" && record.mintTxHash === mintTxHash) return record;
  return transition(store, idempotencyKey, "mint_submitted", { mintTxHash });
}

/** Mint transaction reverted or was dropped: back to attestation_ready so
 *  the same message can be received again. Never back to burn. */
export function recordMintFailed(store, idempotencyKey, reason) {
  return transition(store, idempotencyKey, "attestation_ready", {
    mintTxHash: null,
    failureReason: reason ?? "mint failed",
  });
}

export function recordComplete(store, idempotencyKey, { mintTxHash = null, forwardTxHash = null } = {}) {
  const record = store.get(idempotencyKey);
  if (record?.state === "complete") return record;
  return transition(store, idempotencyKey, "complete", {
    mintTxHash: mintTxHash ?? record.mintTxHash,
    forwardTxHash: forwardTxHash ?? record.forwardTxHash,
    failureReason: null,
  });
}

export function failSend(store, idempotencyKey, reason) {
  const record = store.get(idempotencyKey);
  if (record?.state === "complete") throw new Error("a complete send cannot fail");
  if (record?.state === "failed") return record;
  return transition(store, idempotencyKey, "failed", { failureReason: reason ?? "failed" });
}

/**
 * What a retry or resume should do next. This is the function a worker
 * loop calls after any crash. It never returns burn for a record that
 * holds a burn hash or an unknown burn outcome.
 */
export function nextAction(record) {
  if (!record) throw new TypeError("record is required");
  switch (record.state) {
    case "quoted":
      if (record.burnTxHash) return "poll_attestation";
      if (record.burnOutcomeUnknown) return "resolve_unknown_burn_manually";
      return "submit_burn";
    case "burn_submitted":
      return "check_burn_confirmation";
    case "burn_confirmed":
    case "attestation_pending":
      return "poll_attestation";
    case "attestation_ready":
      return record.useForwardingService ? "poll_forwarding" : "submit_mint";
    case "mint_submitted":
      return "check_mint_confirmation";
    case "complete":
      return "none";
    case "failed":
      if (!record.burnTxHash) return "requote_as_new_send";
      if (record.attestation) return record.useForwardingService ? "poll_forwarding" : "submit_mint";
      return "poll_attestation";
    default:
      throw new Error(`unknown state: ${record.state}`);
  }
}
