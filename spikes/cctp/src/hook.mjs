// Inbound CCTP hook data for Stellar, per Circle docs "CCTP on Stellar",
// hook format section. This format is officially documented, so the builder
// is real code, not a TODO.
//
// Layout:
//   bytes 0-23   magic, all zero bytes (Circle reserved)
//   bytes 24-27  uint32 version, set to 0
//   bytes 28-31  uint32 L, length of forwardRecipient in bytes
//   bytes 32..   forwardRecipient as a Stellar strkey (G, M, or C string)
//   after that   optional integrator payload, omitted here by default
//
// On the source chain burn, mintRecipient and destinationCaller must both
// be the CctpForwarder contract address (raw 32 byte payload). If either is
// wrong, Circle docs state the funds become permanently stuck. The buyer
// smart account is a C strkey and goes in forwardRecipient, so minted USDC
// lands in the buyer account and nothing can strand in Rivelle code.

import { decodeStrkey, strkeyPayloadHex } from "./addresses.mjs";
import { STELLAR_TESTNET } from "./constants.mjs";

function uint32BE(value) {
  const buffer = Buffer.alloc(4);
  buffer.writeUInt32BE(value, 0);
  return buffer;
}

/**
 * Build forwarder hook data for an EVM depositForBurnWithHook call.
 * forwardRecipient must be a valid G, M, or C strkey. Secret seeds and
 * malformed strkeys throw before any burn is signed.
 * Returns a 0x hex string.
 */
export function buildForwarderHookData(forwardRecipient, { trailingPayloadHex = "" } = {}) {
  const { type } = decodeStrkey(forwardRecipient);
  if (type === "secret") throw new TypeError("forwardRecipient must not be a secret seed");
  const recipientBytes = Buffer.from(forwardRecipient, "utf8");
  let trailing = Buffer.alloc(0);
  if (trailingPayloadHex) {
    const clean = trailingPayloadHex.startsWith("0x") ? trailingPayloadHex.slice(2) : trailingPayloadHex;
    if (!/^([0-9a-fA-F]{2})*$/.test(clean)) throw new TypeError("trailingPayloadHex must be even length hex");
    trailing = Buffer.from(clean, "hex");
  }
  const hook = Buffer.concat([
    Buffer.alloc(24, 0),
    uint32BE(0),
    uint32BE(recipientBytes.length),
    recipientBytes,
    trailing,
  ]);
  return `0x${hook.toString("hex")}`;
}

/** Parse hook data built by buildForwarderHookData. Throws on bad framing. */
export function parseForwarderHookData(hookHex) {
  const clean = hookHex.startsWith("0x") ? hookHex.slice(2) : hookHex;
  if (!/^([0-9a-fA-F]{2})+$/.test(clean)) throw new TypeError("hook data must be hex bytes");
  const hook = Buffer.from(clean, "hex");
  if (hook.length < 32) throw new TypeError("hook data is shorter than the 32 byte header");
  if (!hook.subarray(0, 24).every((byte) => byte === 0)) {
    throw new TypeError("hook magic bytes must be all zero for the Stellar forwarder");
  }
  const version = hook.readUInt32BE(24);
  if (version !== 0) throw new TypeError(`unsupported forwarder hook version: ${version}`);
  const length = hook.readUInt32BE(28);
  if (hook.length < 32 + length) throw new TypeError("hook data is shorter than the declared recipient length");
  const forwardRecipient = hook.subarray(32, 32 + length).toString("utf8");
  const { type } = decodeStrkey(forwardRecipient);
  if (type === "secret") throw new TypeError("forwardRecipient must not be a secret seed");
  return {
    version,
    forwardRecipient,
    recipientType: type,
    trailingPayloadHex: `0x${hook.subarray(32 + length).toString("hex")}`,
  };
}

/**
 * The full inbound burn parameter set a source chain checkout must use.
 * mintRecipient and destinationCaller are both the CctpForwarder raw
 * payload. This function exists so no caller hand builds these fields.
 */
export function inboundBurnParams({ forwardRecipient, cctpForwarder = STELLAR_TESTNET.cctpForwarder } = {}) {
  const forwarderPayload = strkeyPayloadHex(cctpForwarder);
  return {
    destinationDomain: 27,
    mintRecipientBytes32: `0x${forwarderPayload}`,
    destinationCallerBytes32: `0x${forwarderPayload}`,
    hookData: buildForwarderHookData(forwardRecipient),
    forwardRecipient,
    cctpForwarder,
  };
}
