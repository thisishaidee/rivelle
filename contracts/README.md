# Rivelle contract

One Soroban contract for the Stellar testnet demo: vault shares with an exit
queue, merchant application with an approval delay, fully reserved payments
with instant merchant payout, and disputes where the merchant bond pays first
and the vault pays second.

Design notes, sources and known gaps: `../docs/contract-notes.md`.

## Build and test

```sh
export PATH="$HOME/.cargo/bin:$HOME/.local/bin:$PATH"
cargo test
stellar contract build
```

Rust workspace with one member, `rivelle`. `soroban-sdk` 30.1.0, wasm target
`wasm32v1-none`. Build the wasm with `stellar contract build`, not plain
cargo, as soroban-sdk 28 and later require the CLI spec step.

## Entry points

Setup and admin: constructor `__constructor(admin, token)` runs inside
the deploy transaction, so admin and token cannot be front run.
`set_paused(paused)`, `get_admin`, `get_token`, `is_paused`. Pause blocks
new payments only. The token is the USDC Stellar Asset Contract address.
Test token faucet: `fund_faucet(funder, amount)`, `claim_faucet(who)`
once per address, `faucet_pool`, `faucet_claimed(who)`.

Vault: `create_vault(manager, profile_hash)`, `deposit(vault, depositor,
amount)`, `withdraw(vault, depositor, shares)`,
`request_exit(vault, depositor, shares)`, `claim_exit(vault, depositor)`.

Merchant: `apply(vault, merchant, profile_hash, requested_limit,
bond_offered)`, `review_application`, `approve_merchant` with limit, bond bps,
fee bps, dispute window, response, ruling period and both arbiters,
`reject_merchant` with a reason hash, `activate_merchant` after the delay,
`suspend_merchant`, `resume_merchant`, `set_limit`, `apply_pending_limit`,
`post_bond`, `withdraw_bond`.

Orders and disputes: `create_order(vault, merchant, amount, reference_hash,
expiry)`, `pay(order, buyer)`, `open_dispute(payment, buyer, evidence_hash)`,
`answer_dispute(payment, merchant, evidence_hash, from_free_bond)`,
`claim_silent_win(payment)`, `rule(payment, arbiter, award)`,
`claim_lapsed(payment)` refunds the buyer in full when both arbiters miss, `voluntary_refund(payment, merchant, amount)`,
`close_expired(payment)`, `claim(who)` for claimable refunds and arbiter pay.

Reads: `get_vault`, `get_merchant`, `get_order`, `get_payment`,
`shares_balance`, `queued_balance`, `claimable_balance`, `available_cover`,
`merchant_room`, `preview_deposit`, `preview_withdraw`. Keeper lifetime
helpers: `bump_payment`, `bump_vault`, `bump_merchant`.

Amounts are i128 base units. Stellar USDC has 7 decimals, so 1 USDC is
10_000_000 units. Local and testnet only, no real money.
