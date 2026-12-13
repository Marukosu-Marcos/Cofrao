// Participacao da Stellar (TESTNET), SO LEITURA: simulateTransaction no RPC publico. ISOMORFICO.
// Nenhuma transacao e assinada nem enviada aqui; nenhuma taxa; nenhuma chave privada.
//  - verificarNaStellar: roda verify_proof_embedded no verificador IMUTAVEL da cerimonia v3 do nosso projeto anterior.
//  - raizNaStellar:      consulta is_known_root no access-list DO COFRAO (deploy/testnet.json).
// Transporte injetavel: { fetchImpl } e usado no POST JSON-RPC (a versao web pode passar o fetch da Nym).
import { buildVerifyProofBindingArgs } from "@caatinga/zk/browser";
import * as sdk from "@stellar/stellar-sdk";
import DEPLOY from "../deploy/testnet.json" with { type: "json" };

export const TESTNET = Object.freeze({
  rpc: DEPLOY.rpc,
  verifier: DEPLOY.contratos.verifier, // imutavel, cerimonia v3 do nosso projeto anterior
  accessList: DEPLOY.contratos.accessList, // instancia do Cofrao (admin = cofrao-admin)
  accessListCaatinga: "CBOPQY44RR7WTV2GCWJTX5RPLWRKBIVHGKO6FU4NG7EKSDFNZREMF2WX",
  // conta publica so usada como "origem" da simulacao (nenhuma assinatura): admin do Cofrao
  fonteSimulacao: DEPLOY.adminPublico,
});

const { Account, TransactionBuilder, Contract, xdr, Networks, nativeToScVal, scValToNative } = sdk;

export const hexParaBytes = (h) => Uint8Array.from(h.match(/../g), (x) => parseInt(x, 16));
const bytes = (u8) => xdr.ScVal.scvBytes(typeof Buffer !== "undefined" ? Buffer.from(u8) : u8);

/** Simula uma chamada de contrato via JSON-RPC (POST feito com fetchImpl). Desiste depois de `timeoutMs` (60 s: metade da validade do desafio). */
export async function simular(contrato, metodo, args, { fetchImpl = globalThis.fetch, rpcUrl = TESTNET.rpc, timeoutMs = 60_000 } = {}) {
  const tx = new TransactionBuilder(new Account(TESTNET.fonteSimulacao, "0"), { fee: "100", networkPassphrase: Networks.TESTNET })
    .addOperation(new Contract(contrato).call(metodo, ...args)).setTimeout(60).build();
  const t0 = performance.now();
  let j;
  try {
    const r = await fetchImpl(rpcUrl, {
      method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "simulateTransaction", params: { transaction: tx.toXDR() } }),
    });
    j = await r.json();
  } catch (e) { return { ok: false, valor: null, erro: `rpc indisponivel: ${String(e.message).slice(0, 120)}`, ms: Math.round(performance.now() - t0) }; }
  const ms = Math.round(performance.now() - t0);
  const ledger = j.result?.latestLedger;
  const erro = j.error?.message ?? j.result?.error;
  if (erro || !j.result?.results?.[0]) return { ok: false, valor: null, erro: String(erro || "falha").slice(0, 160), ms, ledger };
  const valor = scValToNative(xdr.ScVal.fromXDR(j.result.results[0].xdr, "base64"));
  let instrucoes;
  try { instrucoes = xdr.SorobanTransactionData.fromXDR(j.result.transactionData, "base64").resources().instructions(); } catch { /* opcional */ }
  return { ok: true, valor, ms, ledger, instrucoes };
}

/** Codifica a prova no formato do verificador (a,b,c em bytes) + sinais u256. */
export function argsDoVerificador(proof, publicSignals, vk) {
  const a = buildVerifyProofBindingArgs({ proof, vk, publicSignals });
  const prova = xdr.ScVal.scvMap(["a", "b", "c"].map((k) => new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(k), val: bytes(a.proof[k]) })));
  const sinais = xdr.ScVal.scvVec(publicSignals.map((s) => nativeToScVal(BigInt(s), { type: "u256" })));
  return [prova, sinais];
}

/** true = o contrato da Stellar aceitou a prova; false = recusou (ou erro). opts: { fetchImpl, rpcUrl } */
export async function verificarNaStellar(proof, publicSignals, vk, opts) {
  const r = await simular(TESTNET.verifier, "verify_proof_embedded", argsDoVerificador(proof, publicSignals, vk), opts);
  return { ...r, aceita: r.ok && r.valor === true };
}

/** A raiz esta registrada no access-list (padrao: o do Cofrao)? opts: { fetchImpl, rpcUrl, contrato } */
export async function raizNaStellar(raiz, opts = {}) {
  const hex = BigInt(raiz).toString(16).padStart(64, "0");
  const r = await simular(opts.contrato ?? TESTNET.accessList, "is_known_root", [bytes(hexParaBytes(hex))], opts);
  return { ...r, conhecida: r.ok && r.valor === true };
}
