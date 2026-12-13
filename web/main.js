import { navegar, prepararEntrada } from "./telas.js";
// Cofrão web: interface do cofre. A cripto, a identidade, a prova e as leituras da Stellar vem do nucleo (lib/).
// Aqui so ha tela, armazenamento no localStorage e a escolha do transporte de rede.
import { Cofre, armazemLocalStorage } from "../lib/cofre.mjs";
import { testMember } from "../lib/tree.mjs";
import { configurarZk } from "../lib/zk.mjs";
import { prepararLogin } from "../lib/cliente.mjs";
import { raizNaStellar, TESTNET } from "../lib/stellar.mjs";
import { criarTransporte, ehLocal } from "../lib/transporte/index.mjs";

const REGISTRO = "http://127.0.0.1:4100";
const SITES = {
  caju: { nome: "Loja Caju", url: "http://127.0.0.1:4101" },
  mandacaru: { nome: "Clube Mandacaru", url: "http://127.0.0.1:4102" },
};
configurarZk({ wasm: "/zk/main.wasm", zkey: "/zk/circuit_final.zkey" });

const $ = (id) => document.getElementById(id);
const armazem = armazemLocalStorage("cofrao/cofre");
const curto = (x) => { const h = BigInt(x).toString(16).padStart(64, "0"); return `${h.slice(0, 8)}…${h.slice(-6)}`; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const msg = (el, texto, classe = "") => { el.textContent = texto; el.className = "msg " + classe; };

let cofre = null;
let ultimaProva = null; // { site, corpo } para o botao de replay
const nomes = {}; // chave do site -> pseudonimo aceito nesta sessao (para comparar lado a lado)
let naLista = false; // o registro tem este compromisso na lista agora?
/** Nome do transporte na tela (o nucleo usa nomes tecnicos). */
const nomeTela = (n) => ({ "Direct fetch": "conexão direta", "Nym mixnet (public SDK)": "mixnet da Nym (SDK público)" }[n] ?? n);
const icone = (n) => `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;
/** Botao ocupado: trava, mostra o giro e devolve o foco no fim (o navegador tira o foco de botao travado). */
const ocupado = (b, sim) => {
  if (sim) b.dataset.foco = document.activeElement === b ? "1" : "";
  b.disabled = sim; b.setAttribute("aria-busy", sim);
  if (!sim && b.dataset.foco && document.activeElement === document.body) b.focus();
};

// ---------- transporte + registro de chamadas ----------
const direto = await criarTransporte("direto");
let transporte = direto;

function registrar(chamada, nomeTransporte, status, ms) {
  const tr = document.createElement("tr");
  tr.innerHTML = `<td>${new Date().toLocaleTimeString()}</td><td>${esc(chamada)}</td><td class="${nomeTransporte === nomeTela(direto.nome) ? "" : "t-privado"}">${esc(nomeTransporte)}</td><td>${esc(status)}</td><td>${esc(ms)}</td>`;
  $("log").prepend(tr);
  $("conta-log").textContent = $("log").children.length;
}

/** fetch que anota cada chamada: local -> sempre direto; publico -> transporte escolhido. */
function fetchAnotado(rotulo, fixo) { // fixo: transporte preso do comeco ao fim do login
  return async (url, init = {}) => {
    const u = String(url instanceof Request ? url.url : url);
    const t = ehLocal(u) ? direto : (fixo ?? transporte);
    const t0 = performance.now();
    try {
      const r = await t.fetch(url, init);
      registrar(`${init.method || "GET"} ${rotulo || new URL(u).host + new URL(u).pathname}`, nomeTela(t.nome), r.status, Math.round(performance.now() - t0));
      return r;
    } catch (e) {
      registrar(`${init.method || "GET"} ${rotulo || u}`, nomeTela(t.nome), "erro: " + String(e.message).slice(0, 60), Math.round(performance.now() - t0));
      throw e;
    }
  };
}
const json = async (r) => { const t = await r.text(); try { return JSON.parse(t); } catch { throw new Error(`resposta inválida (${r.status})`); } };

let trocaAtual = 0; // so a ultima escolha vale: uma conexao que termina tarde nao troca o transporte
async function trocarTransporte(modo) {
  const st = $("status-transporte");
  const vez = ++trocaAtual;
  transporte = direto;
  msg(st, modo === "direto" ? "" : "Conectando… (pode levar 30 s ou mais). Até aparecer Ativo, as chamadas vão direto.", "aviso-txt");
  try {
    const t0 = performance.now();
    const novo = await criarTransporte(modo);
    if (vez !== trocaAtual) return;
    transporte = novo;
    msg(st, `Ativo: ${nomeTela(transporte.nome)}${modo === "direto" ? " (os servidores veem o seu IP)" : ` · pronto em ${tempo(performance.now() - t0)} · privacidade ainda não medida`}`, modo === "direto" ? "" : "ok");
  } catch (e) {
    if (vez !== trocaAtual) return;
    $("transporte").value = "direto";
    msg(st, `${String(e.message).slice(0, 200)} → voltando para Direto (o RPC da Stellar vê o seu IP).`, "erro");
  }
}
$("transporte").onchange = (e) => trocarTransporte(e.target.value);

$("testar-transporte").onclick = async () => {
  const st = $("status-transporte");
  try {
    const r = await fetchAnotado("Stellar RPC getLatestLedger")(TESTNET.rpc, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getLatestLedger" }),
    });
    const j = await json(r);
    msg(st, `Último bloco da testnet da Stellar: ${j.result?.sequence ?? "?"} (via ${nomeTela(transporte.nome)})`, "ok");
  } catch (e) { msg(st, `O teste do RPC da Stellar falhou via ${nomeTela(transporte.nome)}: ${e.message}`, "erro"); }
};

$("testar-privacidade").onclick = async () => {
  const st = $("status-transporte");
  if (!transporte.verificarPrivacidade) return msg(st, "Direto: sem privacidade, os servidores veem o seu IP.", "aviso-txt");
  msg(st, "Medindo: comparando o IP visto direto e pelo caminho escolhido…", "aviso-txt");
  try {
    const p = await transporte.verificarPrivacidade();
    msg(st, p.protegido ? `Medido: o servidor de teste viu um IP diferente via ${nomeTela(transporte.nome)} (${p.ms} ms).` : `Medido: NÃO protegido, mesmo IP do caminho direto.`, p.protegido ? "ok" : "erro");
  } catch (e) { msg(st, `O teste de privacidade falhou: ${e.message}`, "erro"); }
};
$("limpar-log").onclick = () => { $("log").innerHTML = ""; $("conta-log").textContent = "0"; };

// ---------- criar / desbloquear ----------
function telaCadeado() {
  const existe = armazem.existe();
  $("tela-cadeado").hidden = false;
  $("tela-cofre").hidden = $("trancar").hidden = true;
  $("titulo-cadeado").textContent = existe ? "Abra o seu cofre" : "Crie o seu cofre";
  $("botao-cadeado").textContent = existe ? "Abrir" : "Criar cofre";
  $("linha-confirma").hidden = $("linha-identidade").hidden = $("dica-senha").hidden = existe;
  $("apagar").hidden = !existe;
  $("senha").autocomplete = existe ? "current-password" : "new-password";
  $("senha").value = $("senha2").value = "";
  mostrarSenha(false);
  prepararEntrada(existe);
}

function mostrarSenha(sim) { $("ver-senha").checked = sim; $("senha").type = $("senha2").type = sim ? "text" : "password"; }
$("ver-senha").onchange = (e) => mostrarSenha(e.target.checked);

// Erros do formulario em portugues no lugar do balao do navegador (que sai no idioma do navegador).
// So o balao e cancelado: required e minlength continuam valendo.
const erroDoCampo = (el) => (el.validity.valueMissing ? (el.id === "senha2" ? "Confirme a senha mestra." : "Digite a senha mestra.") : el.validity.tooShort ? "Use pelo menos 12 caracteres." : "Confira este campo.");
$("form-cadeado").addEventListener("invalid", (e) => {
  e.preventDefault();
  e.target.setAttribute("aria-invalid", "true");
  const primeiro = $("form-cadeado").querySelector("input:invalid");
  if (e.target !== primeiro) return;
  msg($("msg-cadeado"), erroDoCampo(primeiro), "erro");
  primeiro.focus();
}, true);
$("form-cadeado").addEventListener("input", (e) => {
  if (!e.target.hasAttribute("aria-invalid")) return;
  e.target.removeAttribute("aria-invalid");
  msg($("msg-cadeado"), "");
});

$("form-cadeado").onsubmit = async (e) => {
  e.preventDefault();
  const m = $("msg-cadeado"), senha = $("senha").value;
  ocupado($("botao-cadeado"), true);
  try {
    if (armazem.existe()) {
      msg(m, "Gerando a chave (scrypt)…", "aviso-txt");
      cofre = await Cofre.abrir(armazem, senha);
    } else {
      if (senha.length < 12) throw new Error("A senha mestra precisa ter 12 caracteres ou mais.");
      if (!$("senha2").value) throw new Error("Confirme a senha mestra.");
      if (senha !== $("senha2").value) throw new Error("As senhas não são iguais.");
      const teste = document.querySelector("input[name=ident]:checked").value === "teste";
      const identidade = teste ? (({ secret, trapdoor }) => ({ secret: String(secret), trapdoor: String(trapdoor) }))(testMember(3)) : undefined;
      msg(m, "Gerando a chave (scrypt) e criando a identidade…", "aviso-txt");
      cofre = await Cofre.criar(armazem, senha, { identidade });
      if (teste) { cofre.dados.teste = true; await cofre.salvar(); }
    }
    msg(m, "");
    telaCofre();
    $("titulo-cofre").focus();
  } catch (err) {
    msg(m, traduzir(err.message), "erro");
  } finally {
    $("senha").value = $("senha2").value = "";
    ocupado($("botao-cadeado"), false);
    if ($("tela-cofre").hidden) $("senha").focus();
  }
};

$("apagar").onclick = () => {
  if (!confirm("Apagar o cofre de teste deste navegador? Não dá para desfazer.")) return;
  localStorage.removeItem("cofrao/cofre");
  msg($("msg-cadeado"), "");
  telaCadeado();
};

/** Tranca e tira da tela tudo o que era desta sessao do cofre. */
$("trancar").onclick = () => {
  cofre = null; ultimaProva = null;
  mostrarLista(false);
  for (const k of Object.keys(nomes)) delete nomes[k];
  for (const el of document.querySelectorAll(".site")) { el.classList.remove("entrou", "negou"); el.querySelector(".resultado").innerHTML = ""; }
  for (const id of ["lista-senhas", "resultado-replay", "comparacao", "ancoragem", "tipo-identidade", "compromisso"]) $(id).textContent = "";
  $("compromisso").title = "";
  $("s-site").value = $("s-usuario").value = $("s-senha").value = "";
  $("comparacao").hidden = true;
  fluxo = null; desenharFluxo();
  msg($("msg-cadastro"), "");
  $("replay").disabled = true;
  $("rotulo-replay").textContent = "Repetir a última prova";
  telaCadeado();
};

// ---------- cofre aberto ----------
function telaCofre() {
  $("tela-cadeado").hidden = true;
  $("tela-cofre").hidden = $("trancar").hidden = false;
  $("compromisso").textContent = curto(cofre.compromisso);
  $("compromisso").title = cofre.compromisso.toString(16);
  $("tipo-identidade").textContent = cofre.dados.teste
    ? "Membro de demonstração nº 3: segredo público de TESTE, já na lista ancorada na Stellar. Só para demonstração."
    : "Identidade aleatória criada neste navegador.";
  desenharPassos();
  desenharSenhas();
  navegar("provas");
  mostrarAncoragem();
}

$("copiar-compromisso").onclick = async (e) => {
  const b = e.currentTarget;
  try { await navigator.clipboard.writeText(cofre.compromisso.toString(16).padStart(64, "0")); b.textContent = "Copiado"; } catch { b.textContent = "Falhou"; }
  setTimeout(() => (b.textContent = "Copiar"), 1500);
};

/** Barra de passos: 1 sempre feito com o cofre aberto; 2 vem do registro; 3 quando algum site aceitou a prova. */
function desenharPassos() {
  const feitos = [true, naLista, Object.keys(nomes).length > 0];
  const agora = feitos.indexOf(false);
  document.querySelectorAll("#passos li").forEach((li, i) => {
    li.className = feitos[i] ? "feito" : "";
    if (i === agora) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
    li.querySelector(".num").innerHTML = feitos[i] ? `${icone("ok")}<span class="so-leitor">feito</span>` : i + 1;
  });
}

function mostrarLista(sim, indice) {
  naLista = sim;
  $("form-cadastro").hidden = sim;
  $("titulo-lista").textContent = sim ? "A sua lista" : "Entre em uma lista";
  $("estado-lista").hidden = !sim;
  $("estado-lista").textContent = `Membro nº ${indice}`;
  desenharPassos();
}

const linkTx = (tx) => (/^[0-9a-f]{64}$/i.test(tx) ? `<a href="https://stellar.expert/explorer/testnet/tx/${tx}" target="_blank" rel="noopener noreferrer">ver transação ${tx.slice(0, 8)}…<span class="so-leitor"> (abre em outra aba)</span></a>` : `tx <code>${esc(String(tx).slice(0, 10))}…</code>`);

/** Le o registro: este cofre esta na lista? A raiz atual esta ancorada (campo `ancoragem` de /arvore)? */
async function mostrarAncoragem() {
  const el = $("ancoragem"), dono = cofre;
  try {
    const reg = await json(await fetchAnotado("registro /arvore")(new URL("/arvore", REGISTRO)));
    if (cofre !== dono || !cofre) return; // trancou enquanto esperava
    const i = reg.folhas.indexOf(cofre.compromisso.toString());
    mostrarLista(i >= 0, i);
    if (i < 0 && cofre.dados.cadastros.length) msg($("msg-cadastro"), "Você já entrou antes, mas este registro não tem você agora: ele reiniciou ou a sua entrada foi revogada. Entre de novo com um convite.", "aviso-txt");
    const a = reg.ancoragem ? { ...reg.ancoragem, raiz: reg.ancoragem.raiz ?? reg.raiz } : null;
    if (!a) { el.textContent = "O registro não informa a ancoragem na Stellar."; return; }
    const raiz = a.raiz ? `<code>${curto(a.raiz)}</code> ` : "";
    el.innerHTML = a.ok
      ? `Raiz atual da lista ${raiz}<b class="ok">ancorada na testnet da Stellar</b>${a.tx ? ` (${linkTx(a.tx)})` : ""}. A Loja Caju pode aceitar.`
      : `Raiz atual da lista ${raiz}<b class="erro">não ancorada na Stellar</b>${a.nota || a.erro ? ` (${esc(traduzir(a.nota || a.erro))})` : ""}. Por enquanto, só o Clube Mandacaru aceita novos membros.`;
  } catch (e) { if (cofre === dono) el.textContent = `Não deu para ler a lista. ${traduzir(e.message)}`; }
}

$("form-cadastro").onsubmit = async (e) => {
  e.preventDefault();
  const m = $("msg-cadastro"), b = e.target.querySelector("button"), dono = cofre;
  ocupado(b, true);
  msg(m, "Entrando… com a ancoragem ligada, pode levar alguns segundos.", "aviso-txt");
  try {
    const f = fetchAnotado("registro /cadastro");
    const r = await f(new URL("/cadastro", REGISTRO), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ convite: $("convite").value.trim(), compromisso: dono.compromisso.toString() }) });
    const res = await json(r);
    if (!r.ok) throw new Error(res.erro || "cadastro recusado");
    if (cofre !== dono) return; // trancou no meio: salvar o cofre antigo apagaria mudancas mais novas
    await dono.registrarCadastro({ registro: new URL(REGISTRO).origin, indice: res.indice, em: new Date().toISOString() });
    msg(m, `Você entrou na posição ${res.indice}. O registro viu só o seu compromisso.`, "ok");
    for (const el of document.querySelectorAll(".site.negou")) { el.classList.remove("negou"); el.querySelector(".resultado").innerHTML = ""; } // recusas de antes do cadastro
    telaCofre();
    mostrarLista(true, res.indice);
    $("titulo-lista").focus();
  } catch (err) { if (cofre === dono) msg(m, `Recusado: ${traduzir(err.message)}`, "erro"); } finally { ocupado(b, false); }
};

// ---------- entrar com prova ----------
const selo = (bom, texto) => `<span class="selo ${bom ? "ok" : "erro"}">${icone(bom ? "ok" : "nao")}${texto}</span>`;

function mostrarResultado(alvo, { res, msProva, raizVault, transporteStellar, erro }) {
  const caixa = alvo.closest(".site");
  caixa.classList.toggle("entrou", !!res?.ok);
  caixa.classList.toggle("negou", !res?.ok);
  if (erro) { alvo.innerHTML = `<div class="veredito">${selo(false, "PAROU")}<p class="erro">${esc(erro)}</p></div>`; return; }
  const v = res.verificacoes || {};
  const checagens = [], tecnico = [];
  const checar = (bom, texto) => checagens.push(`<li class="${bom ? "" : "nao"}">${icone(bom ? "ok" : "nao")}<span><span class="so-leitor">${bom ? "Passou: " : "Falhou: "}</span>${texto}</span></li>`);
  if (v.raiz) checar(v.raiz.conhecida, v.raiz.fonte === "registro" ? "Raiz da lista conhecida pelo registro local" : "Raiz da lista ancorada na Stellar");
  if (v.provaLocal) checar(true, "Prova válida no servidor do site");
  if (v.provaStellar) checar(v.provaStellar.aceita, `Verificador da rede ${v.provaStellar.aceita ? "aceitou" : "recusou"} (simulação)`);
  if (msProva != null) tecnico.push(["Prova gerada no navegador", `${msProva} ms`]);
  if (raizVault) tecnico.push(["Cofre conferiu: raiz na Stellar", `${raizVault.conhecida ? "conhecida na rede" : "NÃO conhecida"} (is_known_root, bloco ${esc(raizVault.ledger ?? "?")}) via <b>${esc(nomeTela(transporteStellar))}</b>`]);
  if (v.raiz) tecnico.push(["Site conferiu: raiz", v.raiz.fonte === "registro" ? `conhecida pelo registro local: ${v.raiz.conhecida ? "sim" : "não"}` : `is_known_root na Stellar: ${v.raiz.conhecida ? "sim" : "não"} (bloco ${esc(v.raiz.ledger ?? "?")})`]);
  if (v.provaLocal) tecnico.push(["Site conferiu: prova (snarkjs)", "válida"]);
  if (v.provaStellar) tecnico.push(["Site conferiu: verificador da rede", `${v.provaStellar.aceita ? "aceitou" : "recusou"} (simulação, bloco ${esc(v.provaStellar.ledger ?? "?")}, ${esc(v.provaStellar.ms ?? "?")} ms)`]);
  if (!res.ok && res.detalhe) tecnico.push(["Detalhe do site", esc(res.detalhe)]);
  tecnico.push(["Chamadas ao site", "diretas (127.0.0.1)"]);
  const meio = res.ok
    ? `<div class="nome"><p class="rotulo">O seu pseudônimo aqui</p><code>${esc(res.conta.slice(0, 16))}…</code><p class="pequeno">${res.novaConta ? "Conta nova" : `De volta à mesma conta · ${esc(res.entradas)} entradas. A prova é nova e o pseudônimo continua o mesmo.`}</p></div>`
    : `<p class="erro">${esc(motivoNaTela(res))}</p>`;
  alvo.innerHTML = `<div class="veredito">${selo(res.ok, res.ok ? "ACEITO" : "RECUSADO")}${meio}${checagens.length ? `<ul class="checagens">${checagens.join("")}</ul>` : ""}
    <details class="tecnico"><summary>Detalhes técnicos</summary><dl>${tecnico.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join("")}</dl></details></div>`;
}

/** Com os dois sites aceitos, mostra os pseudonimos lado a lado. */
function mostrarComparacao() {
  const el = $("comparacao"), { caju, mandacaru } = nomes;
  el.hidden = !(caju && mandacaru);
  if (el.hidden) return;
  el.innerHTML = `<h4>${caju === mandacaru ? "INESPERADO: mesmo pseudônimo nos dois sites" : "Mesmo cofre, dois pseudônimos diferentes"}</h4>
    <div class="par">${[[SITES.caju.nome, caju], [SITES.mandacaru.nome, mandacaru]].map(([n, c]) => `<div><span>${n}</span><code>${esc(c.slice(0, 16))}…</code></div>`).join("")}</div>`;
}

// ---------- etapas ao vivo: cada linha so fecha quando a etapa terminou de verdade, com o tempo medido ----------
const ETAPAS = [
  ["lista", "Ler a lista de membros", "Do registro: só compromissos públicos"],
  ["desafio", "Receber um desafio novo", "O site faz uma pergunta de uso único"],
  ["origem", "Conferir o endereço do site", "Neste navegador: barra cópias de phishing"],
  ["raiz", "Conferir a raiz da lista", "Na testnet da Stellar, quando o site exige"],
  ["prova", "Gerar a prova de conhecimento zero", "Neste navegador: o segredo nunca sai"],
  ["site", "O site verifica a prova", "O site recebe um pseudônimo, não a sua posição na lista"],
];
let fluxo = null; // { atual, t0, linhas: { id: { estado, detalhe, via, ms } } }
const tempo = (ms) => (ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`);

