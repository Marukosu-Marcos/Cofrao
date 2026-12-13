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
  tr.innerHTML = `<td>${new Date().toLocaleTimeString()}</td><td>${esc(chamada)}</td><td class="${nomeTransporte === direto.nome ? "" : "t-privado"}">${esc(nomeTransporte)}</td><td>${esc(status)}</td><td>${ms}</td>`;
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
      registrar(`${init.method || "GET"} ${rotulo || new URL(u).host + new URL(u).pathname}`, t.nome, r.status, Math.round(performance.now() - t0));
      return r;
    } catch (e) {
      registrar(`${init.method || "GET"} ${rotulo || u}`, t.nome, "error: " + String(e.message).slice(0, 60), Math.round(performance.now() - t0));
      throw e;
    }
  };
}
const json = async (r) => { const t = await r.text(); try { return JSON.parse(t); } catch { throw new Error(`non-JSON response (${r.status})`); } };

let trocaAtual = 0; // so a ultima escolha vale: uma conexao que termina tarde nao troca o transporte
async function trocarTransporte(modo) {
  const st = $("status-transporte");
  const vez = ++trocaAtual;
  transporte = direto;
  msg(st, modo === "direto" ? "" : "Connecting… (can take 30 s or more). Until it says Active, calls go direct.", "aviso-txt");
  try {
    const t0 = performance.now();
    const novo = await criarTransporte(modo);
    if (vez !== trocaAtual) return;
    transporte = novo;
    msg(st, `Active: ${transporte.nome}${modo === "direto" ? " (servers see your IP)" : ` · ready in ${Math.round(performance.now() - t0)} ms · privacy not measured yet`}`, modo === "direto" ? "" : "ok");
  } catch (e) {
    if (vez !== trocaAtual) return;
    $("transporte").value = "direto";
    msg(st, `${String(e.message).slice(0, 200)} → falling back to Direct (your IP is visible to the Stellar RPC).`, "erro");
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
    msg(st, `Stellar testnet latest ledger: ${j.result?.sequence ?? "?"} (via ${transporte.nome})`, "ok");
  } catch (e) { msg(st, `Stellar RPC test failed via ${transporte.nome}: ${e.message}`, "erro"); }
};

$("testar-privacidade").onclick = async () => {
  const st = $("status-transporte");
  if (!transporte.verificarPrivacidade) return msg(st, "Direct: no privacy, servers see your IP.", "aviso-txt");
  msg(st, "Measuring: comparing the IP seen directly and through the transport…", "aviso-txt");
  try {
    const p = await transporte.verificarPrivacidade();
    msg(st, p.protegido ? `Measured: the echo server saw a different IP through ${transporte.nome} (${p.ms} ms).` : `Measured: NOT protected, same IP as direct.`, p.protegido ? "ok" : "erro");
  } catch (e) { msg(st, `Privacy check failed: ${e.message}`, "erro"); }
};
$("limpar-log").onclick = () => { $("log").innerHTML = ""; $("conta-log").textContent = "0"; };

// ---------- criar / desbloquear ----------
function telaCadeado() {
  const existe = armazem.existe();
  $("tela-cadeado").hidden = false;
  $("tela-cofre").hidden = $("trancar").hidden = true;
  $("titulo-cadeado").textContent = existe ? "Unlock your vault" : "Create your vault";
  $("botao-cadeado").textContent = existe ? "Unlock" : "Create vault";
  $("linha-confirma").hidden = $("linha-identidade").hidden = $("dica-senha").hidden = existe;
  $("apagar").hidden = !existe;
  $("senha").autocomplete = existe ? "current-password" : "new-password";
  $("senha").value = $("senha2").value = "";
  mostrarSenha(false);
  $("senha").focus();
}

function mostrarSenha(sim) { $("ver-senha").checked = sim; $("senha").type = $("senha2").type = sim ? "text" : "password"; }
$("ver-senha").onchange = (e) => mostrarSenha(e.target.checked);

