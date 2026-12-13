#![cfg(test)]
extern crate std;
use super::*;
use soroban_sdk::{testutils::Address as _, Env};

// ---- Verificador falso: true só para a prova "boa" (a = [1;96]) ----
#[contract]
pub struct MockVerifier;

#[contractimpl]
impl MockVerifier {
    /// Define as entradas esperadas (se definidas, diferença => false).
    pub fn expect(env: Env, v: Vec<Fr>) {
        env.storage().instance().set(&symbol_short!("exp"), &v);
    }
    /// Últimas entradas recebidas.
    pub fn last(env: Env) -> Vec<Fr> {
        env.storage().instance().get(&symbol_short!("last")).unwrap()
    }
    pub fn verify_proof_embedded(env: Env, proof: Proof, pub_signals: Vec<Fr>) -> bool {
        env.storage().instance().set(&symbol_short!("last"), &pub_signals);
        if let Some(e) = env.storage().instance().get::<_, Vec<Fr>>(&symbol_short!("exp")) {
            if e != pub_signals {
                return false;
            }
        }
        proof.a == G1::from_bytes(BytesN::from_array(&env, &[1u8; 96]))
    }
}

fn b(env: &Env, n: u8) -> BytesN<32> {
    BytesN::from_array(env, &[n; 32])
}
fn good(env: &Env) -> Proof {
    mk(env, 1)
}
fn bad(env: &Env) -> Proof {
    mk(env, 2)
}
fn mk(env: &Env, n: u8) -> Proof {
    Proof {
        a: G1::from_bytes(BytesN::from_array(env, &[n; 96])),
        b: G2::from_bytes(BytesN::from_array(env, &[n; 192])),
        c: G1::from_bytes(BytesN::from_array(env, &[n; 96])),
    }
}

fn setup() -> (Env, AccessListClient<'static>, MockVerifierClient<'static>, Address) {
    let env = Env::default();
    env.mock_all_auths();
    let admin = Address::generate(&env);
    let v = env.register(MockVerifier, ());
    let id = env.register(AccessList, (admin.clone(), v.clone()));
    (env.clone(), AccessListClient::new(&env, &id), MockVerifierClient::new(&env, &v), admin)
}

#[test]
fn set_root_so_admin() {
    // sem mock_all_auths: chamada sem autorização do admin deve falhar
    let env = Env::default();
    let admin = Address::generate(&env);
    let v = env.register(MockVerifier, ());
    let id = env.register(AccessList, (admin.clone(), v));
    let c = AccessListClient::new(&env, &id);
    assert!(c.try_set_root(&b(&env, 1)).is_err());
    // com auth do admin funciona e exige a auth do admin
    env.mock_all_auths();
    c.set_root(&b(&env, 1));
    assert_eq!(env.auths()[0].0, admin);
    assert!(c.is_known_root(&b(&env, 1)));
}

#[test]
fn anel_guarda_6_e_expulsa_mais_antiga() {
    let (env, c, _, _) = setup();
    for i in 1..=7u8 {
        c.set_root(&b(&env, i));
    }
    assert!(!c.is_known_root(&b(&env, 1))); // expulsa
    for i in 2..=7u8 {
        assert!(c.is_known_root(&b(&env, i)));
    }
    c.set_root(&b(&env, 8));
    assert!(!c.is_known_root(&b(&env, 2)));
    assert!(c.is_known_root(&b(&env, 8)));
    assert!(!c.is_known_root(&b(&env, 99)));
}

#[test]
fn acesso_ok_guarda_nullifier() {
    let (env, c, _, _) = setup();
    c.set_root(&b(&env, 1));
    c.access(&good(&env), &b(&env, 1), &b(&env, 10), &b(&env, 20), &b(&env, 30));
    // repetir mesmo nullifier no mesmo evento
    let r = c.try_access(&good(&env), &b(&env, 1), &b(&env, 10), &b(&env, 20), &b(&env, 30));
    assert_eq!(r, Err(Ok(Error::NullifierUsed)));
}

