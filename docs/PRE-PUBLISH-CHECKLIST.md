# Pre-publication checklist

Run from the repo root before pushing/publishing. Commands are Git Bash.

| # | Check | Command | Expected |
|---|---|---|---|
| 1 | No Stellar secret keys in tree | `grep -rlE "S[A-Z2-7]{55}" --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=target .` | no output |
| 2 | No Stellar secret keys in history | `git log -p --all \| grep -cE "S[A-Z2-7]{55}"` | `0` |
| 3 | No `.env` files tracked or ever committed | `git log --all --name-only --format= \| grep -iE "(^\|/)\.env"` and `git ls-files \| grep -i env` | no output |
| 4 | No Véu source | `git log --all --name-only --format= \| grep -iE "veu-core\|veu-sdk"`; `grep -rn "createVeuFetch" --exclude-dir=node_modules .` must only show the adapter *calling* it in `lib/transporte/`, never an implementation | adapter calls only |
| 5 | No personal data / local paths | `git log -p --all \| grep -iE "C:/Users/\|@gmail\|cpf\|telefone"` | no output (or reviewed) |
| 6 | `.gitignore` covers `.dados/`, `node_modules/`, `target/`, `dist/`, `.env*` | `cat .gitignore` | all present |
| 7 | Artifact hashes match the ceremony | `sha256sum zk/circuit_final.zkey zk/verification_key.json` | `f195c2ab…44f4`, `e3e62460…2477` |
| 8 | Tests green | `npm ci && npm test && npm run test:e2e` | 0 failures |

## Result of the run on 12/12 (working tree + full history, before the lead's commit)

| # | Result |
|---|---|
| 1 | PASS: no match in the working tree |
| 2 | PASS: 0 matches in `git log -p --all` |
| 3 | PASS: no `.env` tracked, none in history, none on disk |
| 4 | PASS: no Véu source. `lib/transporte/index.mjs:59-61` only calls `core.createVeuFetch` on a module the developer installs locally; nothing from veu-sdk is in tree or history |
| 5 | **FAIL (minor)**: the old Portuguese README in commit `2683aff` contains a local path with the Windows user name (`C:/Users/<user>/OpenBot/Shared/...`). The new README removes it, but history keeps it. Lead decides: accept, or squash history before publishing |
| 6 | **FAIL**: `.gitignore` has only `node_modules/` and `.dados/`. `target/` now added; still missing `dist/` (an untracked `web/dist/` exists) and `.env*`. Lead to add before `git add -A` |
| 7 | PASS: both hashes match `ceremony/TRANSCRIPT.md` |
| 8 | PASS (re-run ~21:50): `npm test` 9/9; `E2E_STELLAR=1 npm run test:e2e` 9/9 |
