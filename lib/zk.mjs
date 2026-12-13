// Prova e verificacao Groth16 (BLS12-381) com os artefatos da cerimonia v3 do nosso projeto anterior. ISOMORFICO.
// Circuito: zk/main.circom (pertenca a arvore de Merkle profundidade 5 + nullifier + signal).
// Entradas publicas, nesta ordem: root, nullifier, event_id, signal.
//
// Artefatos: no Node o padrao sao os arquivos em zk/ (carregados sob demanda por lib/zk-node.mjs).
// No navegador chame antes configurarZk({ wasm: "/zk/main.wasm", zkey: "/zk/circuit_final.zkey" }) (URLs).
// A chave de verificacao (VK, 5 KB) vem embutida por import JSON e serve aos dois ambientes.
import * as snarkjs from "snarkjs";
import VK_PADRAO from "../zk/verification_key.json" with { type: "json" };
import { merklePath } from "./tree.mjs";

export const VK = VK_PADRAO;
let artefatos = null; // { wasm, zkey }: caminhos (Node) ou URLs (navegador)

export function configurarZk({ wasm, zkey }) { artefatos = { wasm, zkey }; }

async function obterArtefatos() {
  if (artefatos) return artefatos;
  if (globalThis.process?.versions?.node) {
    const { artefatosNode } = await import("./zk-node.mjs");
    return (artefatos = artefatosNode());
  }
  throw new Error("configure os artefatos ZK: configurarZk({ wasm, zkey }) com URLs");
}

/** Gera a prova. `arvore` vem de buildTree; `indice` e a posicao da folha. */
export async function provar({ identidade, arvore, indice, eventId, signal }) {
  const { pathElements, pathIndices } = merklePath(arvore, indice);
  const input = {
    secret: identidade.secret.toString(),
    trapdoor: identidade.trapdoor.toString(),
    pathElements: pathElements.map(String),
    pathIndices: pathIndices.map(String),
    root: arvore.root.toString(),
    nullifier: identidade.nullifierPara(eventId).toString(),
    event_id: eventId.toString(),
    signal_: signal.toString(),
  };
  const { wasm, zkey } = await obterArtefatos();
  const { proof, publicSignals } = await snarkjs.groth16.fullProve(input, wasm, zkey);
  return { proof, publicSignals };
}

export async function verificarLocal(proof, publicSignals, vk = VK) {
  try { return await snarkjs.groth16.verify(vk, publicSignals, proof); } catch { return false; }
}

/** Encerra os workers do snarkjs (ffjavascript) para o processo Node poder sair. */
export async function encerrar() {
  if (globalThis.curve_bls12381) { await globalThis.curve_bls12381.terminate(); delete globalThis.curve_bls12381; }
}
