# Rivelle evidence matrix

One row per demo story, then the full recorded transaction list. Source:
`docs/proof-run.log` from the Dec 22, 2026 Stellar testnet proof run.
Contract, token and headline hashes: `docs/deployments.md` is the single
source of truth. Verify every hash with no keys:

    cd scripts && node verify-proof.mjs

Expected final line: `verified 42 of 42`.

Amounts below are demo token units as recorded in the proof log and
checklist. The demo token is labelled TESTUSD, issued for this proof. It
is not Circle USDC.

## Story evidence

| Story | Expected result | Proof | Status |
| --- | --- | --- | --- |
| Merchant application and approval delay | Apply, review, approve, early activation refused, delay passes, bond posted, merchant active | apply [e0d9580a5091...](https://stellar.expert/explorer/testnet/tx/e0d9580a50919f03b85f843d8aecca34ef328b80e2a16c21aebb2beba531a2d6), approve [304eff281948...](https://stellar.expert/explorer/testnet/tx/304eff281948a967afc63c4995f01fce743d8fc4aec4d1e8433e7bebe2e92668), activate [e7fccea5fb8e...](https://stellar.expert/explorer/testnet/tx/e7fccea5fb8ea85270bd2bcb65f1ffd438ddeec73b8fc48444959e786cf203d2). Early activation refusal is a simulation failure in the log, contract error 19 DeadlineNotReached, so it has no transaction hash by design | Proved on testnet |
| Instant payout with full reserve | Buyer pays 100, merchant receives 98 at once after the 2 fee, reserve is 20 bond plus 80 vault, merchant room falls to 90 under the 170 limit | pay_one [dbc83f504678...](https://stellar.expert/explorer/testnet/tx/dbc83f50467857d75cda263ea1b1ed4eabbd72a838e4184a4be550364292fced), room read in log after payment | Proved on testnet |
| Reserved withdrawal refused | While payment one is open, withdrawing reserved bond fails and no money moves | Simulation failure in the log, contract error 14 InsufficientBond, no transaction hash by design. Unit test `reserved_money_cannot_be_withdrawn` covers bond and shares | Proved by simulation refusal plus unit test |
| Dispute won, bond first | Buyer disputes, merchant answers, arbiter rules full refund, buyer claims 105 including returned deposit, arbiter claims merchant deposit | open [9e690825c08d...](https://stellar.expert/explorer/testnet/tx/9e690825c08d5012728fe520ab8edf121c9b2f89c88377e7b1b7fa41179aaa22), answer [eb84525b099e...](https://stellar.expert/explorer/testnet/tx/eb84525b099e11df44432a9c482fa25d8afa8b9b2288e1bb567204ba2735a2e1), rule [e8c88f4e757d...](https://stellar.expert/explorer/testnet/tx/e8c88f4e757d5a9c2a7ad6f2995e9f0db897e8188bbffe19111551540d119fdd), buyer claim [4c15dc7e5981...](https://stellar.expert/explorer/testnet/tx/4c15dc7e5981d71cd609973a173c59dbd90c6db50d8e3a3c70de99ab09f3a9e1) | Proved on testnet |
| False claim costs the deposit | Second dispute ruled no refund, buyer deposit pays arbiter, merchant deposit returns | rule_no_refund [7512b5492c87...](https://stellar.expert/explorer/testnet/tx/7512b5492c87d91350155801a945dcebef089ed31b721d2b7af55d9de673be09), arbiter claim [1d71dfd6da6d...](https://stellar.expert/explorer/testnet/tx/1d71dfd6da6d484fd81e641c4a7aeacc92ed48db233a323059736976bee24292), merchant claim [953caedac586...](https://stellar.expert/explorer/testnet/tx/953caedac586723d54648ca22fc7a6488d686be62dc30f55251261bd1c37762a) | Proved on testnet |
| Silent merchant loses | Third dispute gets no answer, after response deadline buyer wins by default and claims 105 | silent_win [053ea6560184...](https://stellar.expert/explorer/testnet/tx/053ea6560184e3382fde73741392972a7333e37eda41d25e168a8b5b5d555077), buyer claim [f4624e8a5124...](https://stellar.expert/explorer/testnet/tx/f4624e8a5124554e3647493460a5f374a068ce140cd22e49a8ede66d03d3486d) | Proved on testnet |
| Collusion cap refusal | Vault losses of 160 under a 170 limit leave room of 10, so the next 100 payment is refused | Room read of 10 in the log, order four created [d69f2262fbcc...](https://stellar.expert/explorer/testnet/tx/d69f2262fbccce90c4b82e10b67a01f22015e9c707fb8df25b19ade44907c835), payment refusal is a simulation failure in the log, contract error 15 InsufficientCover, no transaction hash by design. Unit test `loss_counted_limit_blocks_collusion_repeat` | Proved by simulation refusal plus unit test |
| Exit queue payout | Depositor requests exit, claims 423 as reserves are free, queued shares back no new cover while waiting | request_exit [209650ac267b...](https://stellar.expert/explorer/testnet/tx/209650ac267b5dd9d1a8c044098ea37c658161335d2d308f95ac17cbf560b022), claim_exit [48da85b24e62...](https://stellar.expert/explorer/testnet/tx/48da85b24e62b495ff2945b3e9a58578886b473844a2e89e8aac4f94bddbbaf4) | Proved on testnet |
| Free bond withdrawal | Merchant withdraws free bond of 105 after stories settle | withdraw_free_bond [72d7546cf012...](https://stellar.expert/explorer/testnet/tx/72d7546cf012017079c3b6bed2ea524687ce754f13a8f80b1f2fbdb8e3cb8f75) | Proved on testnet |
| CCTP payment in from another chain | Buyer USDC arrives through CctpForwarder into buyer account, then authorised payment settles | No transaction yet. Spike code and verified facts only | Roadmap |
| CCTP send out to another chain | Free money burns on Stellar, attestation tracked, mint on destination, retry never burns twice | No transaction yet. State machine tests only | Roadmap |
| Passkey checkout | Buyer pays through payment link with passkey smart account, relayer sponsors fees | No transaction yet. Web demo has a labelled passkey attempt with fallback | Roadmap |

## Full recorded transaction list, 42 transactions

Labels are the exact labels from `docs/proof-run.log`. Story text is a
plain reading of the label and the log section it sits in. Nothing here
is renamed or invented.

| # | Story | Log label | Transaction | Status |
| --- | --- | --- | --- | --- |
| 1 | Setup: manager trustline for demo token | `trustline_manager` | [de4f9da15f97...](https://stellar.expert/explorer/testnet/tx/de4f9da15f9735aafe619113d70d8e4e6ef5e5d926ab880c9de0034c1fd7a1fb) | SUCCESS |
| 2 | Setup: merchant trustline | `trustline_merchant` | [d75301b11e85...](https://stellar.expert/explorer/testnet/tx/d75301b11e85804b81ed6949dfd104eb936da759c61cab7813db639a8b52e0e4) | SUCCESS |
| 3 | Setup: buyer trustline | `trustline_buyer` | [3ba917d93822...](https://stellar.expert/explorer/testnet/tx/3ba917d938225c5a5e06c8275b688775ae303be9de1ca9aba9e4f8590f55b597) | SUCCESS |
| 4 | Setup: arbiter trustline | `trustline_arbiter` | [28fd58c7ea27...](https://stellar.expert/explorer/testnet/tx/28fd58c7ea279fb983568e6901a0b54174d014af83325b8873b1c9ec68fe0c6a) | SUCCESS |
| 5 | Setup: backup arbiter trustline | `trustline_backup` | [11c7f7b97af3...](https://stellar.expert/explorer/testnet/tx/11c7f7b97af3f7cfdd5ca9363c8b9fd1fd75edd13f409217322c355363c1fe28) | SUCCESS |
| 6 | Setup: depositor trustline | `trustline_depositor` | [f77b1640a300...](https://stellar.expert/explorer/testnet/tx/f77b1640a300fcccebb3aa6649eb990e479f5e24369c4d740ee4abf6dd3b3ddf) | SUCCESS |
| 7 | Setup: demo token minted to depositor | `mint_depositor` | [d9f408d5ac1e...](https://stellar.expert/explorer/testnet/tx/d9f408d5ac1ebe96fb009138d7b71aa14683f57cac0854deb1ac4d00adf901f6) | SUCCESS |
| 8 | Setup: demo token minted to merchant | `mint_merchant` | [642cc2d1595d...](https://stellar.expert/explorer/testnet/tx/642cc2d1595d664f5a42a52d82a40a7ca63fef0c3e504ec788f66a619b49ff91) | SUCCESS |
| 9 | Setup: demo token minted to buyer | `mint_buyer` | [22bcae7ce2fc...](https://stellar.expert/explorer/testnet/tx/22bcae7ce2fcaecc7542548c9b10224a6c4ba88f33bde884bd4ee28b6720915c) | SUCCESS |
| 10 | Deploy: contract wasm uploaded | `upload_wasm` | [bfb5d16bb5e1...](https://stellar.expert/explorer/testnet/tx/bfb5d16bb5e1c0872b737db137ca9d041bcdab67025c1264e4a16a8396a8627d) | SUCCESS |
| 11 | Deploy: Rivelle contract created | `deploy_contract` | [e6379540a5be...](https://stellar.expert/explorer/testnet/tx/e6379540a5bec5901c309cd2bba3f47d7b0094ab440b3c0af2317335cbc7dace) | SUCCESS |
| 12 | Deploy: admin and token set once | `init` | [a310adc3b74b...](https://stellar.expert/explorer/testnet/tx/a310adc3b74b368b088c75f19dbf66cfd582097edeabe725d567cc5af6a720a7) | SUCCESS |
| 13 | Vault: vault 1 created by manager | `create_vault` | [8d3b82339672...](https://stellar.expert/explorer/testnet/tx/8d3b8233967227cbdcc12266fe24ed68885df72083b0d23ceb436138fb86fa48) | SUCCESS |
| 14 | Vault: depositor funded the vault | `deposit` | [2e4a2b4afa9f...](https://stellar.expert/explorer/testnet/tx/2e4a2b4afa9f69428a37d151c7cb98df541ed4addfb07c6e5b4a122d312a1728) | SUCCESS |
| 15 | Merchant application: submitted | `apply` | [e0d9580a5091...](https://stellar.expert/explorer/testnet/tx/e0d9580a50919f03b85f843d8aecca34ef328b80e2a16c21aebb2beba531a2d6) | SUCCESS |
| 16 | Merchant application: manager review | `review` | [1a6a96d8d221...](https://stellar.expert/explorer/testnet/tx/1a6a96d8d22149f8ce43a134fcd947f2eab847d3a510be94b45e8e8a72a3e18c) | SUCCESS |
| 17 | Merchant application: approved with delay | `approve` | [304eff281948...](https://stellar.expert/explorer/testnet/tx/304eff281948a967afc63c4995f01fce743d8fc4aec4d1e8433e7bebe2e92668) | SUCCESS |
| 18 | Merchant application: bond posted | `post_bond` | [05a3228994d5...](https://stellar.expert/explorer/testnet/tx/05a3228994d5b09806ef7fa7386043d73236018fc0975cb306f4382f31db6f02) | SUCCESS |
| 19 | Merchant application: activated after delay | `activate` | [e7fccea5fb8e...](https://stellar.expert/explorer/testnet/tx/e7fccea5fb8ea85270bd2bcb65f1ffd438ddeec73b8fc48444959e786cf203d2) | SUCCESS |
| 20 | Payment one: order created | `create_order_one` | [83d179d6acee...](https://stellar.expert/explorer/testnet/tx/83d179d6aceec47f1f3eb282f32cbeeb4e9fbf042ab19d7b404e352721344da7) | SUCCESS |
| 21 | Payment one: instant payout, full reserve | `pay_one` | [dbc83f504678...](https://stellar.expert/explorer/testnet/tx/dbc83f50467857d75cda263ea1b1ed4eabbd72a838e4184a4be550364292fced) | SUCCESS |
| 22 | Dispute one: buyer opened with deposit | `open_dispute_one` | [9e690825c08d...](https://stellar.expert/explorer/testnet/tx/9e690825c08d5012728fe520ab8edf121c9b2f89c88377e7b1b7fa41179aaa22) | SUCCESS |
| 23 | Dispute one: merchant answered with deposit | `answer_one` | [eb84525b099e...](https://stellar.expert/explorer/testnet/tx/eb84525b099e11df44432a9c482fa25d8afa8b9b2288e1bb567204ba2735a2e1) | SUCCESS |
| 24 | Dispute one: full refund ruled, bond first | `rule_full_refund` | [e8c88f4e757d...](https://stellar.expert/explorer/testnet/tx/e8c88f4e757d5a9c2a7ad6f2995e9f0db897e8188bbffe19111551540d119fdd) | SUCCESS |
| 25 | Dispute one: buyer claimed 105 | `buyer_claim` | [4c15dc7e5981...](https://stellar.expert/explorer/testnet/tx/4c15dc7e5981d71cd609973a173c59dbd90c6db50d8e3a3c70de99ab09f3a9e1) | SUCCESS |
| 26 | Dispute one: arbiter claimed merchant deposit | `arbiter_claim` | [21460ffa7a6e...](https://stellar.expert/explorer/testnet/tx/21460ffa7a6e14cf98cb2908a87272ba504c651d1785dcc772ac254a0e43d790) | SUCCESS |
| 27 | Payment two: order created | `create_order_two` | [88c9867c8003...](https://stellar.expert/explorer/testnet/tx/88c9867c8003f0b9871f486e127968a06a05b3b15c8cc179ae6b8a8cdf750d35) | SUCCESS |
| 28 | Payment two: paid with full reserve | `pay_two` | [bf8a8418c83e...](https://stellar.expert/explorer/testnet/tx/bf8a8418c83e3fc7b05cc66cae6035294c99e7fe73e59460b9b8216de02d16e3) | SUCCESS |
| 29 | False claim: buyer opened dispute | `open_dispute_two` | [98999687828f...](https://stellar.expert/explorer/testnet/tx/98999687828fa79668a93fdcb303c6c97b70cb576cc42ac534bfc14884db542c) | SUCCESS |
| 30 | False claim: merchant answered | `answer_two` | [0a47b9012f12...](https://stellar.expert/explorer/testnet/tx/0a47b9012f1217882451a4778f4072dc03cde2b712a723fc3a747339a46c5f98) | SUCCESS |
| 31 | False claim: ruled no refund | `rule_no_refund` | [7512b5492c87...](https://stellar.expert/explorer/testnet/tx/7512b5492c87d91350155801a945dcebef089ed31b721d2b7af55d9de673be09) | SUCCESS |
| 32 | False claim: arbiter claimed buyer deposit | `arbiter_claim_two` | [1d71dfd6da6d...](https://stellar.expert/explorer/testnet/tx/1d71dfd6da6d484fd81e641c4a7aeacc92ed48db233a323059736976bee24292) | SUCCESS |
| 33 | False claim: merchant deposit returned | `merchant_claim_two` | [953caedac586...](https://stellar.expert/explorer/testnet/tx/953caedac586723d54648ca22fc7a6488d686be62dc30f55251261bd1c37762a) | SUCCESS |
| 34 | Payment three: order created | `create_order_three` | [d390eebc7cdc...](https://stellar.expert/explorer/testnet/tx/d390eebc7cdc34bc346ae46850b020dbeabc628541db2aeb1b75957a1e20463b) | SUCCESS |
| 35 | Payment three: paid with full reserve | `pay_three` | [a7cf5a592ca8...](https://stellar.expert/explorer/testnet/tx/a7cf5a592ca8bc48c2e1fe6909cbbb640e20bdb1d1b3633996fe513c70d1668c) | SUCCESS |
| 36 | Silent merchant: buyer opened dispute | `open_dispute_three` | [7e77b7856131...](https://stellar.expert/explorer/testnet/tx/7e77b7856131645895c5337371785fc848495a54fa3e85a20b3f818d53ce4c29) | SUCCESS |
| 37 | Silent merchant: default win after deadline | `silent_win` | [053ea6560184...](https://stellar.expert/explorer/testnet/tx/053ea6560184e3382fde73741392972a7333e37eda41d25e168a8b5b5d555077) | SUCCESS |
| 38 | Silent merchant: buyer claimed 105 | `buyer_claim_three` | [f4624e8a5124...](https://stellar.expert/explorer/testnet/tx/f4624e8a5124554e3647493460a5f374a068ce140cd22e49a8ede66d03d3486d) | SUCCESS |
| 39 | Collusion cap: order four created | `create_order_four` | [d69f2262fbcc...](https://stellar.expert/explorer/testnet/tx/d69f2262fbccce90c4b82e10b67a01f22015e9c707fb8df25b19ade44907c835) | SUCCESS |
| 40 | Exit queue: depositor requested exit | `request_exit` | [209650ac267b...](https://stellar.expert/explorer/testnet/tx/209650ac267b5dd9d1a8c044098ea37c658161335d2d308f95ac17cbf560b022) | SUCCESS |
| 41 | Exit queue: depositor claimed 423 | `claim_exit` | [48da85b24e62...](https://stellar.expert/explorer/testnet/tx/48da85b24e62b495ff2945b3e9a58578886b473844a2e89e8aac4f94bddbbaf4) | SUCCESS |
| 42 | Bond: free bond withdrawn | `withdraw_free_bond` | [72d7546cf012...](https://stellar.expert/explorer/testnet/tx/72d7546cf012017079c3b6bed2ea524687ce754f13a8f80b1f2fbdb8e3cb8f75) | SUCCESS |


## Refusals with no hash, recorded in the log

These are simulation failures before submission. A refused call that
never reaches the ledger has no transaction hash, and inventing one
would be fake proof. Each refusal names the contract error instead.

| Refusal | Log line | Contract error |
| --- | --- | --- |
| Early merchant activation | `activate_too_early_refused simulation_failed` | 19 DeadlineNotReached |
| Reserved bond withdrawal | `withdraw_reserved_bond_refused simulation_failed` | 14 InsufficientBond |
| Collusion cap payment | `pay_four_refused simulation_failed` | 15 InsufficientCover |

Error meanings are defined in `contracts/rivelle/src/lib.rs` and listed
in `docs/contract-interface.md`.
