// Demonstracao sem instalar nada: o registro e os dois sites de teste rodam DENTRO da pagina do cofre.
// As chamadas do cofre para 127.0.0.1:4100, 4101 e 4102 sao respondidas aqui, com a mesma logica de
// sites/server.mjs (lib/registro.mjs e lib/site.mjs). Nenhum servidor nosso recebe nada.
// O que continua real: as leituras na testnet da Stellar (raiz ancorada e verificador on-chain da Loja Caju).
// O que e simulado: a rede entre o cofre e os sites. Sem ancoragem: raiz nova fica so local, como em `npm run sites`.
// A lista e as contas ficam guardadas no navegador do visitante (so dados publicos: compromissos e pseudonimos),
// para que recarregar a pagina nao apague a conta de teste. Dados ficticios, so testnet, nenhuma chave.
import { Registro } from "./registro.mjs";
import { criarSite } from "./site.mjs";
import { TESTNET } from "./stellar.mjs";
import { TEST_MEMBERS, commitment } from "./tree.mjs";
import DEPLOY from "../deploy/testnet.json" with { type: "json" };

export const ORIGENS = { registro: "http://127.0.0.1:4100", caju: "http://127.0.0.1:4101", mandacaru: "http://127.0.0.1:4102" };
export const CONVITES = ["CONVITE-DEMO-1", "CONVITE-DEMO-2", "CONVITE-DEMO-3"];
export const CHAVE_ESTADO = "cofrao/demo-sites";
const LIMITE_CORPO = 64 * 1024;
const MAX_CONTAS = 64; // por site; a lista tem no maximo 32 membros

function lerEstado(armazenamento) {
  try {
    const e = JSON.parse(armazenamento?.getItem(CHAVE_ESTADO) ?? "null");
    if (!e || typeof e !== "object" || Array.isArray(e)) return null;
    return { cadastros: Array.isArray(e.cadastros) ? e.cadastros.slice(0, CONVITES.length) : [], contas: e.contas && typeof e.contas === "object" ? e.contas : {} };
  } catch { return null; }
}

/**
 * @param {object} o
 * @param {{getItem:Function,setItem:Function,removeItem:Function}|null} [o.armazenamento]  ex.: localStorage (null = so memoria)
 * @param {Function} [o.fetchOriginal]  para onde vao as chamadas que nao sao dos tres enderecos simulados
 * @param {object} [o.stellar]          injetavel nos testes (mesmo duble de tests/login.test.mjs)
 * @returns {{ fetch: Function, recomecar: Function, registro: Registro, sites: object }}
 */
