// Lado do cofre no login: busca o desafio, confere a origem, prova e envia. ISOMORFICO.
// Escopo e signal sao calculados AQUI a partir da URL que o cofre abriu, nunca do que o site diz.
import { buildTree } from "./tree.mjs";
import { escopoDoSite, signalDoDesafio } from "./campo.mjs";
import { provar } from "./zk.mjs";
import { raizNaStellar } from "./stellar.mjs";

const json = async (r) => { const t = await r.text(); try { return JSON.parse(t); } catch { throw new Error(`resposta nao-JSON (${r.status})`); } };

/**
 * Escolhe a arvore (prefixo das folhas) cuja raiz o site aceita.
 * fetchStellar: transporte da leitura is_known_root (ex.: fetch da Nym). stellar: duble nos testes.
 */
export async function escolherArvore({ registro, compromisso, politicaRaiz, stellar = { raizNaStellar }, fetchStellar, contrato }) {
  // contrato: access-list que o SITE diz consultar (desafio.contratoRaiz); sem ele vale o padrao de deploy/testnet.json
  const optsStellar = { ...(fetchStellar ? { fetchImpl: fetchStellar } : {}), ...(typeof contrato === "string" && /^C[A-Z2-7]{55}$/.test(contrato) ? { contrato } : {}) };
  const folhas = registro.folhas.map(BigInt);
  const indice = folhas.findIndex((f) => f === BigInt(compromisso));
  if (indice < 0) throw new Error("esta identidade nao esta na lista (faca o cadastro)");
  const candidatos = [...registro.historico].reverse().filter((h) => h.n > indice);
  for (const h of candidatos) {
    const arvore = buildTree(folhas.slice(0, h.n));
    if (arvore.root.toString() !== h.raiz) throw new Error("registro inconsistente: raiz nao bate com as folhas");
    if (politicaRaiz !== "stellar") return { arvore, indice, raizStellar: null };
    const r = await stellar.raizNaStellar(arvore.root, Object.keys(optsStellar).length ? optsStellar : undefined);
    if (r.conhecida) return { arvore, indice, raizStellar: r };
  }
  throw new Error("nenhuma raiz com esta identidade esta ancorada na Stellar");
}

export async function prepararLogin({ cofre, desafio, origemAberta, registro, stellar, fetchStellar, aoPassar = () => {} }) {
  const origem = new URL(origemAberta).origin;
  if (desafio.origem !== origem) throw new Error(`desafio diz ser de ${desafio.origem}, mas o cofre abriu ${origem}: recusado (possivel phishing)`);
  aoPassar("origem"); // avisos para a tela mostrar cada etapa quando ela termina de verdade
  const eventId = escopoDoSite(origem);
  const signal = signalDoDesafio({ origem, id: desafio.id, nonce: desafio.nonce });
  const { arvore, indice } = await escolherArvore({ registro, compromisso: cofre.compromisso, politicaRaiz: desafio.politicaRaiz, stellar, fetchStellar, contrato: desafio.contratoRaiz });
  aoPassar("raiz");
  const t0 = performance.now();
  const { proof, publicSignals } = await provar({ identidade: cofre.identidade, arvore, indice, eventId, signal });
  return { desafioId: desafio.id, proof, publicSignals, msProva: Math.round(performance.now() - t0) };
}

/**
 * Login completo por HTTP.
 * fetchImpl: transporte para registro e site. fetchStellar: transporte para a leitura publica da Stellar.
 */
export async function entrarNoSite({ cofre, urlSite, urlRegistro, fetchImpl = globalThis.fetch, fetchStellar }) {
  const registro = await json(await fetchImpl(new URL("/arvore", urlRegistro)));
  const desafio = await json(await fetchImpl(new URL("/desafio", urlSite), { method: "POST" }));
  if (desafio.erro) throw new Error(desafio.erro);
  const corpo = await prepararLogin({ cofre, desafio, origemAberta: urlSite, registro, fetchStellar });
  const res = await json(await fetchImpl(new URL("/entrar", urlSite), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corpo) }));
  return { ...res, msProva: corpo.msProva };
}

export async function cadastrar({ cofre, urlRegistro, convite, fetchImpl = globalThis.fetch }) {
  const r = await fetchImpl(new URL("/cadastro", urlRegistro), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ convite, compromisso: cofre.compromisso.toString() }) });
  const res = await json(r);
  if (!r.ok) throw new Error(res.erro || "cadastro recusado");
  await cofre.registrarCadastro({ registro: new URL(urlRegistro).origin, indice: res.indice, em: new Date().toISOString() });
  return res;
}