$("form-cadeado").onsubmit = async (e) => {
  e.preventDefault();
  const m = $("msg-cadeado"), senha = $("senha").value;
  ocupado($("botao-cadeado"), true);
  try {
    if (armazem.existe()) {
      msg(m, "Deriving key (scrypt)…", "aviso-txt");
      cofre = await Cofre.abrir(armazem, senha);
    } else {
      if (senha.length < 12) throw new Error("Master password must have 12+ characters.");
      if (senha !== $("senha2").value) throw new Error("Passwords do not match.");
      const teste = document.querySelector("input[name=ident]:checked").value === "teste";
      const identidade = teste ? (({ secret, trapdoor }) => ({ secret: String(secret), trapdoor: String(trapdoor) }))(testMember(3)) : undefined;
      msg(m, "Deriving key (scrypt) and creating identity…", "aviso-txt");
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
  if (!confirm("Delete the local test vault from this browser? This cannot be undone.")) return;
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
  $("rotulo-replay").textContent = "Replay last proof";
  telaCadeado();
};

// ---------- cofre aberto ----------
function telaCofre() {
  $("tela-cadeado").hidden = true;
  $("tela-cofre").hidden = $("trancar").hidden = false;
  $("compromisso").textContent = curto(cofre.compromisso);
  $("compromisso").title = cofre.compromisso.toString(16);
  $("tipo-identidade").textContent = cofre.dados.teste
    ? "Demo member #3: public TEST secret, already on the list anchored on Stellar. For demonstration only."
    : "Random identity created in this browser.";
  desenharPassos();
  desenharSenhas();
  mostrarAncoragem();
}

$("copiar-compromisso").onclick = async (e) => {
  const b = e.currentTarget;
  try { await navigator.clipboard.writeText(cofre.compromisso.toString(16).padStart(64, "0")); b.textContent = "Copied"; } catch { b.textContent = "Failed"; }
  setTimeout(() => (b.textContent = "Copy"), 1500);
};

/** Barra de passos: 1 sempre feito com o cofre aberto; 2 vem do registro; 3 quando algum site aceitou a prova. */
function desenharPassos() {
  const feitos = [true, naLista, Object.keys(nomes).length > 0];
  const agora = feitos.indexOf(false);
  document.querySelectorAll("#passos li").forEach((li, i) => {
    li.className = feitos[i] ? "feito" : "";
    if (i === agora) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
    li.querySelector(".num").innerHTML = feitos[i] ? `${icone("ok")}<span class="so-leitor">done</span>` : i + 1;
  });
}

function mostrarLista(sim, indice) {
  naLista = sim;
  $("form-cadastro").hidden = sim;
  $("titulo-lista").textContent = sim ? "Your list" : "Join a list";
  $("estado-lista").hidden = !sim;
  $("estado-lista").textContent = `Member #${indice}`;
  desenharPassos();
}

const linkTx = (tx) => (/^[0-9a-f]{64}$/i.test(tx) ? `<a href="https://stellar.expert/explorer/testnet/tx/${tx}" target="_blank" rel="noopener noreferrer">view transaction ${tx.slice(0, 8)}…<span class="so-leitor"> (opens in a new tab)</span></a>` : `tx <code>${esc(String(tx).slice(0, 10))}…</code>`);

/** Le o registro: este cofre esta na lista? A raiz atual esta ancorada (campo `ancoragem` de /arvore)? */
async function mostrarAncoragem() {
  const el = $("ancoragem"), dono = cofre;
  try {
    const reg = await json(await fetchAnotado("registry /arvore")(new URL("/arvore", REGISTRO)));
    if (cofre !== dono || !cofre) return; // trancou enquanto esperava
    const i = reg.folhas.indexOf(cofre.compromisso.toString());
    mostrarLista(i >= 0, i);
    if (i < 0 && cofre.dados.cadastros.length) msg($("msg-cadastro"), "You joined before, but this registry does not have you now: it restarted or your entry was revoked. Join again with an invite.", "aviso-txt");
    const a = reg.ancoragem ? { ...reg.ancoragem, raiz: reg.ancoragem.raiz ?? reg.raiz } : null;
    if (!a) { el.textContent = "Registry does not report Stellar anchoring."; return; }
    const raiz = a.raiz ? `<code>${curto(a.raiz)}</code> ` : "";
    el.innerHTML = a.ok
      ? `Current list root ${raiz}<b class="ok">anchored on Stellar testnet</b>${a.tx ? ` (${linkTx(a.tx)})` : ""}. Loja Caju can accept it.`
      : `Current list root ${raiz}<b class="erro">not anchored on Stellar</b>${a.nota || a.erro ? ` (${esc(traduzir(a.nota || a.erro))})` : ""}. Only Clube Mandacaru accepts new members for now.`;
  } catch (e) { if (cofre === dono) el.textContent = `Could not read the list. ${traduzir(e.message)}`; }
}

$("form-cadastro").onsubmit = async (e) => {
  e.preventDefault();
  const m = $("msg-cadastro"), b = e.target.querySelector("button"), dono = cofre;
  ocupado(b, true);
  msg(m, "Joining… if anchoring is on, this can take a few seconds.", "aviso-txt");
  try {
    const f = fetchAnotado("registry /cadastro");
    const r = await f(new URL("/cadastro", REGISTRO), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ convite: $("convite").value.trim(), compromisso: dono.compromisso.toString() }) });
    const res = await json(r);
    if (!r.ok) throw new Error(res.erro || "join refused");
    if (cofre !== dono) return; // trancou no meio: salvar o cofre antigo apagaria mudancas mais novas
    await dono.registrarCadastro({ registro: new URL(REGISTRO).origin, indice: res.indice, em: new Date().toISOString() });
    msg(m, `Joined at position #${res.indice}. The registry saw only your commitment.`, "ok");
    for (const el of document.querySelectorAll(".site.negou")) { el.classList.remove("negou"); el.querySelector(".resultado").innerHTML = ""; } // recusas de antes do cadastro
    telaCofre();
    mostrarLista(true, res.indice);
    $("titulo-lista").focus();
  } catch (err) { if (cofre === dono) msg(m, `Refused: ${traduzir(err.message)}`, "erro"); } finally { ocupado(b, false); }
};

