// Usa a Stellar TESTNET de verdade (so simulateTransaction: nenhuma tx, nenhuma taxa). Rode com: npm run test:stellar
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { TEST_MEMBERS, commitment, buildTree } from "../lib/tree.mjs";
import { poseidon } from "../lib/poseidon.mjs";
import { escopoDoSite, signalDoDesafio } from "../lib/campo.mjs";
import { provar, VK, encerrar } from "../lib/zk.mjs";
import { verificarNaStellar, raizNaStellar } from "../lib/stellar.mjs";

after(encerrar);
const arvore = buildTree(TEST_MEMBERS.map(commitment));

test("is_known_root: raiz dos membros de teste esta no access-list; raiz com 17 folhas nao", async () => {
  assert.equal((await raizNaStellar(arvore.root)).conhecida, true);
  assert.equal((await raizNaStellar(buildTree([...TEST_MEMBERS.map(commitment), 777n]).root)).conhecida, false);
});

test("verify_proof_embedded: aceita a prova ligada ao site; recusa com escopo ou signal trocados", async () => {
  const m = TEST_MEMBERS[2];
  const identidade = { ...m, nullifierPara: (e) => poseidon([m.secret, e]) };
  const origem = "http://127.0.0.1:4101";
  const { proof, publicSignals } = await provar({ identidade, arvore, indice: 2, eventId: escopoDoSite(origem), signal: signalDoDesafio({ origem, id: "t", nonce: "n" }) });
  const ok = await verificarNaStellar(proof, publicSignals, VK);
  assert.equal(ok.aceita, true);
  console.log(`  aceita no ledger ${ok.ledger}, ${ok.instrucoes} instrucoes, ${ok.ms} ms`);
  const outroSite = [...publicSignals]; outroSite[2] = escopoDoSite("http://127.0.0.1:4102").toString();
  assert.equal((await verificarNaStellar(proof, outroSite, VK)).aceita, false);
  const outroDesafio = [...publicSignals]; outroDesafio[3] = signalDoDesafio({ origem, id: "t2", nonce: "n" }).toString();
  assert.equal((await verificarNaStellar(proof, outroDesafio, VK)).aceita, false);
});
