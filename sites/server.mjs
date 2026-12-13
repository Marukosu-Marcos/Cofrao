// Sobe, so em 127.0.0.1: o registro (4100) e os dois sites de teste (4101 e 4102).
//  - Loja Caju (4101): raiz aceita = a que esta no access-list da Stellar testnet; prova verificada tambem no verificador on-chain (simulacao).
//  - Clube Mandacaru (4102): raiz aceita = a do registro; prova verificada so localmente (snarkjs). Sem blockchain.
// Dados ficticios: o registro comeca com os 16 membros de TESTE do nosso projeto anterior (segredos publicos, so para teste).
// Seguranca basica: limite por IP em /desafio, /entrar, /cadastro; corpo ate 64 KB; teto de desafios pendentes.
// ANCORAR_STELLAR=1: apos cada cadastro/revogacao o registro chama set_root no access-list do Cofrao (stellar CLI,
// chave no keystore do CLI). Sem a flag, a raiz nova fica so local e /arvore diz que ela nao esta ancorada.
// Caminho do jurado: se existir .dados/testnet-local.json (npm run setup:testnet), o contrato access-list usado em TUDO
// (is_known_root da Loja Caju, set_root, campo `ancoragem`/`stellar` de /arvore) e o do jurado, e o set_root e assinado em JS.
// REGISTRO_TOKEN_ADMIN (env, opcional): habilita POST /revogar com "authorization: Bearer <token>". Sem ele, /revogar nao existe.
import http from "node:http";
import { timingSafeEqual, createHash } from "node:crypto";
import { Registro } from "../lib/registro.mjs";
import { criarLimitador } from "../lib/limite.mjs";
import { TESTNET } from "../lib/stellar.mjs";
import DEPLOY from "../deploy/testnet.json" with { type: "json" };
import { criarSite } from "../lib/site.mjs";
import { TEST_MEMBERS, commitment } from "../lib/tree.mjs";
import { lerTestnetLocal } from "../lib/testnet-local.mjs";

const HOST = "127.0.0.1";
// pagina do cofre (versao web); outras origens locais via CORS_ORIGENS="http://localhost:5173,..."
const CORS_ORIGENS = new Set(["http://127.0.0.1:4199", "http://localhost:4199", ...(process.env.CORS_ORIGENS || "").split(",").map((x) => x.trim()).filter(Boolean)]);
const LIMITE_POR_MINUTO = Number(process.env.LIMITE_POR_MINUTO) || 120; // /desafio e /entrar, por IP
const LIMITE_CADASTRO_POR_MINUTO = Number(process.env.LIMITE_CADASTRO_POR_MINUTO) || 20;

const ipDe = (req) => req.socket.remoteAddress || "?";
// Chave do limite = IP + rota CONHECIDA. Uma URL inventada cai em "outra": um IP nao enche a tabela com 10 mil URLs.
const ROTAS_LIMITADAS = new Set(["/desafio", "/entrar", "/cadastro", "/revogar"]);
export const chaveDoLimite = (ip, url) => ip + "|" + (ROTAS_LIMITADAS.has(url) ? url : "outra");
function limitar(limitador, req, res) {
  if (limitador.permitir(chaveDoLimite(ipDe(req), req.url))) return false;
  responder(res, 429, { erro: "muitas requisicoes; tente de novo em 1 minuto" }, req);
  return true;
}

function responder(res, status, corpo, req) {
  const h = { "content-type": typeof corpo === "string" ? "text/html; charset=utf-8" : "application/json", "cache-control": "no-store" };
  const o = req?.headers.origin;
  if (o && CORS_ORIGENS.has(o)) Object.assign(h, { "access-control-allow-origin": o, "access-control-allow-headers": "content-type, authorization", "access-control-allow-methods": "GET,POST" });
  res.writeHead(status, h);
  res.end(typeof corpo === "string" ? corpo : JSON.stringify(corpo));
}