#[test]
fn mesmo_nullifier_outro_evento_ok() {
    let (env, c, _, _) = setup();
    c.set_root(&b(&env, 1));
    c.access(&good(&env), &b(&env, 1), &b(&env, 10), &b(&env, 20), &b(&env, 30));
    c.access(&good(&env), &b(&env, 1), &b(&env, 10), &b(&env, 21), &b(&env, 30));
}

#[test]
fn raiz_desconhecida() {
    let (env, c, _, _) = setup();
    c.set_root(&b(&env, 1));
    let r = c.try_access(&good(&env), &b(&env, 9), &b(&env, 10), &b(&env, 20), &b(&env, 30));
    assert_eq!(r, Err(Ok(Error::RootUnknown)));
}

#[test]
fn prova_ruim_nao_guarda_nullifier() {
    let (env, c, _, _) = setup();
    c.set_root(&b(&env, 1));
    let r = c.try_access(&bad(&env), &b(&env, 1), &b(&env, 10), &b(&env, 20), &b(&env, 30));
    assert_eq!(r, Err(Ok(Error::InvalidProof)));
    // nullifier não foi gasto: a prova boa ainda passa
    c.access(&good(&env), &b(&env, 1), &b(&env, 10), &b(&env, 20), &b(&env, 30));
}

#[test]
fn ordem_das_entradas_publicas() {
    let (env, c, m, _) = setup();
    c.set_root(&b(&env, 1));
    let (root, nul, ev, sig) = (b(&env, 1), b(&env, 10), b(&env, 20), b(&env, 30));
    c.access(&good(&env), &root, &nul, &ev, &sig);
    let want = vec![
        &env,
        Fr::from_bytes(root.clone()),
        Fr::from_bytes(nul.clone()),
        Fr::from_bytes(ev.clone()),
        Fr::from_bytes(sig.clone()),
    ];
    assert_eq!(m.last(), want);

    // mock passa a exigir essa ordem; trocar signal/event_id => InvalidProof
    m.expect(&want);
    let r = c.try_access(&good(&env), &root, &b(&env, 11), &ev, &sig);
    assert_eq!(r, Err(Ok(Error::InvalidProof))); // nullifier diferente do esperado
    let r = c.try_access(&good(&env), &root, &nul, &sig, &ev); // signal e event_id trocados
    assert_eq!(r, Err(Ok(Error::InvalidProof)));
    // ordem correta com outro par continua válida quando esperado
    let mut ok = want.clone();
    ok.set(2, Fr::from_bytes(b(&env, 21)));
    m.expect(&ok);
    c.access(&good(&env), &root, &nul, &b(&env, 21), &sig);
}

#[test]
fn set_root_repetida_nao_encurta_o_anel() {
    let (env, c, _, _) = setup();
    for i in 1..=6u8 {
        c.set_root(&b(&env, i));
    }
    c.set_root(&b(&env, 6)); // repetida: ignorada
    c.set_root(&b(&env, 3)); // repetida (no meio): ignorada
    for i in 1..=6u8 {
        assert!(c.is_known_root(&b(&env, i)));
    }
}

#[test]
fn entradas_nao_canonicas_recusadas_antes_de_tudo() {
    let (env, c, _, _) = setup();
    c.set_root(&b(&env, 1));
    let big = b(&env, 0xff); // >= r
    assert_eq!(c.try_set_root(&big), Err(Ok(Error::InputNotCanonical)));
    // mesmo com raiz desconhecida, a checagem canonica vem primeiro
    let r = c.try_access(&good(&env), &b(&env, 9), &big, &b(&env, 20), &b(&env, 30));
    assert_eq!(r, Err(Ok(Error::InputNotCanonical)));
    let r = c.try_access(&good(&env), &b(&env, 1), &b(&env, 10), &big, &b(&env, 30));
    assert_eq!(r, Err(Ok(Error::InputNotCanonical)));
}
