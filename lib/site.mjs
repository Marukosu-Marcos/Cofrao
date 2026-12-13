// Logica de um site parceiro (sem HTTP, para testar direto). O site nunca recebe senha nem identidade:
// recebe uma prova de que "alguem da lista" respondeu a ESTE desafio DESTE site.
// Conta no site = nullifier = Poseidon(secret, escopo do site): pseudonimo estavel aqui, diferente em outro site.
import { escopoDoSite, signalDoDesafio, canonico, hexAleatorio } from "./campo.mjs";
import { verificarLocal, VK } from "./zk.mjs";
import { verificarNaStellar, raizNaStellar } from "./stellar.mjs";

export const TTL_MS = 120_000;
export const MAX_DESAFIOS = 5_000; // teto de desafios pendentes (memoria limitada mesmo sob abuso)
export const MAX_EVENTOS = 500;    // teto do log de tentativas (a tela mostra so as ultimas)

/**
 * @param {object} o
 * @param {string} o.nome
 * @param {string} o.origem              ex.: http://127.0.0.1:4101
 * @param {"stellar"|"registro"} o.politicaRaiz  de onde vem a lista de raizes aceitas
 * @param {(raiz:bigint)=>boolean} [o.registroConhece]  usado na politica "registro"
 * @param {boolean} [o.verificarStellar]  roda tambem o verificador on-chain (simulacao)
 * @param {object} [o.stellar]  injetavel nos testes: { verificarNaStellar, raizNaStellar }
 */
export function criarSite({ nome, origem, politicaRaiz, registroConhece, verificarStellar = false, stellar = { verificarNaStellar, raizNaStellar }, agora = () => Date.now(), ttlMs = TTL_MS, maxDesafios = MAX_DESAFIOS, stellarOpts }) {
  origem = new URL(origem).origin;
  const escopo = escopoDoSite(origem);
  const desafios = new Map(); // id -> { nonce, expiraEm }
  const contas = new Map();   // nullifier -> { criadaEm, entradas }
  const eventos = [];         // log sem dado pessoal: so o inicio do pseudonimo

  function novoDesafio() {
    for (const [id, d] of desafios) if (d.expiraEm < agora()) desafios.delete(id);
    if (desafios.size >= maxDesafios) throw Object.assign(new Error("muitos desafios pendentes; tente de novo em instantes"), { status: 503 });
    const id = hexAleatorio(12), nonce = hexAleatorio(16);
    const expiraEm = agora() + ttlMs;
    desafios.set(id, { nonce, expiraEm });
    // contratoRaiz: qual access-list este site consulta (o cofre le o mesmo contrato para escolher a raiz)
    return { id, nonce, origem, escopo: escopo.toString(), politicaRaiz, expiraEm, ...(politicaRaiz === "stellar" && stellarOpts?.contrato ? { contratoRaiz: stellarOpts.contrato } : {}) };
  }

  const anotar = (e) => { eventos.push(e); if (eventos.length > MAX_EVENTOS) eventos.splice(0, eventos.length - MAX_EVENTOS); };
  const recusa = (motivo, detalhe) => { anotar({ em: agora(), ok: false, motivo }); return { ok: false, motivo, detalhe }; };

  async function entrar({ desafioId, proof, publicSignals }) {
    const d = desafios.get(desafioId);
    if (!d) return recusa("desafio", "desafio desconhecido ou ja usado (replay)");
    desafios.delete(desafioId); // uso unico: qualquer tentativa consome o desafio
    if (d.expiraEm < agora()) return recusa("expirado", "desafio expirado");
    if (!Array.isArray(publicSignals) || publicSignals.length !== 4 || !publicSignals.every(canonico)) return recusa("formato", "sinais publicos invalidos");
    const [root, nullifier, eventId, signal] = publicSignals.map(BigInt);
    if (eventId !== escopo) return recusa("escopo", "prova feita para outro site");
    if (signal !== signalDoDesafio({ origem, id: desafioId, nonce: d.nonce })) return recusa("signal", "prova nao responde a este desafio");

    // Primeiro a conta local (snarkjs, sem rede): uma prova invalida nao chega a gerar chamada a Stellar.
    const v = { raiz: null, provaLocal: await verificarLocal(proof, publicSignals), provaStellar: null };
    if (!v.provaLocal) return recusa("prova", "prova invalida (snarkjs)");
    if (politicaRaiz === "stellar") {
      const r = await stellar.raizNaStellar(root, stellarOpts);
      v.raiz = { fonte: "stellar:is_known_root", conhecida: r.conhecida, ledger: r.ledger };
      if (!r.ok) return recusa("stellar_indisponivel", r.erro);
      if (!r.conhecida) return recusa("raiz", "raiz nao ancorada na Stellar (falta set_root no access-list)");
    } else {
      v.raiz = { fonte: "registro", conhecida: !!registroConhece?.(root) };
      if (!v.raiz.conhecida) return recusa("raiz", "raiz desconhecida pelo registro");
    }
    if (verificarStellar) {
      const s = await stellar.verificarNaStellar(proof, publicSignals, VK, stellarOpts);
      v.provaStellar = { aceita: s.aceita, ledger: s.ledger, instrucoes: s.instrucoes, ms: s.ms };
      if (!s.ok) return recusa("stellar_indisponivel", s.erro);
      if (!s.aceita) return recusa("prova", "prova recusada pelo verificador on-chain");
    }

    const chave = nullifier.toString(16).padStart(64, "0");
    const novaConta = !contas.has(chave);
    const conta = contas.get(chave) ?? { criadaEm: agora(), entradas: 0 };
    conta.entradas++;
    contas.set(chave, conta);
    anotar({ em: agora(), ok: true, conta: chave.slice(0, 8), novaConta });
    return { ok: true, conta: chave, novaConta, entradas: conta.entradas, verificacoes: v };
  }

  return { nome, origem, escopo, politicaRaiz, novoDesafio, entrar, contas, eventos };
}
