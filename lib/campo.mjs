// Codificacao de escopo (site) e desafio em elementos do campo BLS12-381 Fr.
// SHA-256 truncado nos 248 bits de cima: sempre < r (mesma regra do nosso projeto anterior, zk/lib/signal.mjs).
// Isomorfico (Node + navegador): @noble/hashes e globalThis.crypto.getRandomValues.
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";

export const FIELD_R = 0x73eda753299d7d483339d80809a1d80553bda402fffe5bfeffffffff00000001n;

/** n bytes aleatorios do gerador do sistema (WebCrypto: Node 20+ e navegadores). */
export const bytesAleatorios = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));
export const hexAleatorio = (n) => bytesToHex(bytesAleatorios(n));

export function campoDeTexto(s) {
  const h = sha256(new TextEncoder().encode(s));
  return BigInt("0x" + bytesToHex(h.subarray(0, 31)));
}

/** Escopo do site = event_id do circuito. Muda com a origem (esquema + host + porta). */
export const escopoDoSite = (origem) => campoDeTexto(`cofre-zk/escopo/v1|${new URL(origem).origin}`);

/** Signal = amarra a prova a UM desafio de UM site. */
export const signalDoDesafio = ({ origem, id, nonce }) =>
  campoDeTexto(`cofre-zk/login/v1|${new URL(origem).origin}|${id}|${nonce}`);

/** Elemento aleatorio do campo (31 bytes < r). */
export const campoAleatorio = () => BigInt("0x" + hexAleatorio(31));

export const canonico = (x) => { try { const v = BigInt(x); return v >= 0n && v < FIELD_R; } catch { return false; } };

/** Raiz/folha em hex de 64 digitos (formato BytesN<32> do contrato). */
export const hex32 = (x) => BigInt(x).toString(16).padStart(64, "0");
