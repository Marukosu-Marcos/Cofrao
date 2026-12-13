// Transporte de rede do cofre: qual `fetch` usar nas chamadas PUBLICAS (leituras do RPC da Stellar testnet).
//
//   criarTransporte("direto") -> fetch normal do navegador/Node (o servidor ve o seu IP).
//   criarTransporte("nym")    -> mixFetch do SDK publico da Nym (@nymproject/mix-fetch), so no navegador.
//   criarTransporte("veu")    -> Véu (SDK fechado, FORA deste repositorio). Carregado so se o desenvolvedor
//                                instalou localmente (npm link, ou alias do Vite via VEU_CORE_DIR).
//
// Honestidade: a saida do mixnet nao alcanca 127.0.0.1, entao os sites locais da demo (4100-4102) sempre usam
// o fetch direto. O transporte privado so faz sentido para servidores publicos (ex.: soroban-testnet.stellar.org).
//
// Retorno: { modo, nome, fetch(url, init), verificarPrivacidade?() -> { protegido, ipDireto?, ipTransporte?, ms } }

export const MODOS = ["direto", "nym", "veu"];
export const ERRO_VEU_AUSENTE = "Véu SDK not installed (closed-source). Use 'nym' (public Nym SDK) or 'direto'.";

const ECO_IP = "https://api.ipify.org?format=json"; // servico publico de eco de IP (so usado no teste de privacidade)

/** Converte Headers/array em objeto simples (o worker da Nym nao clona instancias de Headers). */
function cabecalhosSimples(h) {
  if (!h) return undefined;
  if (typeof Headers !== "undefined" && h instanceof Headers) return Object.fromEntries(h.entries());
  if (Array.isArray(h)) return Object.fromEntries(h);
  return { ...h };
}

/** Compara o IP visto pelo eco direto e pelo transporte. Mede, nao presume. */
async function compararIp(fetchTransporte) {
  const ipDe = async (f) => (await (await f(ECO_IP)).json()).ip;
  const ipDireto = await ipDe((u) => globalThis.fetch(u));
  const t0 = performance.now();
  const ipTransporte = await ipDe(fetchTransporte);
  return { protegido: !!ipTransporte && ipTransporte !== ipDireto, ipDireto, ipTransporte, ms: Math.round(performance.now() - t0) };
}

function direto() {
  return { modo: "direto", nome: "Direct fetch", fetch: (url, init) => globalThis.fetch(url, init) };
}

// O SDK so deixa abrir um tunel por pagina: guarda a conexao para poder sair e voltar para a Nym.
let tunelNym = null;

// 60 s: menor que a validade do desafio do site (120 s)
async function nym({ timeoutMs = 60_000 } = {}) {
  if (typeof window === "undefined") throw new Error("Nym mixFetch runs only in the browser (it needs window and Web Workers).");
  const { createMixFetch } = await import("@nymproject/mix-fetch");
  // SDK 3.x: entrada e saida (IPR) escolhidas pelo SDK; trafego de cobertura fica no padrao.
  // clientId novo por pagina: nao reaproveita a identidade Nym da visita anterior (nem colide com a conexao dela).
  tunelNym ??= createMixFetch({ clientId: `cofrao-${crypto.randomUUID()}` });
  let mixFetch;
  try { mixFetch = await tunelNym; } catch (e) { tunelNym = null; throw new Error(`Nym mixnet did not connect (${e?.message ?? e}). Reload the page to try again.`); }
  // O abort so rejeita a promessa: um pedido ja enviado pelo tunel termina sozinho. Aqui so ha leituras.
  const fetchNym = (url, init = {}) => mixFetch(String(url), { ...init, headers: cabecalhosSimples(init.headers), signal: init.signal ?? AbortSignal.timeout(timeoutMs) });
  return { modo: "nym", nome: "Nym mixnet (public SDK)", fetch: fetchNym, verificarPrivacidade: () => compararIp(fetchNym) };
}

async function veu({ timeoutMs = 60_000 } = {}) {
  let core;
  try {
    core = await import("@veu/core");
  } catch {
    throw new Error(ERRO_VEU_AUSENTE);
  }
  if (!core || core.ausente || typeof core.createVeuFetch !== "function") throw new Error(ERRO_VEU_AUSENTE);
  // retries: 0 -> nunca reenviar sozinho uma chamada (um POST repetido poderia ter efeito duas vezes)
  const fetchVeu = core.createVeuFetch({ mode: "private", retries: 0, timeoutMs });
  if (typeof core.connect === "function") await core.connect({});
  return {
    modo: "veu",
    nome: "Véu (closed-source SDK, installed locally)",
    fetch: fetchVeu,
    verificarPrivacidade: async () => {
      const p = await core.checkPrivacy(fetchVeu);
      return { protegido: !!p.protected, ms: p.viaVeuMs };
    },
    aoMudarStatus: typeof core.onStatus === "function" ? (cb) => core.onStatus(cb) : undefined,
  };
}

export async function criarTransporte(modo = "direto", opcoes = {}) {
  if (modo === "direto") return direto();
  if (modo === "nym") return nym(opcoes);
  if (modo === "veu") return veu(opcoes);
  throw new Error(`unknown transport '${modo}' (use ${MODOS.join(", ")})`);
}

/** Os sites da demo rodam em 127.0.0.1: nenhuma saida de mixnet chega neles. */
export const ehLocal = (url) => ["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname);