export function criarSitesNaPagina({ armazenamento = null, fetchOriginal = (...a) => globalThis.fetch(...a), stellar } = {}) {
  const infoStellar = { rede: "testnet", accessList: TESTNET.accessList, origem: "deploy", admin: TESTNET.fonteSimulacao };
  const registro = new Registro({ convites: CONVITES, folhasIniciais: TEST_MEMBERS.map(commitment) });
  registro.ancoragens.set(registro.raiz().toString(), { ok: true, tx: DEPLOY.transacoes.setRootInicial16MembrosTeste.tx, contrato: TESTNET.accessList });
  const extra = stellar ? { stellar } : {};
  const sites = {
    caju: criarSite({ nome: "Loja Caju", origem: ORIGENS.caju, politicaRaiz: "stellar", verificarStellar: true, stellarOpts: { contrato: TESTNET.accessList }, ...extra }),
    mandacaru: criarSite({ nome: "Clube Mandacaru", origem: ORIGENS.mandacaru, politicaRaiz: "registro", registroConhece: (r) => registro.conhece(r), ...extra }),
  };

  // estado guardado: repete os cadastros (mesma ordem, mesmos indices) e devolve as contas de cada site
  const guardado = lerEstado(armazenamento);
  const cadastros = [];
  for (const c of guardado?.cadastros ?? []) {
    try { registro.cadastrar({ convite: String(c.convite), compromisso: String(c.compromisso) }); cadastros.push({ convite: String(c.convite), compromisso: String(c.compromisso) }); } catch { break; }
  }
  for (const [chave, site] of Object.entries(sites)) {
    const lista = Array.isArray(guardado?.contas?.[chave]) ? guardado.contas[chave].slice(0, MAX_CONTAS) : [];
    for (const item of lista) {
      const [nul, conta] = Array.isArray(item) ? item : [];
      if (typeof nul === "string" && /^[0-9a-f]{64}$/.test(nul) && Number.isSafeInteger(conta?.entradas) && conta.entradas > 0) site.contas.set(nul, { criadaEm: Number(conta.criadaEm) || 0, entradas: conta.entradas });
    }
  }
  const guardar = () => {
    try {
      armazenamento?.setItem(CHAVE_ESTADO, JSON.stringify({ cadastros, contas: Object.fromEntries(Object.entries(sites).map(([k, s]) => [k, [...s.contas].slice(-MAX_CONTAS)])) }));
    } catch { /* navegador sem espaco ou em modo restrito: a demonstracao segue so em memoria */ }
  };

  const responder = (status, corpo) => new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json", "cache-control": "no-store", "x-cofrao-demo": "simulado-na-pagina" } });
  function lerCorpo(init) {
    const s = init?.body == null ? "" : String(init.body);
    if (s.length > LIMITE_CORPO) throw new Error("corpo grande demais");
    return s ? JSON.parse(s) : {};
  }

  async function atenderRegistro(metodo, caminho, init) {
    if (metodo === "GET" && caminho === "/arvore") return responder(200, { ...registro.publico(), stellar: infoStellar });
    if (metodo === "POST" && caminho === "/cadastro") {
      const corpo = lerCorpo(init);
      const r = registro.cadastrar(corpo);
      cadastros.push({ convite: String(corpo.convite), compromisso: String(corpo.compromisso) });
      guardar();
      return responder(200, { indice: r.indice, raiz: r.raiz.toString(), ancoragem: { ok: false, nota: "ancoragem desligada (ANCORAR_STELLAR != 1): raiz so local" } });
    }
    return responder(404, { erro: "nao encontrado" });
  }
  async function atenderSite(site, metodo, caminho, init) {
    if (metodo === "POST" && caminho === "/desafio") return responder(200, site.novoDesafio());
    if (metodo === "POST" && caminho === "/entrar") {
      const r = await site.entrar(lerCorpo(init));
      if (r.ok) guardar();
      return responder(r.ok ? 200 : 401, r);
    }
    if (metodo === "GET" && caminho === "/estado") return responder(200, { nome: site.nome, contas: site.contas.size, eventos: site.eventos.slice(-20) });
    return responder(404, { erro: "nao encontrado" });
  }

  async function fetchSimulado(entrada, init) {
    const ehPedido = typeof Request !== "undefined" && entrada instanceof Request;
    let url;
    try { url = new URL(ehPedido ? entrada.url : String(entrada)); } catch { return fetchOriginal(entrada, init); }
    const alvo = Object.entries(ORIGENS).find(([, origem]) => origem === url.origin)?.[0];
    if (!alvo) return fetchOriginal(entrada, init);
    const metodo = String(init?.method ?? (ehPedido ? entrada.method : "GET")).toUpperCase();
    try {
      return alvo === "registro" ? await atenderRegistro(metodo, url.pathname, init) : await atenderSite(sites[alvo], metodo, url.pathname, init);
    } catch (e) { return responder(e.status || 400, { erro: String(e.message).slice(0, 120) }); }
  }

  /** Apaga a lista e as contas da demonstracao (o cofre do visitante nao e tocado). Vale depois de recarregar. */
  const recomecar = () => { try { armazenamento?.removeItem(CHAVE_ESTADO); } catch { /* nada a apagar */ } };

  return { fetch: fetchSimulado, recomecar, registro, sites };
}
