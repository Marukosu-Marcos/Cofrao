# Cofrão: security review (prototype)

Reviewer: QA/security, hackathon team. Scope: `lib/*.mjs` (not `lib/transporte/`), `sites/server.mjs`, `cofre/cli.mjs`, `contracts/access-list`, `zk/` artifacts, `package.json`/lockfile, git history.
Baseline: commit `2b8ed9f` (branch `feat/cofrao-hackathon`). Line numbers refer to that commit; CORE is editing `lib/` in parallel, so lines may drift. Status column is updated at each re-review.

This is an internal review by the team. It is **not** an independent audit and must not be presented as one.

Note: in this file, "Caatinga access-list/contract/admin/repo" means our own earlier project built with the Caatinga toolkit, not anything operated by the Caatinga team.

Note: this is an older snapshot. Some items listed as open have since been fixed (H-2, L-2 and part of M-5), and the baseline commit `2b8ed9f` and the line numbers cited are not present in this repo. Since this review, `scripts/prova-onchain.mjs` and `scripts/setup-testnet.mjs` sign and send real testnet transactions with throwaway friendbot accounts; the site login path (`lib/stellar.mjs`) is still read-only simulation.

## Summary of the actionable list (for CORE, ordered)

| ID | Sev | Title | Owner | Status |
|---|---|---|---|---|
| C-1 | critical | Loja Caju trusts the *Caatinga* access-list: anyone with the public TEST secrets logs in, and Cofrão has no control over who is in that list | CORE | partly fixed: Caju now reads Cofrão's own access-list (`deploy/testnet.json`); its root still = 16 public TEST members, declared in README |
| H-1 | high | No revocation: every historical root is accepted forever (registry policy) / last 6 roots (contract) | CORE | partly fixed: registry revocation + old roots dropped (e2e tested); on-chain still ring of 6 |
| H-2 | high | Master password via env var and **argv** (`senha-guardar <site> <user> <password>`) | CORE | open |
| H-3 | high | Unbounded challenge store + unauthenticated `POST /desafio` + 2 public RPC calls per `/entrar` = cheap DoS / RPC amplification; no rate limiting | CORE | partly fixed: per-IP limiter + pending-challenge cap added (`lib/limite.mjs`), not load-tested |
| H-4 | high | Invite codes are hard-coded and public (`CONVITE-DEMO-1..3`); registry is the sole trust anchor for membership with no auth/audit | CORE | open (acceptable for demo if declared) |
| M-1 | medium | Proof is not bound to the submitting client/session: whoever sees the body first (plain HTTP) can submit it | CORE | open |
| M-2 | medium | Site trusts a single public RPC's `is_known_root` answer (and simulation result) without verification | CORE | open (document) |
| M-3 | medium | `/estado` and HTML page publish login timeline with pseudonym prefixes to anyone | CORE | open |
| M-4 | medium | Small anonymity set (max 32 leaves, 16 of them TEST members with public secrets) | product | by design, document |
| M-5 | medium | Vault: scrypt N=2^16 below current guidance; AAD does not bind header (version, KDF params, salt) | CORE | open |
| M-6 | medium | No Host-header check on 127.0.0.1 servers (DNS rebinding can read `/arvore`, `/estado`) | CORE | open |
| M-7 | medium | Ceremony verification not reproducible from this repo (no `.ptau`, no `main.r1cs`, wasm hash not pinned) | docs/CORE | open (document) |
| L-1 | low | Caret ranges in `package.json` (`@noble/*`, `@stellar/stellar-sdk`, vite; nym pinned since) | CORE | open (`npm ci` + lockfile mitigates) |
| L-2 | low | `.gitignore` missing `target/`, `dist/`, `.env*` (an untracked `target/` already exists) | CORE/lead | open |
| L-3 | low | Master password kept in plaintext in the `Cofre` object for the whole process | CORE | open |
| L-4 | low | Attacker who learns a `desafioId` can burn it (consumed before validation) | - | accepted (correct for replay) |
| L-5 | low | CLI `entrar` prints full nullifier + verification details to stdout | CORE | open |
| L-6 | low | Error strings from RPC / exceptions are echoed to clients (`detalhe`, `erro`) | CORE | open |
| L-7 | low | `0o600` mode ignored on Windows; stale `.tmp` left on crash | CORE | open |
| I-x | info | Things checked and found OK (see end) | - | - |

---

## Critical

