# Threat model: Cofrão (prototype)

Cofrão is a hackathon prototype with fictional data. It has had no audit. This file summarises [`SECURITY-REVIEW.md`](SECURITY-REVIEW.md), which has file:line references and fixes.

## 0. What is actually demonstrated
- Local vault (Node file or browser localStorage), encrypted with scrypt (N=2^16) + AES-256-GCM.
- Registry with single-use invites on `127.0.0.1:4100`. It keeps commitments only, and the admin can revoke with a bearer token.
- Two demo sites on localhost:
  - **Loja Caju** accepts only roots anchored in the Cofrão access-list on Stellar testnet (`CCW4RZ6M…`, or the judge's own instance after `npm run setup:testnet`). It also *simulates* the Groth16 verifier (`CD6VCGT7…`, source from our earlier project, generated with the Caatinga toolkit and deployed with `ctg deploy`).
  - **Clube Mandacaru** accepts the registry's roots and verifies proofs locally.
- No login creates a Stellar transaction. Real transactions are the deploys, the admin's `set_root`, and the `access()` calls sent separately by `npm run prova:onchain` (one valid proof accepted; two invalid proofs and one replay rejected). Hashes in `deploy/testnet.json`.
- Network traffic is direct by default. Optionally, the vault's public Stellar reads go through the Nym mixnet (public SDK) or Véu; checked by hand only. Registry and site calls are always direct.

## 0.1 What the proof guarantees
If the Groth16 setup is sound (assumption 3) and the verifier accepts, then whoever made the proof knew:
- a secret and trapdoor whose commitment is a leaf of the Merkle tree with the given public root;
- the same secret from which the public nullifier (the per-site pseudonym) is derived for the given `event_id` (the site scope).

The proof is also bound to the given `signal` (the challenge): changing any public input makes it invalid. It does not reveal the secret, the trapdoor or which leaf was used.

It does **not** guarantee who the person is, that the sender is the one who generated the proof, that the list is honest, that the root is current, or network anonymity. The site or the contract must check the root, scope, challenge and nullifier. See sections 3 to 6.

## 1. Assets
- Vault master password and the identity secret/trapdoor inside the vault.
- Ordinary site passwords stored in the vault (fictional).
- Unlinkability of one person's pseudonyms across sites.
- Integrity of the member list: who may prove membership.
- Login integrity: a proof answers exactly one challenge of one origin.

## 2. Actors
- **User / vault holder.**
- **Registry operator and contract admin.** Decides membership, revokes, calls `set_root`. Trusted.
- **Integrated site.** Honest-but-curious: it wants to link users. It may also be malicious, for example relaying challenges.
- **Phishing site.** A different origin that relays a real site's challenge.
- **Network observer.** On the demo this is localhost plain HTTP; in a deployment it would be the ISP or Wi-Fi.
- **Public Stellar RPC operator.**
- **Ceremony participants.**
- **Anyone who reads the repo.** Knows the TEST secrets and the demo invite codes.

## 3. Trust assumptions
1. The registry admin is honest about membership. Stellar makes root changes public and timestamped, not trustless.
2. Sites trust **one** public RPC (`soroban-testnet.stellar.org`) for `is_known_root` and the simulation result.
3. Groth16 soundness depends on the setup ceremony of our earlier project (several contributions, one operator; not run by the Caatinga team). All contributors (AI agents) ran on **one machine under one operator**. Hashes match the transcript, but "at least one honest participant" is a declaration, not something we can prove.
4. The 16 initial members are **TEST identities whose secrets are in the repo** (`lib/tree.mjs`). Anyone can prove as them, and anyone can compute their pseudonyms on every site. The initial anchored root contains exactly these 16 members; later roots add demo registrations.
5. The user's device and browser are not compromised.

## 4. Threats and mitigations per component

| Component | Threat | Mitigation in code | Gap |
|---|---|---|---|
| Vault | Offline guessing of the master password | scrypt N=2^16, r=8, p=1; minimum 12 characters | N below current guidance (2^17); AAD does not cover the header |
| Vault | Leak of the password through the process | CLI prompts for the master password without echo | `--senha-env` reads `COFRE_SENHA` from the environment (demos only) |
| Vault | Tampering with the vault file | GCM tag; the error does not say whether the password was wrong or the file was altered | none |
| Registry | Invite abuse / Sybil | single-use invites, list capped at 32, per-IP limit | invite codes are public in the repo; the operator can add any leaf |
| Registry | Revoked member keeps access | leaf set to 0; older roots dropped from the accepted set (e2e tested) | applies to the registry policy only |
| Sites | Replay | challenge is single-use, deleted before any `await`; TTL 120 s | none |
| Sites | Phishing / cross-site reuse | scope and signal derived from the origin the vault opened; site checks both | in the browser, the "opened origin" comes from the web app, not from an extension |
| Sites | Captured proof submitted first by someone else | none | proof is not bound to a client key or session |
| Sites | DoS | per-IP limiter, cap on pending challenges, 64 KB body limit | not load-tested; each login triggers RPC calls |
| Sites | Activity tracking | logs keep only an 8-hex pseudonym prefix | `/estado` publishes the timeline |
| Circuit | Forged proof | Groth16 with ceremony artifacts (hashes verified) | ceremony caveat (assumption 3) |
| Circuit | Field alias (x vs x+r) | sites require 4 inputs `< r`; contract rejects non-canonical inputs | none |
| Contract | Unknown root accepted | `is_known_root` over a ring of the 6 latest roots; only the admin can `set_root` | no revoke; an old root stays valid until 6 newer roots push it out |
| Network | IP/timing links pseudonyms; RPC sees who checks which root | optional Nym mixnet for the vault's RPC reads (hides the IP from the RPC) | off by default; registry and sites see the IP; timing and the content of the read stay visible |

## 5. What is NOT protected
- Anonymity against network observers, the RPC or the registry (timing, IP).
- Logins as TEST members. These prove nothing about who the person is.
- A compromised device, a lost master password (no recovery), or session theft (no session is created after login).
- Soundness if every ceremony participant colluded or kept their entropy.
- Availability of the testnet or the public RPC.

## 6. Residual risks
- The anonymity set is at most 32 members, and in the demo it is effectively only the real members (1-3).
- A user who is in a TEST-only anchored list on Caju has no privacy at all.
- The circuit, the contracts, the vault and the dependencies have not been audited.
- Some dependency versions use caret ranges; `npm ci` with the lockfile mitigates this.
