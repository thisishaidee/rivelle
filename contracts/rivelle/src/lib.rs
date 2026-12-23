#![no_std]
//! Rivelle cover engine: one Soroban contract for the Stellar testnet demo.
//!
//! Accounting rules that must always hold:
//! * Every open payment is fully reserved: bond slice plus vault slice
//!   equals the amount still refundable on that payment.
//! * Reserved money can never be withdrawn. Only free bond, unreserved
//!   vault money beyond the exit queue, and claimable credits can leave.
//! * Vault losses on a merchant count against that merchant limit, so a
//!   colluding pair can drain at most the approved limit from the vault.
//! * The fee from a payment is added to the vault only after cover for
//!   that payment has been checked and reserved from money already there.
//!
//! Amounts are i128 token base units. Stellar USDC has 7 decimals, so
//! 1 USDC is 10_000_000 units. Buyer refunds and arbiter pay are credited
//! to a claimable balance and withdrawn with `claim`, so one blocked
//! recipient can never freeze settlement. The merchant payout at payment
//! time is a direct transfer.

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token, Address, BytesN,
    Env,
};

/// 1 USDC in Stellar base units (7 decimals).
pub const ONE_USDC: i128 = 10_000_000;
const MIN_DEPOSIT: i128 = ONE_USDC;
const MAX_DEPOSIT: i128 = 25 * ONE_USDC;
const BPS_DENOM: i128 = 10_000;
/// Virtual offset for share pricing. It makes the first depositor attack
/// unprofitable and keeps rounding dust with the vault. See contract notes.
const VIRTUAL_SHARES: i128 = 1_000_000;
const VIRTUAL_ASSETS: i128 = 1;
/// Storage lifetime bump: extend when at or below the threshold, out to
/// the target, both counted in ledgers. A keeper can call the bump
/// functions for records that must outlive this window.
/// Term bounds enforced at approval. Floors match the shortest demo
/// terms; ceilings stop reserves being locked for years.
const MIN_BOND_BPS: u32 = 500;
const MAX_FEE_BPS: u32 = 2_000;
const MIN_DISPUTE_WINDOW: u64 = 300;
const MAX_DISPUTE_WINDOW: u64 = 60 * 24 * 3_600;
const MIN_RESPONSE_SECS: u64 = 180;
const MAX_RESPONSE_SECS: u64 = 30 * 24 * 3_600;
const MIN_RULING_SECS: u64 = 180;
const MAX_RULING_SECS: u64 = 30 * 24 * 3_600;
/// Test token faucet: one capped claim per address from a pool funded
/// in advance, so no issuer or faucet secret ships in any client.
pub const FAUCET_CLAIM: i128 = 1_000 * ONE_USDC;
const TTL_THRESHOLD: u32 = 100_000;
const TTL_EXTEND_TO: u32 = 200_000;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    Unauthorized = 3,
    InvalidAmount = 4,
    InvalidTerms = 5,
    VaultNotFound = 6,
    MerchantNotFound = 7,
    OrderNotFound = 8,
    PaymentNotFound = 9,
    WrongStatus = 10,
    Paused = 11,
    OrderExpired = 12,
    OrderAlreadyPaid = 13,
    InsufficientBond = 14,
    InsufficientCover = 15,
    InsufficientShares = 16,
    InsufficientFreeFunds = 17,
    DeadlinePassed = 18,
    DeadlineNotReached = 19,
    AwardTooLarge = 20,
    NothingToClaim = 21,
    Overflow = 22,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum MerchantStatus {
    /// Bond posted before any application, or no application yet.
    None,
    Submitted,
    UnderReview,
    ApprovedPending,
    Active,
    Rejected,
    Suspended,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum PaymentStatus {
    Open,
    Disputed,
    Answered,
    Settled,
    Closed,
    Refunded,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Vault {
    pub manager: Address,
    pub profile_hash: BytesN<32>,
    /// Assets owned by share holders: unreserved plus vault reserved.
    pub total_assets: i128,
    pub total_shares: i128,
    /// Vault slices reserved for open payments.
    pub reserved: i128,
    /// Shares sitting in the exit queue. They back no new payments and
    /// still share fees and losses until paid out.
    pub queued_shares: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Merchant {
    pub status: MerchantStatus,
    pub profile_hash: BytesN<32>,
    pub requested_limit: i128,
    pub bond_offered: i128,
    pub reason_hash: BytesN<32>,
    // Approved terms. Meaningful once status reaches ApprovedPending.
    pub limit: i128,
    pub bond_bps: u32,
    pub fee_bps: u32,
    pub dispute_window: u64,
    pub response_secs: u64,
    pub ruling_secs: u64,
    pub arbiter: Address,
    pub backup_arbiter: Address,
    pub activation_time: u64,
    pub pending_limit: i128,
    pub pending_limit_time: u64,
    // Money and exposure.
    pub free_bond: i128,
    /// Sum of vault slices still reserved for this merchant.
    pub open_vault_slices: i128,
    /// Vault money already paid out on this merchant. Counts to limit.
    pub cumulative_losses: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Order {
    pub vault_id: u64,
    pub merchant: Address,
    pub amount: i128,
    pub reference_hash: BytesN<32>,
    pub expiry: u64,
    pub payment_id: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Payment {
    pub order_id: u64,
    pub vault_id: u64,
    pub merchant: Address,
    pub buyer: Address,
    pub amount: i128,
    /// Slices still reserved. Their sum is the amount still refundable.
    pub bond_reserved: i128,
    pub vault_reserved: i128,
    pub fee_paid: i128,
    pub voluntary_refunded: i128,
    pub status: PaymentStatus,
    pub paid_at: u64,
    pub dispute_deadline: u64,
    pub response_deadline: u64,
    pub ruling_deadline: u64,
    pub backup_deadline: u64,
    // Terms copied at payment time. Later changes never alter this record.
    pub bond_bps: u32,
    pub fee_bps: u32,
    pub dispute_window: u64,
    pub response_secs: u64,
    pub ruling_secs: u64,
    pub arbiter: Address,
    pub backup_arbiter: Address,
    pub deposit_amount: i128,
    pub buyer_deposit: i128,
    pub merchant_deposit: i128,
    pub buyer_evidence: BytesN<32>,
    pub merchant_evidence: BytesN<32>,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
enum DataKey {
    Admin,
    Token,
    Paused,
    NextVault,
    NextOrder,
    NextPayment,
    Vault(u64),
    Shares(u64, Address),
    Queued(u64, Address),
    Merchant(u64, Address),
    Order(u64),
    Payment(u64),
    Claimable(Address),
    FaucetPool,
    FaucetClaimed(Address),
}

// Events. Topics carry the ids a reader filters by, data carries amounts
// and the state after the change where that helps an indexer.

#[contractevent]
pub struct PausedChanged {
    pub paused: bool,
}

#[contractevent]
pub struct VaultCreated {
    #[topic]
    pub vault_id: u64,
    #[topic]
    pub manager: Address,
}

#[contractevent]
pub struct Deposited {
    #[topic]
    pub vault_id: u64,
    #[topic]
    pub depositor: Address,
    pub amount: i128,
    pub shares: i128,
}

#[contractevent]
pub struct Withdrawn {
    #[topic]
    pub vault_id: u64,
    #[topic]
    pub depositor: Address,
    pub amount: i128,
    pub shares: i128,
}

#[contractevent]
pub struct ExitRequested {
    #[topic]
    pub vault_id: u64,
    #[topic]
    pub depositor: Address,
    pub shares: i128,
}

#[contractevent]
pub struct ExitClaimed {
    #[topic]
    pub vault_id: u64,
    #[topic]
    pub depositor: Address,
    pub amount: i128,
    pub shares_burned: i128,
    pub shares_left: i128,
}

#[contractevent]
pub struct ApplicationSubmitted {
    #[topic]
    pub vault_id: u64,
    #[topic]
    pub merchant: Address,
    pub requested_limit: i128,
    pub bond_offered: i128,
}

#[contractevent]
pub struct ApplicationReviewed {
    #[topic]
    pub vault_id: u64,
    #[topic]
    pub merchant: Address,
}

#[contractevent]
pub struct MerchantApproved {
    #[topic]
    pub vault_id: u64,
    #[topic]
    pub merchant: Address,
    pub limit: i128,
    pub activation_time: u64,
}

#[contractevent]
pub struct MerchantRejected {
    #[topic]
    pub vault_id: u64,
    #[topic]
    pub merchant: Address,
    pub reason_hash: BytesN<32>,
}

#[contractevent]
pub struct MerchantActivated {
    #[topic]
    pub vault_id: u64,
    #[topic]
    pub merchant: Address,
}

#[contractevent]
pub struct MerchantSuspended {
    #[topic]
    pub vault_id: u64,
    #[topic]
    pub merchant: Address,
}

#[contractevent]
pub struct LimitChanged {
    #[topic]
    pub vault_id: u64,
    #[topic]
    pub merchant: Address,
    pub limit: i128,
}

#[contractevent]
pub struct LimitPending {
    #[topic]
    pub vault_id: u64,
    #[topic]
    pub merchant: Address,
    pub pending_limit: i128,
    pub pending_limit_time: u64,
}

#[contractevent]
pub struct BondPosted {
    #[topic]
    pub vault_id: u64,
    #[topic]
    pub merchant: Address,
    pub amount: i128,
    pub free_bond: i128,
}

#[contractevent]
pub struct BondWithdrawn {
    #[topic]
    pub vault_id: u64,
    #[topic]
    pub merchant: Address,
    pub amount: i128,
    pub free_bond: i128,
}

#[contractevent]
pub struct OrderCreated {
    #[topic]
    pub order_id: u64,
    #[topic]
    pub vault_id: u64,
    #[topic]
    pub merchant: Address,
    pub amount: i128,
    pub expiry: u64,
}

#[contractevent]
pub struct PaymentMade {
    #[topic]
    pub payment_id: u64,
    #[topic]
    pub vault_id: u64,
    #[topic]
    pub merchant: Address,
    pub buyer: Address,
    pub amount: i128,
    pub bond_slice: i128,
    pub vault_slice: i128,
    pub fee: i128,
    pub dispute_deadline: u64,
}

#[contractevent]
pub struct DisputeOpened {
    #[topic]
    pub payment_id: u64,
    #[topic]
    pub buyer: Address,
    pub deposit: i128,
    pub response_deadline: u64,
}

#[contractevent]
pub struct DisputeAnswered {
    #[topic]
    pub payment_id: u64,
    #[topic]
    pub merchant: Address,
    pub deposit: i128,
    pub ruling_deadline: u64,
}

#[contractevent]
pub struct Ruled {
    #[topic]
    pub payment_id: u64,
    #[topic]
    pub arbiter: Address,
    pub award: i128,
    pub bond_paid: i128,
    pub vault_paid: i128,
}

#[contractevent]
pub struct SilentWin {
    #[topic]
    pub payment_id: u64,
    pub award: i128,
    pub bond_paid: i128,
    pub vault_paid: i128,
}

#[contractevent]
pub struct ClaimLapsed {
    #[topic]
    pub payment_id: u64,
    pub award: i128,
    pub bond_paid: i128,
    pub vault_paid: i128,
}

#[contractevent]
pub struct FaucetFunded {
    #[topic]
    pub funder: Address,
    pub amount: i128,
    pub pool: i128,
}

#[contractevent]
pub struct FaucetClaimed {
    #[topic]
    pub who: Address,
    pub amount: i128,
    pub pool: i128,
}

#[contractevent]
pub struct VoluntaryRefund {
    #[topic]
    pub payment_id: u64,
    pub amount: i128,
    pub refundable_left: i128,
}

#[contractevent]
pub struct PaymentClosed {
    #[topic]
    pub payment_id: u64,
}

#[contractevent]
pub struct ClaimWithdrawn {
    #[topic]
    pub who: Address,
    pub amount: i128,
}

#[contract]
pub struct Rivelle;

// Internal helpers. None of these are contract entry points.
impl Rivelle {
    fn now(env: &Env) -> u64 {
        env.ledger().timestamp()
    }

    fn bump_instance(env: &Env) {
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
    }

    fn bump(env: &Env, key: &DataKey) {
        env.storage()
            .persistent()
            .extend_ttl(key, TTL_THRESHOLD, TTL_EXTEND_TO);
    }

    fn token(env: &Env) -> Result<Address, Error> {
        env.storage()
            .instance()
            .get(&DataKey::Token)
            .ok_or(Error::NotInitialized)
    }

    fn admin(env: &Env) -> Result<Address, Error> {
        env.storage()
            .instance()
            .get(&DataKey::Admin)
            .ok_or(Error::NotInitialized)
    }

    fn paused(env: &Env) -> bool {
        env.storage()
            .instance()
            .get(&DataKey::Paused)
            .unwrap_or(false)
    }

    fn next_id(env: &Env, key: DataKey) -> u64 {
        let id: u64 = env.storage().instance().get(&key).unwrap_or(1);
        env.storage().instance().set(&key, &(id + 1));
        id
    }

    fn load_vault(env: &Env, vault_id: u64) -> Result<Vault, Error> {
        let key = DataKey::Vault(vault_id);
        let vault: Vault = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(Error::VaultNotFound)?;
        Self::bump(env, &key);
        Ok(vault)
    }

    fn save_vault(env: &Env, vault_id: u64, vault: &Vault) {
        let key = DataKey::Vault(vault_id);
        env.storage().persistent().set(&key, vault);
        Self::bump(env, &key);
    }

    fn blank_merchant(env: &Env) -> Merchant {
        let zero = BytesN::from_array(env, &[0u8; 32]);
        let self_addr = env.current_contract_address();
        Merchant {
            status: MerchantStatus::None,
            profile_hash: zero.clone(),
            requested_limit: 0,
            bond_offered: 0,
            reason_hash: zero,
            limit: 0,
            bond_bps: 0,
            fee_bps: 0,
            dispute_window: 0,
            response_secs: 0,
            ruling_secs: 0,
            arbiter: self_addr.clone(),
            backup_arbiter: self_addr,
            activation_time: 0,
            pending_limit: 0,
            pending_limit_time: 0,
            free_bond: 0,
            open_vault_slices: 0,
            cumulative_losses: 0,
        }
    }

    fn load_merchant(env: &Env, vault_id: u64, merchant: &Address) -> Result<Merchant, Error> {
        let key = DataKey::Merchant(vault_id, merchant.clone());
        let record: Merchant = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(Error::MerchantNotFound)?;
        Self::bump(env, &key);
        Ok(record)
    }

    fn load_merchant_or_blank(env: &Env, vault_id: u64, merchant: &Address) -> Merchant {
        Self::load_merchant(env, vault_id, merchant).unwrap_or_else(|_| Self::blank_merchant(env))
    }

    fn save_merchant(env: &Env, vault_id: u64, merchant: &Address, record: &Merchant) {
        let key = DataKey::Merchant(vault_id, merchant.clone());
        env.storage().persistent().set(&key, record);
        Self::bump(env, &key);
    }

    fn load_order(env: &Env, order_id: u64) -> Result<Order, Error> {
        let key = DataKey::Order(order_id);
        let order: Order = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(Error::OrderNotFound)?;
        Self::bump(env, &key);
        Ok(order)
    }

    fn save_order(env: &Env, order_id: u64, order: &Order) {
        let key = DataKey::Order(order_id);
        env.storage().persistent().set(&key, order);
        Self::bump(env, &key);
    }

    fn load_payment(env: &Env, payment_id: u64) -> Result<Payment, Error> {
        let key = DataKey::Payment(payment_id);
        let payment: Payment = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(Error::PaymentNotFound)?;
        Self::bump(env, &key);
        Ok(payment)
    }

    fn save_payment(env: &Env, payment_id: u64, payment: &Payment) {
        let key = DataKey::Payment(payment_id);
        env.storage().persistent().set(&key, payment);
        Self::bump(env, &key);
    }

    fn shares_of(env: &Env, vault_id: u64, who: &Address) -> i128 {
        env.storage()
            .persistent()
            .get(&DataKey::Shares(vault_id, who.clone()))
            .unwrap_or(0)
    }

    fn set_shares(env: &Env, vault_id: u64, who: &Address, shares: i128) {
        let key = DataKey::Shares(vault_id, who.clone());
        env.storage().persistent().set(&key, &shares);
        Self::bump(env, &key);
    }

    fn queued_of(env: &Env, vault_id: u64, who: &Address) -> i128 {
        env.storage()
            .persistent()
            .get(&DataKey::Queued(vault_id, who.clone()))
            .unwrap_or(0)
    }

    fn set_queued(env: &Env, vault_id: u64, who: &Address, shares: i128) {
        let key = DataKey::Queued(vault_id, who.clone());
        env.storage().persistent().set(&key, &shares);
        Self::bump(env, &key);
    }

    fn claimable_of(env: &Env, who: &Address) -> i128 {
        env.storage()
            .persistent()
            .get(&DataKey::Claimable(who.clone()))
            .unwrap_or(0)
    }

    fn credit(env: &Env, who: &Address, amount: i128) -> Result<(), Error> {
        if amount <= 0 {
            return Ok(());
        }
        let key = DataKey::Claimable(who.clone());
        let balance = Self::claimable_of(env, who)
            .checked_add(amount)
            .ok_or(Error::Overflow)?;
        env.storage().persistent().set(&key, &balance);
        Self::bump(env, &key);
        Ok(())
    }

    fn pull(env: &Env, from: &Address, amount: i128) -> Result<(), Error> {
        let token = Self::token(env)?;
        let contract = env.current_contract_address();
        token::TokenClient::new(env, &token).transfer(from, &contract, &amount);
        Ok(())
    }

    fn push(env: &Env, to: &Address, amount: i128) -> Result<(), Error> {
        if amount <= 0 {
            return Ok(());
        }
        let token = Self::token(env)?;
        let contract = env.current_contract_address();
        token::TokenClient::new(env, &token).transfer(&contract, to, &amount);
        Ok(())
    }

    fn add(a: i128, b: i128) -> Result<i128, Error> {
        a.checked_add(b).ok_or(Error::Overflow)
    }

    fn sub(a: i128, b: i128) -> Result<i128, Error> {
        a.checked_sub(b).ok_or(Error::Overflow)
    }

    /// floor(a * b / denom) for non negative inputs.
    fn mul_div_floor(a: i128, b: i128, denom: i128) -> Result<i128, Error> {
        if a < 0 || b < 0 || denom <= 0 {
            return Err(Error::InvalidAmount);
        }
        a.checked_mul(b)
            .ok_or(Error::Overflow)?
            .checked_div(denom)
            .ok_or(Error::Overflow)
    }

    /// ceil(a * b / denom) for non negative inputs.
    fn mul_div_ceil(a: i128, b: i128, denom: i128) -> Result<i128, Error> {
        if a < 0 || b < 0 || denom <= 0 {
            return Err(Error::InvalidAmount);
        }
        let product = a.checked_mul(b).ok_or(Error::Overflow)?;
        if product == 0 {
            return Ok(0);
        }
        product
            .checked_add(denom - 1)
            .ok_or(Error::Overflow)?
            .checked_div(denom)
            .ok_or(Error::Overflow)
    }

    fn shares_for_assets(vault: &Vault, assets: i128) -> Result<i128, Error> {
        Self::mul_div_floor(
            assets,
            Self::add(vault.total_shares, VIRTUAL_SHARES)?,
            Self::add(vault.total_assets, VIRTUAL_ASSETS)?,
        )
    }

    fn assets_for_shares(vault: &Vault, shares: i128) -> Result<i128, Error> {
        Self::mul_div_floor(
            shares,
            Self::add(vault.total_assets, VIRTUAL_ASSETS)?,
            Self::add(vault.total_shares, VIRTUAL_SHARES)?,
        )
    }

    /// Unreserved vault money, including money that backs the exit queue.
    fn gross_unreserved(vault: &Vault) -> Result<i128, Error> {
        Self::sub(vault.total_assets, vault.reserved)
    }

    /// Money free to back new payments or ordinary withdrawals: gross
    /// unreserved minus the current value of queued shares.
    fn available(vault: &Vault) -> Result<i128, Error> {
        let queued_value = Self::assets_for_shares(vault, vault.queued_shares)?;
        let free = Self::sub(Self::gross_unreserved(vault)?, queued_value)?;
        Ok(if free < 0 { 0 } else { free })
    }

    /// Longest life of a payment under these terms. Approval and limit
    /// raises wait at least this long so depositors can exit first.
    fn approval_delay(record: &Merchant) -> Result<u64, Error> {
        record
            .dispute_window
            .checked_add(record.response_secs)
            .and_then(|v| v.checked_add(record.ruling_secs))
            .and_then(|v| v.checked_add(record.ruling_secs))
            .ok_or(Error::Overflow)
    }

    fn require_manager(vault: &Vault, manager: &Address) -> Result<(), Error> {
        manager.require_auth();
        if *manager != vault.manager {
            return Err(Error::Unauthorized);
        }
        Ok(())
    }

    /// Settle a payment with an award. Bond pays first, vault second.
    /// Only the vault paid part counts as a merchant loss. Unused slices
    /// are released. The award is credited to the buyer claimable balance.
    /// Returns (bond_paid, vault_paid). Caller handles dispute deposits
    /// and saves the payment with its final status.
    fn settle_award(
        env: &Env,
        payment: &mut Payment,
        award: i128,
    ) -> Result<(i128, i128), Error> {
        let refundable = Self::add(payment.bond_reserved, payment.vault_reserved)?;
        if award < 0 || award > refundable {
            return Err(Error::AwardTooLarge);
        }
        let bond_paid = if award < payment.bond_reserved {
            award
        } else {
            payment.bond_reserved
        };
        let vault_paid = Self::sub(award, bond_paid)?;
        let unused_bond = Self::sub(payment.bond_reserved, bond_paid)?;
        let vault_slice = payment.vault_reserved;

        let mut vault = Self::load_vault(env, payment.vault_id)?;
        vault.reserved = Self::sub(vault.reserved, vault_slice)?;
        vault.total_assets = Self::sub(vault.total_assets, vault_paid)?;
        Self::save_vault(env, payment.vault_id, &vault);

        let mut record = Self::load_merchant(env, payment.vault_id, &payment.merchant)?;
        record.free_bond = Self::add(record.free_bond, unused_bond)?;
        record.open_vault_slices = Self::sub(record.open_vault_slices, vault_slice)?;
        record.cumulative_losses = Self::add(record.cumulative_losses, vault_paid)?;
        Self::save_merchant(env, payment.vault_id, &payment.merchant, &record);

        payment.bond_reserved = 0;
        payment.vault_reserved = 0;
        Self::credit(env, &payment.buyer.clone(), award)?;
        Ok((bond_paid, vault_paid))
    }

    /// Release all remaining slices with no award: bond back to free bond,
    /// vault slice back to unreserved. No loss is recorded.
    fn release_reserve(env: &Env, payment: &mut Payment) -> Result<(), Error> {
        Self::settle_award(env, payment, 0)?;
        Ok(())
    }

    /// Return both dispute deposits in full as claimable credits.
    fn return_deposits(env: &Env, payment: &mut Payment) -> Result<(), Error> {
        let buyer_deposit = payment.buyer_deposit;
        let merchant_deposit = payment.merchant_deposit;
        payment.buyer_deposit = 0;
        payment.merchant_deposit = 0;
        Self::credit(env, &payment.buyer.clone(), buyer_deposit)?;
        Self::credit(env, &payment.merchant.clone(), merchant_deposit)?;
        Ok(())
    }
}

#[contractimpl]
impl Rivelle {
    /// Constructor runs inside the deploy transaction, so admin and
    /// token are set atomically and cannot be front run. The token is
    /// the USDC Stellar Asset Contract address. Pause starts off.
    pub fn __constructor(env: Env, admin: Address, token: Address) {
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::Token, &token);
        env.storage().instance().set(&DataKey::Paused, &false);
        env.storage().instance().set(&DataKey::FaucetPool, &0i128);
        Self::bump_instance(&env);
    }

    /// Fund the test token faucet pool. Anyone may fund it; claims are
    /// capped per address and paid only from this accounted pool, never
    /// from vault assets or reserved cover.
    pub fn fund_faucet(env: Env, funder: Address, amount: i128) -> Result<i128, Error> {
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        funder.require_auth();
        Self::token(&env)?;
        let pool = Self::add(Self::faucet_pool(env.clone()), amount)?;
        env.storage().instance().set(&DataKey::FaucetPool, &pool);
        Self::bump_instance(&env);
        Self::pull(&env, &funder, amount)?;
        FaucetFunded { funder, amount, pool }.publish(&env);
        Ok(pool)
    }

    /// Claim the one time test token grant. The recipient needs a
    /// trustline first; a failed transfer reverts and keeps the claim.
    pub fn claim_faucet(env: Env, who: Address) -> Result<i128, Error> {
        who.require_auth();
        Self::token(&env)?;
        if env.storage().persistent().has(&DataKey::FaucetClaimed(who.clone())) {
            return Err(Error::WrongStatus);
        }
        let pool = Self::faucet_pool(env.clone());
        if pool < FAUCET_CLAIM {
            return Err(Error::InsufficientFreeFunds);
        }
        let left = Self::sub(pool, FAUCET_CLAIM)?;
        env.storage().instance().set(&DataKey::FaucetPool, &left);
        env.storage().persistent().set(&DataKey::FaucetClaimed(who.clone()), &true);
        env.storage().persistent().extend_ttl(&DataKey::FaucetClaimed(who.clone()), TTL_THRESHOLD, TTL_EXTEND_TO);
        Self::bump_instance(&env);
        Self::push(&env, &who, FAUCET_CLAIM)?;
        FaucetClaimed { who, amount: FAUCET_CLAIM, pool: left }.publish(&env);
        Ok(FAUCET_CLAIM)
    }

    pub fn faucet_pool(env: Env) -> i128 {
        env.storage().instance().get(&DataKey::FaucetPool).unwrap_or(0)
    }

    pub fn faucet_claimed(env: Env, who: Address) -> bool {
        env.storage().persistent().has(&DataKey::FaucetClaimed(who))
    }

    /// Pause blocks new payments only. Disputes, refunds, claims and free
    /// withdrawals keep working while paused.
    pub fn set_paused(env: Env, paused: bool) -> Result<(), Error> {
        let admin = Self::admin(&env)?;
        admin.require_auth();
        env.storage().instance().set(&DataKey::Paused, &paused);
        Self::bump_instance(&env);
        PausedChanged { paused }.publish(&env);
        Ok(())
    }

    pub fn get_admin(env: Env) -> Result<Address, Error> {
        Self::admin(&env)
    }

    pub fn get_token(env: Env) -> Result<Address, Error> {
        Self::token(&env)
    }

    pub fn is_paused(env: Env) -> bool {
        Self::paused(&env)
    }

    // Vaults and shares.

    pub fn create_vault(
        env: Env,
        manager: Address,
        profile_hash: BytesN<32>,
    ) -> Result<u64, Error> {
        Self::token(&env)?;
        manager.require_auth();
        let vault_id = Self::next_id(&env, DataKey::NextVault);
        let vault = Vault {
            manager: manager.clone(),
            profile_hash,
            total_assets: 0,
            total_shares: 0,
            reserved: 0,
            queued_shares: 0,
        };
        Self::save_vault(&env, vault_id, &vault);
        Self::bump_instance(&env);
        VaultCreated { vault_id, manager }.publish(&env);
        Ok(vault_id)
    }

    pub fn deposit(
        env: Env,
        vault_id: u64,
        depositor: Address,
        amount: i128,
    ) -> Result<i128, Error> {
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        depositor.require_auth();
        let mut vault = Self::load_vault(&env, vault_id)?;
        let shares = Self::shares_for_assets(&vault, amount)?;
        if shares <= 0 {
            return Err(Error::InvalidAmount);
        }
        Self::pull(&env, &depositor, amount)?;
        vault.total_assets = Self::add(vault.total_assets, amount)?;
        vault.total_shares = Self::add(vault.total_shares, shares)?;
        Self::save_vault(&env, vault_id, &vault);
        let balance = Self::add(Self::shares_of(&env, vault_id, &depositor), shares)?;
        Self::set_shares(&env, vault_id, &depositor, balance);
        Deposited {
            vault_id,
            depositor,
            amount,
            shares,
        }
        .publish(&env);
        Ok(shares)
    }

    /// Withdraw unreserved money only. The value of queued shares is not
    /// available here, and reserved money can never leave this way.
    pub fn withdraw(
        env: Env,
        vault_id: u64,
        depositor: Address,
        shares: i128,
    ) -> Result<i128, Error> {
        if shares <= 0 {
            return Err(Error::InvalidAmount);
        }
        depositor.require_auth();
        let mut vault = Self::load_vault(&env, vault_id)?;
        let balance = Self::shares_of(&env, vault_id, &depositor);
        if shares > balance {
            return Err(Error::InsufficientShares);
        }
        let amount = Self::assets_for_shares(&vault, shares)?;
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        if amount > Self::available(&vault)? {
            return Err(Error::InsufficientFreeFunds);
        }
        vault.total_assets = Self::sub(vault.total_assets, amount)?;
        vault.total_shares = Self::sub(vault.total_shares, shares)?;
        Self::save_vault(&env, vault_id, &vault);
        Self::set_shares(&env, vault_id, &depositor, Self::sub(balance, shares)?);
        Self::push(&env, &depositor, amount)?;
        Withdrawn {
            vault_id,
            depositor,
            amount,
            shares,
        }
        .publish(&env);
        Ok(amount)
    }

    /// Join the exit queue. Queued shares back no new payments from this
    /// moment, and still share fees and losses until paid.
    pub fn request_exit(
        env: Env,
        vault_id: u64,
        depositor: Address,
        shares: i128,
    ) -> Result<(), Error> {
        if shares <= 0 {
            return Err(Error::InvalidAmount);
        }
        depositor.require_auth();
        let mut vault = Self::load_vault(&env, vault_id)?;
        let balance = Self::shares_of(&env, vault_id, &depositor);
        if shares > balance {
            return Err(Error::InsufficientShares);
        }
        Self::set_shares(&env, vault_id, &depositor, Self::sub(balance, shares)?);
        let queued = Self::add(Self::queued_of(&env, vault_id, &depositor), shares)?;
        Self::set_queued(&env, vault_id, &depositor, queued);
        vault.queued_shares = Self::add(vault.queued_shares, shares)?;
        Self::save_vault(&env, vault_id, &vault);
        ExitRequested {
            vault_id,
            depositor,
            shares,
        }
        .publish(&env);
        Ok(())
    }

    /// Pay queued shares out of gross unreserved money: the lesser of the
    /// current queued value and the free unreserved balance. Call again
    /// as reserves release to collect the rest.
    pub fn claim_exit(env: Env, vault_id: u64, depositor: Address) -> Result<i128, Error> {
        depositor.require_auth();
        let mut vault = Self::load_vault(&env, vault_id)?;
        let queued = Self::queued_of(&env, vault_id, &depositor);
        if queued <= 0 {
            return Err(Error::NothingToClaim);
        }
        let value = Self::assets_for_shares(&vault, queued)?;
        let free = Self::gross_unreserved(&vault)?;
        let amount = if value < free { value } else { free };
        if amount <= 0 {
            return Err(Error::InsufficientFreeFunds);
        }
        let burned = if amount >= value {
            queued
        } else {
            let part = Self::shares_for_assets(&vault, amount)?;
            if part <= 0 {
                return Err(Error::InsufficientFreeFunds);
            }
            if part > queued {
                queued
            } else {
                part
            }
        };
        vault.total_assets = Self::sub(vault.total_assets, amount)?;
        vault.total_shares = Self::sub(vault.total_shares, burned)?;
        vault.queued_shares = Self::sub(vault.queued_shares, burned)?;
        Self::save_vault(&env, vault_id, &vault);
        let left = Self::sub(queued, burned)?;
        Self::set_queued(&env, vault_id, &depositor, left);
        Self::push(&env, &depositor, amount)?;
        ExitClaimed {
            vault_id,
            depositor,
            amount,
            shares_burned: burned,
            shares_left: left,
        }
        .publish(&env);
        Ok(amount)
    }

    // Merchant application and terms.

    /// Apply to a vault. This grants no cover on its own. Profile text
    /// lives off chain, only its hash is stored. Bond offered is what the
    /// merchant says they will post; posting is `post_bond`.
    pub fn apply(
        env: Env,
        vault_id: u64,
        merchant: Address,
        profile_hash: BytesN<32>,
        requested_limit: i128,
        bond_offered: i128,
    ) -> Result<(), Error> {
        if requested_limit <= 0 || bond_offered < 0 {
            return Err(Error::InvalidAmount);
        }
        merchant.require_auth();
        Self::load_vault(&env, vault_id)?;
        let mut record = Self::load_merchant_or_blank(&env, vault_id, &merchant);
        if record.status != MerchantStatus::None && record.status != MerchantStatus::Rejected {
            return Err(Error::WrongStatus);
        }
        record.status = MerchantStatus::Submitted;
        record.profile_hash = profile_hash;
        record.requested_limit = requested_limit;
        record.bond_offered = bond_offered;
        Self::save_merchant(&env, vault_id, &merchant, &record);
        ApplicationSubmitted {
            vault_id,
            merchant,
            requested_limit,
            bond_offered,
        }
        .publish(&env);
        Ok(())
    }

    pub fn review_application(
        env: Env,
        vault_id: u64,
        manager: Address,
        merchant: Address,
    ) -> Result<(), Error> {
        let vault = Self::load_vault(&env, vault_id)?;
        Self::require_manager(&vault, &manager)?;
        let mut record = Self::load_merchant(&env, vault_id, &merchant)?;
        if record.status != MerchantStatus::Submitted {
            return Err(Error::WrongStatus);
        }
        record.status = MerchantStatus::UnderReview;
        Self::save_merchant(&env, vault_id, &merchant, &record);
        ApplicationReviewed { vault_id, merchant }.publish(&env);
        Ok(())
    }

    /// Approve with terms. Cover starts only after the approval delay,
    /// which is at least the longest life of a payment: dispute window
    /// plus response time plus both ruling periods. The ruling period is
    /// `ruling_secs`, given to the arbiter and then to the backup.
    #[allow(clippy::too_many_arguments)]
    pub fn approve_merchant(
        env: Env,
        vault_id: u64,
        manager: Address,
        merchant: Address,
        limit: i128,
        bond_bps: u32,
        fee_bps: u32,
        dispute_window: u64,
        response_secs: u64,
        ruling_secs: u64,
        arbiter: Address,
        backup_arbiter: Address,
    ) -> Result<u64, Error> {
        if limit <= 0
            || bond_bps < MIN_BOND_BPS
            || bond_bps > 10_000
            || fee_bps == 0
            || fee_bps > MAX_FEE_BPS
            || dispute_window < MIN_DISPUTE_WINDOW
            || dispute_window > MAX_DISPUTE_WINDOW
            || response_secs < MIN_RESPONSE_SECS
            || response_secs > MAX_RESPONSE_SECS
            || ruling_secs < MIN_RULING_SECS
            || ruling_secs > MAX_RULING_SECS
            || merchant == manager
            || arbiter == backup_arbiter
            || arbiter == merchant
            || backup_arbiter == merchant
            || arbiter == manager
            || backup_arbiter == manager
        {
            return Err(Error::InvalidTerms);
        }
        let vault = Self::load_vault(&env, vault_id)?;
        Self::require_manager(&vault, &manager)?;
        if arbiter == vault.manager || backup_arbiter == vault.manager {
            return Err(Error::InvalidTerms);
        }
        let mut record = Self::load_merchant(&env, vault_id, &merchant)?;
        if record.status != MerchantStatus::Submitted
            && record.status != MerchantStatus::UnderReview
        {
            return Err(Error::WrongStatus);
        }
        record.limit = limit;
        record.bond_bps = bond_bps;
        record.fee_bps = fee_bps;
        record.dispute_window = dispute_window;
        record.response_secs = response_secs;
        record.ruling_secs = ruling_secs;
        record.arbiter = arbiter;
        record.backup_arbiter = backup_arbiter;
        record.pending_limit = 0;
        record.pending_limit_time = 0;
        let delay = Self::approval_delay(&record)?;
        record.activation_time = Self::now(&env)
            .checked_add(delay)
            .ok_or(Error::Overflow)?;
        record.status = MerchantStatus::ApprovedPending;
        let activation_time = record.activation_time;
        Self::save_merchant(&env, vault_id, &merchant, &record);
        MerchantApproved {
            vault_id,
            merchant,
            limit,
            activation_time,
        }
        .publish(&env);
        Ok(activation_time)
    }

    pub fn reject_merchant(
        env: Env,
        vault_id: u64,
        manager: Address,
        merchant: Address,
        reason_hash: BytesN<32>,
    ) -> Result<(), Error> {
        let vault = Self::load_vault(&env, vault_id)?;
        Self::require_manager(&vault, &manager)?;
        let mut record = Self::load_merchant(&env, vault_id, &merchant)?;
        if record.status != MerchantStatus::Submitted
            && record.status != MerchantStatus::UnderReview
        {
            return Err(Error::WrongStatus);
        }
        record.status = MerchantStatus::Rejected;
        record.reason_hash = reason_hash.clone();
        Self::save_merchant(&env, vault_id, &merchant, &record);
        MerchantRejected {
            vault_id,
            merchant,
            reason_hash,
        }
        .publish(&env);
        Ok(())
    }

    /// Activate after the approval delay, once some bond is posted.
    pub fn activate_merchant(
        env: Env,
        vault_id: u64,
        merchant: Address,
    ) -> Result<(), Error> {
        merchant.require_auth();
        Self::load_vault(&env, vault_id)?;
        let mut record = Self::load_merchant(&env, vault_id, &merchant)?;
        if record.status != MerchantStatus::ApprovedPending {
            return Err(Error::WrongStatus);
        }
        if Self::now(&env) < record.activation_time {
            return Err(Error::DeadlineNotReached);
        }
        if record.free_bond <= 0 {
            return Err(Error::InsufficientBond);
        }
        record.status = MerchantStatus::Active;
        Self::save_merchant(&env, vault_id, &merchant, &record);
        MerchantActivated { vault_id, merchant }.publish(&env);
        Ok(())
    }

    /// Suspension is immediate. Existing payments and disputes continue.
    pub fn suspend_merchant(
        env: Env,
        vault_id: u64,
        manager: Address,
        merchant: Address,
    ) -> Result<(), Error> {
        let vault = Self::load_vault(&env, vault_id)?;
        Self::require_manager(&vault, &manager)?;
        let mut record = Self::load_merchant(&env, vault_id, &merchant)?;
        if record.status != MerchantStatus::Active {
            return Err(Error::WrongStatus);
        }
        record.status = MerchantStatus::Suspended;
        Self::save_merchant(&env, vault_id, &merchant, &record);
        MerchantSuspended { vault_id, merchant }.publish(&env);
        Ok(())
    }

    /// Bring a suspended merchant back through the approval delay, then
    /// the merchant activates again. There is no instant unsuspend.
    pub fn resume_merchant(
        env: Env,
        vault_id: u64,
        manager: Address,
        merchant: Address,
    ) -> Result<u64, Error> {
        let vault = Self::load_vault(&env, vault_id)?;
        Self::require_manager(&vault, &manager)?;
        let mut record = Self::load_merchant(&env, vault_id, &merchant)?;
        if record.status != MerchantStatus::Suspended {
            return Err(Error::WrongStatus);
        }
        let delay = Self::approval_delay(&record)?;
        record.activation_time = Self::now(&env)
            .checked_add(delay)
            .ok_or(Error::Overflow)?;
        record.status = MerchantStatus::ApprovedPending;
        let activation_time = record.activation_time;
        Self::save_merchant(&env, vault_id, &merchant, &record);
        MerchantApproved {
            vault_id,
            merchant,
            limit: record.limit,
            activation_time,
        }
        .publish(&env);
        Ok(activation_time)
    }

    /// Lowering a limit is immediate. Raising it waits through the same
    /// delay as approval, then anyone applies it with `apply_pending_limit`.
    pub fn set_limit(
        env: Env,
        vault_id: u64,
        manager: Address,
        merchant: Address,
        new_limit: i128,
    ) -> Result<(), Error> {
        if new_limit < 0 {
            return Err(Error::InvalidAmount);
        }
        let vault = Self::load_vault(&env, vault_id)?;
        Self::require_manager(&vault, &manager)?;
        let mut record = Self::load_merchant(&env, vault_id, &merchant)?;
        if record.status != MerchantStatus::Active
            && record.status != MerchantStatus::Suspended
            && record.status != MerchantStatus::ApprovedPending
        {
            return Err(Error::WrongStatus);
        }
        if new_limit <= record.limit {
            record.limit = new_limit;
            record.pending_limit = 0;
            record.pending_limit_time = 0;
            Self::save_merchant(&env, vault_id, &merchant, &record);
            LimitChanged {
                vault_id,
                merchant,
                limit: new_limit,
            }
            .publish(&env);
        } else {
            let delay = Self::approval_delay(&record)?;
            record.pending_limit = new_limit;
            record.pending_limit_time = Self::now(&env)
                .checked_add(delay)
                .ok_or(Error::Overflow)?;
            let pending_limit_time = record.pending_limit_time;
            Self::save_merchant(&env, vault_id, &merchant, &record);
            LimitPending {
                vault_id,
                merchant,
                pending_limit: new_limit,
                pending_limit_time,
            }
            .publish(&env);
        }
        Ok(())
    }

    pub fn apply_pending_limit(
        env: Env,
        vault_id: u64,
        merchant: Address,
    ) -> Result<i128, Error> {
        Self::load_vault(&env, vault_id)?;
        let mut record = Self::load_merchant(&env, vault_id, &merchant)?;
        if record.pending_limit <= 0 {
            return Err(Error::WrongStatus);
        }
        if Self::now(&env) < record.pending_limit_time {
            return Err(Error::DeadlineNotReached);
        }
        record.limit = record.pending_limit;
        record.pending_limit = 0;
        record.pending_limit_time = 0;
        let limit = record.limit;
        Self::save_merchant(&env, vault_id, &merchant, &record);
        LimitChanged {
            vault_id,
            merchant,
            limit,
        }
        .publish(&env);
        Ok(limit)
    }

    /// Post or top up bond at any time, before or after activation.
    pub fn post_bond(
        env: Env,
        vault_id: u64,
        merchant: Address,
        amount: i128,
    ) -> Result<i128, Error> {
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        merchant.require_auth();
        Self::load_vault(&env, vault_id)?;
        let mut record = Self::load_merchant_or_blank(&env, vault_id, &merchant);
        Self::pull(&env, &merchant, amount)?;
        record.free_bond = Self::add(record.free_bond, amount)?;
        let free_bond = record.free_bond;
        Self::save_merchant(&env, vault_id, &merchant, &record);
        BondPosted {
            vault_id,
            merchant,
            amount,
            free_bond,
        }
        .publish(&env);
        Ok(free_bond)
    }

    /// Withdraw free bond only. Reserved bond slices cannot leave.
    pub fn withdraw_bond(
        env: Env,
        vault_id: u64,
        merchant: Address,
        amount: i128,
    ) -> Result<i128, Error> {
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        merchant.require_auth();
        Self::load_vault(&env, vault_id)?;
        let mut record = Self::load_merchant(&env, vault_id, &merchant)?;
        if amount > record.free_bond {
            return Err(Error::InsufficientBond);
        }
        record.free_bond = Self::sub(record.free_bond, amount)?;
        let free_bond = record.free_bond;
        Self::save_merchant(&env, vault_id, &merchant, &record);
        Self::push(&env, &merchant, amount)?;
        BondWithdrawn {
            vault_id,
            merchant,
            amount,
            free_bond,
        }
        .publish(&env);
        Ok(free_bond)
    }

    // Orders and payments.

    /// Create an order. An order alone reserves nothing; cover is checked
    /// and reserved when the buyer pays, so an order for a merchant who is
    /// not active yet can exist but cannot be paid.
    pub fn create_order(
        env: Env,
        vault_id: u64,
        merchant: Address,
        amount: i128,
        reference_hash: BytesN<32>,
        expiry: u64,
    ) -> Result<u64, Error> {
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        if expiry <= Self::now(&env) {
            return Err(Error::OrderExpired);
        }
        merchant.require_auth();
        Self::load_vault(&env, vault_id)?;
        let order_id = Self::next_id(&env, DataKey::NextOrder);
        let order = Order {
            vault_id,
            merchant: merchant.clone(),
            amount,
            reference_hash,
            expiry,
            payment_id: 0,
        };
        Self::save_order(&env, order_id, &order);
        Self::bump_instance(&env);
        OrderCreated {
            order_id,
            vault_id,
            merchant,
            amount,
            expiry,
        }
        .publish(&env);
        Ok(order_id)
    }

    /// Pay an order. Cover is checked and reserved before the fee is
    /// added, so the fee never counts toward its own payment cover:
    /// bond slice b is ceil(amount * bond_bps / 10000), vault slice is
    /// amount minus b, fee is ceil(amount * fee_bps / 10000). The merchant
    /// receives amount minus fee at once. If cover is short in any check,
    /// the whole payment fails and no money moves.
    pub fn pay(env: Env, order_id: u64, buyer: Address) -> Result<u64, Error> {
        if Self::paused(&env) {
            return Err(Error::Paused);
        }
        buyer.require_auth();
        let mut order = Self::load_order(&env, order_id)?;
        if buyer == order.merchant {
            return Err(Error::Unauthorized);
        }
        if order.payment_id != 0 {
            return Err(Error::OrderAlreadyPaid);
        }
        let now = Self::now(&env);
        if now > order.expiry {
            return Err(Error::OrderExpired);
        }
        let mut vault = Self::load_vault(&env, order.vault_id)?;
        let mut record = Self::load_merchant(&env, order.vault_id, &order.merchant)?;
        if record.status != MerchantStatus::Active {
            return Err(Error::WrongStatus);
        }
        if buyer == record.arbiter || buyer == record.backup_arbiter {
            return Err(Error::Unauthorized);
        }
        let amount = order.amount;
        let bond_slice = Self::mul_div_ceil(amount, record.bond_bps as i128, BPS_DENOM)?;
        let vault_slice = Self::sub(amount, bond_slice)?;
        let fee = Self::mul_div_ceil(amount, record.fee_bps as i128, BPS_DENOM)?;
        if fee >= amount {
            return Err(Error::InvalidTerms);
        }
        if record.free_bond < bond_slice {
            return Err(Error::InsufficientBond);
        }
        // Room under the limit counts open vault slices and past losses.
        let room = Self::sub(
            Self::sub(record.limit, record.open_vault_slices)?,
            record.cumulative_losses,
        )?;
        if vault_slice > room {
            return Err(Error::InsufficientCover);
        }
        if vault_slice > Self::available(&vault)? {
            return Err(Error::InsufficientCover);
        }
        // Reserve first, from money already in place.
        record.free_bond = Self::sub(record.free_bond, bond_slice)?;
        record.open_vault_slices = Self::add(record.open_vault_slices, vault_slice)?;
        vault.reserved = Self::add(vault.reserved, vault_slice)?;
        // Then the fee lands as unreserved vault money.
        vault.total_assets = Self::add(vault.total_assets, fee)?;
        Self::save_vault(&env, order.vault_id, &vault);
        Self::save_merchant(&env, order.vault_id, &order.merchant, &record);

        // Dispute deposit: 5 percent of the price, at least 1 USDC, at
        // most 25 USDC, fixed in the payment record.
        let five_percent = Self::mul_div_ceil(amount, 500, BPS_DENOM)?;
        let deposit_amount = if five_percent < MIN_DEPOSIT {
            MIN_DEPOSIT
        } else if five_percent > MAX_DEPOSIT {
            MAX_DEPOSIT
        } else {
            five_percent
        };
        let dispute_deadline = now
            .checked_add(record.dispute_window)
            .ok_or(Error::Overflow)?;
        let zero = BytesN::from_array(&env, &[0u8; 32]);
        let payment_id = Self::next_id(&env, DataKey::NextPayment);
        let payment = Payment {
            order_id,
            vault_id: order.vault_id,
            merchant: order.merchant.clone(),
            buyer: buyer.clone(),
            amount,
            bond_reserved: bond_slice,
            vault_reserved: vault_slice,
            fee_paid: fee,
            voluntary_refunded: 0,
            status: PaymentStatus::Open,
            paid_at: now,
            dispute_deadline,
            response_deadline: 0,
            ruling_deadline: 0,
            backup_deadline: 0,
            bond_bps: record.bond_bps,
            fee_bps: record.fee_bps,
            dispute_window: record.dispute_window,
            response_secs: record.response_secs,
            ruling_secs: record.ruling_secs,
            arbiter: record.arbiter.clone(),
            backup_arbiter: record.backup_arbiter.clone(),
            deposit_amount,
            buyer_deposit: 0,
            merchant_deposit: 0,
            buyer_evidence: zero.clone(),
            merchant_evidence: zero,
        };
        Self::save_payment(&env, payment_id, &payment);
        order.payment_id = payment_id;
        Self::save_order(&env, order_id, &order);
        Self::bump_instance(&env);

        // Buyer pays the full amount in; merchant is paid at once, less
        // the fee which stays in the vault. A failed transfer reverts
        // the whole payment, reserve included.
        Self::pull(&env, &buyer, amount)?;
        Self::push(&env, &order.merchant, Self::sub(amount, fee)?)?;
        PaymentMade {
            payment_id,
            vault_id: order.vault_id,
            merchant: order.merchant.clone(),
            buyer,
            amount,
            bond_slice,
            vault_slice,
            fee,
            dispute_deadline,
        }
        .publish(&env);
        Ok(payment_id)
    }

    // Disputes.

    pub fn open_dispute(
        env: Env,
        payment_id: u64,
        buyer: Address,
        evidence_hash: BytesN<32>,
    ) -> Result<(), Error> {
        buyer.require_auth();
        let mut payment = Self::load_payment(&env, payment_id)?;
        if buyer != payment.buyer {
            return Err(Error::Unauthorized);
        }
        if payment.status != PaymentStatus::Open {
            return Err(Error::WrongStatus);
        }
        let now = Self::now(&env);
        if now > payment.dispute_deadline {
            return Err(Error::DeadlinePassed);
        }
        Self::pull(&env, &buyer, payment.deposit_amount)?;
        payment.buyer_deposit = payment.deposit_amount;
        payment.buyer_evidence = evidence_hash;
        payment.response_deadline = now
            .checked_add(payment.response_secs)
            .ok_or(Error::Overflow)?;
        payment.status = PaymentStatus::Disputed;
        let response_deadline = payment.response_deadline;
        let deposit = payment.deposit_amount;
        Self::save_payment(&env, payment_id, &payment);
        DisputeOpened {
            payment_id,
            buyer,
            deposit,
            response_deadline,
        }
        .publish(&env);
        Ok(())
    }

    /// Merchant answers with a matching deposit, taken from free bond when
    /// `from_free_bond` is true, otherwise pulled from the merchant wallet.
    pub fn answer_dispute(
        env: Env,
        payment_id: u64,
        merchant: Address,
        evidence_hash: BytesN<32>,
        from_free_bond: bool,
    ) -> Result<(), Error> {
        merchant.require_auth();
        let mut payment = Self::load_payment(&env, payment_id)?;
        if merchant != payment.merchant {
            return Err(Error::Unauthorized);
        }
        if payment.status != PaymentStatus::Disputed {
            return Err(Error::WrongStatus);
        }
        let now = Self::now(&env);
        if now > payment.response_deadline {
            return Err(Error::DeadlinePassed);
        }
        if from_free_bond {
            let mut record = Self::load_merchant(&env, payment.vault_id, &merchant)?;
            if record.free_bond < payment.deposit_amount {
                return Err(Error::InsufficientBond);
            }
            record.free_bond = Self::sub(record.free_bond, payment.deposit_amount)?;
            Self::save_merchant(&env, payment.vault_id, &merchant, &record);
        } else {
            Self::pull(&env, &merchant, payment.deposit_amount)?;
        }
        payment.merchant_deposit = payment.deposit_amount;
        payment.merchant_evidence = evidence_hash;
        payment.ruling_deadline = now
            .checked_add(payment.ruling_secs)
            .ok_or(Error::Overflow)?;
        payment.backup_deadline = payment
            .ruling_deadline
            .checked_add(payment.ruling_secs)
            .ok_or(Error::Overflow)?;
        payment.status = PaymentStatus::Answered;
        let ruling_deadline = payment.ruling_deadline;
        let deposit = payment.deposit_amount;
        Self::save_payment(&env, payment_id, &payment);
        DisputeAnswered {
            payment_id,
            merchant,
            deposit,
            ruling_deadline,
        }
        .publish(&env);
        Ok(())
    }

    /// Silent merchant loses. Anyone can call this after the response
    /// deadline. The buyer is credited the full refundable amount plus
    /// their deposit back.
    pub fn claim_silent_win(env: Env, payment_id: u64) -> Result<i128, Error> {
        let mut payment = Self::load_payment(&env, payment_id)?;
        if payment.status != PaymentStatus::Disputed {
            return Err(Error::WrongStatus);
        }
        if Self::now(&env) <= payment.response_deadline {
            return Err(Error::DeadlineNotReached);
        }
        let award = Self::add(payment.bond_reserved, payment.vault_reserved)?;
        let (bond_paid, vault_paid) = Self::settle_award(&env, &mut payment, award)?;
        Self::return_deposits(&env, &mut payment)?;
        payment.status = PaymentStatus::Settled;
        Self::save_payment(&env, payment_id, &payment);
        SilentWin {
            payment_id,
            award,
            bond_paid,
            vault_paid,
        }
        .publish(&env);
        Ok(award)
    }

    /// Arbiter ruling. The arbiter rules within the first ruling period,
    /// the backup arbiter within the second. Award zero means the claim
    /// fails and the buyer deposit pays the arbiter. A full award means
    /// the merchant deposit pays the arbiter. A partial award splits the
    /// deposit cost: each side forfeits half its deposit to the arbiter
    /// and gets half back. Winner deposits are returned as claimable
    /// credits in every case.
    pub fn rule(
        env: Env,
        payment_id: u64,
        arbiter: Address,
        award: i128,
    ) -> Result<(), Error> {
        arbiter.require_auth();
        let mut payment = Self::load_payment(&env, payment_id)?;
        if payment.status != PaymentStatus::Answered {
            return Err(Error::WrongStatus);
        }
        let now = Self::now(&env);
        if arbiter == payment.arbiter {
            if now > payment.ruling_deadline {
                return Err(Error::DeadlinePassed);
            }
        } else if arbiter == payment.backup_arbiter {
            if now <= payment.ruling_deadline {
                return Err(Error::DeadlineNotReached);
            }
            if now > payment.backup_deadline {
                return Err(Error::DeadlinePassed);
            }
        } else {
            return Err(Error::Unauthorized);
        }
        let refundable = Self::add(payment.bond_reserved, payment.vault_reserved)?;
        if award < 0 || award > refundable {
            return Err(Error::AwardTooLarge);
        }
        let buyer_deposit = payment.buyer_deposit;
        let merchant_deposit = payment.merchant_deposit;
        payment.buyer_deposit = 0;
        payment.merchant_deposit = 0;
        if award == 0 {
            Self::credit(&env, &arbiter, buyer_deposit)?;
            Self::credit(&env, &payment.merchant.clone(), merchant_deposit)?;
        } else if award == refundable {
            Self::credit(&env, &arbiter, merchant_deposit)?;
            Self::credit(&env, &payment.buyer.clone(), buyer_deposit)?;
        } else {
            let buyer_half = buyer_deposit / 2;
            let merchant_half = merchant_deposit / 2;
            Self::credit(&env, &arbiter, Self::add(buyer_half, merchant_half)?)?;
            Self::credit(
                &env,
                &payment.buyer.clone(),
                Self::sub(buyer_deposit, buyer_half)?,
            )?;
            Self::credit(
                &env,
                &payment.merchant.clone(),
                Self::sub(merchant_deposit, merchant_half)?,
            )?;
        }
        let (bond_paid, vault_paid) = Self::settle_award(&env, &mut payment, award)?;
        payment.status = PaymentStatus::Settled;
        Self::save_payment(&env, payment_id, &payment);
        Ruled {
            payment_id,
            arbiter,
            award,
            bond_paid,
            vault_paid,
        }
        .publish(&env);
        Ok(())
    }

    /// Both arbiters missed their periods. Arbiter failure is not the
    /// buyer fault, so the buyer is refunded in full from the reserve,
    /// bond first and vault second, and both deposits go back.
    pub fn claim_lapsed(env: Env, payment_id: u64) -> Result<i128, Error> {
        let mut payment = Self::load_payment(&env, payment_id)?;
        if payment.status != PaymentStatus::Answered {
            return Err(Error::WrongStatus);
        }
        if Self::now(&env) <= payment.backup_deadline {
            return Err(Error::DeadlineNotReached);
        }
        let award = Self::add(payment.bond_reserved, payment.vault_reserved)?;
        let (bond_paid, vault_paid) = Self::settle_award(&env, &mut payment, award)?;
        Self::return_deposits(&env, &mut payment)?;
        payment.status = PaymentStatus::Settled;
        Self::save_payment(&env, payment_id, &payment);
        ClaimLapsed { payment_id, award, bond_paid, vault_paid }.publish(&env);
        Ok(award)
    }

    /// Merchant refunds from their own wallet, never from the reserve.
    /// The refund releases vault cover first, then bond cover. Refunding
    /// the full amount still refundable closes the payment and returns
    /// any dispute deposits.
    pub fn voluntary_refund(
        env: Env,
        payment_id: u64,
        merchant: Address,
        amount: i128,
    ) -> Result<i128, Error> {
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        merchant.require_auth();
        let mut payment = Self::load_payment(&env, payment_id)?;
        if merchant != payment.merchant {
            return Err(Error::Unauthorized);
        }
        if payment.status != PaymentStatus::Open
            && payment.status != PaymentStatus::Disputed
            && payment.status != PaymentStatus::Answered
        {
            return Err(Error::WrongStatus);
        }
        let refundable = Self::add(payment.bond_reserved, payment.vault_reserved)?;
        if amount > refundable {
            return Err(Error::AwardTooLarge);
        }
        Self::pull(&env, &merchant, amount)?;
        Self::credit(&env, &payment.buyer.clone(), amount)?;
        payment.voluntary_refunded = Self::add(payment.voluntary_refunded, amount)?;

        let vault_release = if amount < payment.vault_reserved {
            amount
        } else {
            payment.vault_reserved
        };
        let bond_release = Self::sub(amount, vault_release)?;
        if vault_release > 0 {
            let mut vault = Self::load_vault(&env, payment.vault_id)?;
            vault.reserved = Self::sub(vault.reserved, vault_release)?;
            Self::save_vault(&env, payment.vault_id, &vault);
            payment.vault_reserved = Self::sub(payment.vault_reserved, vault_release)?;
        }
        let mut record = Self::load_merchant(&env, payment.vault_id, &merchant)?;
        record.open_vault_slices = Self::sub(record.open_vault_slices, vault_release)?;
        if bond_release > 0 {
            payment.bond_reserved = Self::sub(payment.bond_reserved, bond_release)?;
            record.free_bond = Self::add(record.free_bond, bond_release)?;
        }
        Self::save_merchant(&env, payment.vault_id, &merchant, &record);

        let left = Self::sub(refundable, amount)?;
        if left == 0 {
            Self::return_deposits(&env, &mut payment)?;
            payment.status = PaymentStatus::Refunded;
        }
        Self::save_payment(&env, payment_id, &payment);
        VoluntaryRefund {
            payment_id,
            amount,
            refundable_left: left,
        }
        .publish(&env);
        Ok(left)
    }

    /// Close a payment whose dispute window expired untouched. Anyone can
    /// call this. The reserve is released, bond back to free bond and the
    /// vault slice back to unreserved.
    pub fn close_expired(env: Env, payment_id: u64) -> Result<(), Error> {
        let mut payment = Self::load_payment(&env, payment_id)?;
        if payment.status != PaymentStatus::Open {
            return Err(Error::WrongStatus);
        }
        if Self::now(&env) <= payment.dispute_deadline {
            return Err(Error::DeadlineNotReached);
        }
        Self::release_reserve(&env, &mut payment)?;
        payment.status = PaymentStatus::Closed;
        Self::save_payment(&env, payment_id, &payment);
        PaymentClosed { payment_id }.publish(&env);
        Ok(())
    }

    /// Withdraw a claimable credit: buyer refunds, returned deposits and
    /// arbiter pay all arrive this way.
    pub fn claim(env: Env, who: Address) -> Result<i128, Error> {
        who.require_auth();
        let amount = Self::claimable_of(&env, &who);
        if amount <= 0 {
            return Err(Error::NothingToClaim);
        }
        let key = DataKey::Claimable(who.clone());
        env.storage().persistent().set(&key, &0i128);
        Self::bump(&env, &key);
        Self::push(&env, &who, amount)?;
        ClaimWithdrawn { who, amount }.publish(&env);
        Ok(amount)
    }

    // Reads and keeper helpers.

    pub fn get_vault(env: Env, vault_id: u64) -> Result<Vault, Error> {
        Self::load_vault(&env, vault_id)
    }

    pub fn get_merchant(
        env: Env,
        vault_id: u64,
        merchant: Address,
    ) -> Result<Merchant, Error> {
        Self::load_merchant(&env, vault_id, &merchant)
    }

    pub fn get_order(env: Env, order_id: u64) -> Result<Order, Error> {
        Self::load_order(&env, order_id)
    }

    pub fn get_payment(env: Env, payment_id: u64) -> Result<Payment, Error> {
        Self::load_payment(&env, payment_id)
    }

    pub fn shares_balance(env: Env, vault_id: u64, who: Address) -> i128 {
        Self::shares_of(&env, vault_id, &who)
    }

    pub fn queued_balance(env: Env, vault_id: u64, who: Address) -> i128 {
        Self::queued_of(&env, vault_id, &who)
    }

    pub fn claimable_balance(env: Env, who: Address) -> i128 {
        Self::claimable_of(&env, &who)
    }

    /// Vault money free to back new payments right now.
    pub fn available_cover(env: Env, vault_id: u64) -> Result<i128, Error> {
        let vault = Self::load_vault(&env, vault_id)?;
        Self::available(&vault)
    }

    /// Room left under a merchant limit: limit minus open vault slices
    /// minus cumulative vault losses. Can be negative after a limit cut.
    pub fn merchant_room(env: Env, vault_id: u64, merchant: Address) -> Result<i128, Error> {
        let record = Self::load_merchant(&env, vault_id, &merchant)?;
        Self::sub(
            Self::sub(record.limit, record.open_vault_slices)?,
            record.cumulative_losses,
        )
    }

    pub fn preview_deposit(env: Env, vault_id: u64, amount: i128) -> Result<i128, Error> {
        let vault = Self::load_vault(&env, vault_id)?;
        Self::shares_for_assets(&vault, amount)
    }

    pub fn preview_withdraw(env: Env, vault_id: u64, shares: i128) -> Result<i128, Error> {
        let vault = Self::load_vault(&env, vault_id)?;
        Self::assets_for_shares(&vault, shares)
    }

    /// Anyone can pay to keep records alive beyond the built in bump.
    pub fn bump_payment(env: Env, payment_id: u64) -> Result<(), Error> {
        Self::load_payment(&env, payment_id)?;
        Self::bump_instance(&env);
        Ok(())
    }

    pub fn bump_vault(env: Env, vault_id: u64) -> Result<(), Error> {
        Self::load_vault(&env, vault_id)?;
        Self::bump_instance(&env);
        Ok(())
    }

    pub fn bump_merchant(env: Env, vault_id: u64, merchant: Address) -> Result<(), Error> {
        Self::load_merchant(&env, vault_id, &merchant)?;
        Self::bump_instance(&env);
        Ok(())
    }
}

#[cfg(test)]
mod test;
