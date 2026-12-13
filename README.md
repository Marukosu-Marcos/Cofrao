# Cofrão

**Prototype.** An open-source password vault where signing in to integrated sites needs only a zero-knowledge proof: no password is sent, each site sees a different pseudonym, and the member-list root is anchored in a Soroban contract on Stellar testnet.

> Hackathon prototype with fictional data. Not audited. Do not use real passwords, identities or mainnet accounts.

## Problem

Passwords leak, get reused and get phished. "Sign in with X" fixes reuse but hands one company a log of every site you visit and links your accounts together.

## What it does

- A local vault (encrypted file, scrypt + AES-256-GCM) holds a ZK identity and, for ordinary sites, regular passwords.
- You join a member list with an invite. Only a public commitment leaves the vault.
- To sign in to an integrated site, the vault answers the site's one-time challenge with a Groth16 proof: "I am in the list", bound to that site's origin and that challenge.
- The site gets a stable pseudonym for you (the nullifier for its origin). Another site gets a different pseudonym that it cannot link to the first one.
- The list root is published to a Soroban access-list contract on Stellar testnet; a site can check that a proof uses an anchored root.

## Who it is for

Developers and sites that want passwordless, privacy-preserving login for a closed community (members, customers, event guests) without running an identity provider that learns who logs in where. The vault does query the registry before each login, so the registry sees IP and time, but not which site.

## Architecture

```
  ┌──────────── user's machine ────────────┐
  │  Vault (encrypted file / browser)      │
  │   identity secret ──► Groth16 prover   │
  └───────┬───────────────────┬────────────┘
          │ 1. commitment     │ 3. proof (root, pseudonym, scope, challenge)
          ▼  (+ invite)       ▼
   ┌─────────────┐      ┌───────────────┐  2. one-time challenge
   │  Registry   │      │  Site A / B   │◄────────────────────── vault
   │ (list of    │      │ checks scope, │
   │ commitments)│      │ challenge,    │  4. is_known_root / verify (simulated)
   └──────┬──────┘      │ proof, root   ├──────────────┐
          │ set_root    └───────────────┘              ▼
          ▼ (admin tx)                     ┌──────────────────────────┐
   ┌───────────────────────────────┐       │ Stellar testnet (Soroban)│
   │ access-list contract (Cofrão) │◄──────┤ public RPC reads         │
   │ verifier (Caatinga toolkit)   │       └──────────────────────────┘
   └───────────────────────────────┘          ▲
                                              │ future: public RPC reads via Véu/Nym
                                              │ (adapter interface only, not integrated)
```

Local demo: registry on `127.0.0.1:4100`, "Loja Caju" on `:4101` (root must be anchored on Stellar + proof also checked by simulating the on-chain verifier), "Clube Mandacaru" on `:4102` (root from the local registry, proof verified locally, no blockchain). Web vault (Vite) on `:4199`.

## How to run

Prerequisites: Node.js 22+ (developed on Node 24, Windows), npm, internet access for the Stellar steps. No Stellar account or key is needed (reads and simulations only).

```sh
npm ci
npm run demo          # ONE command: starts registry + 2 sites, runs the full flow, writes docs/resultado-demo.json
```

Tests:

```sh
npm test                          # unit tests, offline (Stellar replaced by a test double)
npm run test:e2e                  # end-to-end over real HTTP, servers started in-process, offline
E2E_STELLAR=1 npm run test:e2e    # same, plus Loja Caju steps against Stellar testnet (PowerShell: $env:E2E_STELLAR='1')
npm run test:stellar              # real Stellar testnet simulations (is_known_root, verify_proof_embedded)
npm run test:transporte           # transport adapters (direct / nym / véu)
```

### Interactive demo (web UI + 2 sites)

```sh
npm run sites      # terminal 1: registry http://127.0.0.1:4100, Loja Caju http://127.0.0.1:4101, Clube Mandacaru http://127.0.0.1:4102
npm run web        # terminal 2: web vault http://127.0.0.1:4199
```

Fictitious invite codes: `CONVITE-DEMO-1`, `CONVITE-DEMO-2`, `CONVITE-DEMO-3` (single use; reset when `npm run sites` restarts).

