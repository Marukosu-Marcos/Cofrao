// Contribuição para a cerimônia (fase 1 = powers of tau, fase 2 = zkey do circuito).
// A entropia vem do CSPRNG do sistema, só em memória: nunca é impressa, salva nem passada por argumento.
// Uso: node ceremony/contribute.mjs <phase1|phase2> <arquivo-entrada> <arquivo-saida> "<nome do participante>"
import { randomBytes, createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join } from "node:path";

const SNARKJS_DIR = process.env.SNARKJS_DIR ?? join(homedir(), ".caatinga", "zk-tools", "snarkjs-0.7.5-locked", "node_modules", "snarkjs");
const snarkjs = createRequire(import.meta.url)(SNARKJS_DIR);

const [phase, input, output, name] = process.argv.slice(2);
if (!["phase1", "phase2"].includes(phase) || !input || !output || !name) {
  console.error('uso: node ceremony/contribute.mjs <phase1|phase2> <entrada> <saida> "<nome>"');
  process.exit(2);
}

const sha256 = (f) => createHash("sha256").update(readFileSync(f)).digest("hex");
const logger = { info() {}, debug() {}, warn: (...a) => console.warn(...a), error: (...a) => console.error(...a) };

let entropy = randomBytes(64).toString("hex"); // só nesta variável, descartada ao fim do processo
const hash =
  phase === "phase1"
    ? await snarkjs.powersOfTau.contribute(input, output, name, entropy, logger)
    : await snarkjs.zKey.contribute(input, output, name, entropy, logger);
entropy = null;

const toHex = (h) => Buffer.from(h).toString("hex");
console.log(JSON.stringify({ phase, name, input, output, inputSha256: sha256(input), outputSha256: sha256(output), contributionHash: toHex(hash) }, null, 2));
process.exit(0);