### C-1. Loja Caju accepts any root of the Caatinga access-list, including the TEST-member root with public secrets
- Where: `lib/stellar.mjs:11` (`accessList: CBOPQY44…` = Caatinga contract), `lib/site.mjs:48-52`, `lib/tree.mjs:7-11` (`testMember(i) = {secret: 1000+i, trapdoor: 5000+i}`), `sites/server.mjs:73`.
- Impact: The root of the 16 TEST members is anchored on Stellar testnet. Their secrets are in the repo. Anyone can produce a valid proof for any of the 16 identities and log in to Caju as that pseudonym (and compute every TEST member's pseudonym on every site, since `nullifier = Poseidon(secret, escopo)` is public for them). Cofrão also has no admin control over that list: new Cofrão members can never be anchored there (README already admits Caju rejects them), and Caatinga's admin can add roots Cofrão does not know.
- Fix: (1) Deploy the Cofrão-specific access-list (CORE in progress), read its ID from `deploy/testnet.json`, and anchor only Cofrão registry roots. (2) Keep TEST members only behind an explicit `--demo` flag and label the pseudonyms as public in the UI and README. (3) In the README, state plainly that TEST identities are public and that "login" as a TEST member proves nothing about the person.

## High

### H-1. No revocation; old roots accepted forever
- Where: `lib/registro.mjs:14` (`conhece` = any root in full history), `lib/registro.mjs:11,25` (append-only), `sites/server.mjs:75`; contract `contracts/access-list/src/lib.rs:85-108` keeps a 6-root ring, no removal.
- Impact: A removed/compromised member keeps proving membership with any older root that contained them. Under the registry policy, forever. On-chain, until 6 newer roots push it out (attacker-independent, admin-controlled).
- Fix: (a) Revocation = replace the member's leaf with 0 (or a tombstone) and publish a new root; (b) sites accept only the **current** root, or current + roots younger than a short window (e.g. 1-2 roots / N minutes) and, critically, **drop all roots that predate a revocation** (contract: `revoke`/`set_root` with a `reset_ring` flag; registry: `historico` cleared on revocation). (c) Add a test: revoked member refused on both sites (e2e test is already written and skipped until this lands).

### H-2. Master password through environment variable and process arguments
- Where: `cofre/cli.mjs:16` (`COFRE_SENHA`), `cofre/cli.mjs:7,33` (`senha-guardar <site> <usuario> <senha>` puts a stored password in argv).
- Impact: argv is visible to every local process (`ps`, Task Manager, WMI `Win32_Process.CommandLine`), shell history and crash reports. Env vars are inherited by children and readable by same-user processes; `$env:COFRE_SENHA='…'` lands in PSReadLine history (`ConsoleHost_history.txt`). For a password vault this is the main secret.
- Fix: read the master password from the TTY with echo disabled (`readline` with muted output, or `process.stdin.setRawMode`), fall back to stdin pipe for tests; keep `COFRE_SENHA` only behind `--senha-env` for CI and print a warning. For `senha-guardar`, prompt for the site password interactively, never take it from argv. Document in README.

### H-3. DoS: unbounded challenges, no rate limiting, RPC amplification
- Where: `lib/site.mjs:23,27-33` (Map grows; only expired entries purged, and only on the next `novoDesafio`), `sites/server.mjs:47` (unauthenticated `POST /desafio`, also a CORS "simple request" any web page can fire), `lib/site.mjs:49,60` (each `/entrar` with valid format triggers `is_known_root` + `verify_proof_embedded` simulation against the public RPC **before** local verification for the root check), `sites/server.mjs:21-24` (64 KB body, fine).
- Impact: ~1M `POST /desafio` in 120 s keeps ~1M entries live (hundreds of MB). Each forged `/entrar` costs one challenge but makes the server call the public Soroban RPC; the RPC will rate-limit the server IP and break logins for everyone (fail-closed → `stellar_indisponivel`). Also `snarkjs.verify` is CPU-heavy (pairing) per request.
- Fix: cap the challenge map (e.g. 10k, reject with 429 when full), purge on a timer; per-IP token bucket on `/desafio` and `/entrar`; run **local** `verificarLocal` and cheap checks first and only then the Stellar root check/simulation (order: format → scope → signal → local verify → root on Stellar → optional on-chain simulation); cache `is_known_root` results per root for a short TTL.

### H-4. Registry trust: public invite codes, no admin auth, registry decides membership alone
- Where: `sites/server.mjs:72` (`CONVITE-DEMO-1..3` in source), `lib/registro.mjs:15-27`, `sites/server.mjs:63-66` (`POST /cadastro`, no auth, no rate limit).
- Impact: Anyone who reads the repo can register 3 identities in a running demo; the registry operator can silently add Sybil leaves (inflating/deflating anonymity, adding itself to every list). Clients take `/arvore` unauthenticated (soundness is still enforced by the site's root check, so this is a trust/privacy issue rather than a forgery).
- Fix: For the demo, generate random invites at startup and print them to the operator console (or read from env), and say so. Document "the registry/admin is trusted to decide membership; Stellar anchoring makes changes public and auditable, not trustless". Optionally sign `/arvore` responses with the admin key and let the client compare the root with Stellar.

## Medium

### M-1. Proof not bound to the submitting client
- Where: `lib/campo.mjs:16-17` (signal = H(origin | id | nonce)), `lib/site.mjs:37-72`.
- Impact: Single-use challenge stops replay *after* use, but a network observer (demo is plain `http://`) or a malicious relay/extension that sees the body first can submit it and obtain the login. No session/token is issued today, so impact is limited to the demo, but a product would hand the session to the attacker.
- Fix: include a client ephemeral public key (or TLS exporter / session cookie hash) in the signal, and require the follow-up session to be signed by that key; serve over HTTPS outside localhost.

### M-2. Root check and on-chain verification depend on one public RPC
- Where: `lib/stellar.mjs:9,18-26`, `lib/site.mjs:49-52,59-64`.
- Impact: `simulateTransaction` responses are not authenticated beyond TLS. A compromised or spoofed RPC returning `true` for `is_known_root` lets an attacker log in with a self-made tree (local Groth16 verification still passes for that root). "Verified on Stellar" here means "a simulation on a public RPC returned true", not a ledger transaction.
- Fix: document precisely ("simulation, no transaction, no fee"); optionally query two RPC providers, or keep a locally cached root set refreshed from contract events; never call the result "on-chain verification" without a submitted tx hash.

### M-3. Login timeline exposed publicly
- Where: `sites/server.mjs:29-40,52`; `lib/site.mjs:71`.
- Impact: Anyone can poll `/estado` to see each login with timestamp and first 8 hex chars of the pseudonym → correlates a user's activity across time; combined with registry `/cadastro` timing, can link a new registration to its first login.
- Fix: put `/estado` behind a demo flag or remove pseudonym prefixes; aggregate counts only.

### M-4. Anonymity set is tiny and partly public
- Where: `lib/tree.mjs:4-5` (depth 5 → 32 leaves), `sites/server.mjs:73` (16 TEST leaves with public secrets).
- Impact: Real anonymity set for a new user = (number of real members), currently 1-3 in a demo. Leaf index lower bound leaks through which root prefix is used (`lib/cliente.mjs:15`), when sites accept older roots. Pseudonyms are cryptographically unlinkable across sites (different `event_id`), but network metadata (IP, timing) links them unless the transport hides it (the optional Nym path covers only the vault's Stellar reads).
- Fix: document; do not claim anonymity; larger tree in the future requires a new circuit and ceremony.

### M-5. Vault KDF and AAD
- Where: `lib/cofre.mjs:11-12,14,19,27`.
- Impact: scrypt N=2^16, r=8, p=1 (64 MiB) is below OWASP's current minimum (N=2^17, r=8, p=1). AAD is the constant `"cofre-zk/v1"`, so the header (version, KDF params, salt) is not authenticated; `decifrar` ignores `arq.kdf` and uses the constant, so there is no downgrade today, but a future version that reads params from the file would be exposed.
- Fix: N=2^17 (maxmem ≥ 256 MiB already set); AAD = canonical JSON of `{versao, kdf, sal}`; read and bound-check KDF params from the header on open (reject below minimum). Keep the existing test for wrong password.

### M-6. No Host / Origin validation on localhost servers
- Where: `sites/server.mjs:42-56,58-70`.
- Impact: DNS rebinding from any web page lets an attacker read `GET /arvore` and `/estado` and drive `POST /cadastro` with a leaked invite. CORS allow-list (`http://127.0.0.1:4199`) is correct but does not stop rebinding.
- Fix: reject requests whose `Host` is not `127.0.0.1:<port>` / `localhost:<port>`; reject `POST` with an `Origin` header outside the allow-list.

### M-7. Artifact provenance only partly verifiable
- Checked: `zk/circuit_final.zkey` sha256 = `f195c2ab04c2f7edbf0998d16caf98b570957c85353ba0bc0555267a152f44f4` and `zk/verification_key.json` = `e3e6246087904890401c2d228596daf6df50a31bd91cf8f6c4c9e4615f522477`. **Both match** the ceremony transcript (`ceremony/TRANSCRIPT.md:49-50`, `ceremony/README.md:33-34`). `ceremony/phase2/verification_key.json` has the same hash.
- Gap: `ceremony/README.md` tells readers to verify with `phase1/pot13_final.ptau`, `phase2/main_final.zkey` and `main.r1cs`, none of which are in this repo; `zk/main.wasm` (sha256 `d97edc8e2d374a8d08d5e34e7fac16fcbbc51da9c6a7c473a4212505c2870c4f`) is not pinned in the transcript. `zk/main.circom` and `zk/circuits/main.circom` differ only by line endings. The ceremony participants were AI agents on one machine run by one operator (declared in `ceremony/README.md`), so the "at least one honest participant" assumption is weak.
- Fix: add `scripts/verify-artifacts.mjs` (sha256 check, CORE) and say in README where the `.ptau`/`r1cs` can be obtained (Caatinga repo) or remove the instructions; declare the ceremony caveat in README.

## Low

- **L-1 supply chain** (`package.json`): `@noble/ciphers ^2.5.0`, `@noble/hashes ^2.5.0`, `@stellar/stellar-sdk ^16.0.1`, `@nymproject/mix-fetch-full-fat ^1.4.4`, `vite ^6.4.6` are ranges; `snarkjs 0.7.5` and `@caatinga/zk 3.14.1` pinned. Since this review, the Nym package was replaced by `@nymproject/mix-fetch`, pinned at 3.1.1. `package-lock.json` exists with integrity hashes and resolves `@caatinga/zk` from the public npm registry. Fix: pin exact versions; README says `npm ci` (not `npm install`).
- **L-2 `.gitignore`**: only `node_modules/` and `.dados/`. Add `target/`, `dist/`, `.env*`, `*.tmp`, `test-results/`, `playwright-report/`.
- **L-3** `lib/cofre.mjs:44,54`: password string kept on the object for re-encryption. Fix: keep the derived key + salt instead (re-use salt per file or re-derive on explicit save only).
- **L-4** `lib/site.mjs:40`: consuming the challenge before validation is the correct anti-replay choice; side effect is that anyone who learns an id can cancel that login. Accepted.
- **L-5** `cofre/cli.mjs:30`: prints the full per-site pseudonym and verification metadata. Fine for a demo; for a product print only the first bytes.
- **L-6** `sites/server.mjs:54,68`, `lib/site.mjs:51,62`: exception messages and RPC errors are returned to the client (truncated). Prefer fixed error codes.
- **L-7** `lib/cofre.mjs:33-38`: `mode: 0o600` has no effect on Windows; `.tmp` remains if the process dies between write and rename. Low.

## Checked and OK (info)

- **Challenge lifecycle / replay** (`lib/site.mjs:27-45`): 96-bit id, 128-bit nonce from `crypto.randomBytes`; TTL 120 s; deleted synchronously *before* any `await`, so two concurrent submissions cannot both pass. Replay of an accepted body is refused (`motivo: "desafio"`), unit-tested and e2e-tested.
- **Origin binding** (`lib/cliente.mjs:27-30`, `lib/site.mjs:44-45`): the client derives `event_id` and `signal` from the URL **it opened**, not from the challenge; the site checks both against its own configured origin. A relayed challenge from a phishing origin produces a proof the real site rejects (`escopo`/`signal`), and the client refuses early when `desafio.origem` differs. In the web app the "opened origin" must come from something the user controls (address bar / extension), not from page content: WEB to confirm.
- **Pseudonyms**: `nullifier = Poseidon(secret, escopo(origin))`. Stable per site (intended linkability inside one site), different across sites; without the secret the two are not linkable by the sites. Note `http` vs `https` and port are part of the origin, so the same site on another port is another account.
- **Canonical public inputs**: `lib/site.mjs:42` requires exactly 4 signals, all `0 ≤ x < r`; `campoDeTexto` truncates SHA-256 to 248 bits so scope/signal are always `< r`; the contract checks canonical inputs as well (`lib.rs:37-39,120`). Poseidon rejects out-of-field inputs.
- **Registry input validation** (`lib/registro.mjs:18-21`): commitment must be canonical, non-zero, not duplicate; list capped at 32.
- **Vault crypto**: AES-256-GCM, fresh 16-byte salt and 12-byte IV per save, auth tag checked, wrong password → generic error; secret not present in the file (unit test).
- **Stellar code path is read-only**: `lib/stellar.mjs` only builds and simulates; no signing, no secret key in code or history (checked with regex). Any claim of "on-chain verification" must say "simulated".
- **Logs**: servers do not log to console; site events store only the first 8 hex chars of the pseudonym (but see M-3).