async function lerJson(req, limite = 64 * 1024) {
  let s = "";
  for await (const c of req) { s += c; if (s.length > limite) throw new Error("corpo grande demais"); }
  return s ? JSON.parse(s) : {};
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

const MOTIVOS = { desafio: "desafio desconhecido ou já usado", expirado: "desafio vencido", formato: "formato inválido", escopo: "prova feita para outro site", signal: "a prova não responde a este desafio", raiz: "raiz da lista não aceita", prova: "prova inválida", stellar_indisponivel: "testnet da Stellar indisponível" };

function paginaDoSite(site) {
  const linhas = site.eventos.slice(-12).reverse().map((e) =>
    `<tr><td>${new Date(e.em).toLocaleTimeString("pt-BR")}</td><td class="${e.ok ? "ok" : "nao"}">${e.ok ? "entrou" : "recusado"}</td><td>${e.ok ? `<code>${esc(e.conta)}…</code>${e.novaConta ? " (conta nova)" : ""}` : esc(MOTIVOS[e.motivo] ?? e.motivo)}</td></tr>`).join("");
  const politica = site.politicaRaiz === "stellar" ? "lista ancorada na testnet da Stellar + verificador da rede (simulação)" : "lista do registro local, prova verificada no servidor (sem blockchain)";
  return `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(site.nome)} (site de teste)</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:720px;margin:0 auto;padding:0 1.25rem 3rem;color:#202724;background:#f6f5f1}h1{margin:.75rem 0 .25rem;font-size:2rem;line-height:1.15}h2{font-size:1.125rem;margin:2rem 0 .5rem}.tag{display:inline-block;margin-top:2rem;background:#202724;color:#fff;padding:.25rem .625rem;border-radius:6px;font-size:.875rem;font-weight:600}dl{margin:1.25rem 0 0;display:grid;gap:.625rem}dt{color:#55605b;font-size:.875rem}dd{margin:0;overflow-wrap:anywhere}table{width:100%;border-collapse:collapse;font-size:.9375rem}td,th{border-bottom:1px solid #dfddd4;padding:.5rem .5rem .5rem 0;text-align:left;vertical-align:top}th{color:#55605b}.ok,.nao{font-weight:600;white-space:nowrap}.ok{color:#0f6b50}.nao{color:#a8201a}code{font-family:ui-monospace,Consolas,monospace;font-size:.9375em;overflow-wrap:anywhere}.fim{color:#55605b;font-size:.875rem;margin-top:2rem}</style>
<span class="tag">SITE DE TESTE · dados fictícios</span><h1>${esc(site.nome)}</h1>
<p>Entre sem senha: o cofre prova que você está na lista, sem dizer quem você é.</p>
<dl><div><dt>Origem</dt><dd><code>${esc(site.origem)}</code></dd></div><div><dt>Regra</dt><dd>${politica}</dd></div><div><dt>Contas (pseudônimos)</dt><dd>${site.contas.size}</dd></div></dl>
<h2>Últimas tentativas</h2><table><tr><th>Hora</th><th>Resultado</th><th>Conta ou motivo</th></tr>${linhas || "<tr><td colspan=3>Nenhuma ainda. Entre pelo cofre e recarregue esta página.</td></tr>"}</table>
<p class="fim">Para entrar pelo terminal: <code>node cofre/cli.mjs entrar ${esc(site.origem)}</code></p></html>`;
}

function servirSite(site, porta) {
  const limitador = criarLimitador({ max: LIMITE_POR_MINUTO });
  return http.createServer(async (req, res) => {
    try {
      if (req.method === "POST" && limitar(limitador, req, res)) return;
      if (req.method === "OPTIONS") return responder(res, 204, "", req);
      if (req.method === "GET" && req.url === "/") return responder(res, 200, paginaDoSite(site), req);
      if (req.method === "POST" && req.url === "/desafio") return responder(res, 200, site.novoDesafio(), req);
      if (req.method === "POST" && req.url === "/entrar") {
        const r = await site.entrar(await lerJson(req));
        return responder(res, r.ok ? 200 : 401, r, req);
      }
      if (req.method === "GET" && req.url === "/estado") return responder(res, 200, { nome: site.nome, contas: site.contas.size, eventos: site.eventos.slice(-20) }, req);
      responder(res, 404, { erro: "nao encontrado" }, req);
    } catch (e) { responder(res, e.status || 400, { erro: String(e.message).slice(0, 120) }, req); }
  }).listen(porta, HOST);
}

const hashTok = (t) => createHash("sha256").update(String(t)).digest();
function adminAutorizado(req, tokenAdmin) {
  if (!tokenAdmin) return false;
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || "");
  return !!m && timingSafeEqual(hashTok(m[1]), hashTok(tokenAdmin));
}

