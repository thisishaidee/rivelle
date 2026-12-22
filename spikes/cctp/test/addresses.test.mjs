import { test } from "node:test";
import assert from "node:assert/strict";
import {
  decodeStrkey, isValidStellarAddress, strkeyPayloadHex,
  validateEvmAddress, toChecksumAddress, evmAddressToBytes32Hex, keccak256,
} from "../src/addresses.mjs";
import { STELLAR_TESTNET, EVM_TESTNET } from "../src/constants.mjs";

test("keccak256 matches the empty string vector", () => {
  const hash = Buffer.from(keccak256(new Uint8Array(0))).toString("hex");
  assert.equal(hash, "c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470");
});

test("EIP-55 example vectors checksum correctly", () => {
  const vectors = [
    "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed",
    "0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359",
    "0xdbF03B407c01E7cD3CBea99509d93f8DDDC8C6FB",
    "0xD1220A0cf47c7B9Be7A2E6BA89F429762e7b9aDb",
  ];
  for (const vector of vectors) {
    assert.equal(toChecksumAddress(vector.toLowerCase()), vector);
    assert.equal(validateEvmAddress(vector).ok, true);
  }
});

test("a single flipped case in a checksummed address is caught", () => {
  const good = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed";
  const bad = "0x5AAeb6053F3E94C9b9A09f33669435E7Ef1BeAed";
  assert.equal(validateEvmAddress(bad).ok, false);
  assert.equal(validateEvmAddress(good.toLowerCase()).ok, true);
  assert.equal(validateEvmAddress("0x0000000000000000000000000000000000000000").ok, false);
  assert.equal(validateEvmAddress("5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed").ok, false);
  assert.equal(validateEvmAddress("0x123").ok, false);
});

test("official EVM testnet contract addresses pass checksum validation", () => {
  for (const address of Object.values(EVM_TESTNET)) {
    assert.equal(validateEvmAddress(address).ok, true, address);
  }
});

test("EVM address pads to bytes32 for mintRecipient", () => {
  assert.equal(
    evmAddressToBytes32Hex("0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed"),
    "0x0000000000000000000000005aaeb6053f3e94c9b9a09f33669435e7ef1beaed",
  );
});

test("official Stellar testnet strkeys decode with valid checksums", () => {
  assert.equal(decodeStrkey(STELLAR_TESTNET.cctpForwarder).type, "contract");
  assert.equal(decodeStrkey(STELLAR_TESTNET.usdcSac).type, "contract");
  assert.equal(decodeStrkey(STELLAR_TESTNET.usdcIssuer).type, "account");
  assert.equal(strkeyPayloadHex(STELLAR_TESTNET.cctpForwarder).length, 64);
});

test("corrupted strkeys are rejected", () => {
  const good = STELLAR_TESTNET.cctpForwarder;
  const corrupted = `${good.slice(0, -1)}${good.endsWith("A") ? "B" : "A"}`;
  assert.equal(isValidStellarAddress(corrupted), false);
  assert.equal(isValidStellarAddress(good.toLowerCase()), false);
  assert.equal(isValidStellarAddress("G123"), false);
  assert.equal(isValidStellarAddress(""), false);
});
