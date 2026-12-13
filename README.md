# Cofrão ZK

**Prototype.** An open-source password vault where signing in to integrated sites needs only a zero-knowledge proof: no password is sent, each site sees a different pseudonym, and the member-list root is anchored in a Soroban contract on Stellar testnet.

> Hackathon prototype with fictional data. Not audited. Do not use real passwords, identities or mainnet accounts.

## Como testar (jurados, uns 5 minutos)

Não precisa de carteira nem de conta na Stellar. Você só precisa do Node.js 22 ou mais novo e de internet. O cofre roda no seu computador e lê a testnet da Stellar.

1. Na pasta do projeto, rode `npm ci`.
2. Em um terminal, rode `npm run sites` e deixe aberto.
3. Em outro terminal, rode `npm run web` e abra `http://127.0.0.1:4199`.
4. Crie o cofre com uma senha inventada de 12 ou mais caracteres e escolha **Membro de demonstração nº 3**.
5. Clique em **Entrar na Loja Caju** e depois em **Entrar no Clube Mandacaru**. Os dois mostram `ACEITO`, cada um com um pseudônimo diferente.
6. Clique em **Repetir a última prova**. O site mostra `REPETIÇÃO RECUSADA`.

O login não envia transação: ele lê a testnet e simula o verificador. Para enviar transações reais na testnet, rode `npm run prova:onchain`. O programa cria e abastece uma conta descartável sozinho.

A tela está em português. O roteiro completo, em inglês, vem a seguir.

## Judge quick start (about 5 minutes, no key from us)

You need Node.js 22 or newer (`node -v`), npm and internet access. No Stellar account, no Rust, no stellar CLI. Run everything from the repo folder.

| # | Command | What you should see |
|---|---|---|
| 1 | `npm ci` | Installs dependencies (npm audit warnings are expected) |
| 2 | `npm test` | `pass 15`, `fail 0` (offline) |
| 3 | `npm run prova:onchain` | Four stellar.expert links: case 1 `SUCCESS`, cases 2 and 3 `FAILED (contract error #5)`, case 4 `FAILED (contract error #4)`. These are real testnet transactions paid by a throwaway account created by the script |
| 4 | `npm run setup:testnet` | Creates your own throwaway testnet account and your own access-list contract; ends with `is_known_root = true` and the links |
| 5 | Terminal 1, bash: `ANCORAR_STELLAR=1 npm run sites` | `ancoragem Stellar: LIGADA` and three local addresses (ports 4100, 4101, 4102). Leave it running |
|   | Terminal 1, PowerShell: `$env:ANCORAR_STELLAR='1'; npm run sites` | Same |
| 6 | Terminal 2: `npm run web` | Vite serves the vault at `http://127.0.0.1:4199`. Leave it running |
| 7 | Browser, `http://127.0.0.1:4199`: create a vault (fictitious password, 12+ characters, "Nova identidade aleatória"), click **Entrar** with `CONVITE-DEMO-1` | "Joined at position #16", then the new root "anchored on Stellar testnet (view transaction …)". Takes 5 to 10 seconds: it is a real transaction signed by your throwaway account |
| 8 | Click **Entrar na Loja Caju**, then **Entrar no Clube Mandacaru**. The "Etapas ao vivo" panel shows each step as it happens, with its time | `ACEITO` on both, with two different pseudonyms |
| 9 | Click **Repetir a última prova** | `REPETIÇÃO RECUSADA` |

If something goes wrong:
- **Port already in use (`EADDRINUSE`)**: another program is using 4100, 4101, 4102 or 4199. Close it and run the command again.
- **The page shows "Unlock your vault" instead of "Create"**: this browser has a vault from an earlier run. Click **Apagar cofre local** (it only removes the local test vault).
- **Join or Loja Caju is refused after you restarted `npm run sites`**: the registry starts again from the 16 test members, so click **Apagar cofre local**, create the vault again and join with `CONVITE-DEMO-1` (invites reset on restart).
- **Steps 3 or 4 fail with a network or friendbot error**: Stellar testnet or its faucet is unavailable. Wait a minute and run the command again; both are safe to repeat. After `npm ci`, `npm test` and `npm run test:e2e` work offline; `npm run demo` needs the Stellar testnet RPC.
- **Start over**: stop both terminals, delete the `.dados` folder, and repeat from step 4.

