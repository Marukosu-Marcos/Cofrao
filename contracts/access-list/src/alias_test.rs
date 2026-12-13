#![cfg(test)]
// Testes com o VERIFIER REAL (real_verifier.rs: mesma logica e mesma VK embutida do verifier implantado)
// e uma prova real (zk/.artifacts/zk/variants/valid). Base: alias_test.rs da revisao 08/12 (C-1).
// Nas versoes v1 do contrato os casos de alias eram ACEITOS; na v2 devem dar InputNotCanonical.
extern crate std;
use super::*;
use soroban_sdk::{testutils::Address as _, Env};
use crate::real_verifier::Groth16Verifier;

fn hex<const N: usize>(s: &str) -> [u8; N] {
    let mut o = [0u8; N];
    for i in 0..N {
        o[i] = u8::from_str_radix(&s[2 * i..2 * i + 2], 16).unwrap();
    }
    o
}
fn b32(env: &Env, a: &[u8; 32]) -> BytesN<32> {
    BytesN::from_array(env, a)
}

struct Ctx {
    env: Env,
    c: AccessListClient<'static>,
    proof: Proof,
    root: BytesN<32>,
    nul: BytesN<32>,
    ev: BytesN<32>,
    sig: BytesN<32>,
    root_alias: BytesN<32>,
    nul_alias: BytesN<32>,
    ev_alias: BytesN<32>,
    sig_alias: BytesN<32>,
}

fn setup() -> Ctx {
    let env = Env::default();
    env.mock_all_auths();
    env.cost_estimate().budget().reset_unlimited();
    let admin = Address::generate(&env);
    let v = env.register(Groth16Verifier, ());
    let id = env.register(AccessList, (admin.clone(), v));
    let c = AccessListClient::new(&env, &id);
    let proof = Proof {
        a: G1::from_bytes(BytesN::from_array(&env, &hex::<96>("15c8465f723fb6d28e67218360c2ca99cd688d98ca87490aef04376bc274576008d38ed2cfd14545a57a99364368d0e506be3ebc239678871b931c2de2f42a4e487c21a192c2b64054baf3f6cc4087af05dbcbc011823b48c7b86d67c4eb8521"))),
        b: G2::from_bytes(BytesN::from_array(&env, &hex::<192>("14f646cc19454d34c7a27929de7a86529b4e3e5ba672d48096bf3acaf7abbb7dc5b59dfbde0b4026944ec0519748541f01b909877b51dba63152eb9234157098b8a58a5895ae37c16a6b15ebac2ebbbc39937e12e136df545e360d2f537c1d860786bfb4f1725466ebe8f091baf63a8c6e3c5ba1b1397693ec9e30ecae4560ec28cd34b85ab054617c5f189670c38d6d0a43b8413b858dba63a5402db154465a4b76940942007a9bb8dc21d86f12fea03a18c16ac53f2d01e76d45be5d970c05"))),
        c: G1::from_bytes(BytesN::from_array(&env, &hex::<96>("12e835078b24ce81fd96894ff4950c412ce54b51c40b8eec140c48ed9163a437fd0a5020efa0681f033d902d42e00dc418ca2b4d2f5937c6b96d89f70ad9e5406e84bad8e5a9c71d240ce10d90b04ee7b19668924e938af565f82a7193685cbb"))),
    };
    let root = b32(&env, &hex::<32>("1a56df02275bcbb72814f0d4595bc372b5bb0e15981d83759fbeef8cad83128d"));
    let nul = b32(&env, &hex::<32>("6d46269a8c2eb85b4e3c309bc2f44788231c85687a8ac0be8bdd5191d74cecce"));
    let ev = b32(&env, &hex::<32>("000000000000000000000000000000000000000000000000000000000000002a"));
    let sig = b32(&env, &hex::<32>("009bb03ffaf8f6d8f0f4a53fc3acfbcc145dd777b874cfd60bf7e0333e2d78c5"));
    // x + r (r = modulo do campo BLS12-381 Fr); todos cabem em 256 bits
    let root_alias = b32(&env, &hex::<32>("8e44865550f948ff5b4ec8dc62fd9b780978b218981bdf749fbeef8bad83128e"));
    let nul_alias = b32(&env, &hex::<32>("e133cdedb5cc35a3817608a3cc961f8d76da296b7a891cbd8bdd5190d74ceccf"));
    let ev_alias = b32(&env, &hex::<32>("73eda753299d7d483339d80809a1d80553bda402fffe5bfeffffffff0000002b"));
    let sig_alias = b32(&env, &hex::<32>("7489579324967421242e7d47cd4ed3d1681b7b7ab8732bd50bf7e0323e2d78c6"));
    c.set_root(&root);
    Ctx { env, c, proof, root, nul, ev, sig, root_alias, nul_alias, ev_alias, sig_alias }
}

