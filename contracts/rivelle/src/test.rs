use super::*;
use soroban_sdk::testutils::{Address as _, Ledger as _};
use soroban_sdk::token::{StellarAssetClient, TokenClient};

const U: i128 = ONE_USDC;
const WINDOW: u64 = 3_600;
const RESPONSE: u64 = 3_600;
const RULING: u64 = 3_600;
const DELAY: u64 = WINDOW + RESPONSE + 2 * RULING;

struct Fix {
    env: Env,
    contract_id: Address,
    token_id: Address,
    admin: Address,
    manager: Address,
    merchant: Address,
    buyer: Address,
    depositor: Address,
    arbiter: Address,
    backup: Address,
    stranger: Address,
}

impl Fix {
    fn new() -> Self {
        let env = Env::default();
        env.mock_all_auths();
        env.ledger().set_timestamp(1_000_000);
        let admin = Address::generate(&env);
        let issuer = Address::generate(&env);
        let token_id = env.register_stellar_asset_contract_v2(issuer).address();
        let contract_id = env.register(Rivelle, (admin.clone(), token_id.clone()));
        let fix = Fix {
            manager: Address::generate(&env),
            merchant: Address::generate(&env),
            buyer: Address::generate(&env),
            depositor: Address::generate(&env),
            arbiter: Address::generate(&env),
            backup: Address::generate(&env),
            stranger: Address::generate(&env),
            env,
            contract_id,
            token_id,
            admin,
        };
        for who in [
            fix.manager.clone(),
            fix.merchant.clone(),
            fix.buyer.clone(),
            fix.depositor.clone(),
            fix.arbiter.clone(),
            fix.backup.clone(),
            fix.stranger.clone(),
        ] {
            fix.mint(&who, 1_000_000 * U);
        }
        fix
    }

    fn client(&self) -> RivelleClient<'_> {
        RivelleClient::new(&self.env, &self.contract_id)
    }

    fn token(&self) -> TokenClient<'_> {
        TokenClient::new(&self.env, &self.token_id)
    }

    fn mint(&self, who: &Address, amount: i128) {
        StellarAssetClient::new(&self.env, &self.token_id).mint(who, &amount);
    }

    fn balance(&self, who: &Address) -> i128 {
        self.token().balance(who)
    }

    fn now(&self) -> u64 {
        self.env.ledger().timestamp()
    }

    fn advance(&self, secs: u64) {
        let t = self.now() + secs;
        self.env.ledger().set_timestamp(t);
    }

    fn hash(&self, n: u8) -> BytesN<32> {
        BytesN::from_array(&self.env, &[n; 32])
    }

    /// Vault with a deposit, merchant approved on default terms (20
    /// percent bond, 2 percent fee), bond posted, delay served, active.
    fn active_vault(&self, deposit: i128, bond: i128, limit: i128) -> u64 {
        self.active_vault_terms(deposit, bond, limit, 2_000, 200)
    }

    fn active_vault_terms(
        &self,
        deposit: i128,
        bond: i128,
        limit: i128,
        bond_bps: u32,
        fee_bps: u32,
    ) -> u64 {
        let client = self.client();
        let vault_id = client.create_vault(&self.manager, &self.hash(1));
        if deposit > 0 {
            client.deposit(&vault_id, &self.depositor, &deposit);
        }
        client.apply(
            &vault_id,
            &self.merchant,
            &self.hash(2),
            &limit,
            &bond,
        );
        client.review_application(&vault_id, &self.manager, &self.merchant);
        client.approve_merchant(
            &vault_id,
            &self.manager,
            &self.merchant,
            &limit,
            &bond_bps,
            &fee_bps,
            &WINDOW,
            &RESPONSE,
            &RULING,
            &self.arbiter,
            &self.backup,
        );
        if bond > 0 {
            client.post_bond(&vault_id, &self.merchant, &bond);
        }
        self.advance(DELAY);
        client.activate_merchant(&vault_id, &self.merchant);
        vault_id
    }

    fn pay_new(&self, vault_id: u64, amount: i128) -> u64 {
        let client = self.client();
        let order_id = client.create_order(
            &vault_id,
            &self.merchant,
            &amount,
            &self.hash(3),
            &(self.now() + 100_000),
        );
        client.pay(&order_id, &self.buyer)
    }

    fn dispute(&self, payment_id: u64) {
        self.client()
            .open_dispute(&payment_id, &self.buyer, &self.hash(4));
    }

    fn answer(&self, payment_id: u64) {
        self.client()
            .answer_dispute(&payment_id, &self.merchant, &self.hash(5), &false);
    }
}

#[test]
fn full_reserve_and_instant_payout() {
    let fix = Fix::new();
    let vault_id = fix.active_vault(500 * U, 100 * U, 1_000 * U);
    let merchant_before = fix.balance(&fix.merchant);
    let buyer_before = fix.balance(&fix.buyer);
    let payment_id = fix.pay_new(vault_id, 100 * U);

    // Merchant paid at once: 100 less the 2 percent fee.
    assert_eq!(fix.balance(&fix.merchant), merchant_before + 98 * U);
    assert_eq!(fix.balance(&fix.buyer), buyer_before - 100 * U);

    let client = fix.client();
    let payment = client.get_payment(&payment_id);
    assert_eq!(payment.bond_reserved, 20 * U);
    assert_eq!(payment.vault_reserved, 80 * U);
    assert_eq!(payment.bond_reserved + payment.vault_reserved, 100 * U);
    assert_eq!(payment.fee_paid, 2 * U);
    assert_eq!(payment.deposit_amount, 5 * U);
    assert_eq!(payment.status, PaymentStatus::Open);

    let vault = client.get_vault(&vault_id);
    assert_eq!(vault.reserved, 80 * U);
    assert_eq!(vault.total_assets, 502 * U);
    assert_eq!(client.available_cover(&vault_id), 422 * U);
    let record = client.get_merchant(&vault_id, &fix.merchant);
    assert_eq!(record.free_bond, 80 * U);
    assert_eq!(record.open_vault_slices, 80 * U);
    assert_eq!(client.merchant_room(&vault_id, &fix.merchant), 920 * U);
}

