// Experimento: a raiz dos 16 membros de teste do nosso projeto anterior e a da Stellar? A prova passa no verificador on-chain (simulacao)?
import { TEST_MEMBERS, commitment, buildTree } from "../lib/tree.mjs";
import { escopoDoSite, signalDoDesafio } from "../lib/campo.mjs";
import { poseidon } from "../lib/poseidon.mjs";
import { provar, verificarLocal, VK, encerrar } from "../lib/zk.mjs";
import { verificarNaStellar, raizNaStellar } from "../lib/stellar.mjs";

const arvore = buildTree(TEST_MEMBERS.map(commitment));
console.log("raiz local  ", arvore.root.toString(16).padStart(64, "0"));
console.log("raiz Stellar?", await raizNaStellar(arvore.root));
const m = TEST_MEMBERS[3];
const identidade = { ...m, nullifierPara: (e) => poseidon([m.secret, e]) };
const origem = "http://127.0.0.1:4101";
const { proof, publicSignals } = await provar({ identidade, arvore, indice: 3, eventId: escopoDoSite(origem), signal: signalDoDesafio({ origem, id: "x", nonce: "y" }) });
console.log("local:", await verificarLocal(proof, publicSignals));
console.log("stellar:", await verificarNaStellar(proof, publicSignals, VK));
const torto = [...publicSignals]; torto[3] = (BigInt(torto[3]) + 1n).toString();
console.log("stellar signal trocado:", await verificarNaStellar(proof, torto, VK));
await encerrar();
