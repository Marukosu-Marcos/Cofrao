use super::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger, MockAuth, MockAuthInvoke},
    token::StellarAssetClient,
    IntoVal,
};

const START: u64 = 1_800_000_000;
const DEADLINE: u64 = START + 600;

struct Setup<'a> {
    env: Env,
    carne: CarneClient<'a>,
    token: TokenClient<'a>,
    buyer: Address,
    merchant: Address,
    id: BytesN<32>,
}

fn setup() -> Setup<'static> {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(START);
    let sac = env.register_stellar_asset_contract_v2(Address::generate(&env));
    let carne = CarneClient::new(&env, &env.register(Carne, (sac.address(),)));
    let (buyer, merchant) = (Address::generate(&env), Address::generate(&env));
    StellarAssetClient::new(&env, &sac.address()).mint(&buyer, &1_000);
    let token = TokenClient::new(&env, &sac.address());
    let id = BytesN::from_array(&env, &[7; 32]);
    Setup { carne, token, buyer, merchant, id, env }
}

fn opened() -> Setup<'static> {
    let s = setup();
    s.carne.open(&s.buyer, &s.id, &s.merchant, &300, &DEADLINE);
    s
}

#[test]
fn parts_are_held_and_the_last_one_pays_the_merchant() {
    let s = opened();
    assert_eq!(s.carne.pay(&s.buyer, &s.id, &100), 200);
    assert_eq!(s.carne.pay(&s.buyer, &s.id, &150), 50);
    assert_eq!(s.token.balance(&s.carne.address), 250);
    assert_eq!(s.token.balance(&s.merchant), 0);
    assert_eq!(s.carne.pay(&s.buyer, &s.id, &50), 0);
    assert_eq!(s.token.balance(&s.merchant), 300);
    assert_eq!(s.token.balance(&s.carne.address), 0);
    assert_eq!(s.token.balance(&s.buyer), 700);
    assert_eq!(s.carne.get(&s.buyer, &s.id).status, Status::Settled);
}

#[test]
fn partial_payment_is_refunded_once_after_the_deadline() {
    let s = opened();
    s.carne.pay(&s.buyer, &s.id, &100);
    assert_eq!(s.carne.try_refund(&s.buyer, &s.id), Err(Ok(Error::NotExpired)));
    s.env.ledger().set_timestamp(DEADLINE);
    assert_eq!(s.carne.try_pay(&s.buyer, &s.id, &200), Err(Ok(Error::Expired)));
    assert_eq!(s.carne.refund(&s.buyer, &s.id), 100);
    assert_eq!(s.token.balance(&s.buyer), 1_000);
    assert_eq!(s.token.balance(&s.carne.address), 0);
    assert_eq!(s.carne.try_refund(&s.buyer, &s.id), Err(Ok(Error::OrderClosed)));
    assert_eq!(s.carne.get(&s.buyer, &s.id).status, Status::Refunded);
}

#[test]
fn settled_order_accepts_no_payment_and_no_refund() {
    let s = opened();
    s.carne.pay(&s.buyer, &s.id, &300);
    assert_eq!(s.carne.try_pay(&s.buyer, &s.id, &1), Err(Ok(Error::OrderClosed)));
    s.env.ledger().set_timestamp(DEADLINE);
    assert_eq!(s.carne.try_refund(&s.buyer, &s.id), Err(Ok(Error::OrderClosed)));
    assert_eq!(s.token.balance(&s.merchant), 300);
}

#[test]
fn bad_amounts_are_refused_and_move_nothing() {
    let s = opened();
    assert_eq!(s.carne.try_pay(&s.buyer, &s.id, &301), Err(Ok(Error::Overpayment)));
    assert_eq!(s.carne.try_pay(&s.buyer, &s.id, &0), Err(Ok(Error::InvalidAmount)));
    assert_eq!(s.carne.try_pay(&s.buyer, &s.id, &-1), Err(Ok(Error::InvalidAmount)));
    assert_eq!(s.token.balance(&s.buyer), 1_000);
    assert_eq!(s.carne.get(&s.buyer, &s.id).paid, 0);
}

#[test]
fn failed_transfer_rolls_back_the_state() {
    let s = setup();
    s.carne.open(&s.buyer, &s.id, &s.merchant, &5_000, &DEADLINE);
    assert!(s.carne.try_pay(&s.buyer, &s.id, &2_000).is_err()); // buyer only has 1_000
    assert_eq!(s.carne.get(&s.buyer, &s.id).paid, 0);
    assert_eq!(s.token.balance(&s.buyer), 1_000);
}

#[test]
fn open_validates_its_input() {
    let s = opened();
    let other = BytesN::from_array(&s.env, &[8; 32]);
    let open = |id: &BytesN<32>, m: &Address, total: i128, d: u64| s.carne.try_open(&s.buyer, id, m, &total, &d);
    assert_eq!(open(&s.id, &s.merchant, 1, DEADLINE), Err(Ok(Error::OrderExists)));
    assert_eq!(open(&other, &s.merchant, 0, DEADLINE), Err(Ok(Error::InvalidAmount)));
    assert_eq!(open(&other, &s.merchant, 1, START), Err(Ok(Error::InvalidDeadline)));
    assert_eq!(open(&other, &s.merchant, 1, START + MAX_DURATION_SECS + 1), Err(Ok(Error::InvalidDeadline)));
    assert_eq!(open(&other, &s.buyer, 1, DEADLINE), Err(Ok(Error::InvalidMerchant)));
    assert_eq!(s.carne.try_pay(&s.buyer, &other, &1), Err(Ok(Error::OrderNotFound)));
}

#[test]
fn same_order_id_from_another_buyer_is_a_separate_order() {
    let s = opened();
    let other = Address::generate(&s.env);
    s.carne.open(&other, &s.id, &s.merchant, &10, &DEADLINE);
    assert_eq!(s.carne.get(&s.buyer, &s.id).total, 300);
    assert_eq!(s.carne.get(&other, &s.id).total, 10);
}

#[test]
fn only_the_buyer_can_pay_and_anyone_can_trigger_the_refund() {
    let s = opened();
    s.carne.pay(&s.buyer, &s.id, &100);
    let thief = Address::generate(&s.env);
    s.env.mock_auths(&[MockAuth {
        address: &thief,
        invoke: &MockAuthInvoke {
            contract: &s.carne.address,
            fn_name: "pay",
            args: (&s.buyer, &s.id, 100_i128).into_val(&s.env),
            sub_invokes: &[],
        },
    }]);
    assert!(s.carne.try_pay(&s.buyer, &s.id, &100).is_err());
    assert_eq!(s.token.balance(&s.buyer), 900);
    s.env.set_auths(&[]); // nobody signs
    s.env.ledger().set_timestamp(DEADLINE);
    assert_eq!(s.carne.refund(&s.buyer, &s.id), 100);
    assert_eq!(s.token.balance(&s.buyer), 1_000);
}