#[test]
fn fee_never_counts_toward_own_cover() {
    let fix = Fix::new();
    // Vault slice for a 100 payment is 80 and the fee is 2. A vault with
    // 78 would only cover it if the fee counted toward its own cover.
    let vault_id = fix.active_vault(78 * U, 100 * U, 1_000 * U);
    let client = fix.client();
    let order_id = client.create_order(
        &vault_id,
        &fix.merchant,
        &(100 * U),
        &fix.hash(3),
        &(fix.now() + 100_000),
    );
    assert!(client.try_pay(&order_id, &fix.buyer).is_err());

    // Top up to exactly the vault slice. Payment now succeeds and the
    // only unreserved money left is the fee itself.
    client.deposit(&vault_id, &fix.depositor, &(2 * U));
    let payment_id = client.pay(&order_id, &fix.buyer);
    assert_eq!(client.get_payment(&payment_id).vault_reserved, 80 * U);
    assert_eq!(client.available_cover(&vault_id), 2 * U);
}

#[test]
fn bond_first_partial_award_splits_deposit_cost() {
    let fix = Fix::new();
    let vault_id = fix.active_vault(500 * U, 100 * U, 1_000 * U);
    let payment_id = fix.pay_new(vault_id, 100 * U);
    fix.dispute(payment_id);
    fix.answer(payment_id);
    // Award 30: bond slice 20 pays first, vault pays 10.
    fix.client().rule(&payment_id, &fix.arbiter, &(30 * U));

    let client = fix.client();
    // Buyer: award 30 plus half the 5 deposit back.
    assert_eq!(client.claimable_balance(&fix.buyer), 30 * U + 5 * U / 2);
    // Merchant: half the deposit back. Arbiter: half from each side.
    assert_eq!(client.claimable_balance(&fix.merchant), 5 * U / 2);
    assert_eq!(client.claimable_balance(&fix.arbiter), 5 * U);
    let record = client.get_merchant(&vault_id, &fix.merchant);
    assert_eq!(record.cumulative_losses, 10 * U);
    assert_eq!(record.open_vault_slices, 0);
    assert_eq!(record.free_bond, 80 * U);
    let vault = client.get_vault(&vault_id);
    assert_eq!(vault.reserved, 0);
    assert_eq!(vault.total_assets, 492 * U);

    // Claimable credit withdraws once, then is empty.
    let before = fix.balance(&fix.buyer);
    let claimed = client.claim(&fix.buyer);
    assert_eq!(claimed, 30 * U + 5 * U / 2);
    assert_eq!(fix.balance(&fix.buyer), before + claimed);
    assert!(client.try_claim(&fix.buyer).is_err());
}

#[test]
fn false_claim_costs_the_deposit() {
    let fix = Fix::new();
    let vault_id = fix.active_vault(500 * U, 100 * U, 1_000 * U);
    let payment_id = fix.pay_new(vault_id, 100 * U);
    fix.dispute(payment_id);
    // Merchant answers from free bond this time.
    fix.client()
        .answer_dispute(&payment_id, &fix.merchant, &fix.hash(5), &true);
    fix.client().rule(&payment_id, &fix.arbiter, &0);

    let client = fix.client();
    assert_eq!(client.claimable_balance(&fix.buyer), 0);
    assert_eq!(client.claimable_balance(&fix.arbiter), 5 * U);
    assert_eq!(client.claimable_balance(&fix.merchant), 5 * U);
    let record = client.get_merchant(&vault_id, &fix.merchant);
    assert_eq!(record.cumulative_losses, 0);
    assert_eq!(record.free_bond, 95 * U); // 100 less 5 deposit taken from bond
    assert_eq!(client.get_vault(&vault_id).reserved, 0);
}

#[test]
fn silent_merchant_loses_in_full() {
    let fix = Fix::new();
    let vault_id = fix.active_vault(500 * U, 100 * U, 1_000 * U);
    let payment_id = fix.pay_new(vault_id, 100 * U);
    fix.dispute(payment_id);
    // Too early: the merchant still has time to answer.
    assert!(fix.client().try_claim_silent_win(&payment_id).is_err());
    fix.advance(RESPONSE + 1);
    // Anyone can trigger it.
    let award = fix.client().claim_silent_win(&payment_id);
    assert_eq!(award, 100 * U);
    let client = fix.client();
    // Full refund plus the buyer deposit back.
    assert_eq!(client.claimable_balance(&fix.buyer), 105 * U);
    let record = client.get_merchant(&vault_id, &fix.merchant);
    assert_eq!(record.cumulative_losses, 80 * U);
    assert_eq!(record.free_bond, 80 * U);
    assert_eq!(client.get_vault(&vault_id).total_assets, 422 * U);
}

