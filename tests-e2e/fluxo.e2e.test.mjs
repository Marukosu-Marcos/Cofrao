// End-to-end over real HTTP: registry + two sites started in-process (subirTudo) on non-default ports.
// Mandacaru (registry root policy) runs offline. Loja Caju needs Stellar testnet (read-only simulation):
// those steps run only with E2E_STELLAR=1 and are skipped otherwise.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { subirTudo } from "../sites/server.mjs";
import { Cofre } from "../lib/cofre.mjs";
import { armazemArquivo } from "../lib/armazem-arquivo.mjs";
import { cadastrar, entrarNoSite, prepararLogin } from "../lib/cliente.mjs";
import { encerrar } from "../lib/zk.mjs";
import { testMember, buildTree } from "../lib/tree.mjs";

const STELLAR = process.env.E2E_STELLAR === "1";
const SEM_STELLAR = STELLAR ? false : "set E2E_STELLAR=1 (needs Stellar testnet RPC)";
const SENHA = "fictional-master-password-e2e";
const dir = mkdtempSync(path.join(tmpdir(), "cofrao-e2e-"));
let s, novo, membro;
const TOKEN = "e2e-admin-token-" + Math.random().toString(36).slice(2);

const arq = (n) => armazemArquivo(path.join(dir, n));
const getJson = async (u) => (await fetch(u)).json();
const postJson = async (u, corpo) => { const r = await fetch(u, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corpo) }); return { status: r.status, ...(await r.json()) }; };
async function corpoDeLogin(cofre, urlSite, { origemAberta = urlSite } = {}) {
  const registro = await getJson(s.urls.registro + "/arvore");
  const desafio = await (await fetch(urlSite + "/desafio", { method: "POST" })).json();
  return prepararLogin({ cofre, desafio, origemAberta, registro });
}

before(async () => {
  s = await subirTudo({ portas: [4310, 4311, 4312], ancorarStellar: false, tokenAdmin: TOKEN });
  const m = testMember(3);
  membro = await Cofre.criar(arq("membro.json"), SENHA, { identidade: { secret: String(m.secret), trapdoor: String(m.trapdoor) } });
});
after(async () => { await s?.fechar(); await encerrar(); });

test("vault: created in a temp file, wrong master password cannot open it", async () => {
  novo = await Cofre.criar(arq("novo.json"), SENHA);
  await assert.rejects(Cofre.abrir(arq("novo.json"), "not-the-right-password"), /senha mestra errada/);
  const reaberto = await Cofre.abrir(arq("novo.json"), SENHA);
  assert.equal(reaberto.compromisso, novo.compromisso);
});

test("unregistered identity cannot prove", async () => {
  await assert.rejects(entrarNoSite({ cofre: novo, urlSite: s.urls.mandacaru, urlRegistro: s.urls.registro }), /nao esta na lista/);
});

test("registration with invite; invite is single-use", async () => {
  const r = await cadastrar({ cofre: novo, urlRegistro: s.urls.registro, convite: "CONVITE-DEMO-1" });
  assert.equal(r.indice, 16);
  const outro = await Cofre.criar(arq("outro.json"), SENHA);
  await assert.rejects(cadastrar({ cofre: outro, urlRegistro: s.urls.registro, convite: "CONVITE-DEMO-1" }), /convite/);
});

test("new member signs in to Mandacaru; second login keeps the same pseudonym", async () => {
  const a = await entrarNoSite({ cofre: novo, urlSite: s.urls.mandacaru, urlRegistro: s.urls.registro });
  const b = await entrarNoSite({ cofre: novo, urlSite: s.urls.mandacaru, urlRegistro: s.urls.registro });
  assert.equal(a.ok, true); assert.equal(a.novaConta, true);
  assert.equal(b.ok, true); assert.equal(b.novaConta, false);
  assert.equal(a.conta, b.conta);
});

test("replay of the same proof is refused", async () => {
  const corpo = await corpoDeLogin(novo, s.urls.mandacaru);
  assert.equal((await postJson(s.urls.mandacaru + "/entrar", corpo)).ok, true);
  const r = await postJson(s.urls.mandacaru + "/entrar", corpo);
  assert.deepEqual([r.status, r.ok, r.motivo], [401, false, "desafio"]);
});

test("phishing: challenge relayed by another origin is refused by the vault and by the site", async () => {
  await assert.rejects(corpoDeLogin(novo, s.urls.mandacaru, { origemAberta: "http://127.0.0.1:4666" }), /phishing/);
  // vault fooled into proving for the phishing origin with the real challenge: real site refuses
  const registro = await getJson(s.urls.registro + "/arvore");
  const d = await (await fetch(s.urls.mandacaru + "/desafio", { method: "POST" })).json();
  const corpo = await prepararLogin({ cofre: novo, desafio: { ...d, origem: "http://127.0.0.1:4666" }, origemAberta: "http://127.0.0.1:4666", registro });
  const r = await postJson(s.urls.mandacaru + "/entrar", corpo);
  assert.deepEqual([r.ok, r.motivo], [false, "escopo"]);
});

test("expired challenge is refused", async () => {
  const corpo = await corpoDeLogin(novo, s.urls.mandacaru);
  // subirTudo has no clock/TTL option, so expire the challenge server-side directly
  const original = Date.now;
  Date.now = () => original() + 10 * 60_000;
  try {
    const r = await postJson(s.urls.mandacaru + "/entrar", corpo);
    assert.deepEqual([r.ok, r.motivo], [false, "expirado"]);
  } finally { Date.now = original; }
});

test("revoked member is refused (registry-policy site)", async () => {
  const sem = await fetch(s.urls.registro + "/revogar", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ compromisso: novo.compromisso.toString() }) });
  assert.notEqual(sem.status, 200, "without the admin bearer token /revogar must not work");
  const r = await fetch(s.urls.registro + "/revogar", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${TOKEN}` }, body: JSON.stringify({ compromisso: novo.compromisso.toString() }) });
  assert.equal(r.status, 200);
  await assert.rejects(entrarNoSite({ cofre: novo, urlSite: s.urls.mandacaru, urlRegistro: s.urls.registro }), /nao esta na lista/);
  // proof against the pre-revocation root is refused by the site
  const folhas = [...(await getJson(s.urls.registro + "/arvore")).folhas];
  folhas[16] = novo.compromisso.toString();
  const raizVelha = buildTree(folhas.map(BigInt)).root.toString();
  const d = await (await fetch(s.urls.mandacaru + "/desafio", { method: "POST" })).json();
  const corpo = await prepararLogin({ cofre: novo, desafio: d, origemAberta: s.urls.mandacaru, registro: { folhas, raiz: raizVelha, historico: [{ n: folhas.length, raiz: raizVelha }] } });
  const res = await postJson(s.urls.mandacaru + "/entrar", corpo);
  assert.deepEqual([res.ok, res.motivo], [false, "raiz"]);
});

test("same identity: pseudonyms differ across sites (Caju via Stellar testnet)", { skip: SEM_STELLAR }, async () => {
  const caju = await entrarNoSite({ cofre: membro, urlSite: s.urls.caju, urlRegistro: s.urls.registro });
  const manda = await entrarNoSite({ cofre: membro, urlSite: s.urls.mandacaru, urlRegistro: s.urls.registro });
  assert.equal(caju.ok, true, JSON.stringify(caju)); assert.equal(manda.ok, true);
  assert.notEqual(caju.conta, manda.conta);
  const again = await entrarNoSite({ cofre: membro, urlSite: s.urls.caju, urlRegistro: s.urls.registro });
  assert.equal(again.conta, caju.conta);
});