function desenharFluxo() {
  $("fluxo").innerHTML = ETAPAS.map(([id, titulo, dica], i) => {
    const l = fluxo?.linhas[id] ?? {};
    const bola = l.estado === "feito" ? icone("ok") : l.estado === "falhou" ? icone("nao") : i + 1;
    const fala = { feito: "Feito: ", falhou: "Falhou: ", agora: "Agora: " }[l.estado] ?? "";
    return `<li class="${l.estado ?? ""}" data-etapa="${id}"><span class="bola" aria-hidden="true">${bola}</span><div><b><span class="so-leitor">${fala}</span>${titulo}</b><small>${esc(l.detalhe ?? dica)}</small>${l.via ? `<small class="via${l.via.includes(nomeTela(direto.nome)) ? "" : " privada"}">${esc(l.via)}</small>` : ""}</div><span class="tempo">${l.ms != null ? tempo(l.ms) : ""}</span></li>`;
  }).join("");
  if (!fluxo) $("resumo-fluxo").textContent = "Entre em um site e veja cada etapa acontecer.";
}
function abrirEtapa(id, detalhe, via) {
  fluxo.atual = id; fluxo.t0 = performance.now();
  fluxo.linhas[id] = { estado: "agora", detalhe, via };
  desenharFluxo();
}
function fecharEtapa(estado, detalhe) {
  const l = fluxo?.linhas[fluxo.atual];
  if (l?.estado !== "agora") return;
  l.estado = estado; l.ms = performance.now() - fluxo.t0;
  if (detalhe) l.detalhe = detalhe;
  desenharFluxo();
}
setInterval(() => { // relogio da etapa em andamento
  const el = document.querySelector("#fluxo li.agora .tempo");
  if (el && fluxo) el.textContent = tempo(performance.now() - fluxo.t0);
}, 100);