#[test]
fn backup_arbiter_then_lapse() {
    let fix = Fix::new();
    let vault_id = fix.active_vault(1_000 * U, 200 * U, 1_000 * U);

    // First case: primary misses, backup rules in full.
    let first = fix.pay_new(vault_id, 100 * U);
    fix.dispute(first);
    fix.answer(first);
    // Backup cannot jump in during the first ruling period.
    assert!(fix
        .client()
        .try_rule(&first, &fix.backup, &(100 * U))
        .is_err());
    fix.advance(RULING + 1);
    // Primary is now too late.
    assert!(fix
        .client()
        .try_rule(&first, &fix.arbiter, &(100 * U))
        .is_err());
    fix.client().rule(&first, &fix.backup, &(100 * U));
    let client = fix.client();
    assert_eq!(client.claimable_balance(&fix.buyer), 105 * U);
    assert_eq!(client.claimable_balance(&fix.backup), 5 * U);

    // Second case: both miss, buyer is refunded in full, deposits return.
    let second = fix.pay_new(vault_id, 100 * U);
    fix.dispute(second);
    fix.answer(second);
    assert!(fix.client().try_claim_lapsed(&second).is_err());
    fix.advance(2 * RULING + 1);
    fix.client().claim_lapsed(&second);
    let client = fix.client();
    assert_eq!(client.claimable_balance(&fix.buyer), 105 * U + 105 * U);
    assert_eq!(client.claimable_balance(&fix.merchant), 5 * U);
    let payment = client.get_payment(&second);
    assert_eq!(payment.bond_reserved, 0);
    assert_eq!(payment.vault_reserved, 0);
    assert_eq!(
        client.get_merchant(&vault_id, &fix.merchant).cumulative_losses,
        160 * U
    );
}

#[test]
fn application_grants_no_cover_before_activation() {
    let fix = Fix::new();
    let client = fix.client();
    let vault_id = client.create_vault(&fix.manager, &fix.hash(1));
    client.deposit(&vault_id, &fix.depositor, &(500 * U));
    client.apply(&vault_id, &fix.merchant, &fix.hash(2), &(1_000 * U), &(100 * U));
    client.post_bond(&vault_id, &fix.merchant, &(100 * U));

    let order_id = client.create_order(
        &vault_id,
        &fix.merchant,
        &(100 * U),
        &fix.hash(3),
        &(fix.now() + 1_000_000),
    );
    // Submitted only: no cover.
    assert!(client.try_pay(&order_id, &fix.buyer).is_err());

    let activation = client.approve_merchant(
        &vault_id,
        &fix.manager,
        &fix.merchant,
        &(1_000 * U),
        &2_000,
        &200,
        &WINDOW,
        &RESPONSE,
        &RULING,
        &fix.arbiter,
        &fix.backup,
    );
    assert_eq!(activation, fix.now() + DELAY);
    // Approved pending: still no cover, and activation is refused early.
    assert!(client.try_pay(&order_id, &fix.buyer).is_err());
    assert!(client.try_activate_merchant(&vault_id, &fix.merchant).is_err());

    fix.advance(DELAY);
    // Delay served but not yet activated: still no cover.
    assert!(client.try_pay(&order_id, &fix.buyer).is_err());
    client.activate_merchant(&vault_id, &fix.merchant);
    let payment_id = client.pay(&order_id, &fix.buyer);
    assert_eq!(client.get_payment(&payment_id).amount, 100 * U);
}

#[test]
fn rejected_application_and_reapply() {
    let fix = Fix::new();
    let client = fix.client();
    let vault_id = client.create_vault(&fix.manager, &fix.hash(1));
    client.apply(&vault_id, &fix.merchant, &fix.hash(2), &(100 * U), &(10 * U));
    client.reject_merchant(&vault_id, &fix.manager, &fix.merchant, &fix.hash(9));
    let record = client.get_merchant(&vault_id, &fix.merchant);
    assert_eq!(record.status, MerchantStatus::Rejected);
    assert_eq!(record.reason_hash, fix.hash(9));
    // Reapply is allowed after rejection.
    client.apply(&vault_id, &fix.merchant, &fix.hash(2), &(50 * U), &(10 * U));
    assert_eq!(
        client.get_merchant(&vault_id, &fix.merchant).status,
        MerchantStatus::Submitted
    );
}

#[test]
fn reserved_money_cannot_be_withdrawn() {
    let fix = Fix::new();
    let vault_id = fix.active_vault(500 * U, 100 * U, 1_000 * U);
    fix.pay_new(vault_id, 100 * U);
    let client = fix.client();

    // Merchant free bond is 80; the reserved 20 cannot leave.
    assert!(client
        .try_withdraw_bond(&vault_id, &fix.merchant, &(81 * U))
        .is_err());
    client.withdraw_bond(&vault_id, &fix.merchant, &(80 * U));
    assert_eq!(
        client.get_merchant(&vault_id, &fix.merchant).free_bond,
        0
    );

    // Depositor shares are worth 502 but only 422 is unreserved.
    let shares = client.shares_balance(&vault_id, &fix.depositor);
    assert!(client
        .try_withdraw(&vault_id, &fix.depositor, &shares)
        .is_err());
    // A partial withdrawal inside the free amount works.
    let half = shares / 2;
    let amount = client.withdraw(&vault_id, &fix.depositor, &half);
    assert!(amount > 250 * U && amount <= 251 * U);
    // What is left still cannot all leave while the reserve stands.
    let left = client.shares_balance(&vault_id, &fix.depositor);
    assert!(client
        .try_withdraw(&vault_id, &fix.depositor, &left)
        .is_err());
}

