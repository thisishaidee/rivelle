# CCTP plus passkey research notes for Rivelle

Date checked: Dec 22, 2026
Scope: testnet only, local proof spike, no transactions sent, no keys created.
Sources: official Circle developer docs and official Stellar developer docs,
except the Blend section, which says plainly where official Blend material
stops and corroborating material starts.

Headline: CCTP on Stellar is real, documented, and testnet ready in both
directions. Passkey smart accounts on Stellar testnet are also documented
with a hosted relayer. Blend on testnet uses a different test token, so
Blend is dropped for the demo. Nothing here blocks the core build.

## 1. CCTP support for Stellar

Stellar is a CCTP domain. Domain ID 27, the same on mainnet and testnet.
Standard Transfer is supported, Fast Transfer is marked not applicable,
upfront fees are not supported from Stellar, and Stellar is not listed as
a Forwarding Service destination. Every listed blockchain is also a CCTP
destination, and a listed mainnet implies its official testnet is
supported, so Base Sepolia and Ethereum Sepolia are valid counterparts.
Source: https://developers.circle.com/crosschain-transfers/supported-blockchains

Stellar testnet CCTP contracts, all domain 27:

| Contract | Address |
| --- | --- |
| TokenMessengerMinter | `CDNG7HXAPBWICI2E3AUBP3YZWZELJLYSB6F5CC7WLDTLTHVM74SLRTHP` |
| MessageTransmitter | `CBJ6MTCKKZG73PMDZCJMSFRD7DQEMI4FKDH7CGDSV4W6FHCRBCQAVVJY` |
| CctpForwarder | `CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ` |

Source: https://developers.circle.com/cctp/references/stellar-contracts

USDC on Stellar testnet: issuer
`GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`, asset code
USDC. Source:
https://developers.circle.com/stablecoins/quickstarts/transfer-usdc-stellar

USDC Stellar Asset Contract on testnet:
`CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`.
Source: https://developers.stellar.org/docs/tokens/cross-chain-transfers

EVM testnet counterparts, same addresses on Base Sepolia (domain 6) and
Ethereum Sepolia (domain 0):

| Contract | Address |
| --- | --- |
| TokenMessengerV2 | `0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA` |
| TokenMessengerWithFees | `0x8745D906D67C346E5eb1aEEED38Eb87F34DF0C0A` |
| MessageTransmitterV2 | `0xE737e5cEBEEBa77EFE34D4aa090756590b1CE275` |
| TokenMinterV2 | `0xb43db544E2c27092c107639Ad201b3dEfAbcF192` |

Source: https://developers.circle.com/cctp/references/contract-addresses

Base Sepolia USDC is `0x036CbD53842c5426634e7929541eC2318f3dCF7e`, as
listed in a Circle quickstart. Source:
https://developers.circle.com/xreserve/tutorials/deposit-from-cctp-blockchains

Attestation API: testnet host `https://iris-api-sandbox.circle.com`.
Fetch with `GET /v2/messages/{sourceDomain}?transactionHash={hash}`.
Fee quotes with `GET /v2/burn/USDC/fees/{sourceDomain}/{destDomain}`,
with `?forward=true` to include the Forwarding Service fee. Sources:
https://developers.circle.com/cctp/references/technical-guide and
https://developers.circle.com/api-reference/cctp/all/get-burn-usdc-fees
and https://developers.stellar.org/docs/tokens/cross-chain-transfers

The messages endpoint returns HTTP 404 until Iris has observed and
processed the burn, so 404 means pending, not failure. Poll at least
5 seconds apart. Rate limit is documented as 40 requests per second in
the technical guide and 35 per second in the troubleshooting guide, with
a 5 minute block and HTTP 429 on breach either way. Treat 429 as a hard
stop for that route. Sources:
https://developers.circle.com/cctp/howtos/resolve-stuck-attestation and
https://developers.circle.com/cctp/references/technical-guide

Fees: for USDC, CCTP charges fees on Fast Transfers only and Standard
Transfers are free as a protocol fee, with a possible standard transfer
fee switch on some chains, so always quote rather than assume. The
`maxFee` parameter caps what the sender accepts; if the actual fee
exceeds it, the burn transaction reverts and no USDC is burned. Do not
hardcode fee values. Source: https://developers.circle.com/cctp/concepts/fees

Live quotes read on Dec 22, 2026, recorded in
`spikes/cctp/probes/read-only-check-output.txt`: Stellar to Base standard
minimumFee 0 basis points; with forwarding, forwardFee about 52304 CCTP
units, about 0.0523 USDC, deducted from the minted amount; Base to
Stellar standard minimumFee 0, fast minimumFee 1.3 basis points. Fees
change, so these numbers are a snapshot, not constants.