async function entrar(chave, botao, alvo) {
  const site = SITES[chave], dono = cofre, inicio = performance.now();
  const botoes = [...document.querySelectorAll(".site .entrar")];
  ocupado(botao, true);
  for (const b of botoes) b.disabled = true; // um login por vez: o painel de etapas e um so
  alvo.closest(".site").classList.remove("entrou", "negou");
  alvo.innerHTML = "";
  const meu = (fluxo = { linhas: {} });
  const vivo = () => cofre === dono && fluxo === meu; // trancou no meio: nao mexe mais na tela
  $("resumo-fluxo").textContent = `Entrando: ${site.nome}…`;
  try {
    const f = fetchAnotado();
    abrirEtapa("lista");
    const registro = await json(await f(new URL("/arvore", REGISTRO)));
    if (!vivo()) return;
    const i = registro.folhas.indexOf(dono.compromisso.toString());
    mostrarLista(i >= 0, i); // o registro pode ter reiniciado desde a ultima leitura
    fecharEtapa("feito", `${registro.folhas.length} membros na lista`);
    abrirEtapa("desafio");
    const desafio = await json(await f(new URL("/desafio", site.url), { method: "POST" }));
    if (desafio.erro) throw new Error(desafio.erro);
    if (!vivo()) return;
    fecharEtapa("feito", `Desafio ${String(desafio.id).slice(0, 8)}… recebido, uso único`);
    abrirEtapa("origem");
    // leitura publica da Stellar pelo transporte escolhido; guarda o resultado para mostrar
    let raizVault = null;
    const tStellar = transporte, nomeStellar = tStellar.nome;
    const naStellar = desafio.politicaRaiz === "stellar";
    const stellar = {
      raizNaStellar: async (raiz, o) => {
        raizVault = await raizNaStellar(raiz, { ...o, fetchImpl: fetchAnotado("Stellar RPC is_known_root (vault)", tStellar) });
        if (raizVault.erro?.startsWith("rpc indisponivel")) throw new Error(`A leitura da Stellar falhou via ${nomeTela(nomeStellar)}. Nada foi enviado ao site; tente de novo ou mude para Direto.`);
        return raizVault;
      },
    };
    const aoPassar = (etapa) => {
      if (!vivo()) return;
      if (etapa === "origem") {
        fecharEtapa("feito", `${new URL(site.url).host} é o site que este cofre abriu`);
        abrirEtapa("raiz", naStellar ? "Perguntando ao contrato na testnet da Stellar" : "Recalculando a partir da lista de membros", naStellar ? `via ${nomeTela(nomeStellar)}` : "");
      } else {
        fecharEtapa("feito", naStellar ? `Conhecida pelo contrato na testnet da Stellar, bloco ${raizVault?.ledger ?? "?"}` : "Bate com a lista de membros. Este site não usa a Stellar");
        abrirEtapa("prova");
      }
    };
    const corpo = await prepararLogin({ cofre: dono, desafio, origemAberta: site.url, registro, stellar, aoPassar });
    if (!vivo()) return;
    fecharEtapa("feito", "Prova Groth16 feita neste navegador. O segredo não saiu daqui");
    abrirEtapa("site", naStellar ? "Conferindo a prova, a raiz na Stellar e o verificador da rede (simulação)" : "Conferindo a prova no próprio servidor");
    const r = await f(new URL("/entrar", site.url), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corpo) });
    const res = await json(r);
    if (!vivo()) return; // trancou no meio: nao mostra nada do cofre anterior
    if (res.erro) throw new Error(res.erro);
    fecharEtapa(res.ok ? "feito" : "falhou", res.ok ? `Aceito. ${site.nome} vê só o pseudônimo ${res.conta.slice(0, 8)}…` : `Recusado. ${motivoNaTela(res)}`);
    $("resumo-fluxo").textContent = `${site.nome}: ${res.ok ? "aceito" : "recusado"} em ${tempo(performance.now() - inicio)}`;
    ultimaProva = { chave, corpo };
    $("replay").disabled = false;
    $("rotulo-replay").textContent = `Repetir a última prova (${site.nome})`;
    $("resultado-replay").innerHTML = "";
    mostrarResultado(alvo, { res, msProva: corpo.msProva, raizVault, transporteStellar: nomeStellar });
    if (res.ok) nomes[chave] = res.conta; else delete nomes[chave];
  } catch (err) {
    if (!vivo()) return;
    delete nomes[chave];
    fecharEtapa("falhou", traduzir(err.message));
    $("resumo-fluxo").textContent = `${site.nome}: parou. As etapas seguintes não rodaram.`;
    mostrarResultado(alvo, { erro: traduzir(err.message) });
  } finally {
    for (const b of botoes) b.disabled = false;
    ocupado(botao, false);
    if (cofre === dono) { mostrarComparacao(); desenharPassos(); }
  }
}

