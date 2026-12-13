# Friction log (Cofrão on Caatinga / Stellar)

This is feedback for the Caatinga team. Items marked **verified** were checked in this repo. Items marked **reported** were seen by another team member and not reproduced by the author of this file.

1. **Missing circuit include (verified).** `zk/main.circom` does `include "poseidon_bls.circom"`, but that file is only in `zk/circuits/`, next to `poseidon_bls_constants.circom`. The circuit only compiles from `zk/circuits/`. The two `main.circom` copies are identical.

2. **Test-only vendoring of `vk.rs` (verified).** Testing `access-list` against the *real* verifier means vendoring the verifier crate into `zk/contracts/verifier/`. `contracts/access-list/src/real_verifier.rs` then pulls in its `vk.rs` by relative path (`#[path = "../../../zk/contracts/verifier/src/vk.rs"]`). The root workspace also has to `exclude` that crate. A published verifier crate or test fixture would avoid this.

3. **Windows link failure in `cargo test` (reported).** `cargo test -p access-list` fails to link on the Windows GNU/mingw toolchain with "export ordinal too large". `--lib` works around it. This matches item 3 of the Caatinga friction log: the crate is a `cdylib`.

4. **Ring of 6 roots, no revoke (verified; a limitation of our own contract, not of the toolkit).** The access-list contract keeps a ring of the 6 latest roots (`RING_SIZE = 6`) and has no revoke function. A revoked member stays valid on-chain until 6 newer roots push the old one out. We had to implement revocation off-chain, in the registry policy.

5. **Proving artifacts in the browser (verified).** The browser prover needs `main.wasm` and the 3 MB `circuit_final.zkey` served as static files: `web/vite.config.mjs` copies them and `lib/zk.mjs` uses `configurarZk({wasm, zkey})`. `@caatinga/zk/browser` encodes proofs, but has no browser prover or artifact loading. We also had to make the library isomorphic ourselves, and the main JS bundle is about 650 KB.

6. **Size of the public Nym SDK (verified).** `@nymproject/mix-fetch-full-fat` adds a 23 MB chunk to the build (`web/dist/assets/mix-fetch-full-fat-*.js`). It is loaded lazily, but it remains in the bundle.

7. **Blocked postinstall script (reported).** npm's install-scripts policy blocked the `esbuild` postinstall (a Vite dependency) on first install, and it had to be allowed manually.

8. **Login on-chain is simulation only (verified).** At login, `verify_proof_embedded` and `is_known_root` are only simulated (`simulateTransaction`), so there is no tx hash to show a judge. A real transaction would need a funded relayer.

9. **Verifier provenance is split across two places (verified in the earlier project, not in this repo).** The artifacts come from the Caatinga pipeline (`ctg zk build`, then `ctg zk import-ceremony` in the earlier project; the zkey hash matches `zk/.artifacts/zk/main/` there). However, the verifier used (`CCGET62Y…`) was deployed with `stellar contract deploy`, not `ctg deploy`, so `caatinga.artifacts.json` still describes an older verifier.

## What worked well
- `buildVerifyProofBindingArgs` from `@caatinga/zk/browser` converts the snarkjs proof to the verifier's byte format; we only wrap the result in ScVals.
- Reusing the immutable verifier meant no new verifier deploy. The ceremony hashes could be checked directly against the files in the repo.