// ---------- entrar com prova ----------
const selo = (bom, texto) => `<span class="selo ${bom ? "ok" : "erro"}">${icone(bom ? "ok" : "nao")}${texto}</span>`;

function mostrarResultado(alvo, { res, msProva, raizVault, transporteStellar, erro }) {
  const caixa = alvo.closest(".site");
  caixa.classList.toggle("entrou", !!res?.ok);
  caixa.classList.toggle("negou", !res?.ok);
  if (erro) { alvo.innerHTML = `<div class="veredito">${selo(false, "STOPPED")}<p class="erro">${esc(erro)}</p></div>`; return; }
  const v = res.verificacoes || {};
  const checagens = [], tecnico = [];
  const checar = (bom, texto) => checagens.push(`<li class="${bom ? "" : "nao"}">${icone(bom ? "ok" : "nao")}<span><span class="so-leitor">${bom ? "Passed: " : "Failed: "}</span>${texto}</span></li>`);
  if (v.raiz) checar(v.raiz.conhecida, v.raiz.fonte === "registro" ? "List root known by the local registry" : "List root anchored on Stellar");
  if (v.provaLocal) checar(true, "Proof valid on the site's server");
  if (v.provaStellar) checar(v.provaStellar.aceita, `On-chain verifier ${v.provaStellar.aceita ? "accepted" : "refused"} (simulation)`);
  if (msProva != null) tecnico.push(["Proof generated in browser", `${msProva} ms`]);
  if (raizVault) tecnico.push(["Vault check: root on Stellar", `${raizVault.conhecida ? "known on-chain" : "NOT known"} (is_known_root, ledger ${esc(raizVault.ledger ?? "?")}) via <b>${esc(transporteStellar)}</b>`]);
  if (v.raiz) tecnico.push(["Site check: root", v.raiz.fonte === "registro" ? `known by local registry: ${esc(v.raiz.conhecida)}` : `Stellar is_known_root: ${esc(v.raiz.conhecida)} (ledger ${esc(v.raiz.ledger ?? "?")})`]);
  if (v.provaLocal) tecnico.push(["Site check: proof (snarkjs)", "valid"]);
  if (v.provaStellar) tecnico.push(["Site check: on-chain verifier", `${v.provaStellar.aceita ? "accepted" : "refused"} (simulation, ledger ${esc(v.provaStellar.ledger ?? "?")}, ${esc(v.provaStellar.ms ?? "?")} ms)`]);
  if (!res.ok && res.detalhe) tecnico.push(["Site detail", esc(res.detalhe)]);
  tecnico.push(["Site calls", "direct (127.0.0.1)"]);
  const meio = res.ok
    ? `<div class="nome"><p class="rotulo">Your pseudonym here</p><code>${esc(res.conta.slice(0, 16))}…</code><p class="pequeno">${res.novaConta ? "New account" : `Returning, ${esc(res.entradas)} sign-ins`}</p></div>`
    : `<p class="erro">${esc(motivoEmIngles(res))}</p>`;
  alvo.innerHTML = `<div class="veredito">${selo(res.ok, res.ok ? "ACCEPTED" : "REFUSED")}${meio}${checagens.length ? `<ul class="checagens">${checagens.join("")}</ul>` : ""}
    <details class="tecnico"><summary>Technical details</summary><dl>${tecnico.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join("")}</dl></details></div>`;
}

