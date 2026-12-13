// npm run setup:testnet  --  "caminho do jurado": conta PROPRIA na Stellar TESTNET + contrato access-list PROPRIO.
// JavaScript puro (@stellar/stellar-sdk): nao precisa do stellar CLI nem de Rust. Nao usa nenhuma chave dos mantenedores.
//  1. gera um par de chaves e grava em .dados/testnet-admin.json (fora do git; o segredo nunca e impresso)
//  2. financia a conta no friendbot (gratis, so testnet)
//  3. cria uma instancia NOVA do access-list a partir do wasm JA instalado na testnet (deploy/testnet.json wasm.accessList),
//     com admin = essa conta e verifier = o verificador Groth16 imutavel
//  4. set_root com a raiz inicial (16 membros de TESTE)
//  5. grava .dados/testnet-local.json (so dados publicos). Idempotente: se ja existe, reaproveita.
import { existsSync } from "node:fs";
import * as sdk from "@stellar/stellar-sdk";
import DEPLOY from "../deploy/testnet.json" with { type: "json" };
import { TEST_MEMBERS, commitment, buildTree } from "../lib/tree.mjs";
import { hex32, bytesAleatorios } from "../lib/campo.mjs";
import { raizNaStellar } from "../lib/stellar.mjs";
import { ARQ_ADMIN, ARQ_LOCAL, lerTestnetLocal, gravarTestnetLocal, chaveLocal, gravarChaveLocal, enviarOperacao, ancorarRaizLocal, explorador, RPC } from "../lib/testnet-local.mjs";

const { Keypair, Operation, Address, rpc } = sdk;
const raizInicial = buildTree(TEST_MEMBERS.map(commitment)).root;

function resumo(l) {
  console.log(`\nConta local (testnet):  ${l.conta}\n  ${explorador("account", l.conta)}`);
  console.log(`Contrato access-list:   ${l.contrato}\n  ${explorador("contract", l.contrato)}`);
  console.log(`Deploy tx:              ${explorador("tx", l.transacoes.deploy)}`);
  console.log(`set_root inicial tx:    ${explorador("tx", l.transacoes.setRootInicial)}`);
  console.log(`\nProximo passo: ANCORAR_STELLAR=1 npm run sites   (PowerShell: $env:ANCORAR_STELLAR='1'; npm run sites)`);
}

if (process.env.COFRAO_TESTNET_LOCAL === "0") { console.error("COFRAO_TESTNET_LOCAL=0 esta definido: remova para usar o caminho local."); process.exit(1); }
let local = lerTestnetLocal();
if (local?.transacoes?.setRootInicial) {
  const r = await raizNaStellar(raizInicial, { contrato: local.contrato });
  console.log(`Ja configurado (${ARQ_LOCAL}); nada foi criado. Raiz inicial conhecida pelo contrato: ${r.ok ? r.conhecida : "rpc indisponivel"}`);
  resumo(local);
  process.exit(0);
}

// 1. chave (reaproveita se uma execucao anterior parou no meio)
let kp;
if (existsSync(ARQ_ADMIN)) { kp = chaveLocal(); console.log(`1. chave local reaproveitada: ${kp.publicKey()}`); }
else { kp = Keypair.random(); gravarChaveLocal(kp); console.log(`1. chave gerada e gravada em .dados/testnet-admin.json (segredo nao e impresso): ${kp.publicKey()}`); }

// 2. friendbot
const srv = new rpc.Server(RPC);
const existe = async () => { try { await srv.getAccount(kp.publicKey()); return true; } catch { return false; } };
if (!(await existe())) {
  const r = await fetch(`https://friendbot.stellar.org/?addr=${kp.publicKey()}`);
  if (!r.ok && !(await existe())) { console.error(`friendbot falhou (HTTP ${r.status}). Tente de novo em instantes.`); process.exit(1); }
  for (let i = 0; i < 20 && !(await existe()); i++) await new Promise((ok) => setTimeout(ok, 1000));
}
console.log("2. conta financiada pelo friendbot (testnet)");

// 3. instancia nova do contrato a partir do wasm ja instalado
local = lerTestnetLocal() ?? { rede: "testnet", aviso: "TESTNET apenas. So dados publicos aqui.", conta: kp.publicKey(), rpc: RPC, verifier: DEPLOY.contratos.verifier, wasmHash: DEPLOY.wasm.accessList, transacoes: {} };
if (!local.contrato) {
  const d = await enviarOperacao(Operation.createCustomContract({
    address: new Address(kp.publicKey()),
    wasmHash: Buffer.from(DEPLOY.wasm.accessList, "hex"),
    salt: Buffer.from(bytesAleatorios(32)),
    constructorArgs: [new Address(kp.publicKey()).toScVal(), new Address(DEPLOY.contratos.verifier).toScVal()],
  }), { kp });
  if (!d.ok) { console.error(`deploy falhou (${d.fase}): ${d.erro}`); process.exit(1); }
  local.contrato = Address.fromScVal(d.retorno).toString();
  local.transacoes.deploy = d.tx;
  local.criadoEm = new Date().toISOString();
  gravarTestnetLocal(local);
}
console.log(`3. contrato access-list proprio: ${local.contrato}`);

// 4. raiz inicial
const a = await ancorarRaizLocal(raizInicial, { contrato: local.contrato });
if (!a.ok) { console.error(`set_root falhou: ${a.erro}`); process.exit(1); }
local.transacoes.setRootInicial = a.tx;
local.raizInicial = hex32(raizInicial);
gravarTestnetLocal(local);
const conf = await raizNaStellar(raizInicial, { contrato: local.contrato });
console.log(`4. set_root da raiz inicial (16 membros de TESTE) enviado; is_known_root = ${conf.conhecida}`);
resumo(local);
