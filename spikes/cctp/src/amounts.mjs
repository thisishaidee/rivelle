// Amount conversion between Stellar USDC units (7 decimals) and CCTP
// message units (6 decimals).
//
// Official behaviour, Circle docs "CCTP on Stellar" and Stellar docs
// "Cross-Chain USDC Transfers with CCTP": when Stellar is the source, the
// burn debits only through the sixth decimal digit. The seventh decimal
// digit, the dust, stays in the sender account. The CCTP message amount is
// always in 6 decimal subunits. When Stellar is the destination, the mint
// scales the 6 decimal amount by 10.
//
// Rivelle rule from the build brief: the send amount must convert cleanly
// and any dust stays behind. So the default here is to reject dust, and
// callers must opt in explicitly to leaving dust behind.

function toBigIntAmount(value, name) {
  if (typeof value === "bigint") return value;
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) {
      throw new TypeError(`${name} as a number must be a safe integer, use BigInt or string`);
    }
    return BigInt(value);
  }
  if (typeof value === "string" && /^(0|[1-9]\d*)$/.test(value.trim())) {
    return BigInt(value.trim());
  }
  throw new TypeError(`${name} must be a non negative integer as BigInt, safe number, or decimal string`);
}

export class DustError extends Error {
  constructor(dustStellarUnits) {
    super(`amount has ${dustStellarUnits} stellar subunit(s) of dust in the seventh decimal place`);
    this.name = "DustError";
    this.dustStellarUnits = dustStellarUnits;
  }
}

/**
 * Convert Stellar 7 decimal subunits to CCTP 6 decimal subunits.
 * Options: allowDust (default false). When false, any dust throws DustError.
 * When true, dust is reported and stays behind in the Stellar account.
 * Returns { cctpUnits, dustStellarUnits, burnStellarUnits } as BigInts,
 * where burnStellarUnits is the amount actually debited on Stellar.
 */
export function stellarToCctp(stellarUnits, { allowDust = false } = {}) {
  const units = toBigIntAmount(stellarUnits, "stellarUnits");
  if (units < 0n) throw new RangeError("stellarUnits must not be negative");
  const cctpUnits = units / 10n;
  const dustStellarUnits = units % 10n;
  if (dustStellarUnits !== 0n && !allowDust) throw new DustError(dustStellarUnits);
  if (cctpUnits === 0n) throw new RangeError("amount is below the smallest CCTP unit (0.000001 USDC)");
  return { cctpUnits, dustStellarUnits, burnStellarUnits: cctpUnits * 10n };
}

/** Convert CCTP 6 decimal subunits to Stellar 7 decimal subunits. Exact. */
export function cctpToStellar(cctpUnits) {
  const units = toBigIntAmount(cctpUnits, "cctpUnits");
  if (units < 0n) throw new RangeError("cctpUnits must not be negative");
  return units * 10n;
}

/**
 * Parse a human decimal string like "12.3400000" into integer subunits.
 * Rejects more fractional digits than the asset supports, signs, exponent
 * notation, and empty input. No floating point anywhere.
 */
export function parseDecimalToUnits(text, decimals) {
  if (typeof text !== "string") throw new TypeError("amount text must be a string");
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) {
    throw new RangeError("decimals must be an integer between 0 and 18");
  }
  const trimmed = text.trim();
  const match = /^(\d+)(?:\.(\d+))?$/.exec(trimmed);
  if (!match) throw new TypeError(`invalid decimal amount: ${JSON.stringify(text)}`);
  const [, whole, fraction = ""] = match;
  if (fraction.length > decimals) {
    throw new RangeError(`amount has ${fraction.length} decimal places, at most ${decimals} allowed`);
  }
  const scale = 10n ** BigInt(decimals);
  return BigInt(whole) * scale + BigInt(fraction.padEnd(decimals, "0") || "0");
}

export function parseStellarUsdc(text) {
  return parseDecimalToUnits(text, 7);
}

export function parseCctpUsdc(text) {
  return parseDecimalToUnits(text, 6);
}

/** Format integer subunits back to a decimal string, trimming trailing zeros. */
export function formatUnits(units, decimals) {
  const value = toBigIntAmount(units, "units");
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const scale = 10n ** BigInt(decimals);
  const whole = abs / scale;
  const fraction = (abs % scale).toString().padStart(decimals, "0").replace(/0+$/, "");
  return `${negative ? "-" : ""}${whole}${fraction ? `.${fraction}` : ""}`;
}
