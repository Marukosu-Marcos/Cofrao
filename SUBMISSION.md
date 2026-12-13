# Cofrão

## 1. Name
**Cofrão** — an open-source password vault where you log in to integrated sites by proving you belong, without sending a password, and each site sees a different pseudonym.

## 2. Problem
- **Passwords leak.** Sites store password hashes, and when a database leaks, reused passwords open other accounts.
- **Centralized vaults are honeypots.** Cloud password managers keep many users' encrypted vaults in one place, so a single breach can expose many of them at once.
- **Login exposes too much.** Typing a password sends a secret to the server. "Sign in with Google/Apple" gives a third party a record of every site you use.
- **One identity everywhere.** The same email or account links your activity across sites.
- **Network metadata.** Even with good cryptography, IP addresses and timing reveal who logs in where.

## 3. Solution
Cofrão combines a local encrypted vault with "log in with a proof":
- **Zero-knowledge login.** On integrated sites, the vault generates a zero-knowledge proof that you are on the site's member list. The secret never leaves your device; the site never receives a password.
- **A different identity per site.** The proof is bound to the site's origin, so each site sees a stable pseudonym that is different from the one other sites see.
- **Single-use challenge.** Each login answers a fresh random challenge that expires and cannot be replayed.
- **Member list anchored on Stellar.** The root of the member list lives in our own Soroban contract on Stellar testnet. When anchoring is enabled with the registry admin key, each new registration updates it with a real testnet transaction. It is off by default in the public repo.
- **Optional Nym mixnet for the vault's Stellar reads.** Before proving, the vault asks a public Stellar RPC whether the list root is known. That read can go through the Nym mixnet with Nym's public SDK, so the RPC does not see the user's IP on that call. We checked it by hand on testnet: an outside server saw a different IP, and a login whose root check went through the mixnet was accepted. It is off by default, took 8 to 33 s to connect in our runs and adds seconds to the login. The registry and the demo sites are always called directly. In the local demo, Loja Caju's server runs on the same machine and makes its own direct RPC calls, so the RPC still sees that machine's IP; the benefit applies when the site runs on its own server. Véu, our own closed-source SDK built on Nym, also works in the same place and is not needed to run the project.

## 4. How it works
1. **Create a vault.** The vault generates an identity and stores the secret locally, encrypted with scrypt + AES-GCM.
2. **Register.** With an invite, the vault sends only a public commitment derived from the identity to the member list. The secret is never sent.
3. **Anchor.** With anchoring enabled, the registry writes the new list root to our Soroban contract on Stellar testnet. Our contract needs our admin key. Anyone running the repo can create their own throwaway account and contract with `npm run setup:testnet`, or use the public test member, which is already on the anchored list.
4. **Log in.** The site sends a random single-use challenge. The vault computes a Groth16 membership proof bound to the site's origin and the challenge.
5. **Verify.** The site checks the proof, origin, challenge and list root and accepts a per-site pseudonym. In the demo, one site also checks the root and simulates the proof verification against the Stellar testnet contracts; the other verifies locally only.

**Why Stellar.**
- Soroban contracts can verify Groth16 proofs over BLS12-381, and the root check is an on-chain read.
- Low, predictable fees make a public member-list anchor practical.
- We had already built a Groth16 verifier for Stellar testnet with the Caatinga toolkit in an earlier project (a private access list), and Cofrão reuses its code.

