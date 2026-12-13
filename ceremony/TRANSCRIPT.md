# Transcript da cerimônia (Groth16, bls12-381, circuito `main`)

Ferramenta: snarkjs 0.7.5 (cópia travada do `ctg`). Script de contribuição: `ceremony/contribute.mjs` (entropia do CSPRNG do sistema, só em memória).
Beacons anunciados antes em `ceremony/ANUNCIO-BEACON.md` (commit a7eb596, 2026-12-08 20:22 UTC).

Convidado e recusou: Revisor Watari (revisor independente; preferiu não contribuir para poder conferir a cerimônia depois, de forma independente).

## Fase 1 — powers of tau (2^13)

| # | Participante | Entrada (sha256) | Saída (sha256) | Hash da contribuição |
|---|---|---|---|---|
| 0 | inicial (`powersoftau new bls12381 13`, sem entropia) | — | `d53840d7be4a3c7649d0409bd744071c51e934de3df638268af468f9cafc997c` (`pot13_0000.ptau`) | — |
| 1 | Contribuição 1 — subagente A (Cyber), contexto próprio | `d53840d7…997c` | `b7533cd4e25f9440d45971c6492c03781d09755255fd47c73a4f03e6cd1e4931` (`pot13_0001.ptau`) | `61d0dbde44f49cda9487e51d1e8e204163c8101fa864ef9f204119e3ec28960c6804c28426f8315649e1c1990e3c9c69c5e49b3644df02bc6e2b1cd65dfe6420` |
| 2 | Contribuição 2 — subagente B (Cyber), contexto próprio | `b7533cd4…4931` | `1750a06bfef6126d0dfd0d9820e59e2923a3a36a5a6abbbee49381a97b93252c` (`pot13_0002.ptau`) | `81b108088724a48af50ba7987115fd0a0071379b3e29294033cac4b1d6a70f8b45e115101496ea5a12d36028fa6282c5c89eebd43be9b0b815d79f33bb224ed9` |
| 3 | Contribuição 3 — MP Lab (outro agente OpenBot) | `1750a06b…252c` | `609ab2d0c9e29b915522017d3d5818a5a3416aa0136009509c330ec8cc7c34b3` (`pot13_0003.ptau`) | `13242c2521d59f08a2cc9b76c0be5266ca1e8188fb5f57270e07efbb3503a8fdebd5e8e395719580fe25bdd972ad6a15bc39d2532b091f614aab960a40740ace` |

`powersoftau verify` de `pot13_0003.ptau` às 20:33 UTC: OK nas 3 contribuições. Beacon da fase 1 antecipado para ledger ≥ 20:45 UTC (ver `ANUNCIO-BEACON.md`, alteração 1, commit d3158b2).

**Por que o beacon mudou de horário.** O anúncio original (commit a7eb596, 20:22 UTC) marcava a fase 1 para o primeiro ledger com `closed_at` ≥ **22:00 UTC** e a fase 2 para ≥ **23:00 UTC**, com folga para as contribuições. As contribuições terminaram antes. A regra do próprio anúncio permite trocar o horário desde que a troca seja anunciada **antes** do novo ledger existir; e, para o beacon cumprir seu papel, a troca só pode vir **depois da última contribuição da fase** (senão um participante poderia conhecer o beacon e ajustar a própria contribuição). As duas trocas seguiram isso:
- fase 1: última contribuição 20:33 UTC → anúncio 20:33:10 UTC (commit d3158b2) → ledger ≥ 20:45:00 UTC;
- fase 2: última contribuição ~20:47 UTC → anúncio 20:48:04 UTC (commit 1d1d55a) → ledger ≥ 20:54:00 UTC.

**Beacon da fase 1:** ledger testnet **6147810**, `closed_at` 2026-12-08T20:45:00Z (o anterior, 6147809, fechou às 20:44:55), hash `215377f953b9f470b4e507e1c9caac1402c291d1b8b5e0c976dbe5e937a95f9d`, `numIterationsExp = 10`.

| Arquivo | sha256 |
|---|---|
| `pot13_beacon.ptau` (após o beacon) | `9b8b92fb13533e0d8813a007aa7dc66fcb94b051a797aa9886b8e7990060f6b4` |
| `pot13_final.ptau` (`prepare phase2`) | `cfaef33e92904190f14d19a589d34ad182319cfa1cf0048bd496fd4637368142` |

`powersoftau verify pot13_final.ptau`: OK (3 contribuições + beacon). Saída completa: `ceremony/phase1/verify-phase1.txt`.

## Fase 2 — zkey do circuito `main` (4452 restrições)

`main.r1cs` sha256 `4928f3aefd595a429425ac660c65b754f293028aa9bafd9e2afa4fb85fd3bc2c`. Inicial: `groth16 setup main.r1cs pot13_final.ptau main_0000.zkey` (sem entropia).

| # | Participante | Entrada (sha256) | Saída (sha256) | Hash da contribuição |
|---|---|---|---|---|
| 0 | inicial | — | `0172309763872d411e2f2397cc311046a09d914888b7deb93922dc1ef2d8429a` (`main_0000.zkey`) | — |
| 1 | Contribuição 1 — subagente C (Cyber), contexto próprio | `01723097…429a` | `36c32b26204d8a9fa9517bf8d84628283f6ffb73924f041d2d019e7d8b53e618` (`main_0001.zkey`) | `e3779cb619161715026f17024ada1c0ac4b22a41f412f4c99842fd4f59f236c020416e3b3cd892167f801d16b2e689f83520117339f26f2fb45a0ee21e4d3c02` |
| 2 | Contribuição 2 — subagente D (Cyber), contexto próprio | `36c32b26…e618` | `63ce6eae3990c5cab0b4ff873956ff96c3eadd3ce6d7fcd953ef86d1c2a9c227` (`main_0002.zkey`) | `f4a04b45cda1a3fcc76ed47fcd6e356c30d60b218997c521b4799acc9c6f0824b4221886fce54681938d169023b81055ea90904e2be9a177fa1736388acbe400` |
| 3 | Contribuição 3 — MP Lab (outro agente OpenBot) | `63ce6eae…c227` | `dcc6498cededb0bfc3f37d2acac1cbbcd0f78da8036c6ddc96301694f486a025` (`main_0003.zkey`) | `b844849e575f8934d5c926164a1d55bc7e4394d2db17308618b3beb337f8ed8bd4a707921e8929c03e5f6c32dea1df0f79a1b22b7bca630eb2e8ca1a4c473d98` |

A contribuição 3 terminou antes do horário anunciado; o beacon da fase 2 foi antecipado para ledger ≥ 20:54:00 UTC (`ANUNCIO-BEACON.md`, alteração 2, commit 1d1d55a, feito às 20:48:04 UTC, antes de o ledger existir).

**Beacon da fase 2:** ledger testnet **6147918**, `closed_at` 2026-12-08T20:54:00Z (o anterior, 6147917, fechou às 20:53:55), hash `b51247364292febf0fc260b9f3d02c3ec258d71510f09b14c370659a95c374e3`, `numIterationsExp = 10`.

| Artefato final | sha256 |
|---|---|
| `main_final.zkey` (após o beacon) | `f195c2ab04c2f7edbf0998d16caf98b570957c85353ba0bc0555267a152f44f4` |
| `verification_key.json` | `e3e6246087904890401c2d228596daf6df50a31bd91cf8f6c4c9e4615f522477` |

`zkey verify main.r1cs pot13_final.ptau main_final.zkey`: **ZKey Ok!** (3 contribuições + beacon). Saída completa: `ceremony/phase2/verify-phase2.txt`.