/** Codigos de recusa dos sites (lib/site.mjs) em texto para a tela. */
const MOTIVOS = {
  desafio: "desafio desconhecido ou já usado (uso único).",
  expirado: "o desafio venceu. Entre de novo para receber outro.",
  formato: "o formato da prova é inválido.",
  escopo: "a prova foi feita para outro site.",
  signal: "a prova não responde a este desafio.",
  raiz: "o site não aceita esta raiz da lista.",
  prova: "a prova é inválida.",
  stellar_indisponivel: "o site não conseguiu falar com a testnet da Stellar. Tente de novo daqui a pouco.",
};
const motivoNaTela = (res) => MOTIVOS[res.motivo] ?? `${res.motivo}: ${res.detalhe || ""}`;

/** Mensagens do nucleo vem tecnicas e sem acento; mostra texto simples para as que podem aparecer na tela. */
const TRADUCOES = [
  [/senha mestra errada/, "Senha mestra errada (ou cofre alterado)."],
  [/nao esta na lista/, "Esta identidade ainda não está na lista. Entre com um convite primeiro."],
  [/nenhuma raiz com esta identidade esta ancorada/, "Nenhuma raiz com esta identidade está ancorada na Stellar ainda (veja a situação ao lado da lista). O Clube Mandacaru aceita; a Loja Caju precisa de uma raiz ancorada."],
  [/convite invalido ou ja usado/, "convite inválido ou já usado. Tente CONVITE-DEMO-2 ou CONVITE-DEMO-3."],
  [/compromisso ja cadastrado/, "esta identidade já está na lista."],
  [/lista cheia/, "a lista está cheia (32 membros)."],
  [/muitas requisicoes/, "Muitas tentativas. Tente de novo em 1 minuto."],
  [/muitos desafios pendentes/, "Muitos desafios pendentes. Tente de novo daqui a pouco."],
  [/ancoragem desligada/, "ancoragem desligada: inicie os sites com ANCORAR_STELLAR=1"],
  [/raiz nao ancorada na Stellar/, "sem set_root para ela; a ancoragem precisa de ANCORAR_STELLAR=1"],
  [/rpc indisponivel/, "O cofre não conseguiu ler a testnet da Stellar. Tente de novo daqui a pouco."],
  [/registro inconsistente/, "O registro está inconsistente: a raiz não bate com os membros."],
  [/Failed to fetch/, "Não deu para falar com o servidor. O `npm run sites` está rodando?"],
];
function traduzir(m) {
  if (/possivel phishing/.test(m)) return "A origem do desafio é diferente do site que o cofre abriu: recusado (possível phishing). " + m;
  return TRADUCOES.find(([re]) => re.test(m))?.[1] ?? m;
}

