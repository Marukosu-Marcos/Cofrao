// Verifier REAL para os testes: mesma logica de zk/contracts/verifier/src/lib.rs (v2, imutavel)
// e a MESMA vk.rs (incluida por caminho, sem copia). Sem upgrade/admin.
use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype,
    crypto::bls12_381::{Bls12381Fr as Fr, Bls12381G1Affine as G1Affine, Bls12381G2Affine as G2Affine},
    vec, Env, Vec,
};

#[path = "../../../zk/contracts/verifier/src/vk.rs"]
mod vk;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Groth16Error {
    MalformedVerifyingKey = 0,
}

#[derive(Clone)]
#[contracttype]
pub struct Proof {
    pub a: G1Affine,
    pub b: G2Affine,
    pub c: G1Affine,
}

#[contract]
pub struct Groth16Verifier;

#[contractimpl]
impl Groth16Verifier {
    pub fn verify_proof_embedded(env: Env, proof: Proof, pub_signals: Vec<Fr>) -> Result<bool, Groth16Error> {
        let bls = env.crypto().bls12_381();
        let (alpha, beta, gamma, delta, ic) = vk::embedded_vk(&env);
        if pub_signals.len() + 1 != ic.len() {
            return Err(Groth16Error::MalformedVerifyingKey);
        }
        let mut vk_x = ic.get(0).unwrap();
        for (s, v) in pub_signals.iter().zip(ic.iter().skip(1)) {
            let prod = bls.g1_mul(&v, &s);
            vk_x = bls.g1_add(&vk_x, &prod);
        }
        let neg_a = -proof.a;
        let vp1 = vec![&env, neg_a, alpha, vk_x, proof.c];
        let vp2 = vec![&env, proof.b, beta, gamma, delta];
        Ok(bls.pairing_check(vp1, vp2))
    }
}
