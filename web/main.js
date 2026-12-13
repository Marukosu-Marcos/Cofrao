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

// ---------- transporte + registro de chamadas ----------
const direto = await criarTransporte("direto");
let transporte = direto;

function registrar(chamada, nomeTransporte, status, ms) {
  const tr = document.createElement("tr");
  tr.innerHTML = `<td>${new Date().toLocaleTimeString()}</td><td>${esc(chamada)}</td><td class="${nomeTransporte === direto.nome ? "" : "t-privado"}">${esc(nomeTransporte)}</td><td>${esc(status)}</td><td>${ms}</td>`;
  $("log").prepend(tr);
}

/** fetch que anota cada chamada: local -> sempre direto; publico -> transporte escolhido. */
function fetchAnotado(rotulo) {
  return async (url, init = {}) => {
    const u = String(url instanceof Request ? url.url : url);
    const t = ehLocal(u) ? direto : transporte;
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
$("limpar-log").onclick = () => { $("log").innerHTML = ""; };

// ---------- criar / desbloquear ----------
function telaCadeado() {
  const existe = armazem.existe();
  $("tela-cadeado").hidden = false;
  $("tela-cofre").hidden = true;
  $("titulo-cadeado").textContent = existe ? "Unlock your vault" : "Create your vault";
  $("botao-cadeado").textContent = existe ? "Unlock" : "Create vault";
  $("linha-confirma").hidden = existe;
  $("linha-identidade").hidden = existe;
  $("apagar").hidden = !existe;
  $("senha").autocomplete = existe ? "current-password" : "new-password";
  $("senha").value = $("senha2").value = "";
  $("senha").focus();
}

$("form-cadeado").onsubmit = async (e) => {
  e.preventDefault();
  const m = $("msg-cadeado"), senha = $("senha").value;
  $("botao-cadeado").disabled = true;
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
  } catch (err) {
    msg(m, /senha mestra errada/.test(err.message) ? "Wrong master password (or vault altered)." : err.message, "erro");
  } finally {
    $("senha").value = $("senha2").value = "";
    $("botao-cadeado").disabled = false;
  }
};

$("apagar").onclick = () => {
  if (!confirm("Delete the local test vault from this browser? This cannot be undone.")) return;
  localStorage.removeItem("cofrao/cofre");
  telaCadeado();
};
$("trancar").onclick = () => { cofre = null; ultimaProva = null; $("replay").disabled = true; telaCadeado(); };

// ---------- cofre aberto ----------
function telaCofre() {
  $("tela-cadeado").hidden = true;
  $("tela-cofre").hidden = false;
  $("compromisso").textContent = curto(cofre.compromisso);
  $("compromisso").title = cofre.compromisso.toString(16);
  $("tipo-identidade").textContent = cofre.dados.teste
    ? "Demo member #3: public TEST secret, already on the list anchored on Stellar. For demonstration only."
    : `Random identity created in this browser.${cofre.dados.cadastros.length ? ` Joined: ${cofre.dados.cadastros.map((c) => `${c.registro} (#${c.indice})`).join(", ")}` : " Not on any list yet: join with an invite."}`;
  desenharSenhas();
  mostrarAncoragem();
}

/** Mostra o que o registro diz sobre a ancoragem da raiz atual (campo `ancoragem` de /arvore). */
async function mostrarAncoragem(a) {
  const el = $("ancoragem");
  try {
    if (!a) { const reg = await json(await fetchAnotado("registry /arvore")(new URL("/arvore", REGISTRO))); a = reg.ancoragem ? { ...reg.ancoragem, raiz: reg.ancoragem.raiz ?? reg.raiz } : null; }
    if (!a) { el.textContent = "Registry does not report Stellar anchoring."; el.className = "pequeno"; return; }
    el.innerHTML = a.ok
      ? `Current list root ${a.raiz ? curto(a.raiz) : ""} <b class="ok">anchored on Stellar testnet</b>${a.tx ? ` (tx <code>${esc(a.tx.slice(0, 10))}…</code>)` : ""}: Loja Caju can accept it.`
      : `Current list root ${a.raiz ? curto(a.raiz) : ""} <b class="erro">not anchored on Stellar</b>${a.nota || a.erro ? ` (${esc(a.nota || a.erro)})` : ""}: only Clube Mandacaru accepts new members.`;
    el.className = "pequeno";
  } catch (e) { el.textContent = `Anchoring status unavailable: ${e.message}`; }
}

$("form-cadastro").onsubmit = async (e) => {
  e.preventDefault();
  const m = $("msg-cadastro");
  try {
    const f = fetchAnotado("registry /cadastro");
    const r = await f(new URL("/cadastro", REGISTRO), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ convite: $("convite").value.trim(), compromisso: cofre.compromisso.toString() }) });
    const res = await json(r);
    if (!r.ok) throw new Error(res.erro || "join refused");
    await cofre.registrarCadastro({ registro: new URL(REGISTRO).origin, indice: res.indice, em: new Date().toISOString() });
    msg(m, `Joined at position #${res.indice}. New list root ${curto(res.raiz)}. The registry saw only your commitment.`, "ok");
    telaCofre();
    if (res.ancoragem) mostrarAncoragem({ ...res.ancoragem, raiz: res.raiz });
  } catch (err) { msg(m, `Refused: ${err.message}`, "erro"); }
};