#[test]
fn real_prova_valida_aceita() {
    let t = setup();
    assert_eq!(t.c.try_access(&t.proof, &t.root, &t.nul, &t.ev, &t.sig), Ok(Ok(())));
}

#[test]
fn real_prova_adulterada_invalid_proof() {
    let t = setup();
    let bad = Proof { a: t.proof.a.clone(), b: t.proof.b.clone(), c: t.proof.a.clone() }; // pi_c := pi_a
    assert_eq!(t.c.try_access(&bad, &t.root, &t.nul, &t.ev, &t.sig), Err(Ok(Error::InvalidProof)));
    // nullifier nao foi gasto: a prova boa ainda passa
    t.c.access(&t.proof, &t.root, &t.nul, &t.ev, &t.sig);
}

#[test]
fn real_signal_trocado_invalid_proof() {
    let t = setup();
    let other = b32(&t.env, &[7u8; 32]);
    assert_eq!(t.c.try_access(&t.proof, &t.root, &t.nul, &t.ev, &other), Err(Ok(Error::InvalidProof)));
}

#[test]
fn real_repetida_nullifier_used() {
    let t = setup();
    t.c.access(&t.proof, &t.root, &t.nul, &t.ev, &t.sig);
    assert_eq!(t.c.try_access(&t.proof, &t.root, &t.nul, &t.ev, &t.sig), Err(Ok(Error::NullifierUsed)));
}

#[test]
fn real_alias_nullifier_mais_r_recusado() {
    let t = setup();
    // antes da correcao (v1) isto era ACEITO; depois de uma 1a aceitacao tambem deve ser recusado
    assert_eq!(t.c.try_access(&t.proof, &t.root, &t.nul_alias, &t.ev, &t.sig), Err(Ok(Error::InputNotCanonical)));
    t.c.access(&t.proof, &t.root, &t.nul, &t.ev, &t.sig);
    assert_eq!(t.c.try_access(&t.proof, &t.root, &t.nul_alias, &t.ev, &t.sig), Err(Ok(Error::InputNotCanonical)));
}

#[test]
fn real_alias_event_id_mais_r_recusado() {
    let t = setup();
    t.c.access(&t.proof, &t.root, &t.nul, &t.ev, &t.sig);
    assert_eq!(t.c.try_access(&t.proof, &t.root, &t.nul, &t.ev_alias, &t.sig), Err(Ok(Error::InputNotCanonical)));
}

#[test]
fn real_alias_dos_dois_recusado() {
    let t = setup();
    t.c.access(&t.proof, &t.root, &t.nul, &t.ev, &t.sig);
    assert_eq!(
        t.c.try_access(&t.proof, &t.root, &t.nul_alias, &t.ev_alias, &t.sig),
        Err(Ok(Error::InputNotCanonical))
    );
}

#[test]
fn real_alias_root_mais_r_recusado() {
    let t = setup();
    assert_eq!(t.c.try_access(&t.proof, &t.root_alias, &t.nul, &t.ev, &t.sig), Err(Ok(Error::InputNotCanonical)));
}

#[test]
fn real_alias_signal_mais_r_recusado() {
    let t = setup();
    assert_eq!(t.c.try_access(&t.proof, &t.root, &t.nul, &t.ev, &t.sig_alias), Err(Ok(Error::InputNotCanonical)));
}

#[test]
fn real_set_root_nao_canonico_recusado() {
    let t = setup();
    assert_eq!(t.c.try_set_root(&t.root_alias), Err(Ok(Error::InputNotCanonical)));
    assert!(!t.c.is_known_root(&t.root_alias));
}
