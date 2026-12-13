# Cerimônia de setup (Groth16, bls12-381, circuito `main`) — somente testnet

> Nota: esta pasta foi copiada do nosso projeto anterior. O `.ptau`, o `r1cs`, o `DEPLOY.md` e os commits do anúncio do beacon não estão neste repositório, então a cerimônia não pode ser conferida por completo a partir daqui.

## O que é

A prova Groth16 precisa de uma chave de setup. Quem conhecesse a entropia usada para gerá-la poderia forjar provas. Até a v2 a chave era de **uma parte só** (`dev-single-party`): quem a gerou poderia, em tese, forjar provas.

Desde a v3 a chave vem de uma **cerimônia com 3 contribuições por fase de agentes de IA, operados numa só máquina**, mais um beacon público por fase:

- fase 1, powers of tau 2^13: subagente A, subagente B, MP Lab, e o beacon da ledger 6147810;
- fase 2, zkey do circuito: subagente C, subagente D, MP Lab, e o beacon da ledger 6147918.

A segurança supõe que **pelo menos um** participante descartou sua entropia.

Os participantes não são independentes no sentido forte:

- rodaram na mesma máquina e são operados pela mesma pessoa;
- cada um gerou a entropia no próprio processo, com o CSPRNG do sistema (`crypto.randomBytes(64)`), sem registrá-la, salvá-la nem reutilizá-la (`contribute.mjs`);
- isso não pode ser provado de fora; é uma declaração.

A conferência completa não é possível só com este repositório: o .ptau, o r1cs, o DEPLOY.md e os commits citados ficam no projeto anterior. Aqui dá para conferir os hashes da zkey (zk/circuit_final.zkey) e da VK, e os beacons na Horizon. A cerimônia está **aberta a contribuições externas** (seção "Como contribuir depois").

Convidado e recusou: Revisor Watari (preferiu ficar de fora para conferir de forma independente).

## Arquivos

| Arquivo | O que é | sha256 |
|---|---|---|
| `TRANSCRIPT.md` | participantes, hashes de cada passo, beacons, horários | — |
| `ANUNCIO-BEACON.md` | regra do beacon, anunciada antes, com as 2 alterações (commits a7eb596, d3158b2, 1d1d55a) | — |
| `contribute.mjs` | script usado em cada contribuição | — |
| `phase1/pot13_final.ptau` | powers of tau final (fase 1, preparado para a fase 2) | `cfaef33e92904190f14d19a589d34ad182319cfa1cf0048bd496fd4637368142` |
| `phase1/verify-phase1.txt` | saída de `snarkjs powersoftau verify` | — |
| `phase2/main_final.zkey` | chave de prova final (= `zk/.artifacts/zk/main/circuit_final.zkey`) | `f195c2ab04c2f7edbf0998d16caf98b570957c85353ba0bc0555267a152f44f4` |
| `phase2/verification_key.json` | chave de verificação (embutida no verifier v3) | `e3e6246087904890401c2d228596daf6df50a31bd91cf8f6c4c9e4615f522477` |
| `phase2/verify-phase2.txt` | saída de `snarkjs zkey verify` | — |
| `verify-ceremony-ctg.txt` | saída de `ctg zk verify-ceremony main` | — |

Os arquivos intermediários (`pot13_0000…0003`, `pot13_beacon`, `main_0000…0003`) não estão no repositório. Os hashes deles estão no `TRANSCRIPT.md`. Para conferir, eles não são necessários: o `.ptau` final e o `.zkey` final carregam o histórico de todas as contribuições, e o `verify` confere a cadeia inteira.

`zk/.artifacts/zk/main/ceremony.json`: `"type": "mpc-multi-party"`, com os hashes dos artefatos fixados.

## Como conferir

Use snarkjs 0.7.5 e um `main.r1cs` compilado do circuito deste repositório (sha256 `4928f3aefd595a429425ac660c65b754f293028aa9bafd9e2afa4fb85fd3bc2c`).

