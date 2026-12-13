// Prova ACEITA e prova RECUSADA como transacoes REAIS na Stellar TESTNET (nao e simulacao).
// Chama access() no access-list do Cofrao, que confere raiz + nullifier e delega a prova ao verificador Groth16.
//   1. prova valida                      -> transacao SUCCESS (nullifier fica marcado como usado)
//   2. mesma prova, signal trocado       -> transacao FAILED, erro 5 (InvalidProof)
//   3. prova adulterada (ponto A trocado)-> transacao FAILED, erro 5 (InvalidProof)
//   4. repeticao da transacao 1          -> transacao FAILED, erro 4 (NullifierUsed)
// Quem paga a taxa: uma conta DESCARTAVEL criada agora e abastecida pelo friendbot (so em memoria; nada e gravado).
// access() nao pede assinatura do membro: a prova e a autorizacao. Nenhuma chave do projeto e usada.
// Uso: npm run prova:onchain            (opcional: COFRAO_ACCESS_LIST=C... para outro contrato)
// Sai com codigo 0 somente se os quatro resultados forem os esperados.
import * as sdk from "@stellar/stellar-sdk";
import DEPLOY from "../deploy/testnet.json" with { type: "json" };
import { TEST_MEMBERS, commitment, buildTree } from "../lib/tree.mjs";
import { poseidon } from "../lib/poseidon.mjs";
import { escopoDoSite, signalDoDesafio, hexAleatorio } from "../lib/campo.mjs";
import { provar, VK, encerrar } from "../lib/zk.mjs";
import { argsDoVerificador, raizNaStellar } from "../lib/stellar.mjs";
import { enviarOperacao, bytes32, explorador, RPC } from "../lib/testnet-local.mjs";

const { Keypair, TransactionBuilder, Contract, Networks, xdr, rpc } = sdk;
const CONTRATO = process.env.COFRAO_ACCESS_LIST || DEPLOY.contratos.accessList;
const INDICE = 2; // membro de TESTE numero 3 (segredo publico, so para demonstracao)
const srv = new rpc.Server(RPC);

const m = TEST_MEMBERS[INDICE];
const identidade = { ...m, nullifierPara: (e) => poseidon([m.secret, e]) };
const arvore = buildTree(TEST_MEMBERS.map(commitment));

async function novaProva(rotulo) {
  // escopo novo a cada execucao: o nullifier nunca foi usado antes
  const origem = `https://prova-onchain-${rotulo}-${hexAleatorio(6)}.cofrao.example`;
  const r = await provar({ identidade, arvore, indice: INDICE, eventId: escopoDoSite(origem), signal: signalDoDesafio({ origem, id: rotulo, nonce: hexAleatorio(8) }) });
  return { origem, ...r };
}
const chamada = (proof, sinais) => new Contract(CONTRATO).call("access", argsDoVerificador(proof, sinais, VK)[0], ...sinais.map(bytes32));

/** Recursos (footprint) de uma chamada VALIDA equivalente, com folga: permite enviar a que deve falhar sem passar pela simulacao. */
async function recursosDe(kp, operacao) {
  const conta = await srv.getAccount(kp.publicKey());
  const tx = new TransactionBuilder(conta, { fee: "100", networkPassphrase: Networks.TESTNET }).addOperation(operacao).setTimeout(120).build();
  const pronta = await srv.prepareTransaction(tx);
  return comFolga(pronta.toEnvelope().v1().tx().ext().sorobanData());
}
function comFolga(dados) {
  const d = xdr.SorobanTransactionData.fromXDR(dados.toXDR());
  d.resources().instructions(Math.min(Math.ceil(d.resources().instructions() * 1.25), 400_000_000));
  d.resourceFee(xdr.Int64.fromString((BigInt(d.resourceFee().toString()) * 13n / 10n + 100000n).toString()));
  return d;
}
const taxaDe = (d) => (BigInt(d.resourceFee().toString()) + 100000n).toString();

