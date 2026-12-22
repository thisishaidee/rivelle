// Verified 2026-12-22 from official Circle and Stellar docs.
// Full citations live in ../../docs/cctp-passkey-notes.md
// Re-read the official pages before any real testnet run. Do not trust this
// file alone for a later run.

export const STELLAR_DOMAIN = 27;
export const BASE_DOMAIN = 6; // Base Sepolia on testnet
export const ETHEREUM_DOMAIN = 0; // Ethereum Sepolia on testnet

export const IRIS_TESTNET_BASE = "https://iris-api-sandbox.circle.com";

export const STELLAR_TESTNET = Object.freeze({
  tokenMessengerMinter: "CDNG7HXAPBWICI2E3AUBP3YZWZELJLYSB6F5CC7WLDTLTHVM74SLRTHP",
  messageTransmitter: "CBJ6MTCKKZG73PMDZCJMSFRD7DQEMI4FKDH7CGDSV4W6FHCRBCQAVVJY",
  cctpForwarder: "CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ",
  usdcSac: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
  usdcIssuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
  usdcAssetCode: "USDC",
});

// Same CCTP testnet contract addresses on Base Sepolia and Ethereum Sepolia.
export const EVM_TESTNET = Object.freeze({
  tokenMessengerV2: "0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA",
  tokenMessengerWithFees: "0x8745D906D67C346E5eb1aEEED38Eb87F34DF0C0A",
  messageTransmitterV2: "0xE737e5cEBEEBa77EFE34D4aa090756590b1CE275",
  tokenMinterV2: "0xb43db544E2c27092c107639Ad201b3dEfAbcF192",
});

// Circle Forwarding Service hook for outbound transfers: the ASCII text
// cctp-forward in a 24 byte field, then version 0 and length 0, 32 bytes
// in total. Documented by Stellar docs for Stellar to EVM sends.
export const CCTP_FORWARD_HOOK_HEX =
  "0x636374702d666f72776172640000000000000000000000000000000000000000";

export const FINALITY_STANDARD = 2000;
export const FINALITY_FAST = 1000;