Finality: finality threshold 1000 is confirmed (Fast), 2000 is finalized
(Standard). Stellar standard attestation needs 1 block confirmation and
takes about 5 seconds on average. A burn from Stellar attests at the
finalized threshold 2000 even when 1000 is requested, because standard
attestation is already fast. Sources:
https://developers.circle.com/cctp/concepts/finality-and-block-confirmations
and https://developers.stellar.org/docs/tokens/cross-chain-transfers

Decimal conversion: Stellar USDC has 7 decimals, CCTP messages and EVM
USDC use 6. Stellar as source: the burn debits only through the sixth
decimal digit and the seventh digit stays in the account. Example from
Circle: bridging 0.1234567 USDC burns 0.1234560, leaves 0.0000007
behind, message amount is 123456, destination mints 0.123456. Stellar as
destination: the mint scales the 6 decimal amount by 10, so 123456
becomes 1234560 Stellar subunits. Source:
https://developers.circle.com/cctp/references/stellar

## 2. Inbound to Stellar, the checkout leg

Always use `CctpForwarder` when routing CCTP USDC to a Stellar address.
On the source burn, both `mintRecipient` and `destinationCaller` must be
set to the CctpForwarder contract address, as the raw 32 byte payload of
its C strkey. If `destinationCaller` is wrong the forwarder cannot
complete the transfer. If `mintRecipient` is a user or muxed account the
USDC is not sent to the forwarder. In either case Circle states the
funds become permanently stuck and cannot be recovered. This matches the
product brief design exactly. Source:
https://developers.circle.com/cctp/references/stellar

Hook data format is officially documented, so the spike implements it:

| Bytes | Type | Data |
| --- | --- | --- |
| 0 to 23 | bytes24 | Magic, all zero bytes |
| 24 to 27 | uint32 | Version, set to 0 |
| 28 to 31 | uint32 | L, length of forwardRecipient in bytes |
| 32 to 32+L-1 | bytes | forwardRecipient as a Stellar strkey |
| after that | bytes | Optional integrator payload, omit if unused |

The forwardRecipient strkey prefix G, M, or C identifies the recipient
type, so the buyer passkey smart account C address goes here. Anyone may
call `mint_and_forward(message, attestation)` on the forwarder. It
validates the message, extracts the recipient, calls `receive_message`
on MessageTransmitter so USDC mints to the forwarder, then transfers to
the recipient, all atomically. Any failure reverts. Circle does not take
custody in between. Sources:
https://developers.circle.com/cctp/references/stellar and
https://developers.circle.com/cctp/references/stellar-contracts

One API quirk: when a message involves Stellar, the messages endpoint
returns address fields in `decodedMessage` and `decodedMessageBody` as
null, because the API cannot distinguish a Stellar account from a
contract. Parse the raw hex `message` field if those addresses are
needed. Source: https://developers.circle.com/cctp/references/stellar

Inbound timing warning for the demo story: a standard burn from Base
Sepolia or Ethereum Sepolia waits for Ethereum finality, about 65 blocks
and 13 to 19 minutes, before attestation. A fast burn attests in seconds
for a small fee. Checkout copy and the demo script must not promise an
instant cross chain arrival on a standard transfer. Source:
https://developers.circle.com/cctp/concepts/finality-and-block-confirmations

## 3. Outbound from Stellar, the send out leg

Three steps. Burn: call `deposit_for_burn` or
`deposit_for_burn_with_hook` on TokenMessengerMinter. Attest: fetch
`GET /v2/messages/27?transactionHash={hash}` with the Stellar hash as it
is, no 0x prefix. Mint: someone calls `receiveMessage(message,
attestation)` on the destination MessageTransmitterV2. Source:
https://developers.stellar.org/docs/tokens/cross-chain-transfers

Burn arguments: `caller` (Address, must authorise), `amount` (i128, 7
decimal Stellar subunits), `destination_domain` (u32, 6 for Base),
`mint_recipient` (BytesN 32, left pad a 20 byte EVM address with zeros),
`burn_token` (Address, the USDC SAC), `destination_caller` (BytesN 32,
32 zero bytes allow anyone to mint), `max_fee` (i128, 7 decimal
subunits), `min_finality_threshold` (u32, 2000 for standard), and
`hook_data` (Bytes, with hook variant only). Do not call
`deposit_for_burn_with_hook` with empty hook data, the contract rejects
it. Source: https://developers.stellar.org/docs/tokens/cross-chain-transfers

