// Arvore de Merkle profundidade 5 (32 folhas) com Poseidon BLS12-381.
import { poseidon } from "./poseidon.mjs";

export const DEPTH = 5;
export const LEAVES = 1 << DEPTH;

// ATENCAO: SEGREDOS DE TESTE APENAS (deterministicos, publicos). Nunca usar em producao.
export function testMember(i) {
  return { secret: BigInt(1000 + i), trapdoor: BigInt(5000 + i) }; // TEST ONLY
}
export const TEST_MEMBERS = Array.from({ length: 16 }, (_, i) => testMember(i)); // TEST ONLY

export const commitment = (m) => poseidon([m.secret, m.trapdoor]);
export const nullifierOf = (secret, eventId) => poseidon([secret, eventId]);

// Folhas vazias = 0 (zero-value simples).
export function buildTree(leaves) {
  if (leaves.length > LEAVES) throw new Error("folhas demais");
  const level0 = Array.from({ length: LEAVES }, (_, i) => (i < leaves.length ? leaves[i] : 0n));
  const levels = [level0];
  for (let d = 0; d < DEPTH; d++) {
    const prev = levels[d], next = [];
    for (let i = 0; i < prev.length; i += 2) next.push(poseidon([prev[i], prev[i + 1]]));
    levels.push(next);
  }
  return { levels, root: levels[DEPTH][0] };
}

export function merklePath(tree, index) {
  const pathElements = [], pathIndices = [];
  let idx = index;
  for (let d = 0; d < DEPTH; d++) {
    pathElements.push(tree.levels[d][idx ^ 1]);
    pathIndices.push(idx & 1);
    idx >>= 1;
  }
  return { pathElements, pathIndices };
}