/** Codigo do enum Error do contrato, lido dos eventos de diagnostico da transacao ja fechada na rede. */
async function codigoNaRede(hash) {
  try {
    const t = await srv.getTransaction(hash);
    let codigo = null;
    const olhar = (v) => {
      const tipo = v.switch().name;
      if (tipo === "scvError" && v.error().switch().name === "sceContract") codigo ??= v.error().contractCode();
      else if (tipo === "scvVec") (v.vec() ?? []).forEach(olhar);
    };
    for (const ev of t.diagnosticEventsXdr ?? []) { const b = ev.event().body().v0(); [...b.topics(), b.data()].forEach(olhar); }
    return codigo;
  } catch { return null; }
}
async function enviar(operacao, opts) {
  const r = await enviarOperacao(operacao, opts);
  if (!r.ok && r.tx && r.fase === "execucao" && r.codigoContrato == null) r.codigoContrato = await codigoNaRede(r.tx);
  return r;
}

const linha = (nome, esperado, r) => ({
  caso: nome, esperado, resultado: r.ok ? "SUCCESS" : `FAILED${r.codigoContrato ? ` (contract error #${r.codigoContrato})` : ""}`,
  fase: r.fase ?? "execucao", tx: r.tx, ledger: r.ledger ?? null, link: r.tx ? explorador("tx", r.tx) : null, erro: r.ok ? undefined : r.erro,
});

try {
  const raiz = await raizNaStellar(arvore.root, { contrato: CONTRATO });
  if (!raiz.conhecida) throw new Error(`a raiz dos 16 membros de teste nao esta mais no anel do contrato ${CONTRATO} (guarda so as 6 mais recentes)`);

  const kp = Keypair.random();
  const fb = await fetch(`https://friendbot.stellar.org?addr=${kp.publicKey()}`);
  if (!fb.ok) throw new Error(`friendbot recusou (${fb.status})`);
  console.error(`conta descartavel de testnet: ${kp.publicKey()}`);

  const saida = [];
  // 1. valida -> SUCCESS
  const p1 = await novaProva("valida");
  const r1 = await enviar(chamada(p1.proof, p1.publicSignals), { kp });
  saida.push(linha("1 prova valida", "SUCCESS", r1));

  // 2. signal trocado (prova valida para OUTRO desafio) -> InvalidProof
  const p2 = await novaProva("signal");
  const d2 = await recursosDe(kp, chamada(p2.proof, p2.publicSignals));
  const sinais2 = [...p2.publicSignals]; sinais2[3] = signalDoDesafio({ origem: p2.origem, id: "outro-desafio", nonce: "x" }).toString();
  const r2 = await enviar(chamada(p2.proof, sinais2), { kp, dadosSoroban: d2, taxa: taxaDe(d2) });
  saida.push(linha("2 signal trocado", "FAILED #5 InvalidProof", r2));

  // 3. prova adulterada: ponto A substituido pelo ponto C -> InvalidProof
  const p3 = await novaProva("adulterada");
  const d3 = await recursosDe(kp, chamada(p3.proof, p3.publicSignals));
  const r3 = await enviar(chamada({ ...p3.proof, pi_a: p3.proof.pi_c }, p3.publicSignals), { kp, dadosSoroban: d3, taxa: taxaDe(d3) });
  saida.push(linha("3 prova adulterada", "FAILED #5 InvalidProof", r3));

  // 4. repetir a transacao aceita -> NullifierUsed
  let r4 = { ok: false, tx: null, fase: "nao enviada", erro: "a transacao 1 nao foi aceita" };
  if (r1.ok) { const d4 = comFolga(r1.dadosSoroban.dados); r4 = await enviar(chamada(p1.proof, p1.publicSignals), { kp, dadosSoroban: d4, taxa: taxaDe(d4) }); }
  saida.push(linha("4 repeticao (replay)", "FAILED #4 NullifierUsed", r4));

  const certo = r1.ok && [r2, r3].every((r) => !r.ok && r.fase === "execucao" && r.codigoContrato === 5) && !r4.ok && r4.fase === "execucao" && r4.codigoContrato === 4;
  console.log(JSON.stringify({ rede: "testnet", accessList: CONTRATO, verificador: DEPLOY.contratos.verifier, pagador: kp.publicKey(), comoEsperado: certo, transacoes: saida }, null, 2));
  process.exitCode = certo ? 0 : 1;
} catch (e) {
  console.error(`falhou: ${String(e?.message ?? e)}`);
  process.exitCode = 1;
} finally { await encerrar(); }