function servirRegistro(registro, porta, { ancorar, tokenAdmin, stellar }) {
  const limitador = criarLimitador({ max: LIMITE_CADASTRO_POR_MINUTO });
  const publicarRaiz = async (raiz) => {
    if (!ancorar) return { ok: false, nota: "ancoragem desligada (ANCORAR_STELLAR != 1): raiz so local" };
    const a = { contrato: stellar.accessList, ...(await ancorar(raiz)) };
    registro.ancoragens.set(raiz.toString(), a);
    return a;
  };
  return http.createServer(async (req, res) => {
    try {
      if (req.method === "OPTIONS") return responder(res, 204, "", req);
      if (req.method === "POST" && limitar(limitador, req, res)) return;
      if (req.method === "GET" && req.url === "/arvore") return responder(res, 200, { ...registro.publico(), stellar }, req);
      if (req.method === "POST" && req.url === "/cadastro") {
        const r = registro.cadastrar(await lerJson(req));
        const ancoragem = await publicarRaiz(r.raiz);
        return responder(res, 200, { indice: r.indice, raiz: r.raiz.toString(), ancoragem }, req);
      }
      if (req.method === "POST" && req.url === "/revogar" && tokenAdmin) {
        if (!adminAutorizado(req, tokenAdmin)) return responder(res, 403, { erro: "nao autorizado" }, req);
        const r = registro.revogar(await lerJson(req));
        const ancoragem = await publicarRaiz(r.raiz);
        return responder(res, 200, { indice: r.indice, raiz: r.raiz.toString(), ancoragem }, req);
      }
      responder(res, 404, { erro: "nao encontrado" }, req);
    } catch (e) { responder(res, 400, { erro: String(e.message).slice(0, 120) }, req); }
  }).listen(porta, HOST);
}

export async function subirTudo({
  portas = [4100, 4101, 4102],
  convites = ["CONVITE-DEMO-1", "CONVITE-DEMO-2", "CONVITE-DEMO-3"],
  ancorarStellar = process.env.ANCORAR_STELLAR === "1",
  tokenAdmin = process.env.REGISTRO_TOKEN_ADMIN || null,
  testnetLocal = lerTestnetLocal(), // { conta, contrato, transacoes } do jurado, ou null (contrato de deploy/testnet.json)
} = {}) {
  const accessList = testnetLocal?.contrato ?? TESTNET.accessList;
  const stellar = { rede: "testnet", accessList, origem: testnetLocal ? "local" : "deploy", admin: testnetLocal?.conta ?? TESTNET.fonteSimulacao };
  const registro = new Registro({ convites, folhasIniciais: TEST_MEMBERS.map(commitment) });
  // a raiz inicial (16 membros de TESTE) foi ancorada no deploy (deploy/testnet.json)
  registro.ancoragens.set(registro.raiz().toString(), { ok: true, tx: testnetLocal?.transacoes?.setRootInicial ?? DEPLOY.transacoes.setRootInicial16MembrosTeste.tx, contrato: accessList });
  const { ancorarRaiz } = ancorarStellar ? await import("../lib/ancora-stellar.mjs") : {};
  const ancorar = ancorarStellar ? (raiz) => ancorarRaiz(raiz, testnetLocal ? {} : undefined) : null;
  const caju = criarSite({ nome: "Loja Caju", origem: `http://${HOST}:${portas[1]}`, politicaRaiz: "stellar", verificarStellar: true, stellarOpts: { contrato: accessList } });
  const mandacaru = criarSite({ nome: "Clube Mandacaru", origem: `http://${HOST}:${portas[2]}`, politicaRaiz: "registro", registroConhece: (r) => registro.conhece(r) });
  const servidores = [servirRegistro(registro, portas[0], { ancorar, tokenAdmin, stellar }), servirSite(caju, portas[1]), servirSite(mandacaru, portas[2])];
  const urls = { registro: `http://${HOST}:${portas[0]}`, caju: caju.origem, mandacaru: mandacaru.origem };
  return { registro, caju, mandacaru, urls, stellar, fechar: () => Promise.all(servidores.map((s) => new Promise((r) => s.close(r)))) };
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("sites/server.mjs")) {
  const { urls, stellar } = await subirTudo();
  console.log(`ancoragem Stellar: ${process.env.ANCORAR_STELLAR === "1" ? "LIGADA (set_root em " + stellar.accessList + (stellar.origem === "local" ? ", conta local de .dados, assinatura em JS" : ", stellar CLI") + ")" : "desligada (raizes novas so locais)"}`);
  console.log(`access-list: ${stellar.accessList} (${stellar.origem === "local" ? ".dados/testnet-local.json" : "deploy/testnet.json"})`);
  console.log(`registro  ${urls.registro}/arvore\nLoja Caju ${urls.caju}  (Stellar)\nMandacaru ${urls.mandacaru}  (registro local)\nCtrl+C para parar.`);
}