#[test]
fn loss_counted_limit_blocks_collusion_repeat() {
    let fix = Fix::new();
    // Limit 80 is exactly one vault slice. The vault itself is rich, so
    // only the loss counted limit can stop the second drain.
    let vault_id = fix.active_vault(5_000 * U, 500 * U, 80 * U);
    let payment_id = fix.pay_new(vault_id, 100 * U);
    fix.dispute(payment_id);
    fix.advance(RESPONSE + 1);
    fix.client().claim_silent_win(&payment_id);

    let client = fix.client();
    assert_eq!(client.merchant_room(&vault_id, &fix.merchant), 0);
    assert!(client.available_cover(&vault_id) > 4_000 * U);
    // Bond is plentiful and the vault is rich, yet the repeat is refused.
    let order_id = client.create_order(
        &vault_id,
        &fix.merchant,
        &(100 * U),
        &fix.hash(3),
        &(fix.now() + 100_000),
    );
    assert!(client.try_pay(&order_id, &fix.buyer).is_err());
    // Even a tiny payment needs a vault slice above zero room.
    let small_id = client.create_order(
        &vault_id,
        &fix.merchant,
        &(10 * U),
        &fix.hash(3),
        &(fix.now() + 100_000),
    );
    assert!(client.try_pay(&small_id, &fix.buyer).is_err());
}

#[test]
fn exit_queue_blocks_new_cover_and_pays_as_reserves_release() {
    let fix = Fix::new();
    let vault_id = fix.active_vault(500 * U, 200 * U, 1_000 * U);
    let payment_id = fix.pay_new(vault_id, 100 * U);
    let client = fix.client();
    let shares = client.shares_balance(&vault_id, &fix.depositor);
    client.request_exit(&vault_id, &fix.depositor, &shares);
    assert_eq!(client.shares_balance(&vault_id, &fix.depositor), 0);
    assert_eq!(client.queued_balance(&vault_id, &fix.depositor), shares);

    // Queued money backs no new payments.
    assert_eq!(client.available_cover(&vault_id), 0);
    let order_id = client.create_order(
        &vault_id,
        &fix.merchant,
        &(50 * U),
        &fix.hash(3),
        &(fix.now() + 1_000_000),
    );
    assert!(client.try_pay(&order_id, &fix.buyer).is_err());

    // First claim pays the free unreserved part: 502 total less 80 held.
    let first = client.claim_exit(&vault_id, &fix.depositor);
    assert!(first > 421 * U && first <= 422 * U);
    assert!(client.queued_balance(&vault_id, &fix.depositor) > 0);
    // Nothing more is free until the reserve releases.
    assert!(client.try_claim_exit(&vault_id, &fix.depositor).is_err());

    fix.advance(WINDOW + 1);
    client.close_expired(&payment_id);
    let second = client.claim_exit(&vault_id, &fix.depositor);
    assert!(second > 79 * U && second <= 80 * U);
    assert_eq!(client.queued_balance(&vault_id, &fix.depositor), 0);
    let total = first + second;
    assert!(total > 501 * U && total <= 502 * U);
}

#[test]
fn share_value_rises_on_fees_and_falls_on_losses() {
    // Fees: deposit 500, one quiet payment, window closes, shares gain.
    let fix = Fix::new();
    let vault_id = fix.active_vault(500 * U, 100 * U, 1_000 * U);
    let client = fix.client();
    let shares = client.shares_balance(&vault_id, &fix.depositor);
    let before = client.preview_withdraw(&vault_id, &shares);
    assert!(before <= 500 * U && before > 499 * U);
    let payment_id = fix.pay_new(vault_id, 100 * U);
    fix.advance(WINDOW + 1);
    client.close_expired(&payment_id);
    let after_fee = client.preview_withdraw(&vault_id, &shares);
    assert!(after_fee > 501 * U && after_fee <= 502 * U);

    // Losses: fresh vault, silent merchant, shares drop by the vault loss.
    let fix = Fix::new();
    let vault_id = fix.active_vault(500 * U, 100 * U, 1_000 * U);
    let client = fix.client();
    let shares = client.shares_balance(&vault_id, &fix.depositor);
    let payment_id = fix.pay_new(vault_id, 100 * U);
    fix.dispute(payment_id);
    fix.advance(RESPONSE + 1);
    client.claim_silent_win(&payment_id);
    let after_loss = client.preview_withdraw(&vault_id, &shares);
    // 500 plus 2 fee less 80 vault loss.
    assert!(after_loss > 421 * U && after_loss <= 422 * U);
}

#[test]
fn first_depositor_cannot_steal_with_a_donation() {
    let fix = Fix::new();
    let client = fix.client();
    let vault_id = client.create_vault(&fix.manager, &fix.hash(1));
    // Attacker seeds 1 unit, then donates straight to the contract to try
    // to inflate the share price before the victim deposits.
    let attacker_shares = client.deposit(&vault_id, &fix.stranger, &1);
    fix.token()
        .transfer(&fix.stranger, &fix.contract_id, &(1_000 * U));
    let victim_shares = client.deposit(&vault_id, &fix.depositor, &(100 * U));
    // Victim shares are worth close to the full deposit. Donations that
    // bypass deposit do not enter vault accounting.
    let victim_value = client.preview_withdraw(&vault_id, &victim_shares);
    assert!(victim_value > 99 * U && victim_value <= 100 * U);
    // Attacker can only take back about the 1 unit seeded.
    let attacker_value = client.preview_withdraw(&vault_id, &attacker_shares);
    assert!(attacker_value <= 2);
}

