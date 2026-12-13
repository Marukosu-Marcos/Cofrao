// Poseidon (Hades) de referencia sobre BLS12-381 Fr. Constantes: poseidon_constants.mjs.
// Estado = [0 (capacidade), entradas...]; saida = estado[0] apos a permutacao.
import { P, ALPHA, PARAMS } from "./poseidon_constants.mjs";

const sbox = (x) => { const x2 = x * x % P, x4 = x2 * x2 % P; return x4 * x % P; }; // x^5
if (ALPHA !== 5n) throw new Error("sbox assume alpha=5");

export function permute(state, prm) {
  const { t, RF, RP, C, M } = prm;
  let s = state.slice();
  const total = RF + RP;
  for (let r = 0; r < total; r++) {
    s = s.map((v, i) => (v + C[r * t + i]) % P);              // ARK
    if (r < RF / 2 || r >= RF / 2 + RP) s = s.map(sbox);       // rodada cheia
    else s[0] = sbox(s[0]);                                    // rodada parcial: so o elemento 0
    s = M.map((row) => row.reduce((a, m, j) => (a + m * s[j]) % P, 0n)); // MDS
  }
  return s;
}

export function poseidon(inputs) {
  const prm = PARAMS[inputs.length + 1];
  if (!prm) throw new Error("aridade nao suportada: " + inputs.length);
  const ins = inputs.map((x) => { const b = BigInt(x); if (b < 0n || b >= P) throw new Error("entrada fora do campo"); return b; });
  return permute([0n, ...ins], prm)[0];
}