Click by click:
1. Open `http://127.0.0.1:4199`. Under "Create your vault", type a fictitious master password (12+ chars) twice.
2. Choose "New random identity" and click **Create vault** (stored encrypted in this browser's localStorage).
3. In "2 · Join a list", keep `CONVITE-DEMO-1` and click **Join**. Only the commitment is sent.
4. In "3 · Sign in with proof", click **Sign in with proof** under **Clube Mandacaru**: accepted, a new pseudonym appears. Click again: same pseudonym.
5. Click **Replay last proof**: the site refuses (single-use challenge).
6. Loja Caju accepts only roots anchored on Stellar, so a brand-new member is refused there (anchoring a new root is a real `set_root` transaction signed by the admin key in the local stellar CLI keystore, enabled with `ANCORAR_STELLAR=1`; judges do not have that key. We ran it: tx hashes in `deploy/testnet.json`). To see Caju accept: **Delete local vault**, recreate with "Demo member #3" (public TEST secret), sign in to Loja Caju, then to Mandacaru: the two pseudonyms differ.
7. Open `http://127.0.0.1:4101` and `:4102` to see each site's log of attempts.

The web flow was checked by hand only; there is no automated browser test.

CLI alternative: `node cofre/cli.mjs` (prompts for the master password without echo; `--senha-env` reads `COFRE_SENHA`, for demos only; fictional values only; see Known risks).

## What runs on Stellar (testnet)

From `deploy/testnet.json`:

| Item | ID / hash |
|---|---|
| Cofrão access-list contract | [`CC6T6KZBVIQMEX6H3FUQQS3OTZNRCHQIHYSXPJ7COTWOY2PXAGJXAHC5`](https://stellar.expert/explorer/testnet/contract/CC6T6KZBVIQMEX6H3FUQQS3OTZNRCHQIHYSXPJ7COTWOY2PXAGJXAHC5) |
| Deploy tx | [`b946f79a…6f0573`](https://stellar.expert/explorer/testnet/tx/b946f79aacb963fa82381b8ff297ab9e53a1b3691b781c944a62ddf34f6f0573) |
| `set_root` tx (initial root, 16 TEST members) | [`61bd2af0…0118c1`](https://stellar.expert/explorer/testnet/tx/61bd2af01075b9da81d0fc1ad6e4de59690b3ea315d6e8cd7d81fd40cb0118c1) |
| Groth16 verifier (generated with the Caatinga toolkit in our earlier project, immutable) | [`CCGET62Y5JRYK3HW4TLKKOVNVE7SKVUDV4FKS2YXTBGL4ZXVV3BYHGW5`](https://stellar.expert/explorer/testnet/contract/CCGET62Y5JRYK3HW4TLKKOVNVE7SKVUDV4FKS2YXTBGL4ZXVV3BYHGW5) |
| Admin (public key only) | `GC3K7SXUUUN35ACI2IW7PSBWU46SWEBD426QMPWNG66R77GV4SYMX5MM` |

What the sites do at login is **read-only**: `simulateTransaction` of `is_known_root` and `verify_proof_embedded` on the public RPC. No login creates a transaction. Only the admin's `set_root` is a real transaction.

## Status

| Feature | Status |
|---|---|
| Encrypted vault, wrong password refused | done & tested (unit + e2e) |
| Invite registration, only commitment sent, single-use invite | done & tested (e2e) |
| ZK login, stable pseudonym per site, different across sites | done & tested (e2e; cross-site with Stellar on) |
| Replay refused, phishing origin refused, expired challenge refused | done & tested (e2e) |
| Unregistered identity cannot prove | done & tested (e2e) |
| Root anchored in Cofrão access-list on testnet | done (deploy + `set_root` tx above) |
| On-chain proof verification at login | **simulated** (`simulateTransaction`, no tx) |
| Revocation (registry policy, admin bearer token) | done & tested (e2e, Mandacaru); no on-chain revocation flow |
| Basic per-IP rate limit, cap on pending challenges | present (CORE), not load-tested |
| Web vault (Vite) | present; manual click-through only |
| Véu / Nym network privacy | **next step**: `lib/transporte` is an adapter interface only, not integrated or tested end to end. Transport today: direct |
| Session after login, browser extension, autofill | not done |

Measured on the last run (Windows, Node 24, 12/12): `npm test` 15/15 pass; `npm run test:transporte` 4/4 pass; `E2E_STELLAR=1 npm run test:e2e` 9/9 pass (offline: 8 pass, 1 skipped). Each login (proof + checks) took about 0.4-1.6 s in the e2e run; Caju logins with Stellar simulations ~1.5 s.

## Véu / Nym note

Véu is our closed-source network-privacy SDK built on Nym. It is **not** in this repo and not required. `lib/transporte/` is an adapter interface (direct / nym / véu); Véu loads only if a developer installs it locally, and the public Nym SDK path is untested here. **Integration is a next step; we make no network-privacy claim.** All traffic today is direct (the mixnet exit could not reach the `127.0.0.1` demo sites anyway).

## Known risks and limitations (threat model summary)

Full list with file:line and fixes: [`docs/SECURITY-REVIEW.md`](docs/SECURITY-REVIEW.md). Threat model: [`docs/THREAT-MODEL.md`](docs/THREAT-MODEL.md). Feedback for the Caatinga team: [`FRICTION-LOG.md`](FRICTION-LOG.md).

- **TEST identities are public.** The 16 initial members use deterministic test secrets from the repo; anyone can sign in as them. They exist only to make the demo runnable.
- Revocation works only in the local registry policy; the contract keeps the last 6 roots and has no revoke flow shown.
- **Registry and contract admin are trusted** to decide who is on the list. Stellar makes root changes public, not trustless. Demo invite codes are public.
- **Small anonymity set** (tree depth 5 = max 32 members). Pseudonyms are unlinkable across sites cryptographically, but IP/timing can link them unless the transport hides it.
- The proof is not bound to a client key: whoever submits a captured body first gets the login (mitigated only by single-use challenges and localhost).
- Sites trust one public Stellar RPC for `is_known_root`.
- The CLI prompts for the master password without echo; `--senha-env` reads `COFRE_SENHA`, for demos only. Rate limiting is basic and untested under load.
- Ceremony: several contributions, one operator; all contributors were run on one machine (see `ceremony/README.md`). Artifact hashes (`zk/circuit_final.zkey` `f195c2ab…44f4`, `zk/verification_key.json` `e3e62460…2477`) match the transcript; full re-verification needs the `.ptau` and `r1cs` from our earlier project.
- No audit of circuit, contracts, vault or dependencies.

## How Caatinga is used

[Caatinga](https://www.npmjs.com/package/@caatinga/zk) is the organizer's toolkit (`ctg` CLI and the `@caatinga/zk` package). It is not our project.

| Piece | Came from the Caatinga toolkit? |
|---|---|
| Circuit scaffold and build (`zk/main.wasm`, zkey, verification key) | Yes, in our earlier project: `ctg zk init`, `ctg zk build --embed-vk`, then `ctg zk import-ceremony` / `ctg zk verify-ceremony`. Cofrão reuses those artifacts byte for byte (hashes in `ceremony/`). Cofrão itself did not run `ctg`, and this repo has no ctg config |
| Groth16 verifier `CCGET62Y…` | Generated with `ctg`, then adapted by us to be immutable and published with `stellar contract deploy`, **not** with `ctg deploy` |
| Proof encoding for the verifier | `@caatinga/zk` 3.14.1 (third-party dependency) |
| Cofrão access-list contract `CC6T6KZB…` | No: plain Soroban Rust, built with `cargo` and deployed with `stellar contract deploy` |
| Vault, per-site scope, challenge binding, registry, sites, web UI | No: written for Cofrão |

## Reproduce

1. `npm ci`
2. `npm test` (15 tests, offline), `npm run test:e2e` (offline; add `E2E_STELLAR=1` for the testnet steps), `npm run test:stellar` (testnet reads).
3. `npm run demo` runs the whole flow in one command; `npm run sites` + `npm run web` for the web vault.
4. Contract: `cargo build --release --target wasm32v1-none -p access-list`; the wasm SHA-256 should match `deploy/testnet.json`. Tests: `cargo test -p access-list --lib`.
5. Artifacts: compare the SHA-256 of `zk/circuit_final.zkey` and `zk/verification_key.json` with `ceremony/`.

Not reproducible from this repo alone: recompiling the circuit and re-running the ceremony check (needs the `.ptau` and `r1cs` of the earlier project), and anchoring new roots (needs the admin key).

## Reused vs new

Reused from our earlier testnet project, a private access list built with the Caatinga toolkit (declared): the Circom circuit (Merkle membership depth 5 + nullifier + signal, Poseidon over BLS12-381); the proving artifacts `zk/main.wasm`, `zk/circuit_final.zkey` and `zk/verification_key.json`, which were produced in that project with the Caatinga CLI (`ctg zk build`, then `ctg zk import-ceremony` of the ceremony, which had several contributions and one operator; the zkey SHA-256 is the same as in that project's `zk/.artifacts/zk/main/`); the Groth16 verifier already published on testnet by that project (`CCGET62Y…`, deployed there with `stellar contract deploy`, not `ctg deploy`); the access-list contract source. Third-party dependency (not ours): the npm package `@caatinga/zk` 3.14.1, used only to encode proofs for the verifier. Cofrão did not run `ctg zk init` or `ctg zk build` itself, and this repo has no Caatinga config.

New in Cofrão: the vault, per-origin scope and challenge binding, the registry with invites, the two demo sites and their root policies, the Cofrão access-list deployment, the transport adapters, the web vault, and the tests.

## Roadmap

Véu/Nym integration (next step); on-chain revocation; bind proofs to a client session key; rate limiting; browser extension so the "opened origin" comes from the browser; larger tree (new circuit + ceremony with external participants); measured Nym path; independent review.

## License

Apache-2.0, see [LICENSE](LICENSE). `zk/contracts/verifier` is derived from Caatinga (MIT), see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