```sh
# 1. integridade
sha256sum ceremony/phase1/pot13_final.ptau ceremony/phase2/main_final.zkey ceremony/phase2/verification_key.json

# 2. fase 1: 3 contribuições + beacon
snarkjs powersoftau verify ceremony/phase1/pot13_final.ptau

# 3. fase 2: a zkey deriva do circuito e do ptau; lista as 3 contribuições + beacon
snarkjs zkey verify zk/.artifacts/zk/main/main.r1cs ceremony/phase1/pot13_final.ptau ceremony/phase2/main_final.zkey

# 4. a VK publicada é a da zkey
snarkjs zkey export verificationkey ceremony/phase2/main_final.zkey /tmp/vk.json && diff /tmp/vk.json ceremony/phase2/verification_key.json

# 5. (opcional) pelo Caatinga
cd zk && ctg zk verify-ceremony main
```

Para conferir os beacons:

- Nas saídas do passo 2 e do passo 3 aparecem `Beacon generator` e `Beacon iterations Exp: 10`.
- Compare o `Beacon generator` de cada fase com o `hash` da ledger na Horizon testnet:
  - fase 1: `https://horizon-testnet.stellar.org/ledgers/6147810`, `closed_at` 20:45:00Z, hash `215377f9…5f9d`;
  - fase 2: `https://horizon-testnet.stellar.org/ledgers/6147918`, `closed_at` 20:54:00Z, hash `b5124736…74e3`.
- Confira que cada ledger é o primeiro com `closed_at` ≥ o horário anunciado em `ANUNCIO-BEACON.md`. A ledger anterior de cada uma (6147809 e 6147917) fechou 5 s antes.
- A ordem entre o commit de cada anúncio e esse horário só pode ser conferida no projeto anterior: este repositório tem um único commit, posterior à cerimônia, e o `git log` daqui não mostra isso.

Para conferir o verifier on-chain: o wasm do verifier v3 (`stellar contract fetch --id <verifier v3>`, ID em `deploy/testnet.json`) deve ter o sha256 listado em `DEPLOY.md`. A VK embutida em `zk/contracts/verifier/src/vk.rs` é a de `verification_key.json`.

Limites da conferência:

- Ela prova que a chave saiu dessa cadeia de contribuições e que o beacon é o anunciado.
- Ela **não** prova que algum participante descartou a entropia.
- Ela não prova que os participantes eram de fato distintos.

## Como contribuir depois (v4)

A fase 1 fica como está (`pot13_final.ptau`). Novas contribuições entram na fase 2, a partir de `main_final.zkey`.

1. Receba `phase2/main_final.zkey` (ou a última zkey da fila) e confira o sha256 dela contra a lista mais recente.
2. Contribua com entropia gerada e descartada por você, de preferência em outra máquina:
   ```sh
   node ceremony/contribute.mjs phase2 main_final.zkey main_v4_0001.zkey "Contribuição v4 - <seu nome ou apelido>"
   # ou: snarkjs zkey contribute main_final.zkey main_v4_0001.zkey -n="..." (digite entropia aleatória)
   ```
3. Devolva `main_v4_0001.zkey` e o JSON impresso (hashes de entrada e de saída, e o hash da contribuição). O hash da contribuição também aparece no fim de `snarkjs zkey verify`.
4. Depois da última contribuição:
   - anuncia-se em `ANUNCIO-BEACON.md` um novo beacon, a ledger futura da testnet;
   - aplica-se `snarkjs zkey beacon`;
   - roda-se `zkey verify`;
   - importa-se com `ctg zk import-ceremony`;
   - regenera-se o `vk.rs` e implanta-se um verifier imutável novo, com um access-list novo (v4). Os IDs da v3 ficam como histórico em `deploy/testnet.json`.

Cada nova contribuição honesta acrescenta uma parte que, sozinha, já basta para a suposição "pelo menos um descartou".
