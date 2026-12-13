# Friction log (Cofrão on Caatinga / Stellar)

This is feedback for the Caatinga team. Items marked **verified** were checked in this repo. Items marked **reported** were seen by another team member and not reproduced by the author of this file.

1. **Missing circuit include (verified).** `zk/main.circom` does `include "poseidon_bls.circom"`, but that file is only in `zk/circuits/`, next to `poseidon_bls_constants.circom`. The circuit only compiles from `zk/circuits/`. The two `main.circom` copies are identical.

2. **Test-only vendoring of `vk.rs` (verified).** Testing `access-list` against the *real* verifier means vendoring the verifier crate into `zk/contracts/verifier/`. `contracts/access-list/src/real_verifier.rs` then pulls in its `vk.rs` by relative path (`#[path = "../../../zk/contracts/verifier/src/vk.rs"]`). The root workspace also has to `exclude` that crate. A published verifier crate or test fixture would avoid this.

3. **Windows link failure in `cargo test` (reported).** `cargo test -p access-list` fails to link on the Windows GNU/mingw toolchain with "export ordinal too large". `--lib` works around it. This matches item 3 of the Caatinga friction log: the crate is a `cdylib`.

4. **Ring of 6 roots, no revoke (verified; a limitation of our own contract, not of the toolkit).** The access-list contract keeps a ring of the 6 latest roots (`RING_SIZE = 6`) and has no revoke function. A revoked member stays valid on-chain until 6 newer roots push the old one out. We had to implement revocation off-chain, in the registry policy.

5. **Proving artifacts in the browser (verified).** The browser prover needs `main.wasm` and the 3 MB `circuit_final.zkey` served as static files: `web/vite.config.mjs` copies them and `lib/zk.mjs` uses `configurarZk({wasm, zkey})`. `@caatinga/zk/browser` encodes proofs, but has no browser prover or artifact loading. We also had to make the library isomorphic ourselves, and the main JS bundle is about 650 KB.

6. **Size of the public Nym SDK (verified).** `@nymproject/mix-fetch-full-fat` adds a 23 MB chunk to the build (`web/dist/assets/mix-fetch-full-fat-*.js`). It is loaded lazily, but it remains in the bundle.

7. **Blocked postinstall script (reported).** npm's install-scripts policy blocked the `esbuild` postinstall (a Vite dependency) on first install, and it had to be allowed manually.

8. **Login on-chain is simulation only; real verification needs hand-built transactions (verified).** At login, `verify_proof_embedded` and `is_known_root` are only simulated (`simulateTransaction`). `ctg zk invoke` also only simulates, and a transaction that must fail on-chain cannot pass the normal simulate-then-send flow. To show a judge a rejected proof we wrote `scripts/prova-onchain.mjs`: it takes the footprint from the simulation of an equivalent valid call and sends the invalid one with it (about 1 hour, reusing the idea from our earlier project). A `ctg zk invoke --send` and a documented way to submit an expected-failure transaction would remove this.

9. **Verifier provenance is split across two places (verified in the earlier project, not in this repo).** The artifacts come from the Caatinga pipeline (`ctg zk build`, then `ctg zk import-ceremony` in the earlier project; the zkey hash matches `zk/.artifacts/zk/main/` there). In the earlier project the immutable verifier (`CCGET62Y…`) was deployed with `stellar contract deploy`, because the scaffold config passes `admin` to a constructor that our immutable verifier does not have. For Cofrão we redeployed it with `ctg deploy verifier` after removing `deployArgs` from the config (see item 10).

10. **`ctg deploy` in an existing repo needs a hand-made start (verified, 12/12, about 20 min).** Cofrão was not created with `ctg init`, so: (a) `ctg deploy verifier` stopped with `CAATINGA_ARTIFACT_NOT_FOUND` and the hint "Run ctg init", but `ctg init` only creates a new project folder. We ran `ctg init --minimal cofrao` in a temp folder and copied its empty `caatinga.artifacts.json`; after that `ctg deploy` filled it in. A `ctg init --here` or letting `deploy` create the file would fix this. (b) `ctg doctor` reported "Stellar CLI not ready" with a raw shell error when `stellar` was not on PATH (`docs/ctg/doctor-antes-sem-config.txt`). (c) `ctg deploy` prints the contract ID but not the transaction hash, so we cannot link the deploy transaction. (d) Version warnings: stellar CLI 30.0.1 and SDK 16.4.1 are newer than the last tested 28.0.0 / 16.0.1; everything worked. Commands used: `ctg doctor`, `ctg build verifier`, `ctg deploy verifier --network testnet --source <identity> --no-generate`. Not used: `ctg zk *` (artifacts reused), `generate`, `wire`, `smoke`. Time from first `ctg doctor` to a successful `ctg deploy` in this repo: about 5 minutes once the artifacts file existed.

## What worked well
- `buildVerifyProofBindingArgs` from `@caatinga/zk/browser` converts the snarkjs proof to the verifier's byte format; we only wrap the result in ScVals.
- Reusing the immutable verifier source meant no new verifier code: we only redeployed it with `ctg deploy`. The ceremony hashes could be checked directly against the files in the repo.