// ---------- entrar com prova ----------
function mostrarResultado(alvo, { res, msProva, raizVault, transporteStellar, erro }) {
  if (erro) { alvo.innerHTML = `<span class="selo erro">REFUSED</span> <span class="erro">${esc(erro)}</span>`; return; }
  const v = res.verificacoes || {};
  const linhas = [];
  if (res.ok) {
    linhas.push(["Pseudonym on this site", `<code>${esc(res.conta.slice(0, 16))}…</code> ${res.novaConta ? "(new account)" : `(returning, ${res.entradas} sign-ins)`}`]);
  } else {
    linhas.push(["Reason", `<span class="erro">${esc(res.motivo)}: ${esc(res.detalhe || "")}</span>`]);
  }
  if (msProva != null) linhas.push(["Proof generated in browser", `${msProva} ms`]);
  if (raizVault) linhas.push(["Vault check: root on Stellar", `${raizVault.conhecida ? "known on-chain" : "NOT known"} (is_known_root, ledger ${raizVault.ledger ?? "?"}) via <b>${esc(transporteStellar)}</b>`]);
  if (v.raiz) linhas.push(["Site check: root", v.raiz.fonte === "registro" ? `known by local registry: ${v.raiz.conhecida}` : `Stellar is_known_root: ${v.raiz.conhecida} (ledger ${v.raiz.ledger ?? "?"})`]);
  if (v.provaLocal) linhas.push(["Site check: proof (snarkjs)", "valid"]);
  if (v.provaStellar) linhas.push(["Site check: on-chain verifier", `${v.provaStellar.aceita ? "accepted" : "refused"} (simulation, ledger ${v.provaStellar.ledger ?? "?"}, ${v.provaStellar.ms ?? "?"} ms)`]);
  linhas.push(["Site calls", "direct (127.0.0.1)"]);
  alvo.innerHTML = `<span class="selo ${res.ok ? "ok" : "erro"}">${res.ok ? "ACCEPTED" : "REFUSED"}</span><dl>${linhas.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join("")}</dl>`;
}

async function entrar(chave, botao, alvo) {
  const site = SITES[chave];
  botao.disabled = true;
  alvo.innerHTML = `<span class="pequeno">Getting challenge…</span>`;
  try {
    const f = fetchAnotado();
    const registro = await json(await f(new URL("/arvore", REGISTRO)));
    const desafio = await json(await f(new URL("/desafio", site.url), { method: "POST" }));
    alvo.innerHTML = `<span class="pequeno">Challenge received. Vault checks the origin it opened (${esc(site.url)}), ${desafio.politicaRaiz === "stellar" ? "checks the root on Stellar, " : ""}then proves…</span>`;
    // leitura publica da Stellar pelo transporte escolhido; guarda o resultado para mostrar
    let raizVault = null;
    const nomeStellar = transporte.nome;
    const stellar = {
      raizNaStellar: async (raiz, o) => {
        raizVault = await raizNaStellar(raiz, { ...o, fetchImpl: fetchAnotado("Stellar RPC is_known_root (vault)") });
        if (raizVault.erro?.startsWith("rpc indisponivel")) throw new Error(`Stellar read failed via ${nomeStellar}. Nothing was sent to the site; try again or switch to Direct.`);
        return raizVault;
      },
    };
    const corpo = await prepararLogin({ cofre, desafio, origemAberta: site.url, registro, stellar });
    alvo.innerHTML = `<span class="pequeno">Proof ready in ${corpo.msProva} ms. Sending to the site…</span>`;
    const r = await f(new URL("/entrar", site.url), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corpo) });
    const res = await json(r);
    ultimaProva = { chave, corpo };
    $("replay").disabled = false;
    $("replay").textContent = `Replay last proof (${site.nome})`;
    mostrarResultado(alvo, { res, msProva: corpo.msProva, raizVault, transporteStellar: nomeStellar });
  } catch (err) {
    mostrarResultado(alvo, { erro: traduzir(err.message) });
  } finally { botao.disabled = false; }
}