Details of each step are in [How to run](#how-to-run).

## Proof on-chain (Stellar testnet)

Real transactions, not simulations. They call `access()` on the Cofrão access-list contract, which checks the root and the nullifier and asks the Groth16 verifier (deployed with `ctg deploy`) to check the proof. Run them yourself with `npm run prova:onchain` (no key needed: the script creates a throwaway account funded by friendbot).

| Case | Result on-chain | Transaction |
|---|---|---|
| Valid proof | SUCCESS | [`4009dc78…20d312`](https://stellar.expert/explorer/testnet/tx/4009dc782adfb79356407cf3da44d32c8456a3837118b127368900b78520d312) |
| Same proof, challenge (signal) swapped | FAILED, contract error 5 `InvalidProof` | [`85168a24…65acbb`](https://stellar.expert/explorer/testnet/tx/85168a24856e45e50670626be61cda4ff556d9c5c379ffefb9b072defd65acbb) |
| Tampered proof (point A replaced) | FAILED, contract error 5 `InvalidProof` | [`b254c8d7…1ea15e`](https://stellar.expert/explorer/testnet/tx/b254c8d74ade42461b628c37a8884aa141fef4afafef2410f5c800c6921ea15e) |
| Accepted proof sent again (replay) | FAILED, contract error 4 `NullifierUsed` | [`8191c5d1…a3f45e`](https://stellar.expert/explorer/testnet/tx/8191c5d119d1609415a925028354b159db460ad35bc4e93433f9c768d3a3f45e) |

## Bounty requirements: where to find each one

| Requirement (ZK & Privacy track) | Where |
|---|---|
| Caatinga ZK flow (`ctg zk init`, `ctg zk build`) or a justified alternative | Run in our earlier project, not in this repo. Justification: Cofrão uses the same circuit, and rebuilding it would replace the proving key that came out of the ceremony. We reuse the artifacts byte for byte (hashes in `ceremony/`) and used `ctg build` and `ctg deploy` here. See [How Caatinga is used](#how-caatinga-is-used) |
| Original circuit | `zk/circuits/main.circom` (Merkle membership + nullifier + signal). Reused from our earlier project, declared in [Reused vs new](#reused-vs-new) |
| Verifier deployed on testnet with Caatinga | `ctg deploy verifier`: [`CD6VCGT73NJKZAKJUEEZDVKK6J6PT4E53HAOBZOPGUMUTEBYQAP46FBQ`](https://stellar.expert/explorer/testnet/contract/CD6VCGT73NJKZAKJUEEZDVKK6J6PT4E53HAOBZOPGUMUTEBYQAP46FBQ); `caatinga.config.ts`, `caatinga.artifacts.json` (seeded with the empty file from `ctg init --minimal`, see FRICTION-LOG item 10; all content written by `ctg deploy`, never edited by hand), log in `docs/ctg/deploy-verifier.txt` |
| Valid proof accepted and invalid proof rejected on-chain | Table above; `npm run prova:onchain`; hashes in `deploy/testnet.json` |
| Threat model | [`docs/THREAT-MODEL.md`](docs/THREAT-MODEL.md) |
| Circuit, verifier contract and proof scripts in the repo | `zk/circuits/`, `zk/contracts/verifier/`, `contracts/access-list/`, `lib/zk.mjs`, `scripts/prova-onchain.mjs` |
| Repeatable deploy instructions | [Reproduce](#reproduce) |
| Automated test showing an invalid proof rejected | Offline: `npm test` (`tests/login.test.mjs`, tampered public signals). On testnet: `npm run test:stellar` (simulation) and `npm run prova:onchain` (real transactions; exits non-zero unless the three rejections fail on-chain with the expected error). Contract level: `cargo test -p access-list --lib` (`contracts/access-list/src/test.rs`: bad proof rejected without storing the nullifier, unknown root, non-canonical inputs) |
| Demo video (max 3 min) | Link in the submission form |
| Caatinga friction log | [`FRICTION-LOG.md`](FRICTION-LOG.md) |
| `ctg doctor`, first and last run | `docs/ctg/doctor-antes-sem-config.txt` (first run in this repo), `docs/ctg/doctor-antes.txt`, `docs/ctg/doctor-depois.txt` (last, "Status: ready"). The outputs from the earlier project were not kept |
| Usage metrics (time to first `ctg deploy`, commands used and ignored, versions, starting template) | [`FRICTION-LOG.md`](FRICTION-LOG.md), item 10 |
| Testnet only; `caatinga.config.ts` and `caatinga.artifacts.json` in the repo | [`caatinga.config.ts`](caatinga.config.ts) (testnet only), [`caatinga.artifacts.json`](caatinga.artifacts.json); no mainnet deployment exists |
| Open-source license | Apache-2.0 ([LICENSE](LICENSE)), third-party notices in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) |

## Combinado do Cofrão (payments in parts)

After logging in with a Cofrão proof, the buyer pays an order in parts with a Stellar asset (native XLM on testnet). The `carne` contract holds the parts, pays the merchant in the same transaction that completes the total, and returns the parts to the buyer if the deadline passes first. No admin, no upgrade, no fee. Testnet prototype, not audited, no real funds.

- Contract, deployed with `ctg deploy carne`: [`CBYK5RFRVXTNYPYLDHIGXROLMM3IB2JBD574DSFOBNSHQRDZPXZV224B`](https://stellar.expert/explorer/testnet/contract/CBYK5RFRVXTNYPYLDHIGXROLMM3IB2JBD574DSFOBNSHQRDZPXZV224B); source in `contracts/carne/` (8 unit tests: `cargo test --manifest-path contracts/carne/Cargo.toml --lib`).
- Run it: `npm run combinado:demo` (about 2 minutes, real testnet transactions from throwaway accounts, no key needed). It ends with `all as expected`.
- See it step by step: with `npm run web` running, open http://127.0.0.1:4199/combinado.html, or use the "Combinado" tab at the top of the vault (one site, two tabs). The file [`combinado/index.html`](combinado/index.html) also opens by itself in a browser, but then the tabs do not work. It is a read-only replay of a recorded testnet run, with links to the 7 real transactions. It does not sign in or send payments.
- Settlement: [`46ac5605…`](https://stellar.expert/explorer/testnet/tx/46ac56054f782f1df9d5c253c669864767469182fd62d935c268d4c323f5e157) (third part pays the merchant). Refund after the deadline: [`d56915a3…`](https://stellar.expert/explorer/testnet/tx/d56915a382884c87396460f7a1e63fca84d88bb8128d40185ae607e753c7cf8f).
- The contract was deployed under its working name, `carne`, so its folder and its Caatinga entry keep that name.
- All transactions, cost analysis, risks and compliance notes: [`docs/COMBINADO.md`](docs/COMBINADO.md).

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
                                              │ optional: the vault's own RPC reads
                                              │ via the Nym mixnet (or Véu)
```

Local demo: registry on `127.0.0.1:4100`, "Loja Caju" on `:4101` (root must be anchored on Stellar + proof also checked by simulating the on-chain verifier), "Clube Mandacaru" on `:4102` (root from the local registry, proof verified locally, no blockchain). Web vault (Vite) on `:4199`.

## How to run

Prerequisites: Node.js 22+ (developed on Node 24, Windows), npm, internet access for the Stellar steps. You do not need a Stellar account or key: logins are reads and simulations, and the two optional steps that send transactions (`npm run prova:onchain`, `npm run setup:testnet`) create throwaway testnet accounts funded by friendbot.

```sh
npm ci
npm run demo          # ONE command: starts registry + 2 sites, runs the full flow, overwrites docs/resultado-demo.json (tracked; git status will show it changed)
```

Tests:

```sh
npm test                          # unit tests, offline (Stellar replaced by a test double)
npm run test:e2e                  # end-to-end over real HTTP, servers started in-process, offline
E2E_STELLAR=1 npm run test:e2e    # same, plus Loja Caju steps against Stellar testnet (PowerShell: $env:E2E_STELLAR='1'; npm run test:e2e)
npm run test:stellar              # real Stellar testnet simulations (is_known_root, verify_proof_embedded)
npm run test:transporte           # transport adapters (direct / nym / véu)
npm run prova:onchain             # REAL testnet transactions: 1 proof accepted, 3 rejected (prints the links)
```

### Interactive demo (web UI + 2 sites)

```sh
npm run setup:testnet   # once, optional but recommended: your own throwaway testnet account + your own access-list contract
ANCORAR_STELLAR=1 npm run sites   # terminal 1 (PowerShell: $env:ANCORAR_STELLAR='1'; npm run sites). Without setup:testnet, run only: npm run sites (in PowerShell, first clear it: Remove-Item Env:ANCORAR_STELLAR)
#                     registry http://127.0.0.1:4100, Loja Caju http://127.0.0.1:4101, Clube Mandacaru http://127.0.0.1:4102
npm run web        # terminal 2: web vault http://127.0.0.1:4199
```

Fictitious invite codes: `CONVITE-DEMO-1`, `CONVITE-DEMO-2`, `CONVITE-DEMO-3` (single use; reset when `npm run sites` restarts).

Click by click:
1. Open `http://127.0.0.1:4199`. Under "Crie o seu cofre", type a fictitious master password (12+ chars) twice.
2. Choose "Nova identidade aleatória" and click **Criar cofre** (stored encrypted in this browser's localStorage).
3. In "Join a list", keep `CONVITE-DEMO-1` and click **Entrar**. Only the commitment is sent.
4. In "Entrar com prova", click **Entrar no Clube Mandacaru**: accepted, a new pseudonym appears. Click again: same pseudonym.
5. Click **Repetir a última prova**: the site refuses (single-use challenge).
6. Loja Caju accepts only roots anchored on Stellar. If you ran `npm run setup:testnet` and started the sites with `ANCORAR_STELLAR=1`, your registration in step 3 sent a real `set_root` transaction signed by your own throwaway account (the tx hash is shown), so click **Entrar na Loja Caju**: accepted, with a pseudonym different from the Mandacaru one. Without that setup, the login of a brand-new member to Loja Caju stops before a proof is sent (`PAROU`: the list root is not on Stellar, and our admin key is not in the repo); to see Caju accept in that case, click **Trancar cofre**, then **Apagar cofre local**, recreate with "Membro de demonstração nº 3" (public TEST secret) and sign in to both sites.
7. Optional, Nym mixnet: keep the vault that Loja Caju accepted in step 6. Under "Caminho na rede" choose **Mixnet da Nym (SDK público)** and wait for `Ativo` (it took 8 to 33 s here). Click **Conferir privacidade (IP)**: it asks a public echo service (api.ipify.org) for your IP, directly and through the mixnet, and compares the two. Then click **Entrar na Loja Caju**: the live steps show the Stellar read going through the mixnet, and under "Detalhes técnicos" the result shows `Vault check: root on Stellar … via Nym mixnet (public SDK)`, and the network log shows the transport of each registry, site and Stellar call (the IP echo calls are not logged).
8. Open `http://127.0.0.1:4101` and `:4102` to see each site's log of attempts.
9. To see a proof rejected by the contract itself, run `npm run prova:onchain` and open the printed links.

`npm run setup:testnet` is plain JavaScript (`@stellar/stellar-sdk`; no stellar CLI, no Rust). It generates a keypair in `.dados/testnet-admin.json` (git-ignored, never printed, stored unencrypted: testnet only), funds it with friendbot, creates a new instance of the access-list contract from the wasm already installed on testnet (admin = your account, verifier = the one deployed with `ctg deploy`), sends the initial `set_root` (16 public TEST members) and prints the stellar.expert links. Run it again and it changes nothing; delete the two files in `.dados/` to start over. While `.dados/testnet-local.json` exists, the registry and Loja Caju use your contract (`COFRAO_TESTNET_LOCAL=0` ignores it).

The web flow was checked by hand only; there is no automated browser test.

CLI alternative: `node cofre/cli.mjs` (prompts for the master password without echo; `--senha-env` reads `COFRE_SENHA`, for demos only; fictional values only; see Known risks).

## What runs on Stellar (testnet)

From `deploy/testnet.json`:

| Item | ID / hash |
|---|---|
| Groth16 verifier, deployed with `ctg deploy verifier` (immutable: no admin, no upgrade) | [`CD6VCGT73NJKZAKJUEEZDVKK6J6PT4E53HAOBZOPGUMUTEBYQAP46FBQ`](https://stellar.expert/explorer/testnet/contract/CD6VCGT73NJKZAKJUEEZDVKK6J6PT4E53HAOBZOPGUMUTEBYQAP46FBQ) |
| Cofrão access-list contract (calls that verifier) | [`CCW4RZ6ML4BUJRRYMWJ3UVKTQ72ACT3U6GEV46JO7BYR4LICLP6L465N`](https://stellar.expert/explorer/testnet/contract/CCW4RZ6ML4BUJRRYMWJ3UVKTQ72ACT3U6GEV46JO7BYR4LICLP6L465N) |
| Access-list deploy tx | [`ae248ef2…b9736f`](https://stellar.expert/explorer/testnet/tx/ae248ef22f28ac7735cc5fca9a802a887c5753734bc47ac95c0afb3a47b9736f) |
| `set_root` tx (initial root, 16 TEST members) | [`df5ea115…a13089`](https://stellar.expert/explorer/testnet/tx/df5ea11545d2df6787d7d4425454796fd72ed92d8a4d3b58f6f73e17f6a13089) |
| Proof accepted / rejected (`access`) | see [Proof on-chain](#proof-on-chain-stellar-testnet) |
| Admin (public key only) | `GC3K7SXUUUN35ACI2IW7PSBWU46SWEBD426QMPWNG66R77GV4SYMX5MM` |

What the sites do at login is **read-only**: `simulateTransaction` of `is_known_root` and `verify_proof_embedded` on the public RPC. No login creates a transaction. Real transactions are: the admin's `set_root` (each registration when `ANCORAR_STELLAR=1`) and the `access` calls of `npm run prova:onchain`.

The first deployment (used for the first demo recording: access-list `CC6T6KZB…`, verifier `CCGET62Y…` published with `stellar contract deploy`) is kept under `implantacaoAnterior` in `deploy/testnet.json`; the code no longer uses it.

Testnet contracts expire if nobody extends their TTL, and the ring keeps only the 6 latest roots: after 6 registrations anchored in our contract, the root of the 16 TEST members drops out. Use `npm run setup:testnet` for your own instance.

## Status

| Feature | Status |
|---|---|
| Encrypted vault, wrong password refused | done & tested (unit + e2e) |
| Invite registration, only commitment sent, single-use invite | done & tested (e2e) |
| ZK login, stable pseudonym per site, different across sites | done & tested (e2e; cross-site with Stellar on) |
| Replay refused, phishing origin refused, expired challenge refused | done & tested (e2e) |
| Unregistered identity cannot prove | done & tested (e2e) |
| Root anchored in Cofrão access-list on testnet | done (deploy + `set_root` tx above) |
| Verifier deployed with `ctg deploy` | done (`caatinga.artifacts.json`) |
| Proof accepted and rejected by the contract, as real transactions | done & checked by `npm run prova:onchain` (links above) |
| Judge path: own testnet account and contract, new member accepted by Loja Caju | done & tested on testnet with the Node client (`TESTNET_LOCAL=1 node --test --test-force-exit tests-rede/testnet-local.test.mjs`; PowerShell: `$env:TESTNET_LOCAL='1'; node --test --test-force-exit tests-rede/testnet-local.test.mjs`) and by hand in the browser from a fresh clone |
| On-chain proof verification at login | **simulated** (`simulateTransaction`, no tx). The real transactions are a separate script, not the site login |
| Revocation (registry policy, admin bearer token) | done & tested (e2e, Mandacaru); no on-chain revocation flow |
| Basic per-IP rate limit, cap on pending challenges | present (CORE), not load-tested |
| Web vault (Vite) | present; manual click-through only |
| Véu / Nym network privacy | **optional, off by default**: the vault's public Stellar reads can go through the Nym mixnet. Checked by hand in the browser on testnet; no automated test of the live mixnet. Everything else is direct |
| Session after login, browser extension, autofill | not done |

Measured on the last run (Windows, Node 24, 12/12): `npm test` 15/15 pass; `npm run test:transporte` 4/4 pass; `E2E_STELLAR=1 npm run test:e2e` 9/9 pass (offline: 8 pass, 1 skipped). Each login (proof + checks) took about 0.4-1.6 s in the e2e run; Caju logins with Stellar simulations ~1.5 s.

## Nym mixnet (optional)

Before proving, the vault asks a public Stellar RPC whether the member-list root is known. Called directly, that RPC sees the user's IP at the moment of a login. With **Mixnet da Nym (SDK público)** selected, that read goes through the mixnet with `@nymproject/mix-fetch` 3.1.1, so anyone can try it from this repo while the public Nym network is available.

Measured by hand on 12/12/2026, in one browser on one network (a few runs, not a benchmark):

| Check | Nym public SDK | Véu |
|---|---|---|
| Connect | 8 to 33 s | 8 to 11 s |
| IP echo: a different IP from the direct one | yes | yes |
| `is_known_root` read during a Loja Caju login | HTTP 200 in 6.5 to 8.1 s, login accepted (last 4 of 4 in a row) | HTTP 200 in 6.1 s, login accepted |

One earlier run connected but the read timed out, and the vault refused to continue. We then switched to a new Nym client identity on every page load; the 4 runs above came after that change.

The public Nym network is outside our control. Later the same evening (23:23, Brasília time) its public API (`validator.nymtech.net`) answered 502 and the vault could not connect: the UI showed the error and fell back to Direct. If that happens to you, try again later; everything else works without it.

What it does **not** do:
- It is off by default; with "Direct" the RPC sees your IP.
- It covers only the vault's own Stellar reads (and the IP echo test). The registry and the two demo sites run on `127.0.0.1` and are always called directly. Loja Caju's server makes its own direct RPC calls; in this local demo it runs on your machine, so the RPC still sees your IP from those calls. The benefit applies when the site runs on its own server.
- It hides the IP address from the RPC, not the content of the read. Timing and the small member list can still correlate a user. It does not make anyone anonymous.
- If the mixnet cannot connect, the UI says so and falls back to Direct. Once connected, a failed read is not retried directly: the login fails. Until the status says `Active`, calls go direct.

Véu is our own closed-source SDK built on Nym. It is **not** in this repo and not required: it loads only if a developer has it installed locally.

## Known risks and limitations (threat model summary)

Full list with file:line and fixes: [`docs/SECURITY-REVIEW.md`](docs/SECURITY-REVIEW.md). Threat model: [`docs/THREAT-MODEL.md`](docs/THREAT-MODEL.md). Feedback for the Caatinga team: [`FRICTION-LOG.md`](FRICTION-LOG.md).

- **TEST identities are public.** The 16 initial members use deterministic test secrets from the repo; anyone can sign in as them. They exist only to make the demo runnable.
- Revocation works only in the local registry policy; the contract keeps the last 6 roots and has no revoke flow shown.
- **Registry and contract admin are trusted** to decide who is on the list. Stellar makes root changes public, not trustless. Demo invite codes are public.
- **Small anonymity set** (tree depth 5 = max 32 members). Pseudonyms are unlinkable across sites cryptographically, but IP and timing can still link them: the optional Nym path covers only the vault's Stellar reads, not calls to sites or the registry.
- The proof is not bound to a client key: whoever submits a captured body first gets the login (mitigated only by single-use challenges and localhost).
- Sites trust one public Stellar RPC for `is_known_root`.
- The vault reads the access-list contract ID that the site announces in its challenge; a real deployment should pin the contract per site.
- `npm run setup:testnet` stores a throwaway testnet key unencrypted in `.dados/`.
- The CLI prompts for the master password without echo; `--senha-env` reads `COFRE_SENHA`, for demos only. Rate limiting is basic and untested under load.
- Ceremony: several contributions, one operator; all contributors were run on one machine (see `ceremony/README.md`). Artifact hashes (`zk/circuit_final.zkey` `f195c2ab…44f4`, `zk/verification_key.json` `e3e62460…2477`) match the transcript; full re-verification needs the `.ptau` and `r1cs` from our earlier project.
- No audit of circuit, contracts, vault or dependencies.

## How Caatinga is used

[Caatinga](https://www.npmjs.com/package/@caatinga/zk) is the organizer's toolkit (`ctg` CLI and the `@caatinga/zk` package). It is not our project.

| Piece | Came from the Caatinga toolkit? |
|---|---|
| Circuit scaffold and build (`zk/main.wasm`, zkey, verification key) | Yes, in our earlier project: `ctg zk init`, `ctg zk build --embed-vk`, then `ctg zk import-ceremony` / `ctg zk verify-ceremony`. Cofrão reuses those artifacts byte for byte (hashes in `ceremony/`); `ctg zk build` was not re-run here |
| Groth16 verifier `CD6VCGT7…` | Yes. Source generated by the toolkit's zk-verifier scaffold in our earlier project and adapted by us to be immutable (no constructor, no admin, no upgrade). In this repo: `caatinga.config.ts`, `ctg build verifier`, then `ctg deploy verifier --network testnet`, which wrote `caatinga.artifacts.json` |
| `ctg doctor` | Outputs in `docs/ctg/` |
| Proof encoding for the verifier | `@caatinga/zk` 3.14.1 (third-party dependency) |
| Cofrão access-list contract `CCW4RZ6M…` | No: plain Soroban Rust, built with `cargo` and deployed with `stellar contract deploy` |
| Vault, per-site scope, challenge binding, registry, sites, web UI | No: written for Cofrão |

## Reproduce

1. `npm ci`
2. `npm test` (15 tests, offline), `npm run test:e2e` (offline; add `E2E_STELLAR=1` for the testnet steps), `npm run test:stellar` (testnet reads).
3. `npm run demo` runs the whole flow in one command; `npm run sites` + `npm run web` for the web vault; `npm run prova:onchain` sends the accepted and rejected proofs; `npm run setup:testnet` gives you your own contract.
4. Contract: `cargo build --release --target wasm32v1-none -p access-list`; the wasm SHA-256 should match `deploy/testnet.json`. Tests: `cargo test -p access-list --lib`.
5. Verifier with Caatinga (needs Rust with the `wasm32v1-none` target, the stellar CLI and a funded testnet identity, e.g. `stellar keys generate me --network testnet --fund`): `npx -y -p @caatinga/cli@3.14.1 ctg doctor --network testnet --source me`, `npx -y -p @caatinga/cli@3.14.1 ctg build verifier`, `npx -y -p @caatinga/cli@3.14.1 ctg deploy verifier --network testnet --source me --force --no-generate`. The tool rewrites `caatinga.artifacts.json` with your contract ID. To use it, deploy an access-list instance that points to it and put both IDs in `deploy/testnet.json`.
6. Artifacts: compare the SHA-256 of `zk/circuit_final.zkey` and `zk/verification_key.json` with `ceremony/`.

Not reproducible from this repo alone: recompiling the circuit and re-running the ceremony check (needs the `.ptau` and `r1cs` of the earlier project), and anchoring new roots in **our** contract (needs our admin key; `npm run setup:testnet` gives you your own).

## Reused vs new

Reused from our earlier testnet project, a private access list built with the Caatinga toolkit (declared): the Circom circuit (Merkle membership depth 5 + nullifier + signal, Poseidon over BLS12-381); the proving artifacts `zk/main.wasm`, `zk/circuit_final.zkey` and `zk/verification_key.json`, which were produced in that project with the Caatinga CLI (`ctg zk build`, then `ctg zk import-ceremony` of the ceremony, which had several contributions and one operator; the zkey SHA-256 is the same as in that project's `zk/.artifacts/zk/main/`); the Groth16 verifier source (redeployed for Cofrão with `ctg deploy`, new contract ID above); the access-list contract source. Third-party dependency (not ours): the npm package `@caatinga/zk` 3.14.1, used only to encode proofs for the verifier. Cofrão did not run `ctg zk init` or `ctg zk build` itself; in this repo `ctg` was used for `doctor`, `build verifier` and `deploy verifier`.

New in Cofrão: the `ctg deploy` of the verifier and the on-chain accept/reject script, the judge path with a throwaway testnet account, the vault, per-origin scope and challenge binding, the registry with invites, the two demo sites and their root policies, the Cofrão access-list deployment, the transport adapters, the web vault, and the tests.

## Roadmap

Já funciona neste protótipo (testado na demonstração): o mesmo segredo entra em vários sites sem ligar um ao outro. Cada site vê um pseudônimo diferente, que é o `nullifier` do circuito: um número calculado a partir do segredo e do identificador do site.

Planejado, ainda não feito:

- **Prova enviada pela mixnet.** Hoje só as leituras públicas da Stellar feitas pelo cofre podem passar pela mixnet da Nym, e isso é opcional. O plano é o gerenciador local gerar a prova e enviá-la ao site e ao registro pela mixnet, sem revelar o IP, com teste automatizado.
- **Extensão de navegador**, para que a origem do site aberto venha do próprio navegador.
- **Pagamento em reais (Pix)** com um parceiro autorizado, começando pelo Combinado do Cofrão. Depende de revisão jurídica; hoje o Combinado só usa XLM de teste.
- Revogação on-chain, prova ligada a uma chave de sessão do cliente e limite de tentativas.
- Árvore maior (circuito novo e cerimônia com participantes externos) e revisão independente.

## License

Apache-2.0, see [LICENSE](LICENSE). `zk/contracts/verifier` is derived from Caatinga (MIT), see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