#[test]
fn voluntary_refund_releases_vault_cover_first() {
    let fix = Fix::new();
    let vault_id = fix.active_vault(500 * U, 100 * U, 1_000 * U);
    let payment_id = fix.pay_new(vault_id, 100 * U);
    let client = fix.client();
    let merchant_before = fix.balance(&fix.merchant);

    // Refund 30 from the merchant wallet. Vault slice drops 80 to 50,
    // bond slice stays 20, buyer is credited 30.
    let left = client.voluntary_refund(&payment_id, &fix.merchant, &(30 * U));
    assert_eq!(left, 70 * U);
    assert_eq!(fix.balance(&fix.merchant), merchant_before - 30 * U);
    let payment = client.get_payment(&payment_id);
    assert_eq!(payment.vault_reserved, 50 * U);
    assert_eq!(payment.bond_reserved, 20 * U);
    assert_eq!(client.get_vault(&vault_id).reserved, 50 * U);
    assert_eq!(client.merchant_room(&vault_id, &fix.merchant), 950 * U);
    assert_eq!(client.claimable_balance(&fix.buyer), 30 * U);

    // Buyer disputes the rest, merchant refunds the remaining 70 in full.
    // The payment closes and the buyer deposit comes back.
    fix.dispute(payment_id);
    let left = client.voluntary_refund(&payment_id, &fix.merchant, &(70 * U));
    assert_eq!(left, 0);
    let payment = client.get_payment(&payment_id);
    assert_eq!(payment.status, PaymentStatus::Refunded);
    assert_eq!(payment.bond_reserved, 0);
    assert_eq!(payment.vault_reserved, 0);
    assert_eq!(client.claimable_balance(&fix.buyer), 105 * U);
    // Bond slice returned to free bond, no vault loss recorded.
    let record = client.get_merchant(&vault_id, &fix.merchant);
    assert_eq!(record.free_bond, 100 * U);
    assert_eq!(record.cumulative_losses, 0);
    assert_eq!(client.get_vault(&vault_id).reserved, 0);
}

#[test]
fn pause_blocks_new_payments_only() {
    let fix = Fix::new();
    let vault_id = fix.active_vault(500 * U, 100 * U, 1_000 * U);
    let payment_id = fix.pay_new(vault_id, 100 * U);
    let client = fix.client();
    client.set_paused(&true);
    assert!(client.is_paused());

    // New payment refused.
    let order_id = client.create_order(
        &vault_id,
        &fix.merchant,
        &(50 * U),
        &fix.hash(3),
        &(fix.now() + 100_000),
    );
    assert!(client.try_pay(&order_id, &fix.buyer).is_err());

    // Dispute, voluntary refund, claim and free withdrawals still work.
    fix.dispute(payment_id);
    client.voluntary_refund(&payment_id, &fix.merchant, &(100 * U));
    assert_eq!(client.claimable_balance(&fix.buyer), 105 * U);
    client.claim(&fix.buyer);
    client.withdraw_bond(&vault_id, &fix.merchant, &(50 * U));
    let shares = client.shares_balance(&vault_id, &fix.depositor);
    let amount = client.withdraw(&vault_id, &fix.depositor, &(shares / 4));
    assert!(amount > 0);

    client.set_paused(&false);
    let second = client.pay(&order_id, &fix.buyer);
    assert_eq!(client.get_payment(&second).amount, 50 * U);
}

#[test]
fn close_expired_releases_reserve_untouched() {
    let fix = Fix::new();
    let vault_id = fix.active_vault(500 * U, 100 * U, 1_000 * U);
    let payment_id = fix.pay_new(vault_id, 100 * U);
    let client = fix.client();
    assert!(client.try_close_expired(&payment_id).is_err());
    fix.advance(WINDOW + 1);
    // Dispute is now too late.
    assert!(client
        .try_open_dispute(&payment_id, &fix.buyer, &fix.hash(4))
        .is_err());
    client.close_expired(&payment_id);
    let payment = client.get_payment(&payment_id);
    assert_eq!(payment.status, PaymentStatus::Closed);
    assert_eq!(client.get_vault(&vault_id).reserved, 0);
    assert_eq!(
        client.get_merchant(&vault_id, &fix.merchant).free_bond,
        100 * U
    );
    assert_eq!(client.available_cover(&vault_id), 502 * U);
}

