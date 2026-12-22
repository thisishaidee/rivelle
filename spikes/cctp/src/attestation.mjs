// Circle attestation polling against the documented testnet API shape.
//
// Official endpoints (Circle technical guide and Stellar CCTP page):
//   Host testnet: https://iris-api-sandbox.circle.com
//   GET /v2/messages/{sourceDomain}?transactionHash={hash}
//   GET /v2/burn/USDC/fees/{sourceDomain}/{destDomain}?forward=true
//
// Behaviour notes from Circle docs: the messages endpoint returns 404
// until Iris has observed and processed the burn, so 404 means pending,
// not failure. Poll at least 5 seconds apart. The rate limit is documented
// as 40 requests per second in the technical guide and 35 in the
// troubleshooting guide, with a 5 minute block on HTTP 429 either way, so
// this poller treats 429 as a hard stop and surfaces it.
//
// Stellar transaction hashes go in as they are, with no 0x prefix.

import { IRIS_TESTNET_BASE } from "./constants.mjs";

export class RateLimitError extends Error {
  constructor() {
    super("Circle attestation API returned HTTP 429, stop polling this route");
    this.name = "RateLimitError";
  }
}

export function messagesUrl({ sourceDomain, transactionHash, baseUrl = IRIS_TESTNET_BASE }) {
  const hash = String(transactionHash).replace(/^0x/, "");
  return `${baseUrl}/v2/messages/${sourceDomain}?transactionHash=${encodeURIComponent(hash)}`;
}

export function feesUrl({ sourceDomain, destDomain, forward = false, baseUrl = IRIS_TESTNET_BASE }) {
  const query = forward ? "?forward=true" : "";
  return `${baseUrl}/v2/burn/USDC/fees/${sourceDomain}/${destDomain}${query}`;
}

/**
 * One attestation lookup. Returns one of:
 *   { status: "pending" }
 *   { status: "ready", message, attestation, forwardState, forwardTxHash }
 * Throws RateLimitError on 429 and Error on other non 2xx responses.
 * fetchImpl is injected so tests mock the documented response shape.
 */
export async function fetchAttestation({ sourceDomain, transactionHash, baseUrl, fetchImpl = fetch }) {
  const response = await fetchImpl(messagesUrl({ sourceDomain, transactionHash, baseUrl }));
  if (response.status === 404) return { status: "pending" };
  if (response.status === 429) throw new RateLimitError();
  if (!response.ok) throw new Error(`attestation lookup failed with HTTP ${response.status}`);
  const body = await response.json();
  const messages = Array.isArray(body?.messages) ? body.messages : [];
  if (messages.length === 0) return { status: "pending" };
  const entry = messages[0];
  if (entry.status !== "complete" || !entry.attestation || entry.attestation === "PENDING") {
    return { status: "pending", forwardState: entry.forwardState ?? null };
  }
  return {
    status: "ready",
    message: entry.message,
    attestation: entry.attestation,
    forwardState: entry.forwardState ?? null,
    forwardTxHash: entry.forwardTxHash ?? null,
  };
}

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Poll until the attestation is ready or attempts run out.
 * Returns the ready result, or { status: "pending", attempts } on timeout.
 * A timeout is not a failure of the send: the burn stands, and a later
 * resume polls again. It must never trigger a second burn.
 */
export async function pollAttestation({
  sourceDomain,
  transactionHash,
  baseUrl,
  fetchImpl = fetch,
  sleep = defaultSleep,
  intervalMs = 5000,
  maxAttempts = 60,
}) {
  if (intervalMs < 1000) throw new RangeError("intervalMs below 1000 risks the documented rate limit block");
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const result = await fetchAttestation({ sourceDomain, transactionHash, baseUrl, fetchImpl });
    if (result.status === "ready") return { ...result, attempts: attempt };
    if (attempt < maxAttempts) await sleep(intervalMs);
  }
  return { status: "pending", attempts: maxAttempts };
}

/**
 * Fee quote for a route. Returns the entry for the requested finality
 * threshold. minimumFee is basis points of the transfer. forwardFee, when
 * present, is in 6 decimal USDC units. Standard transfers from Stellar
 * attest at threshold 2000 even if 1000 is requested, and Circle lists
 * Fast Transfer as not applicable for Stellar, so quote 2000.
 */
export async function fetchFeeQuote({
  sourceDomain,
  destDomain,
  forward = false,
  finalityThreshold = 2000,
  baseUrl,
  fetchImpl = fetch,
}) {
  const response = await fetchImpl(feesUrl({ sourceDomain, destDomain, forward, baseUrl }));
  if (response.status === 429) throw new RateLimitError();
  if (!response.ok) throw new Error(`fee quote failed with HTTP ${response.status}`);
  const body = await response.json();
  const entries = Array.isArray(body) ? body : [];
  const entry = entries.find((item) => item.finalityThreshold === finalityThreshold);
  if (!entry) throw new Error(`no fee quote for finality threshold ${finalityThreshold}`);
  return entry;
}

/**
 * max_fee for the Stellar burn call, in 7 decimal Stellar subunits.
 * Covers the protocol fee (basis points of the CCTP amount, rounded up)
 * plus the forwarding fee converted from 6 to 7 decimals. Stellar docs
 * warn that Circle does not refund an oversized max_fee and does not
 * support upfront fees from Stellar, so keep this tight to the quote.
 */
export function maxFeeStellarUnits({ cctpUnits, minimumFeeBps = 0, forwardFeeCctpUnits = 0n }) {
  const amount = BigInt(cctpUnits);
  // minimumFee can be fractional basis points, for example 1.3 in a live
  // Base to Stellar quote on 2026-12-22. Work in hundredths of a basis
  // point so the maths stays integer and rounds up.
  const bpsHundredths = BigInt(Math.round(Number(minimumFeeBps) * 100));
  const protocolFeeCctp = (amount * bpsHundredths + 999_999n) / 1_000_000n;
  return (protocolFeeCctp + BigInt(forwardFeeCctpUnits)) * 10n;
}