Allowance: TokenMessengerMinter pulls USDC with `transfer_from` on the
USDC SAC, so the caller must first `approve` it as spender for at least
the amount. One Stellar transaction holds one InvokeHostFunctionOp, so
the default flow is two transactions and two signatures. Options for one
signature: a wrapper contract that approves and burns in one invocation,
or a standing allowance with a later expiration ledger, accepting that
the messenger can pull up to the allowance until it expires. The demo
wrapper in the stellar-cctp-demo repository is example code, testnet
only, and needs review before any mainnet use. For Rivelle, a wrapper
inside our own contract is the clean path if outbound sends start from
contract held free balances, since the contract can approve and burn in
one call. Source:
https://developers.stellar.org/docs/tokens/cross-chain-transfers

Mint completion options: mint it yourself with a funded destination
wallet and no extra fee; use the Circle Forwarding Service by putting
the 32 byte `cctp-forward` hook
`0x636374702d666f72776172640000000000000000000000000000000000000000` in
hook_data and leaving destination_caller as zero bytes, so Circle
submits the mint and takes its fee from the minted USDC; or use a third
party relayer. The Forwarding Service does not work when
destination_caller is set. Quote with `?forward=true`, take the 2000
threshold entry, multiply forwardFee by 10 for Stellar subunits, and set
max_fee to protocol plus forwarding fee without a large buffer, because
Circle does not refund an oversized max_fee and upfront fees are not
supported from Stellar. When forwarding completes, the attestation
response shows `forwardState` and `forwardTxHash`, which can lag the
attestation, so poll the same endpoint again. Source:
https://developers.stellar.org/docs/tokens/cross-chain-transfers

Recommendation for the demo outbound proof: use the Forwarding Service.
One Stellar side flow, no destination gas wallet, and the mint hash
comes back from the API. Show the fee and received amount before signing,
per the build brief.

Idempotency and replay: MessageTransmitter enforces message uniqueness
and exposes `is_nonce_used` to check whether a nonce has been processed,
which prevents replay. A second receiveMessage for the same message
cannot mint twice. On our side, the send record in
`spikes/cctp/src/state-machine.mjs` is keyed by idempotency key and
persisted before the burn. Once a burn hash is recorded, retry only
polls attestation or submits and checks the mint. Source for nonce
uniqueness: https://developers.circle.com/cctp/references/stellar-contracts

What retry can safely resume: attestation polling (404 means keep
waiting), mint submission after a revert or drop, forwarding status
polling, and confirmation checks. What retry must never do: submit a
second burn for a send that already holds a burn hash, or for a send
whose burn outcome is unknown after a crash inside the submit window.
That parked state needs a human check of the Stellar account history
first. The state machine encodes both rules and the tests simulate
crashes between steps by reloading the persisted record.

## 4. Passkey smart accounts on Stellar

Smart wallets are contract accounts that hold assets and enforce
authorization in `__check_auth`. Passkeys use WebAuthn, most
authenticators sign with secp256r1, and Stellar has verified that curve
natively since Protocol 21. Registration creates a device keypair and
stores the public key in contract state. Signing requests a WebAuthn
assertion. Verification checks the signature and policy in `__check_auth`.
Source:
https://developers.stellar.org/docs/build/guides/contract-accounts/smart-wallets

Two TypeScript SDKs exist and they are not drop in compatible. Smart
Account Kit deploys OpenZeppelin Smart Account contracts with context
rules, signers, and policies, and the official Stellar guestbook
tutorial is built with it. Passkey Kit ships its own wallet contract with
a flat signer map, and its repository states the contract and SDKs have
not been independently audited. Recommendation: Smart Account Kit plus
OpenZeppelin Smart Account, because the official tutorial proves the
testnet path end to end. Source:
https://developers.stellar.org/docs/build/guides/contract-accounts/smart-wallets

Testnet readiness, from the official tutorial: the one prerequisite is
an API key for the OpenZeppelin Relayer running the Stellar Channels
plugin. The hosted testnet relayer is
`https://channels.openzeppelin.com/testnet` and a free testnet key is
generated at `https://channels.openzeppelin.com/testnet/gen`. The
relayer submits through managed channel accounts and covers fees,
sequence numbers, and source accounts, so buyers never need XLM. The key
must stay server side behind a same origin route such as `/api/send`;
it must never ship to the browser. Smart Account Kit can fund new
testnet wallets through Friendbot, and it resolves a returning passkey to
its smart account through a hosted indexer, defaulting to Mercury, with
IndexedDB as a per browser cache in front. Shared testnet values for the
account Wasm hash and the WebAuthn verifier address come prefilled in
the tutorial template. Sources:
https://developers.stellar.org/docs/build/apps/guestbook/passkeys-prerequisites
and https://developers.stellar.org/docs/build/apps/guestbook/setup-passkeys