#[test]
fn limit_raise_waits_lower_and_suspend_are_immediate() {
    let fix = Fix::new();
    let vault_id = fix.active_vault(5_000 * U, 500 * U, 100 * U);
    let client = fix.client();

    // Raise waits through the delay.
    client.set_limit(&vault_id, &fix.manager, &fix.merchant, &(200 * U));
    assert_eq!(client.get_merchant(&vault_id, &fix.merchant).limit, 100 * U);
    assert!(client
        .try_apply_pending_limit(&vault_id, &fix.merchant)
        .is_err());
    fix.advance(DELAY);
    assert_eq!(
        client.apply_pending_limit(&vault_id, &fix.merchant),
        200 * U
    );

    // Lower applies at once.
    client.set_limit(&vault_id, &fix.manager, &fix.merchant, &(50 * U));
    assert_eq!(client.get_merchant(&vault_id, &fix.merchant).limit, 50 * U);

    // Suspend applies at once and blocks payment.
    client.suspend_merchant(&vault_id, &fix.manager, &fix.merchant);
    let order_id = client.create_order(
        &vault_id,
        &fix.merchant,
        &(10 * U),
        &fix.hash(3),
        &(fix.now() + 1_000_000),
    );
    assert!(client.try_pay(&order_id, &fix.buyer).is_err());

    // Resume goes through the delay again before activation.
    client.resume_merchant(&vault_id, &fix.manager, &fix.merchant);
    assert!(client.try_pay(&order_id, &fix.buyer).is_err());
    fix.advance(DELAY);
    client.activate_merchant(&vault_id, &fix.merchant);
    let payment_id = client.pay(&order_id, &fix.buyer);
    assert_eq!(client.get_payment(&payment_id).amount, 10 * U);
}

#[test]
fn deposit_amount_is_clamped() {
    let fix = Fix::new();
    // Small payment: 5 percent of 10 is 0.5, clamped up to 1 USDC.
    let vault_id = fix.active_vault(5_000 * U, 500 * U, 5_000 * U);
    let small = fix.pay_new(vault_id, 10 * U);
    assert_eq!(fix.client().get_payment(&small).deposit_amount, U);
    // Large payment: 5 percent of 1,000 is 50, clamped down to 25 USDC.
    let large = fix.pay_new(vault_id, 1_000 * U);
    assert_eq!(fix.client().get_payment(&large).deposit_amount, 25 * U);
}

#[test]
fn insufficient_bond_or_cover_fails_whole_payment() {
    let fix = Fix::new();
    // Bond 10 cannot cover the 20 bond slice.
    let vault_id = fix.active_vault(500 * U, 10 * U, 1_000 * U);
    let client = fix.client();
    let order_id = client.create_order(
        &vault_id,
        &fix.merchant,
        &(100 * U),
        &fix.hash(3),
        &(fix.now() + 100_000),
    );
    let buyer_before = fix.balance(&fix.buyer);
    assert!(client.try_pay(&order_id, &fix.buyer).is_err());
    assert_eq!(fix.balance(&fix.buyer), buyer_before);
    // Top up bond any time, then the same order pays.
    client.post_bond(&vault_id, &fix.merchant, &(10 * U));
    client.pay(&order_id, &fix.buyer);
    // Paying the same order twice is refused.
    assert!(client.try_pay(&order_id, &fix.buyer).is_err());
}


#[test]
fn constructor_sets_admin_and_token_atomically() {
    let fix = Fix::new();
    assert_eq!(fix.client().get_admin(), fix.admin);
    assert_eq!(fix.client().get_token(), fix.token_id);
    assert!(!fix.client().is_paused());
}

#[test]
fn arbiter_cannot_be_merchant_or_manager() {
    let fix = Fix::new();
    let client = fix.client();
    let vault_id = client.create_vault(&fix.manager, &fix.hash(1));
    client.deposit(&vault_id, &fix.depositor, &(500 * U));
    client.apply(&vault_id, &fix.merchant, &fix.hash(2), &(1_000 * U), &(100 * U));
    for (arb, back) in [
        (fix.merchant.clone(), fix.backup.clone()),
        (fix.arbiter.clone(), fix.merchant.clone()),
        (fix.manager.clone(), fix.backup.clone()),
        (fix.arbiter.clone(), fix.manager.clone()),
        (fix.arbiter.clone(), fix.arbiter.clone()),
    ] {
        assert!(client
            .try_approve_merchant(
                &vault_id, &fix.manager, &fix.merchant, &(1_000 * U), &2_000, &200,
                &WINDOW, &RESPONSE, &RULING, &arb, &back,
            )
            .is_err());
    }
}

#[test]
fn terms_are_bounded() {
    let fix = Fix::new();
    let client = fix.client();
    let vault_id = client.create_vault(&fix.manager, &fix.hash(1));
    client.deposit(&vault_id, &fix.depositor, &(500 * U));
    client.apply(&vault_id, &fix.merchant, &fix.hash(2), &(1_000 * U), &(100 * U));
    let bad: [(u32, u32, u64, u64, u64); 8] = [
        (0, 200, WINDOW, RESPONSE, RULING),
        (499, 200, WINDOW, RESPONSE, RULING),
        (2_000, 0, WINDOW, RESPONSE, RULING),
        (2_000, 2_001, WINDOW, RESPONSE, RULING),
        (2_000, 200, 1, RESPONSE, RULING),
        (2_000, 200, 61 * 24 * 3_600, RESPONSE, RULING),
        (2_000, 200, WINDOW, 1, RULING),
        (2_000, 200, WINDOW, RESPONSE, 31 * 24 * 3_600),
    ];
    for (bond, fee, window, response, ruling) in bad {
        assert!(client
            .try_approve_merchant(
                &vault_id, &fix.manager, &fix.merchant, &(1_000 * U), &bond, &fee,
                &window, &response, &ruling, &fix.arbiter, &fix.backup,
            )
            .is_err());
    }
    // Demo floor terms are accepted.
    client.approve_merchant(
        &vault_id, &fix.manager, &fix.merchant, &(1_000 * U), &500, &200,
        &300, &180, &180, &fix.arbiter, &fix.backup,
    );
}

