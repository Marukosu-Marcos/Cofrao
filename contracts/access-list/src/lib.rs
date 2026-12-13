#![no_std]
// Lista de acesso privada com ZK (estilo Semaphore).
// Entradas públicas do circuito, nesta ordem: root, nullifier, event_id, signal.
// O contrato NÃO calcula hash; só confere raiz/nullifier e delega a prova ao verificador.
use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype,
    crypto::bls12_381::{Bls12381Fr as Fr, Bls12381G1Affine, Bls12381G2Affine},
    symbol_short, vec, Address, BytesN, Env, IntoVal, Symbol, Val, Vec,
};

#[cfg(test)]
mod test;
#[cfg(test)]
mod real_verifier;
#[cfg(test)]
mod alias_test;

// ---- Ponto único de troca BLS12-381 <-> BN254 ----
// Para BN254: trocar G1/G2/Fr por equivalentes e o nome da função do verificador.
pub type G1 = Bls12381G1Affine;
pub type G2 = Bls12381G2Affine;
pub type PublicInput = Fr;

/// Prova Groth16 (mesma forma do verificador do spike: a, b, c).
#[derive(Clone)]
#[contracttype]
pub struct Proof {
    pub a: Bls12381G1Affine,
    pub b: Bls12381G2Affine,
    pub c: Bls12381G1Affine,
}
pub type ProofType = Proof;

/// Função chamada no verificador: verify_proof_embedded(proof, pub_signals) -> Result<bool, _>
const VERIFY_FN: &str = "verify_proof_embedded";

/// A entrada é canônica (< r)? `Fr::from_bytes` reduz módulo r; se a volta mudar os bytes, havia alias.
fn is_canonical(x: &BytesN<32>) -> bool {
    Fr::from_bytes(x.clone()).to_bytes() == *x
}

/// Quantas raízes recentes ficam guardadas (atual + 5 anteriores).
pub const RING_SIZE: u32 = 6;

// ~30 dias em ledgers (5s) para TTL dos nullifiers e da instância (raízes)
const TTL_MIN: u32 = 518_400;
const TTL_MAX: u32 = 535_680;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    RootUnknown = 3,
    NullifierUsed = 4,
    InvalidProof = 5,
    /// Entrada publica >= r (modulo do campo): teria alias (x e x+r viram o mesmo Fr). Corrige C-1.
    InputNotCanonical = 6,
}

#[derive(Clone)]
#[contracttype]
enum DataKey {
    Admin,
    Verifier,
    Roots,                           // Vec<BytesN<32>>, mais nova no fim
    Nullifier(BytesN<32>, BytesN<32>), // (event_id, nullifier)
}

#[contract]
pub struct AccessList;

#[contractimpl]
impl AccessList {
    /// Executado uma única vez no deploy.
    pub fn __constructor(env: Env, admin: Address, verifier: Address) {
        let s = env.storage().instance();
        s.set(&DataKey::Admin, &admin);
        s.set(&DataKey::Verifier, &verifier);
        s.set(&DataKey::Roots, &Vec::<BytesN<32>>::new(&env));
    }

    /// Só o admin: adiciona nova raiz ao anel (descarta a mais antiga se passar de 6).
    pub fn set_root(env: Env, root: BytesN<32>) -> Result<(), Error> {
        let admin: Address = env.storage().instance().get(&DataKey::Admin).ok_or(Error::NotInitialized)?;
        admin.require_auth();
        if !is_canonical(&root) {
            return Err(Error::InputNotCanonical);
        }
        let mut roots: Vec<BytesN<32>> = env.storage().instance().get(&DataKey::Roots).unwrap_or(Vec::new(&env));
        // B-8: raiz já presente no anel é ignorada (não encurta o anel)
        if !roots.contains(&root) {
            roots.push_back(root.clone());
            if roots.len() > RING_SIZE {
                roots.pop_front();
            }
            env.storage().instance().set(&DataKey::Roots, &roots);
            env.events().publish((symbol_short!("root"),), root);
        }
        env.storage().instance().extend_ttl(TTL_MIN, TTL_MAX);
        Ok(())
    }

    /// A raiz está entre as 6 mais recentes?
    pub fn is_known_root(env: Env, root: BytesN<32>) -> bool {
        let roots: Vec<BytesN<32>> = env.storage().instance().get(&DataKey::Roots).unwrap_or(Vec::new(&env));
        roots.contains(&root)
    }

    /// Qualquer um chama (relayer). Sem require_auth: a prova é a autorização.
    pub fn access(
        env: Env,
        proof: Proof,
        root: BytesN<32>,
        nullifier: BytesN<32>,
        event_id: BytesN<32>,
        signal: BytesN<32>,
    ) -> Result<(), Error> {
        // C-1: as 4 entradas públicas precisam ser canônicas (< r), ANTES de qualquer consulta
        if !(is_canonical(&root) && is_canonical(&nullifier) && is_canonical(&event_id) && is_canonical(&signal)) {
            return Err(Error::InputNotCanonical);
        }
        env.storage().instance().extend_ttl(TTL_MIN, TTL_MAX);
        if !Self::is_known_root(env.clone(), root.clone()) {
            return Err(Error::RootUnknown);
        }
        let key = DataKey::Nullifier(event_id.clone(), nullifier.clone());
        if env.storage().persistent().has(&key) {
            return Err(Error::NullifierUsed);
        }

        // Ordem das entradas públicas: root, nullifier, event_id, signal
        let inputs: Vec<PublicInput> = vec![
            &env,
            Fr::from_bytes(root),
            Fr::from_bytes(nullifier.clone()),
            Fr::from_bytes(event_id.clone()),
            Fr::from_bytes(signal.clone()),
        ];

        let verifier: Address = env.storage().instance().get(&DataKey::Verifier).ok_or(Error::NotInitialized)?;
        let args: Vec<Val> = vec![&env, proof.into_val(&env), inputs.into_val(&env)];
        let res = env.try_invoke_contract::<bool, soroban_sdk::Error>(
            &verifier,
            &Symbol::new(&env, VERIFY_FN),
            args,
        );
        // Qualquer coisa diferente de Ok(true) (false, erro do verificador) = prova inválida
        if !matches!(res, Ok(Ok(true))) {
            return Err(Error::InvalidProof);
        }

        env.storage().persistent().set(&key, &true);
        env.storage().persistent().extend_ttl(&key, TTL_MIN, TTL_MAX);
        env.events().publish((symbol_short!("access"),), (event_id, nullifier, signal));
        Ok(())
    }
}
