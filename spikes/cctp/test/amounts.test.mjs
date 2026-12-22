import { test } from "node:test";
import assert from "node:assert/strict";
import {
  stellarToCctp, cctpToStellar, parseStellarUsdc, parseCctpUsdc, formatUnits, DustError,
} from "../src/amounts.mjs";

test("clean Stellar amount converts to CCTP units", () => {
  // 1.0000000 USDC on Stellar is 10,000,000 subunits, 1,000,000 in CCTP.
  assert.deepEqual(stellarToCctp(10_000_000n), {
    cctpUnits: 1_000_000n, dustStellarUnits: 0n, burnStellarUnits: 10_000_000n,
  });
});

test("official example: 0.1234567 burns 0.1234560 and leaves 7 dust subunits", () => {
  const result = stellarToCctp(1_234_567n, { allowDust: true });
  assert.equal(result.cctpUnits, 123_456n);
  assert.equal(result.dustStellarUnits, 7n);
  assert.equal(result.burnStellarUnits, 1_234_560n);
});

test("dust is rejected by default", () => {
  assert.throws(() => stellarToCctp(1_234_567n), DustError);
  assert.throws(() => stellarToCctp(1n, { allowDust: true }), RangeError);
});

test("reverse conversion scales by ten exactly", () => {
  assert.equal(cctpToStellar(123_456n), 1_234_560n);
  assert.equal(cctpToStellar("1000000"), 10_000_000n);
});

test("round trip is lossless for clean amounts", () => {
  for (const units of [10n, 999_990n, 50_000_000n, 123_456_780n]) {
    assert.equal(cctpToStellar(stellarToCctp(units).cctpUnits), units);
  }
});

test("decimal parsing uses no floating point", () => {
  assert.equal(parseStellarUsdc("0.1234567"), 1_234_567n);
  assert.equal(parseStellarUsdc("12"), 120_000_000n);
  assert.equal(parseCctpUsdc("0.123456"), 123_456n);
  assert.throws(() => parseCctpUsdc("0.1234567"), RangeError);
  assert.throws(() => parseStellarUsdc("-1"), TypeError);
  assert.throws(() => parseStellarUsdc("1e3"), TypeError);
  assert.throws(() => parseStellarUsdc(""), TypeError);
});

test("formatting trims trailing zeros", () => {
  assert.equal(formatUnits(1_234_560n, 7), "0.123456");
  assert.equal(formatUnits(10_000_000n, 7), "1");
  assert.equal(formatUnits(1n, 7), "0.0000001");
});
