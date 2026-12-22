// Destination address validation with no dependencies.
//
// EVM: format plus EIP-55 checksum. The checksum needs Keccak-256, which
// Node crypto does not expose (it has SHA3-256, a different padding), so a
// small Keccak-f1600 implementation lives below and is pinned by tests
// against the EIP-55 example vectors.
//
// Stellar: strkey format checks. A strkey is base32 (RFC 4648, no padding)
// over: 1 version byte, payload, 2 byte CRC16-XModem checksum little
// endian. Version bytes: G account 48, C contract 16, M muxed 96,
// S secret seed 144. G and C payloads are 32 bytes, so the strkey is 56
// characters. M payloads are 32 byte key plus 8 byte id, 69 characters.
// Secret seeds are recognised only so they can be refused as destinations.

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32Decode(text) {
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (const char of text) {
    const index = BASE32_ALPHABET.indexOf(char);
    if (index === -1) throw new TypeError(`invalid base32 character: ${char}`);
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Uint8Array.from(bytes);
}

function crc16Xmodem(bytes) {
  let crc = 0x0000;
  for (const byte of bytes) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc;
}

const STRKEY_VERSIONS = new Map([
  [48, "account"],
  [16, "contract"],
  [96, "muxed"],
  [144, "secret"],
]);

/**
 * Decode and validate a Stellar strkey.
 * Returns { type, versionByte, payload } where payload excludes the version
 * byte and checksum. Throws TypeError on any format or checksum problem.
 */
export function decodeStrkey(strkey) {
  if (typeof strkey !== "string") throw new TypeError("strkey must be a string");
  if (!/^[A-Z2-7]+$/.test(strkey)) throw new TypeError("strkey must be uppercase base32");
  const raw = base32Decode(strkey);
  if (raw.length < 3) throw new TypeError("strkey is too short");
  const versionByte = raw[0];
  const type = STRKEY_VERSIONS.get(versionByte);
  if (!type) throw new TypeError(`unknown strkey version byte: ${versionByte}`);
  const expectedLength = type === "muxed" ? 43 : 35;
  if (raw.length !== expectedLength) {
    throw new TypeError(`${type} strkey must decode to ${expectedLength} bytes, got ${raw.length}`);
  }
  const body = raw.slice(0, -2);
  const checksum = raw[raw.length - 2] | (raw[raw.length - 1] << 8);
  if (crc16Xmodem(body) !== checksum) throw new TypeError("strkey checksum mismatch");
  return { type, versionByte, payload: raw.slice(1, -2) };
}

export function isValidStellarAddress(text, { allowMuxed = true, allowContract = true } = {}) {
  try {
    const { type } = decodeStrkey(text);
    if (type === "secret") return false;
    if (type === "muxed" && !allowMuxed) return false;
    if (type === "contract" && !allowContract) return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * The raw 32 byte payload of a G or C strkey, as hex without 0x.
 * This is how CCTP message fields carry a Stellar address: type marker
 * stripped. Used for mintRecipient and destinationCaller when both must be
 * the CctpForwarder contract.
 */
export function strkeyPayloadHex(strkey) {
  const { type, payload } = decodeStrkey(strkey);
  if (type === "muxed" || type === "secret") {
    throw new TypeError(`cannot take a 32 byte payload from a ${type} strkey`);
  }
  return Buffer.from(payload).toString("hex");
}

// --- Keccak-256 (original Keccak padding 0x01, not SHA3 0x06) ---

const KECCAK_RC = [
  0x0000000000000001n, 0x0000000000008082n, 0x800000000000808an, 0x8000000080008000n,
  0x000000000000808bn, 0x0000000080000001n, 0x8000000080008081n, 0x8000000000008009n,
  0x000000000000008an, 0x0000000000000088n, 0x0000000080008009n, 0x000000008000000an,
  0x000000008000808bn, 0x800000000000008bn, 0x8000000000008089n, 0x8000000000008003n,
  0x8000000000008002n, 0x8000000000000080n, 0x000000000000800an, 0x800000008000000an,
  0x8000000080008081n, 0x8000000000008080n, 0x0000000080000001n, 0x8000000080008008n,
];
const KECCAK_ROT = [
  [0, 36, 3, 41, 18],
  [1, 44, 10, 45, 2],
  [62, 6, 43, 15, 61],
  [28, 55, 25, 21, 56],
  [27, 20, 39, 8, 14],
];
const MASK64 = (1n << 64n) - 1n;

function rotl64(value, shift) {
  if (shift === 0) return value;
  const s = BigInt(shift);
  return ((value << s) | (value >> (64n - s))) & MASK64;
}

export function keccak256(bytes) {
  const rate = 136; // 1088 bits for Keccak-256
  const state = new Array(25).fill(0n);
  const padded = [...bytes, 0x01];
  while (padded.length % rate !== rate - 1) padded.push(0x00);
  padded.push(0x80);
  for (let block = 0; block < padded.length; block += rate) {
    for (let i = 0; i < rate; i++) {
      const lane = Math.floor(i / 8);
      state[lane] ^= BigInt(padded[block + i]) << BigInt((i % 8) * 8);
    }
    for (let round = 0; round < 24; round++) {
      const c = [];
      for (let x = 0; x < 5; x++) c[x] = state[x] ^ state[x + 5] ^ state[x + 10] ^ state[x + 15] ^ state[x + 20];
      const d = [];
      for (let x = 0; x < 5; x++) d[x] = c[(x + 4) % 5] ^ rotl64(c[(x + 1) % 5], 1);
      for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) state[x + 5 * y] ^= d[x];
      const b = new Array(25).fill(0n);
      for (let x = 0; x < 5; x++) {
        for (let y = 0; y < 5; y++) {
          b[y + 5 * ((2 * x + 3 * y) % 5)] = rotl64(state[x + 5 * y], KECCAK_ROT[x][y]);
        }
      }
      for (let x = 0; x < 5; x++) {
        for (let y = 0; y < 5; y++) {
          state[x + 5 * y] = b[x + 5 * y] ^ (~b[((x + 1) % 5) + 5 * y] & b[((x + 2) % 5) + 5 * y]);
          state[x + 5 * y] &= MASK64;
        }
      }
      state[0] ^= KECCAK_RC[round];
    }
  }
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i++) {
    out[i] = Number((state[Math.floor(i / 8)] >> BigInt((i % 8) * 8)) & 0xffn);
  }
  return out;
}

/** EIP-55 checksummed form of a 0x address. Throws on bad format. */
export function toChecksumAddress(address) {
  if (typeof address !== "string" || !/^0x[0-9a-fA-F]{40}$/.test(address)) {
    throw new TypeError("EVM address must be 0x followed by 40 hex characters");
  }
  const lower = address.slice(2).toLowerCase();
  const hash = Buffer.from(keccak256(new TextEncoder().encode(lower))).toString("hex");
  let out = "0x";
  for (let i = 0; i < 40; i++) {
    out += parseInt(hash[i], 16) >= 8 ? lower[i].toUpperCase() : lower[i];
  }
  return out;
}

/**
 * Validate an EVM destination address.
 * All lowercase or all uppercase hex is accepted as unchecksummed.
 * Mixed case must match the EIP-55 checksum exactly, so a single mistyped
 * character in a checksummed address is caught before an irreversible burn.
 * The zero address is refused as a destination.
 */
export function validateEvmAddress(address) {
  if (typeof address !== "string" || !/^0x[0-9a-fA-F]{40}$/.test(address)) {
    return { ok: false, reason: "format: expected 0x plus 40 hex characters" };
  }
  const hex = address.slice(2);
  if (/^0+$/.test(hex)) return { ok: false, reason: "zero address cannot receive the mint" };
  const checksummed = toChecksumAddress(address);
  const isMixedCase = /[a-f]/.test(hex) && /[A-F]/.test(hex);
  if (isMixedCase && address !== checksummed) {
    return { ok: false, reason: "EIP-55 checksum mismatch", checksummed };
  }
  return { ok: true, checksummed, wasChecksummed: isMixedCase };
}

/** 32 byte mintRecipient encoding for an EVM address: left padded zeros. */
export function evmAddressToBytes32Hex(address) {
  const result = validateEvmAddress(address);
  if (!result.ok) throw new TypeError(`invalid EVM address: ${result.reason}`);
  return `0x${"0".repeat(24)}${address.slice(2).toLowerCase()}`;
}
