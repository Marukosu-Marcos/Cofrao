#![no_std]
//! Combinado do Cofrão: pay for an order in parts with a Stellar asset. TESTNET prototype, not audited.
//!
//! The contract holds the parts. When the total is reached, the same transaction pays the merchant.
//! If the deadline passes first, anyone can trigger the refund, and only the buyer receives it.
//! No admin, no upgrade, no fee: nobody else can move the money.
use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, token::TokenClient, Address, BytesN, Env,
};

#[cfg(test)]
mod test;

const LEDGERS_PER_DAY: u32 = 17_280; // ~5 s per ledger
/// Longest order. The entry TTL below is longer, so the refund stays reachable.
pub const MAX_DURATION_SECS: u64 = 90 * 24 * 60 * 60;
const TTL_EXTEND_TO: u32 = 150 * LEDGERS_PER_DAY;
const TTL_THRESHOLD: u32 = 120 * LEDGERS_PER_DAY;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    OrderExists = 1,
    OrderNotFound = 2,
    InvalidAmount = 3,
    InvalidDeadline = 4,
    /// Order already settled or refunded.
    OrderClosed = 5,
    Expired = 6,
    NotExpired = 7,
    /// The part is larger than what is still due.
    Overpayment = 8,
    InvalidMerchant = 9,
}

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Status {
    Open = 0,
    Settled = 1,
    Refunded = 2,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Order {
    pub merchant: Address,
    pub total: i128,
    pub paid: i128,
    /// Unix time, in seconds.
    pub deadline: u64,
    pub status: Status,
}

#[contracttype]
pub enum DataKey {
    Token,
    /// Keyed by buyer too, so nobody can take another buyer's order id.
    Order(Address, BytesN<32>),
}

#[contract]
pub struct Carne;

#[contractimpl]
impl Carne {
    /// `token`: contract address of the Stellar asset (SAC). Fixed forever.
    pub fn __constructor(env: Env, token: Address) {
        env.storage().instance().set(&DataKey::Token, &token);
    }

    /// The buyer opens an order. No money moves here.
    pub fn open(
        env: Env,
        buyer: Address,
        order_id: BytesN<32>,
        merchant: Address,
        total: i128,
        deadline: u64,
    ) -> Result<(), Error> {
        buyer.require_auth();
        if total <= 0 {
            return Err(Error::InvalidAmount);
        }
        if merchant == buyer || merchant == env.current_contract_address() {
            return Err(Error::InvalidMerchant);
        }
        let now = env.ledger().timestamp();
        if deadline <= now || deadline - now > MAX_DURATION_SECS {
            return Err(Error::InvalidDeadline);
        }
        let key = DataKey::Order(buyer, order_id);
        if env.storage().persistent().has(&key) {
            return Err(Error::OrderExists);
        }
        let order = Order { merchant, total, paid: 0, deadline, status: Status::Open };
        save(&env, &key, &order);
        Ok(())
    }

    /// Pays one part. The part that completes the total also pays the merchant, atomically.
    /// Returns what is still due.
    pub fn pay(env: Env, buyer: Address, order_id: BytesN<32>, amount: i128) -> Result<i128, Error> {
        buyer.require_auth();
        let key = DataKey::Order(buyer.clone(), order_id);
        let mut order = load(&env, &key)?;
        if order.status != Status::Open {
            return Err(Error::OrderClosed);
        }
        if env.ledger().timestamp() >= order.deadline {
            return Err(Error::Expired);
        }
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        let due = order.total - order.paid;
        if amount > due {
            return Err(Error::Overpayment);
        }
        order.paid += amount;
        if order.paid == order.total {
            order.status = Status::Settled;
        }
        // State first, transfers after.
        save(&env, &key, &order);
        let token = token(&env);
        let this = env.current_contract_address();
        token.transfer(&buyer, &this, &amount);
        if order.status == Status::Settled {
            token.transfer(&this, &order.merchant, &order.total);
        }
        Ok(order.total - order.paid)
    }

    /// After the deadline, returns every part to the buyer. Anyone can call it.
    /// Returns the refunded amount.
    pub fn refund(env: Env, buyer: Address, order_id: BytesN<32>) -> Result<i128, Error> {
        let key = DataKey::Order(buyer.clone(), order_id);
        let mut order = load(&env, &key)?;
        if order.status != Status::Open {
            return Err(Error::OrderClosed);
        }
        if env.ledger().timestamp() < order.deadline {
            return Err(Error::NotExpired);
        }
        order.status = Status::Refunded;
        save(&env, &key, &order);
        if order.paid > 0 {
            token(&env).transfer(&env.current_contract_address(), &buyer, &order.paid);
        }
        Ok(order.paid)
    }

    pub fn get(env: Env, buyer: Address, order_id: BytesN<32>) -> Result<Order, Error> {
        load(&env, &DataKey::Order(buyer, order_id))
    }

    pub fn token(env: Env) -> Address {
        env.storage().instance().get(&DataKey::Token).unwrap()
    }
}

fn token(env: &Env) -> TokenClient<'_> {
    let address: Address = env.storage().instance().get(&DataKey::Token).unwrap();
    TokenClient::new(env, &address)
}

fn load(env: &Env, key: &DataKey) -> Result<Order, Error> {
    env.storage().persistent().get(key).ok_or(Error::OrderNotFound)
}

fn save(env: &Env, key: &DataKey, order: &Order) {
    env.storage().persistent().set(key, order);
    env.storage().persistent().extend_ttl(key, TTL_THRESHOLD, TTL_EXTEND_TO);
    env.storage().instance().extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
}