for (const el of document.querySelectorAll(".site")) {
  const b = el.querySelector(".entrar");
  b.onclick = () => entrar(el.dataset.site, b, el.querySelector(".resultado"));
}

$("replay").onclick = async () => {
  if (!ultimaProva) return;
  const site = SITES[ultimaProva.chave], dono = cofre;
  const alvo = $("resultado-replay"), b = $("replay");
  ocupado(b, true);
  alvo.innerHTML = "";
  try {
    const r = await fetchAnotado(`${site.nome} /entrar (repetição)`)(new URL("/entrar", site.url), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(ultimaProva.corpo) });
    const res = await json(r);
    if (cofre !== dono) return;
    if (res.erro) throw new Error(res.erro);
    alvo.innerHTML = res.ok
      ? `${selo(false, "INESPERADO")}<p>${esc(site.nome)} aceitou uma prova repetida.</p>`
      : `${selo(true, "REPETIÇÃO RECUSADA")}<p>${esc(site.nome)} disse não: ${esc(motivoNaTela(res))}</p>`;
  } catch (err) { if (cofre === dono) alvo.innerHTML = `<p class="erro">${esc(traduzir(err.message))}</p>`; } finally { ocupado(b, false); b.disabled = !ultimaProva; }
};

// ---------- senhas de sites comuns ----------
function desenharSenhas() {
  const ul = $("lista-senhas");
  ul.innerHTML = "";
  if (!cofre.dados.senhas.length) { ul.innerHTML = `<li class="pequeno">Nenhuma senha guardada ainda.</li>`; return; }
  cofre.dados.senhas.forEach((s) => {
    const li = document.createElement("li");
    const span = document.createElement("span");
    const mascarada = `${s.site} · ${s.usuario} · ${"•".repeat(8)}`;
    span.textContent = mascarada;
    const botao = (texto, fala) => { const b = document.createElement("button"); b.type = "button"; b.className = "secundario"; b.textContent = texto; b.setAttribute("aria-label", `${fala} a senha de ${s.site}`); return b; };
    const ver = botao("Mostrar", "Mostrar");
    ver.onclick = () => { const v = ver.textContent === "Mostrar"; span.textContent = v ? `${s.site} · ${s.usuario} · ${s.senha}` : mascarada; ver.textContent = v ? "Ocultar" : "Mostrar"; ver.setAttribute("aria-label", `${ver.textContent} a senha de ${s.site}`); };
    const copiar = botao("Copiar", "Copiar");
    copiar.onclick = async () => { try { await navigator.clipboard.writeText(s.senha); copiar.textContent = "Copiado"; } catch { copiar.textContent = "Falhou"; } setTimeout(() => (copiar.textContent = "Copiar"), 1500); };
    const apagar = botao("Apagar", "Apagar");
    apagar.className = "link";
    apagar.onclick = async () => {
      const dono = cofre;
      const indice = dono.dados.senhas.indexOf(s);
      if (indice < 0 || !confirm("Apagar a senha de " + s.site + " deste cofre?")) return;
      dono.dados.senhas.splice(indice, 1);
      try {
        await dono.salvar();
        if (cofre === dono) {
          desenharSenhas();
          msg($("aviso-senhas"), "Senha apagada.", "ok");
        }
      } catch {
        dono.dados.senhas.splice(indice, 0, s);
        if (cofre === dono) msg($("aviso-senhas"), "Não foi possível apagar a senha.", "erro");
      }
    };
    li.append(span, ver, copiar, apagar);
    ul.append(li);
  });
}

$("form-senha").onsubmit = async (e) => {
  e.preventDefault();
  const dono = cofre;
  const site = $("s-site").value.trim(), usuario = $("s-usuario").value.trim();
  if (!site || !usuario) return msg($("aviso-senhas"), "Preencha o site e o usuário.", "erro");
  const indice = dono.dados.senhas.length;
  try {
    await dono.guardarSenha({ site, usuario, senha: $("s-senha").value });
  } catch {
    dono.dados.senhas.splice(indice, 1);
    if (cofre === dono) msg($("aviso-senhas"), "Não foi possível guardar a senha.", "erro");
    return;
  }
  if (cofre !== dono) return;
  msg($("aviso-senhas"), "Senha guardada.", "ok");
  $("s-site").value = $("s-usuario").value = $("s-senha").value = "";
  desenharSenhas();
  $("s-site").focus();
};

// Véu: mostra se esta disponivel (sem conectar)
import("@veu/core").then((m) => { if (m.ausente || !m.createVeuFetch) { const o = $("transporte").querySelector("option[value=veu]"); o.textContent = "Véu (não instalado)"; o.disabled = true; } }).catch(() => {});

desenharFluxo();
telaCadeado();