Signup and login shape: `account.createWallet()` runs the WebAuthn
ceremony, deploys a fresh smart account with the passkey public key as
initial signer, submits through the relayer route, and can top up testnet
XLM. `account.connectWallet({ prompt: true })` shows the passkey picker
and resolves the account, verifying provenance, code, and that the
passkey is still a live signer. After signing, the kit re-simulates
because a WebAuthn signature is larger than the placeholder, so resource
fees change before submission. Source:
https://developers.stellar.org/docs/build/apps/guestbook/frontend

Browser and phone constraints:

- WebAuthn needs a secure context. Passkeys only work over HTTPS, with
  localhost as the usual development exception in browsers. A phone demo
  therefore needs a real HTTPS origin, not a LAN address or plain HTTP
  preview. Source:
  https://developers.stellar.org/docs/build/apps/guestbook/setup-passkeys
  for the app shape, and the Stellar embedded wallets guide states the
  HTTPS requirement plainly:
  https://developers.stellar.org/docs/platforms/stellar-disbursement-platform/admin-guide/embedded-wallets
- The relying party is bound to the origin. The kit takes an `rpName`
  label shown in the authenticator prompt. A passkey created on one
  origin will not sign on another origin, so the demo origin must be
  chosen once and kept stable. Changing preview URLs mid build strands
  the demo account. The rpId value itself is derived from the origin by
  WebAuthn; the Stellar tutorial configures `rpName`, and a separate
  rpId setting was not found in the pages checked.
- The relayer key needs a server route, so a purely static page cannot
  sponsor fees. The demo needs one small server endpoint, or buyers pay
  their own fees from a funded account, which breaks the no XLM story.
- A smart wallet cannot pay its own transaction fees, so fee sponsorship
  is a required design choice, not an extra. Alternatives named by
  Stellar docs are fee bump transactions and sponsored reserves. Source:
  https://developers.stellar.org/docs/build/guides/contract-accounts/smart-wallets
- Returning login depends on the indexer. With discovery off, login
  fails on any device that has not seen the passkey before. Keep the
  hosted indexer on for the demo. Source:
  https://developers.stellar.org/docs/build/apps/guestbook/passkeys-prerequisites
- Dismissed passkey prompts surface as different exception names per
  browser and platform. Treat dismissal as a quiet cancel, not an error
  banner. Source:
  https://developers.stellar.org/docs/build/apps/guestbook/setup-passkeys

Not found in the official pages checked: a Rivelle ready hosted
checkout, account recovery flow, or second signer flow. The product
brief already puts recovery after the first working path. Treat recovery
as unbuilt until proven.

## 5. Blend v2.1 testnet asset check

Verdict: drop Blend for the testnet demo.

Evidence: the checkout and CCTP USDC on Stellar testnet is the Circle
asset, issuer `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`,
SAC `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`. Sources in
section 1. Blend testnet pools lend a separate test token called
BlendUSDC, contract `CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU`,
obtained from the faucet at testnet.blend.capital. DeFindex, whose
strategies lend into Blend v2 and Blend v2.1 testnet pools, states
plainly that BlendUSDC is not regular USDC and that Blend testnet pools
use their own test USDC because real Circle USDC does not support large
amount minting on Stellar testnet. Sources:
https://docs.defindex.io/integration-guide/creating-a-defindex-vault and
https://hackathons.defindex.io/

Official Blend material checked points testnet contract addresses to the
blend-utils repository testnet contracts file and does not state that a
testnet pool takes Circle USDC. No official Blend page found says the
v2.1 testnet pool uses the Circle asset. Pointer source:
https://github.com/blend-capital/blend-utils/blob/main/testnet.contracts.json

The token contracts differ, `CAQCFV...` against `CBIELT...`, so they are
not the same asset and a vault holding Circle USDC cannot deposit into
that pool without a swap, which the brief forbids by requiring the same
asset. On mainnet the picture differs, since Circle USDC there is
`CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75`, but the demo
is testnet. Blend stays out. If time remains after every earlier proof,
revisit only with a pool whose reserve asset contract equals the
checkout SAC, verified on chain.

## 6. Read only checks actually run

Script: `spikes/cctp/probes/read-only-check.mjs`. Output:
`spikes/cctp/probes/read-only-check-output.txt`. Run Dec 22, 2026. No
keys, no transactions.