/** Com os dois sites aceitos, mostra os pseudonimos lado a lado. */
function mostrarComparacao() {
  const el = $("comparacao"), { caju, mandacaru } = nomes;
  el.hidden = !(caju && mandacaru);
  if (el.hidden) return;
  el.innerHTML = `<h4>${caju === mandacaru ? "UNEXPECTED: same pseudonym on both sites" : "Same vault, two different pseudonyms"}</h4>
    <div class="par">${[[SITES.caju.nome, caju], [SITES.mandacaru.nome, mandacaru]].map(([n, c]) => `<div><span>${n}</span><code>${esc(c.slice(0, 16))}…</code></div>`).join("")}</div>`;
}

// ---------- etapas ao vivo: cada linha so fecha quando a etapa terminou de verdade, com o tempo medido ----------
const ETAPAS = [
  ["lista", "Read the member list", "From the registry: public commitments only"],
  ["desafio", "Get a fresh challenge", "The site asks a single-use question"],
  ["origem", "Check the site's address", "In this browser: stops phishing copies"],
  ["raiz", "Check the list root", "On Stellar testnet, when the site requires it"],
  ["prova", "Generate the zero-knowledge proof", "In this browser: the secret never leaves"],
  ["site", "Site verifies the proof", "The site gets a pseudonym, not your place on the list"],
];
let fluxo = null; // { atual, t0, linhas: { id: { estado, detalhe, via, ms } } }
const tempo = (ms) => (ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`);

function desenharFluxo() {
  $("fluxo").innerHTML = ETAPAS.map(([id, titulo, dica], i) => {
    const l = fluxo?.linhas[id] ?? {};
    const bola = l.estado === "feito" ? icone("ok") : l.estado === "falhou" ? icone("nao") : i + 1;
    const fala = { feito: "Done: ", falhou: "Failed: ", agora: "Now: " }[l.estado] ?? "";
    return `<li class="${l.estado ?? ""}" data-etapa="${id}"><span class="bola" aria-hidden="true">${bola}</span><div><b><span class="so-leitor">${fala}</span>${titulo}</b><small>${esc(l.detalhe ?? dica)}</small>${l.via ? `<small class="via${l.via.includes(direto.nome) ? "" : " privada"}">${esc(l.via)}</small>` : ""}</div><span class="tempo">${l.ms != null ? tempo(l.ms) : ""}</span></li>`;
  }).join("");
  if (!fluxo) $("resumo-fluxo").textContent = "Sign in to a site and watch each step happen.";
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
  $("resumo-fluxo").textContent = `Signing in to ${site.nome}…`;
  try {
    const f = fetchAnotado();
    abrirEtapa("lista");
    const registro = await json(await f(new URL("/arvore", REGISTRO)));
    if (!vivo()) return;
    const i = registro.folhas.indexOf(dono.compromisso.toString());
    mostrarLista(i >= 0, i); // o registro pode ter reiniciado desde a ultima leitura
    fecharEtapa("feito", `${registro.folhas.length} members on the list`);
    abrirEtapa("desafio");
    const desafio = await json(await f(new URL("/desafio", site.url), { method: "POST" }));
    if (desafio.erro) throw new Error(desafio.erro);
    if (!vivo()) return;
    fecharEtapa("feito", `Challenge ${String(desafio.id).slice(0, 8)}… received, single-use`);
    abrirEtapa("origem");
    // leitura publica da Stellar pelo transporte escolhido; guarda o resultado para mostrar
    let raizVault = null;
    const tStellar = transporte, nomeStellar = tStellar.nome;
    const naStellar = desafio.politicaRaiz === "stellar";
    const stellar = {
      raizNaStellar: async (raiz, o) => {
        raizVault = await raizNaStellar(raiz, { ...o, fetchImpl: fetchAnotado("Stellar RPC is_known_root (vault)", tStellar) });
        if (raizVault.erro?.startsWith("rpc indisponivel")) throw new Error(`Stellar read failed via ${nomeStellar}. Nothing was sent to the site; try again or switch to Direct.`);
        return raizVault;
      },
    };
    const aoPassar = (etapa) => {
      if (!vivo()) return;
      if (etapa === "origem") {
        fecharEtapa("feito", `${new URL(site.url).host} is the site this vault opened`);
        abrirEtapa("raiz", naStellar ? "Asking the contract on Stellar testnet" : "Recomputing it from the member list", naStellar ? `via ${nomeStellar}` : "");
      } else {
        fecharEtapa("feito", naStellar ? `Known by the contract on Stellar testnet, ledger ${raizVault?.ledger ?? "?"}` : "Matches the member list. This site does not use Stellar");
        abrirEtapa("prova");
      }
    };
    const corpo = await prepararLogin({ cofre: dono, desafio, origemAberta: site.url, registro, stellar, aoPassar });
    if (!vivo()) return;
    fecharEtapa("feito", "Groth16 proof made in this browser. The secret did not leave it");
    abrirEtapa("site", naStellar ? "Checking the proof, the root on Stellar and the on-chain verifier (simulation)" : "Checking the proof on its own server");
    const r = await f(new URL("/entrar", site.url), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corpo) });
    const res = await json(r);
    if (!vivo()) return; // trancou no meio: nao mostra nada do cofre anterior
    if (res.erro) throw new Error(res.erro);
    fecharEtapa(res.ok ? "feito" : "falhou", res.ok ? `Accepted. ${site.nome} sees only pseudonym ${res.conta.slice(0, 8)}…` : `Refused. ${motivoEmIngles(res)}`);
    $("resumo-fluxo").textContent = `${site.nome}: ${res.ok ? "accepted" : "refused"} in ${tempo(performance.now() - inicio)}`;
    ultimaProva = { chave, corpo };
    $("replay").disabled = false;
    $("rotulo-replay").textContent = `Replay last proof (${site.nome})`;
    $("resultado-replay").innerHTML = "";
    mostrarResultado(alvo, { res, msProva: corpo.msProva, raizVault, transporteStellar: nomeStellar });
    if (res.ok) nomes[chave] = res.conta; else delete nomes[chave];
  } catch (err) {
    if (!vivo()) return;
    delete nomes[chave];
    fecharEtapa("falhou", traduzir(err.message));
    $("resumo-fluxo").textContent = `${site.nome}: stopped. The next steps did not run.`;
    mostrarResultado(alvo, { erro: traduzir(err.message) });
  } finally {
    for (const b of botoes) b.disabled = false;
    ocupado(botao, false);
    if (cofre === dono) { mostrarComparacao(); desenharPassos(); }
  }
}

/** Codigos de recusa dos sites (lib/site.mjs) em ingles. */
const MOTIVOS = {
  desafio: "Challenge unknown or already used (single-use).",
  expirado: "Challenge expired. Sign in again to get a fresh one.",
  formato: "The proof has an invalid format.",
  escopo: "The proof was made for another site.",
  signal: "The proof does not answer this challenge.",
  raiz: "The site does not accept this list root.",
  prova: "The proof is invalid.",
  stellar_indisponivel: "The site could not reach Stellar testnet. Try again in a moment.",
};
const motivoEmIngles = (res) => MOTIVOS[res.motivo] ?? `${res.motivo}: ${res.detalhe || ""}`;

/** Mensagens do nucleo vem em portugues; mostra em ingles as que podem aparecer na tela. */
const TRADUCOES = [
  [/senha mestra errada/, "Wrong master password (or vault altered)."],
  [/nao esta na lista/, "This identity is not on the list yet. Join with an invite first."],
  [/nenhuma raiz com esta identidade esta ancorada/, "No list root containing this identity is anchored on Stellar yet (see the anchoring status next to the list). Clube Mandacaru accepts it; Loja Caju needs an anchored root."],
  [/convite invalido ou ja usado/, "invite invalid or already used. Try CONVITE-DEMO-2 or CONVITE-DEMO-3."],
  [/compromisso ja cadastrado/, "this identity is already on the list."],
  [/lista cheia/, "the list is full (32 members)."],
  [/muitas requisicoes/, "Too many requests. Try again in 1 minute."],
  [/muitos desafios pendentes/, "Too many pending challenges. Try again in a moment."],
  [/ancoragem desligada/, "anchoring is off: start the sites with ANCORAR_STELLAR=1"],
  [/raiz nao ancorada na Stellar/, "no set_root for it; anchoring needs ANCORAR_STELLAR=1"],
  [/rpc indisponivel/, "The vault could not read Stellar testnet. Try again in a moment."],
  [/registro inconsistente/, "The registry is inconsistent: its root does not match its members."],
  [/Failed to fetch/, "Could not reach the server. Is `npm run sites` running?"],
];
function traduzir(m) {
  if (/possivel phishing/.test(m)) return "Challenge origin differs from the site the vault opened: refused (possible phishing). " + m;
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
    const r = await fetchAnotado(`${site.nome} /entrar (replay)`)(new URL("/entrar", site.url), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(ultimaProva.corpo) });
    const res = await json(r);
    if (cofre !== dono) return;
    if (res.erro) throw new Error(res.erro);
    alvo.innerHTML = res.ok
      ? `${selo(false, "UNEXPECTED")}<p>${esc(site.nome)} accepted a replayed proof.</p>`
      : `${selo(true, "REPLAY REFUSED")}<p>${esc(site.nome)} said no: ${esc(motivoEmIngles(res))}</p>`;
  } catch (err) { if (cofre === dono) alvo.innerHTML = `<p class="erro">${esc(traduzir(err.message))}</p>`; } finally { ocupado(b, false); b.disabled = !ultimaProva; }
};

// ---------- senhas de sites comuns ----------
function desenharSenhas() {
  const ul = $("lista-senhas");
  ul.innerHTML = "";
  if (!cofre.dados.senhas.length) { ul.innerHTML = `<li class="pequeno">No saved passwords yet.</li>`; return; }
  cofre.dados.senhas.forEach((s) => {
    const li = document.createElement("li");
    const span = document.createElement("span");
    const mascarada = `${s.site} · ${s.usuario} · ${"•".repeat(8)}`;
    span.textContent = mascarada;
    const botao = (texto, fala) => { const b = document.createElement("button"); b.type = "button"; b.className = "secundario"; b.textContent = texto; b.setAttribute("aria-label", `${fala} password for ${s.site}`); return b; };
    const ver = botao("Show", "Show");
    ver.onclick = () => { const v = ver.textContent === "Show"; span.textContent = v ? `${s.site} · ${s.usuario} · ${s.senha}` : mascarada; ver.textContent = v ? "Hide" : "Show"; ver.setAttribute("aria-label", `${ver.textContent} password for ${s.site}`); };
    const copiar = botao("Copy", "Copy");
    copiar.onclick = async () => { try { await navigator.clipboard.writeText(s.senha); copiar.textContent = "Copied"; } catch { copiar.textContent = "Failed"; } setTimeout(() => (copiar.textContent = "Copy"), 1500); };
    li.append(span, ver, copiar);
    ul.append(li);
  });
}

$("form-senha").onsubmit = async (e) => {
  e.preventDefault();
  await cofre.guardarSenha({ site: $("s-site").value.trim(), usuario: $("s-usuario").value.trim(), senha: $("s-senha").value });
  $("s-site").value = $("s-usuario").value = $("s-senha").value = "";
  desenharSenhas();
  $("s-site").focus();
};

// Véu: mostra se esta disponivel (sem conectar)
import("@veu/core").then((m) => { if (m.ausente || !m.createVeuFetch) { const o = $("transporte").querySelector("option[value=veu]"); o.textContent = "Véu (not installed)"; o.disabled = true; } }).catch(() => {});

desenharFluxo();
telaCadeado();