#[test]
fn buyer_cannot_be_merchant_or_arbiter() {
    let fix = Fix::new();
    let vault_id = fix.active_vault(500 * U, 100 * U, 1_000 * U);
    let client = fix.client();
    let order_id = client.create_order(
        &vault_id, &fix.merchant, &(100 * U), &fix.hash(3), &(fix.now() + 100_000),
    );
    assert!(client.try_pay(&order_id, &fix.merchant).is_err());
    assert!(client.try_pay(&order_id, &fix.arbiter).is_err());
    assert!(client.try_pay(&order_id, &fix.backup).is_err());
    client.pay(&order_id, &fix.buyer);
}

#[test]
fn faucet_pays_once_per_address_from_pool() {
    let fix = Fix::new();
    let client = fix.client();
    assert!(client.try_claim_faucet(&fix.buyer).is_err());
    client.fund_faucet(&fix.depositor, &(2_500 * U));
    assert_eq!(client.faucet_pool(), 2_500 * U);
    let before = fix.balance(&fix.buyer);
    assert_eq!(client.claim_faucet(&fix.buyer), 1_000 * U);
    assert_eq!(fix.balance(&fix.buyer), before + 1_000 * U);
    assert!(client.faucet_claimed(&fix.buyer));
    assert!(client.try_claim_faucet(&fix.buyer).is_err());
    assert_eq!(client.faucet_pool(), 1_500 * U);
}


#[test]
fn manager_cannot_approve_self_as_merchant_to_drain_vault() {
    // External review exploit: manager approves own merchant record on
    // near zero terms, fake buyer disputes, vault pays. Approval itself
    // must refuse, and floor terms keep delay and bond meaningful.
    let fix = Fix::new();
    let client = fix.client();
    let vault_id = client.create_vault(&fix.manager, &fix.hash(1));
    client.deposit(&vault_id, &fix.depositor, &(10_000 * U));
    client.apply(&vault_id, &fix.manager, &fix.hash(2), &(10_000 * U), &(100 * U));
    assert!(client
        .try_approve_merchant(
            &vault_id, &fix.manager, &fix.manager, &(10_000 * U), &500, &200,
            &300, &180, &180, &fix.arbiter, &fix.backup,
        )
        .is_err());
    // Near zero window, response, ruling or bond also refuse for a
    // separate merchant, so approval delay cannot shrink to seconds.
    client.apply(&vault_id, &fix.merchant, &fix.hash(3), &(1_000 * U), &(100 * U));
    for (bond, window, response, ruling) in
        [(0, 300, 180, 180), (500, 1, 180, 180), (500, 300, 1, 180), (500, 300, 180, 1)]
    {
        assert!(client
            .try_approve_merchant(
                &vault_id, &fix.manager, &fix.merchant, &(1_000 * U), &bond, &200,
                &window, &response, &ruling, &fix.arbiter, &fix.backup,
            )
            .is_err());
    }
    let activation = client.approve_merchant(
        &vault_id, &fix.manager, &fix.merchant, &(1_000 * U), &500, &200,
        &300, &180, &180, &fix.arbiter, &fix.backup,
    );
    assert_eq!(activation, fix.now() + 840);
}

#[test]
fn wrong_role_is_rejected_for_restricted_calls() {
    // Role layer: even with every signature mocked, a stranger in the
    // manager, buyer, merchant or arbiter slot must be refused with
    // Unauthorized, and state must not move.
    let fix = Fix::new();
    let client = fix.client();

    // Manager slot, application stage.
    let pending = client.create_vault(&fix.manager, &fix.hash(1));
    client.apply(&pending, &fix.merchant, &fix.hash(2), &(1_000 * U), &(100 * U));
    assert_eq!(
        client.try_review_application(&pending, &fix.stranger, &fix.merchant),
        Err(Ok(Error::Unauthorized))
    );
    assert_eq!(
        client.try_approve_merchant(
            &pending, &fix.stranger, &fix.merchant, &(1_000 * U), &2_000, &200,
            &WINDOW, &RESPONSE, &RULING, &fix.arbiter, &fix.backup,
        ),
        Err(Ok(Error::Unauthorized))
    );
    assert_eq!(
        client.try_reject_merchant(&pending, &fix.stranger, &fix.merchant, &fix.hash(9)),
        Err(Ok(Error::Unauthorized))
    );
    assert_eq!(
        client.get_merchant(&pending, &fix.merchant).status,
        MerchantStatus::Submitted
    );

    // Manager slot, active and suspended stages.
    let vault_id = fix.active_vault(500 * U, 100 * U, 1_000 * U);
    assert_eq!(
        client.try_suspend_merchant(&vault_id, &fix.stranger, &fix.merchant),
        Err(Ok(Error::Unauthorized))
    );
    assert_eq!(
        client.try_set_limit(&vault_id, &fix.stranger, &fix.merchant, &(10 * U)),
        Err(Ok(Error::Unauthorized))
    );
    client.suspend_merchant(&vault_id, &fix.manager, &fix.merchant);
    assert_eq!(
        client.try_resume_merchant(&vault_id, &fix.stranger, &fix.merchant),
        Err(Ok(Error::Unauthorized))
    );
    assert_eq!(
        client.get_merchant(&vault_id, &fix.merchant).status,
        MerchantStatus::Suspended
    );
    assert_eq!(client.get_merchant(&vault_id, &fix.merchant).limit, 1_000 * U);

    // Buyer, merchant and arbiter slots on a live dispute.
    let live = fix.active_vault(500 * U, 100 * U, 1_000 * U);
    let payment_id = fix.pay_new(live, 100 * U);
    assert_eq!(
        client.try_open_dispute(&payment_id, &fix.stranger, &fix.hash(4)),
        Err(Ok(Error::Unauthorized))
    );
    assert_eq!(client.get_payment(&payment_id).status, PaymentStatus::Open);
    fix.dispute(payment_id);
    assert_eq!(
        client.try_answer_dispute(&payment_id, &fix.stranger, &fix.hash(5), &false),
        Err(Ok(Error::Unauthorized))
    );
    assert_eq!(
        client.try_voluntary_refund(&payment_id, &fix.stranger, &(10 * U)),
        Err(Ok(Error::Unauthorized))
    );
    assert_eq!(client.get_payment(&payment_id).status, PaymentStatus::Disputed);
    fix.answer(payment_id);
    assert_eq!(
        client.try_rule(&payment_id, &fix.stranger, &(100 * U)),
        Err(Ok(Error::Unauthorized))
    );
    // Buyer and merchant cannot rule their own case either.
    assert_eq!(
        client.try_rule(&payment_id, &fix.buyer, &(100 * U)),
        Err(Ok(Error::Unauthorized))
    );
    assert_eq!(
        client.try_rule(&payment_id, &fix.merchant, &0),
        Err(Ok(Error::Unauthorized))
    );
    assert_eq!(client.get_payment(&payment_id).status, PaymentStatus::Answered);
}