## 5. Technology
- **Zero knowledge:** Circom 2.2.3 membership circuit (Merkle tree of depth 5) with Poseidon hashing over BLS12-381, Groth16 proofs with snarkjs 0.7.5, with a trusted-setup ceremony of 3 contributions per phase plus a public beacon, run by a single operator.
- **Caatinga:** the Groth16 verifier was generated with the Caatinga toolkit (`ctg zk`) in our earlier project, then adapted to be immutable. For Cofrão we deployed a new instance on testnet with `ctg deploy`. `@caatinga/zk` encodes the proofs for it.
- **Stellar:** Soroban contracts in Rust with soroban-sdk (access list with recent roots; Groth16 verifier), `@stellar/stellar-sdk` 16 for root reads and transaction simulation, stellar-cli for the root updates.
- **Vault:** runs in Node.js and in the browser; encrypted with scrypt + AES-256-GCM (@noble/hashes, @noble/ciphers).
- **Nym (optional):** `@nymproject/mix-fetch` 3.1.1, the public SDK, loaded only when selected.
- **Demo:** web interface (Vite 6), two local test sites (Node.js) and a command-line vault.
- **Contract IDs (testnet):** Cofrão access list `CCW4RZ6ML4BUJRRYMWJ3UVKTQ72ACT3U6GEV46JO7BYR4LICLP6L465N`; verifier `CD6VCGT73NJKZAKJUEEZDVKK6J6PT4E53HAOBZOPGUMUTEBYQAP46FBQ`.
- **Reused from our earlier project:** the circuit, its trusted setup, the verifier and access-list source code. **New in Cofrão:** the vault, login bound to each site, the registry with invites, the two demo sites, the web interface, our own testnet deployments and the tests.

## 6. Status and roadmap
**Working today (testnet prototype, fictional data only):**
- Encrypted vault (web and command line) and identity generation. Passwords for regular sites can be stored encrypted; there is no autofill yet.
- Registration with a single-use invite and a public commitment; Groth16 membership proof bound to site origin and challenge.
- Two demo sites: each accepts the proof and shows a different pseudonym. A replayed proof, an expired challenge and a challenge relayed by another site are refused.
- On Stellar testnet: when anchoring is enabled with the registry admin key (off by default in the public repo), each new registration updates the list root with a **real transaction** (`set_root`, [example from our first deployment](https://stellar.expert/explorer/testnet/tx/f7613032a4f8c4a35a176a582b943c9569691a868d4b7b0070975d8cdf26f94d)). Login only reads the root (`is_known_root`) and **simulates** the proof verifier (`verify_proof_embedded`); it sends no transaction.
- Separately from the login, we sent real testnet transactions through Cofrão's contracts to show on-chain verification: a [valid proof accepted](https://stellar.expert/explorer/testnet/tx/4009dc782adfb79356407cf3da44d32c8456a3837118b127368900b78520d312), a [tampered proof refused](https://stellar.expert/explorer/testnet/tx/b254c8d74ade42461b628c37a8884aa141fef4afafef2410f5c800c6921ea15e), a [proof with a swapped challenge refused](https://stellar.expert/explorer/testnet/tx/85168a24856e45e50670626be61cda4ff556d9c5c379ffefb9b072defd65acbb) and a [replayed proof refused](https://stellar.expert/explorer/testnet/tx/8191c5d119d1609415a925028354b159db460ad35bc4e93433f9c768d3a3f45e).
- Member revocation in the local registry.
- Automated unit and end-to-end tests of the login flow, plus a separate test against Stellar testnet. The web interface was checked by hand.

**Next:**
1. Member revocation on-chain; today the contract still accepts the last 6 roots.
2. Larger member lists (new circuit and a ceremony with external contributors).
3. Mixnet transport for real sites and the registry, with an automated test. Today it covers only the vault's Stellar reads.
4. Backup and account recovery, so that a lost device or a forgotten master password does not lock the owner out, and nobody but the owner can open the vault. Not built yet.
5. Browser extension and autofill for regular (non-integrated) sites.
6. Independent audit of the circuit, vault and contracts.

**Limits we state openly:** not audited; for demo only, with fictional data; 32 members at most, and the 16 initial ones are test identities whose secrets are public; whoever runs the registry decides who is on the list; data, invites and accounts of the demo sites live in memory; a per-site pseudonym is a cryptographic property, not a guarantee of anonymity (small lists, network and timing can correlate users).

## 7. Team
- **Marcos Lustosa**: founder, project and technical lead. Owns the product and the code.
- **Rodrigo Schonel**: research and community. Problem discovery, competitor mapping, pitch, ecosystem and grants.
