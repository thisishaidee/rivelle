# Decision log

Dec 22, 2026. Haidee approved building the recommended first version, plus merchant application to a vault and sending funds out to another chain. Local and testnet only. No spend, no public deploy, no GitHub push, no submission without his separate approval.

Dec 22, 2026. Rivelle is a two person team, Haidee and Shay xn in a contributor role. Do not frame it as a solo build. Muse pairing completed on Dec 22, 2026. The brief, task list and proof checklist are prepared as the sharing packet, pending Haidee confirming what may be shared with Shay xn and shay.

Scope order locked: cover engine, vault shares and exit queue, merchant application, disputes, passkey checkout through a payment link, one merchant page, one manager page, cross chain payment in, sending funds out, Blend only if the same USDC asset is confirmed.

Blend dropped. Official sources show Blend testnet pools lend BlendUSDC, a separate test token, not Circle USDC. That fails the same asset rule in the brief. See docs/cctp-passkey-notes.md.

One Soroban contract holds bonds, vault money, applications, payments and disputes for the demo. Simpler to prove, one contract ID for judges.

Demo token for the core proof will be a clearly labelled test asset with seven decimals if Circle testnet USDC cannot be obtained cleanly. The CCTP legs use real Circle testnet USDC. The README must say which is which.

Web demo ships as a labelled simulation first, wired to the contract after testnet deployment. No fake hashes, balances or contract IDs anywhere.

Passkey path is Smart Account Kit with a Channels relayer key kept server side, on one stable HTTPS origin. If it blocks, checkout falls back to a labelled testnet keypair signer and the blocker is reported plainly.

CCTP inbound uses the CctpForwarder with mint recipient and destination caller both set to the forwarder and the buyer account in hook data. Outbound uses deposit_for_burn with forwarding service where possible. A send retry can never burn twice.

Dispute deposit is 5 percent of price, at least 1 USDC and at most 25 USDC, fixed in the payment terms.

Dec 22, 2026. Product name locked: Rivelle. Haidee chose it after a collision check found Rivelle Harmony Pay Limited registered for payment services and virtual currency dealing in Canada, Banque Rivelle presenting as a French online bank, and other Rivelle uses in banking templates and apps. Risk was stated plainly and Haidee said lock Rivelle anyway. Earlier working name was Recourse. Use Rivelle in interface, README, repository and submission.

Dec 22, 2026. Haidee confirmed Mover will push Rivelle to his GitHub later. Not pushed yet. Shay xn documentation approach confirmed: proof led README, evidence matrix, one source of truth, verify with no keys, invariants, limits, architecture, no invented numbers, roadmap labels.

Dec 22, 2026. Shay xn GitHub username is devshaydez for contributor access once Rivelle repo is pushed to Haidee GitHub later.

Dec 22, 2026. Haidee approved pushing Rivelle now to public repo https://github.com/thisishaidee/rivelle and inviting devshaydez as contributor. No public deploy or submission approval is implied.

Dec 22, 2026. Shay xn accepted the contributor invite and pushed the React and Vite frontend to main at commit 9781f85c2237ba0f5a9b75f534325f5f15906932. Core, contracts, docs, proof log and verify script are pushed without overwriting his web folder.