#[test]
fn unsigned_calls_are_rejected_for_every_restricted_function() {
    // Signature layer: set_auths with no entries disables mocking, so
    // every require_auth check fails as it would for an unsigned call
    // on the network. Correct role addresses and valid arguments are
    // used throughout, so authorization is the only thing missing.
    let fix = Fix::new();
    let client = fix.client();
    let vault_id = fix.active_vault(500 * U, 100 * U, 1_000 * U);
    let payment_id = fix.pay_new(vault_id, 100 * U);
    fix.dispute(payment_id);
    fix.answer(payment_id);
    let order_id = client.create_order(
        &vault_id,
        &fix.merchant,
        &(10 * U),
        &fix.hash(3),
        &(fix.now() + 100_000),
    );

    fix.env.set_auths(&[]);

    assert!(client.try_fund_faucet(&fix.stranger, &(10 * U)).is_err());
    assert!(client.try_claim_faucet(&fix.stranger).is_err());
    assert!(client.try_set_paused(&true).is_err());
    assert!(client.try_create_vault(&fix.manager, &fix.hash(1)).is_err());
    assert!(client.try_deposit(&vault_id, &fix.depositor, &(10 * U)).is_err());
    assert!(client.try_withdraw(&vault_id, &fix.depositor, &1).is_err());
    assert!(client.try_request_exit(&vault_id, &fix.depositor, &1).is_err());
    assert!(client.try_claim_exit(&vault_id, &fix.depositor).is_err());
    assert!(client
        .try_apply(&vault_id, &fix.stranger, &fix.hash(2), &(100 * U), &(10 * U))
        .is_err());
    assert!(client
        .try_review_application(&vault_id, &fix.manager, &fix.merchant)
        .is_err());
    assert!(client
        .try_approve_merchant(
            &vault_id, &fix.manager, &fix.merchant, &(1_000 * U), &2_000, &200,
            &WINDOW, &RESPONSE, &RULING, &fix.arbiter, &fix.backup,
        )
        .is_err());
    assert!(client
        .try_reject_merchant(&vault_id, &fix.manager, &fix.merchant, &fix.hash(9))
        .is_err());
    assert!(client.try_activate_merchant(&vault_id, &fix.merchant).is_err());
    assert!(client
        .try_suspend_merchant(&vault_id, &fix.manager, &fix.merchant)
        .is_err());
    assert!(client
        .try_resume_merchant(&vault_id, &fix.manager, &fix.merchant)
        .is_err());
    assert!(client
        .try_set_limit(&vault_id, &fix.manager, &fix.merchant, &(10 * U))
        .is_err());
    assert!(client.try_post_bond(&vault_id, &fix.merchant, &(10 * U)).is_err());
    assert!(client
        .try_withdraw_bond(&vault_id, &fix.merchant, &(10 * U))
        .is_err());
    assert!(client
        .try_create_order(
            &vault_id,
            &fix.merchant,
            &(10 * U),
            &fix.hash(3),
            &(fix.now() + 100_000),
        )
        .is_err());
    assert!(client.try_pay(&order_id, &fix.buyer).is_err());
    assert!(client
        .try_open_dispute(&payment_id, &fix.buyer, &fix.hash(4))
        .is_err());
    assert!(client
        .try_answer_dispute(&payment_id, &fix.merchant, &fix.hash(5), &false)
        .is_err());
    assert!(client.try_rule(&payment_id, &fix.arbiter, &(100 * U)).is_err());
    assert!(client
        .try_voluntary_refund(&payment_id, &fix.merchant, &(10 * U))
        .is_err());
    assert!(client.try_claim(&fix.buyer).is_err());

    // Nothing moved: not paused, dispute still answered, order unpaid.
    fix.env.mock_all_auths();
    assert!(!client.is_paused());
    assert_eq!(client.get_payment(&payment_id).status, PaymentStatus::Answered);
    assert_eq!(client.get_order(&order_id).payment_id, 0);
}