- Iris sandbox fee quote Stellar to Base: HTTP 200, standard minimumFee
  0 basis points.
- Same route with forwarding: HTTP 200, forwardFee low and med 52304,
  high 52487 CCTP units.
- Iris sandbox fee quote Base to Stellar: HTTP 200, fast minimumFee 1.3
  basis points, standard 0.
- Horizon testnet asset query for USDC with the Circle issuer: HTTP 200,
  one record, credit_alphanum4, auth_revocable true, auth_required
  false, clawback disabled.
- Soroban testnet RPC getHealth: HTTP 200, status healthy, latest ledger
  6381762 at probe time.
- Soroban testnet RPC getLatestLedger: HTTP 200, protocol version 30.

No transaction was sent. A full safe testnet flow needs funded accounts
on two chains plus SDK signing code, which is the next step below, not
something to improvise inside a research spike.

## 7. Fallback plan

If passkey blocks: demo checkout with a testnet keypair signer, labelled
plainly on screen as a testnet keypair standing in for the passkey smart
account. Keep the buyer address a contract shaped account where
possible, keep the same payment call, and state in the write up that
passkey account creation is documented and testnet ready but was not the
path shown. Never present a keypair demo as a passkey demo.

If CCTP blocks: the core demo stays clean. Show cross chain as a
documented route with the state machine proof, the hook builder tests,
the live fee quotes, and the exact blocker with evidence. Do not fake a
hash, do not show a mock transfer as a real one, and keep the inbound
design point that funds land in the buyer account so an expired order
strands nothing.

Order of cutting if time runs short, per the brief: Blend first (already
dropped), then outbound send, then inbound cross chain, never the core
cover, dispute, and vault proofs.

## 8. Next steps for real testnet proofs

Inbound proof, Base Sepolia to Stellar testnet:

1. Create a Stellar testnet buyer account, ideally the passkey smart
   account, else a funded G account for the first proof. Add a USDC
   trustline for a G account. Fund XLM from Friendbot.
2. Create a Base Sepolia wallet in an ignored local env file. Fund Base
   Sepolia ETH from a faucet and testnet USDC from the Circle faucet.
   Never print the private key. Report only the public address.
3. Quote fees for domain 6 to 27. Choose fast for the demo clock or
   standard with the 13 to 19 minute wait stated plainly.
4. Approve TokenMessengerV2 or TokenMessengerWithFees to spend USDC,
   then call depositForBurnWithHook with destinationDomain 27,
   mintRecipient and destinationCaller both the CctpForwarder raw
   payload from `inboundBurnParams`, and hookData naming the buyer
   account. Use a tiny amount first, for example 1 USDC.
5. Poll `GET /v2/messages/6?transactionHash={hash}` every 5 seconds or
   slower until complete.
6. Call `mint_and_forward(message, attestation)` on the testnet
   CctpForwarder through a Soroban client. Anyone can submit this.
7. Verify the buyer balance rose by the minted amount in 7 decimal
   subunits, and record both transaction hashes with explorer links.

Outbound proof, Stellar testnet to Base Sepolia:

1. Fund a Stellar testnet account with XLM and Circle testnet USDC.
   Testnet USDC sourcing is the known friction: Circle faucet coverage
   for Stellar testnet was not confirmed in the pages checked, so verify
   the faucet route first, or fund the Stellar side from the inbound
   proof above, which is the elegant order. Do inbound first.
2. Quote `GET /v2/burn/USDC/fees/27/6?forward=true`, take the 2000
   entry, compute max_fee with `maxFeeStellarUnits`.
3. Validate the destination address with `validateEvmAddress`, show the
   wrong address warning, the fee, and the received amount.
4. Persist the send record with an idempotency key before signing.
5. Approve the USDC SAC spender, then call
   `deposit_for_burn_with_hook` with the cctp-forward hook and zero
   destination_caller. Record the burn hash immediately.
6. Poll attestation, then keep polling the same endpoint for
   forwardState COMPLETE and forwardTxHash.
7. Verify the Base Sepolia balance and record both hashes.

Passkey proof:

1. Pick one stable HTTPS origin for the demo and keep it.
2. Generate a free OpenZeppelin Channels testnet key, store it server
   side only, and expose a same origin submission route.
3. Wire Smart Account Kit with the tutorial testnet values, create a
   wallet on a phone, fund it, and run one checkout payment call through
   `signAndSubmit`.
4. Test returning login in a fresh browser profile to prove the indexer
   path, and test prompt dismissal handling.
