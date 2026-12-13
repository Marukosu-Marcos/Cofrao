// SO NODE: caminhos padrao dos artefatos ZK em zk/ (importado sob demanda por lib/zk.mjs).
import { fileURLToPath } from "node:url";
import path from "node:path";

const ZK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../zk");
export const WASM = path.join(ZK, "main.wasm");
export const ZKEY = path.join(ZK, "circuit_final.zkey");
export const artefatosNode = () => ({ wasm: WASM, zkey: ZKEY });