/** Mensagens do nucleo vem em portugues; mostra em ingles as mais comuns na demo. */
function traduzir(m) {
  if (/nao esta na lista/.test(m)) return "This identity is not on the list yet. Join with an invite first.";
  if (/nenhuma raiz com esta identidade esta ancorada/.test(m)) return "No list root containing this identity is anchored on Stellar yet (see the anchoring status under Join a list). Clube Mandacaru accepts it; Loja Caju needs an anchored root.";
  if (/possivel phishing/.test(m)) return "Challenge origin differs from the site the vault opened: refused (possible phishing). " + m;
  if (/Failed to fetch/.test(m)) return "Could not reach the server. Is `npm run sites` running?";
  return m;
}

for (const el of document.querySelectorAll(".site")) {
  const b = el.querySelector(".entrar");
  b.onclick = () => entrar(el.dataset.site, b, el.querySelector(".resultado"));
}

$("replay").onclick = async () => {
  if (!ultimaProva) return;
  const site = SITES[ultimaProva.chave];
  const alvo = $("resultado-replay");
  try {
    const r = await fetchAnotado(`${site.nome} /entrar (replay)`)(new URL("/entrar", site.url), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(ultimaProva.corpo) });
    const res = await json(r);
    alvo.innerHTML = res.ok
      ? `<span class="selo erro">UNEXPECTED</span> the site accepted a replayed proof`
      : `<span class="selo ok">REPLAY REFUSED</span> ${esc(site.nome)}: ${res.motivo === "desafio" ? "challenge unknown or already used (single-use)" : esc(res.motivo)} <span class="pequeno">(site said: ${esc(res.detalhe || res.motivo)})</span>`;
  } catch (err) { alvo.innerHTML = `<span class="erro">${esc(err.message)}</span>`; }
};

// ---------- senhas de sites comuns ----------
function desenharSenhas() {
  const ul = $("lista-senhas");
  ul.innerHTML = "";
  if (!cofre.dados.senhas.length) { ul.innerHTML = `<li class="pequeno">No saved passwords yet (use fictitious ones).</li>`; return; }
  cofre.dados.senhas.forEach((s) => {
    const li = document.createElement("li");
    const span = document.createElement("span");
    const mascarada = `${s.site} · ${s.usuario} · ${"•".repeat(Math.min(s.senha.length, 12))}`;
    span.textContent = mascarada;
    const ver = document.createElement("button"); ver.className = "secundario"; ver.textContent = "show";
    ver.onclick = () => { const v = ver.textContent === "show"; span.textContent = v ? `${s.site} · ${s.usuario} · ${s.senha}` : mascarada; ver.textContent = v ? "hide" : "show"; };
    const copiar = document.createElement("button"); copiar.className = "secundario"; copiar.textContent = "copy";
    copiar.onclick = async () => { try { await navigator.clipboard.writeText(s.senha); copiar.textContent = "copied"; } catch { copiar.textContent = "failed"; } setTimeout(() => (copiar.textContent = "copy"), 1500); };
    li.append(span, ver, copiar);
    ul.append(li);
  });
}

$("form-senha").onsubmit = async (e) => {
  e.preventDefault();
  await cofre.guardarSenha({ site: $("s-site").value.trim(), usuario: $("s-usuario").value.trim(), senha: $("s-senha").value });
  $("s-site").value = $("s-usuario").value = $("s-senha").value = "";
  desenharSenhas();
};

// Véu: mostra se esta disponivel (sem conectar)
import("@veu/core").then((m) => { if (m.ausente || !m.createVeuFetch) { const o = $("transporte").querySelector("option[value=veu]"); o.textContent = "Véu (not installed)"; o.disabled = true; } }).catch(() => {});

telaCadeado();
