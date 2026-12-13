// SO NODE: "caminho do jurado" na Stellar TESTNET, em JavaScript puro (@stellar/stellar-sdk, sem stellar CLI).
// Conta local de testnet: .dados/testnet-admin.json (chave secreta; pasta fora do git; NUNCA impressa).
// Dados publicos:         .dados/testnet-local.json (endereco, contrato access-list proprio, hashes de tx).
// Criados por `npm run setup:testnet`. COFRAO_TESTNET_LOCAL=0 ignora esses arquivos (caminho dos mantenedores).
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import * as sdk from "@stellar/stellar-sdk";
import DEPLOY from "../deploy/testnet.json" with { type: "json" };
import { hex32 } from "./campo.mjs";

const { Keypair, TransactionBuilder, Contract, Networks, xdr, rpc } = sdk;

export const DIR_DADOS = process.env.COFRAO_DADOS || path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.dados");
export const ARQ_ADMIN = path.join(DIR_DADOS, "testnet-admin.json");
export const ARQ_LOCAL = path.join(DIR_DADOS, "testnet-local.json");
export const RPC = DEPLOY.rpc;
export const explorador = (tipo, id) => `https://stellar.expert/explorer/testnet/${tipo}/${id}`;

/** Dados publicos do contrato local, ou null (arquivo ausente/incompleto ou COFRAO_TESTNET_LOCAL=0). */
export function lerTestnetLocal() {
  if (process.env.COFRAO_TESTNET_LOCAL === "0" || !existsSync(ARQ_LOCAL) || !existsSync(ARQ_ADMIN)) return null;
  try { const j = JSON.parse(readFileSync(ARQ_LOCAL, "utf8")); return j.contrato && j.conta ? j : null; } catch { return null; }
}
export function gravarTestnetLocal(dados) { mkdirSync(DIR_DADOS, { recursive: true }); writeFileSync(ARQ_LOCAL, JSON.stringify(dados, null, 2)); }

/** Keypair da conta local (segredo so em memoria). */
export function chaveLocal() { return Keypair.fromSecret(JSON.parse(readFileSync(ARQ_ADMIN, "utf8")).segredo); }
export function gravarChaveLocal(kp) {
  mkdirSync(DIR_DADOS, { recursive: true });
  writeFileSync(ARQ_ADMIN, JSON.stringify({ aviso: "TESTNET apenas. Chave secreta: nao copie, nao versione.", publico: kp.publicKey(), segredo: kp.secret() }, null, 2), { mode: 0o600 });
}

const servidor = () => new rpc.Server(RPC);
export const bytes32 = (x) => xdr.ScVal.scvBytes(Buffer.from(hex32(x), "hex"));

/** "Error(Contract, #4)" -> 4 (codigo do enum Error do contrato), ou null. */
export const codigoDeErroDoContrato = (texto) => { const m = /Error\(Contract, #(\d+)\)/.exec(String(texto)); return m ? Number(m[1]) : null; };

/**
 * Monta, simula (prepara), assina, envia e espera UMA transacao com uma operacao Soroban.
 * Resolve { ok, tx, ledger, retorno, erro, codigoContrato, fase, dadosSoroban }. Nunca lanca.
 * dadosSoroban (opcional): pula a simulacao e usa footprint/recursos dados (para enviar uma tx que deve FALHAR on-chain).
 */
export async function enviarOperacao(operacao, { kp = chaveLocal(), dadosSoroban = null, taxa = null, esperaS = 60 } = {}) {
  const srv = servidor();
  let hash = null;
  try {
    const conta = await srv.getAccount(kp.publicKey());
    let tx = new TransactionBuilder(conta, { fee: taxa ?? "100", networkPassphrase: Networks.TESTNET }).addOperation(operacao).setTimeout(120);
    if (dadosSoroban) tx = tx.setSorobanData(dadosSoroban).build();
    else {
      try { tx = await srv.prepareTransaction(tx.build()); }
      catch (e) { const erro = String(e?.message ?? e); return { ok: false, tx: null, fase: "simulacao", erro: erro.slice(0, 300), codigoContrato: codigoDeErroDoContrato(erro) }; }
    }
    const usado = { dados: tx.toEnvelope().v1().tx().ext().sorobanData(), taxa: tx.fee };
    tx.sign(kp);
    hash = tx.hash().toString("hex");
    const env = await srv.sendTransaction(tx);
    if (env.status !== "PENDING" && env.status !== "DUPLICATE") return { ok: false, tx: hash, fase: "envio", erro: `sendTransaction: ${env.status} ${env.errorResult?.result().switch().name ?? ""}`.trim() };
    const r = await srv.pollTransaction(hash, { attempts: esperaS, sleepStrategy: () => 1000 });
    if (r.status !== "SUCCESS") {
      let erro = `transacao ${r.status}`;
      try { erro += ` (${r.resultXdr.result().results()[0].tr().invokeHostFunctionResult().switch().name})`; } catch { /* opcional */ }
      const diag = (r.diagnosticEventsXdr ?? []).map((d) => { try { return JSON.stringify(sdk.scValToNative(d.event().body().v0().data())); } catch { return ""; } }).join(" ");
      return { ok: false, tx: hash, ledger: r.ledger, fase: "execucao", erro, codigoContrato: codigoDeErroDoContrato(diag), dadosSoroban: usado };
    }
    return { ok: true, tx: hash, ledger: r.ledger, retorno: r.returnValue, dadosSoroban: usado };
  } catch (e) { return { ok: false, tx: hash, fase: "rede", erro: String(e?.message ?? e).slice(0, 300) }; }
}

export const chamarContrato = (contrato, metodo, args, opts) => enviarOperacao(new Contract(contrato).call(metodo, ...args), opts);

let fila = Promise.resolve(); // uma transacao por vez (mesma conta: numero de sequencia)

/** set_root(raiz) assinado pela conta local, no contrato local. Resolve { ok, tx, erro, contrato, via }. Nunca lanca. */
export function ancorarRaizLocal(raiz, { contrato = lerTestnetLocal()?.contrato } = {}) {
  const tarefa = fila.then(async () => {
    if (!contrato) return { ok: false, tx: null, erro: "sem .dados/testnet-local.json: rode npm run setup:testnet" };
    const r = await chamarContrato(contrato, "set_root", [bytes32(raiz)]);
    return r.ok ? { ok: true, tx: r.tx, contrato, via: "js" } : { ok: false, tx: r.tx, erro: r.erro, contrato, via: "js" };
  });
  fila = tarefa;
  return tarefa;
}
