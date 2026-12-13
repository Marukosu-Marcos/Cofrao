// Demonstracao no navegador (lib/sites-na-pagina.mjs): o registro e os dois sites respondem dentro da pagina,
// pelas mesmas chamadas HTTP que o cofre web faz. Sem rede: a Stellar e o duble de tests/login.test.mjs.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { Cofre, armazemMemoria } from "../lib/cofre.mjs";
import { criarSitesNaPagina, ORIGENS, CHAVE_ESTADO } from "../lib/sites-na-pagina.mjs";
import { prepararLogin } from "../lib/cliente.mjs";
import { verificarLocal, encerrar } from "../lib/zk.mjs";
import { TEST_MEMBERS, commitment, buildTree, testMember } from "../lib/tree.mjs";

after(encerrar);

const RAIZ_ON_CHAIN = buildTree(TEST_MEMBERS.map(commitment)).root;
const stellar = {
  raizNaStellar: async (r) => ({ ok: true, conhecida: BigInt(r) === RAIZ_ON_CHAIN, ledger: 0 }),
  verificarNaStellar: async (p, s) => { const a = await verificarLocal(p, s); return { ok: true, aceita: a, ledger: 0 }; },
};
const SENHA = "senha-ficticia-de-teste-123";
function navegador() { // localStorage de mentira
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k), m };
}
const json = { "content-type": "application/json" };
const post = (f, url, corpo) => f(url, { method: "POST", headers: json, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
/** Login completo pelas mesmas rotas que web/main.js usa. */
async function entrar(f, chave, cofre) {
  const registro = await (await f(new URL("/arvore", ORIGENS.registro))).json();
  const desafio = await (await post(f, new URL("/desafio", ORIGENS[chave]))).json();
  const corpo = await prepararLogin({ cofre, desafio, origemAberta: ORIGENS[chave], registro, stellar });
  const r = await post(f, new URL("/entrar", ORIGENS[chave]), corpo);
  return { status: r.status, corpo, res: await r.json() };
}

test("demonstracao no navegador: so os tres enderecos locais sao simulados; o resto segue para a rede", async () => {
  const fora = [];
  const demo = criarSitesNaPagina({ stellar, fetchOriginal: async (u) => { fora.push(String(u)); return new Response("{}"); } });
  await demo.fetch("https://soroban-testnet.stellar.org", { method: "POST", body: "{}" });
  await demo.fetch("http://127.0.0.1:4199/zk/main.wasm");
  assert.deepEqual(fora, ["https://soroban-testnet.stellar.org", "http://127.0.0.1:4199/zk/main.wasm"]);
  const arvore = await demo.fetch(`${ORIGENS.registro}/arvore`);
  assert.equal(arvore.headers.get("x-cofrao-demo"), "simulado-na-pagina");
  const a = await arvore.json();
  assert.equal(a.folhas.length, 16); assert.equal(a.ancoragem.ok, true); assert.equal(a.stellar.rede, "testnet");
  assert.equal((await demo.fetch(`${ORIGENS.caju}/nada`)).status, 404);
  assert.equal((await post(demo.fetch, `${ORIGENS.registro}/revogar`, { compromisso: a.folhas[0] })).status, 404, "sem rota de administrador");
  assert.equal((await post(demo.fetch, `${ORIGENS.registro}/cadastro`, { convite: "CONVITE-ERRADO", compromisso: "5" })).status, 400);
  assert.equal((await demo.fetch(`${ORIGENS.registro}/cadastro`, { method: "POST", body: "x".repeat(70_000) })).status, 400);
  assert.equal(fora.length, 2);
});

test("demonstracao no navegador: convite, login, volta a mesma conta depois de recarregar a pagina e recomeco", async () => {
  const nav = navegador();
  let demo = criarSitesNaPagina({ armazenamento: nav, stellar, fetchOriginal: async () => { throw new Error("nao devia sair da pagina"); } });
  const novo = await Cofre.criar(armazemMemoria(), SENHA);
  const demo3 = await Cofre.criar(armazemMemoria(), SENHA, { identidade: { secret: String(testMember(3).secret), trapdoor: String(testMember(3).trapdoor) } });

  const cad = await post(demo.fetch, `${ORIGENS.registro}/cadastro`, { convite: "CONVITE-DEMO-1", compromisso: novo.compromisso.toString() });
  assert.equal(cad.status, 200);
  const c = await cad.json();
  assert.equal(c.indice, 16); assert.equal(c.ancoragem.ok, false, "sem ancoragem: nenhuma chave na pagina");
  assert.equal((await post(demo.fetch, `${ORIGENS.registro}/cadastro`, { convite: "CONVITE-DEMO-1", compromisso: "12345" })).status, 400, "convite de uso unico");

  const m1 = await entrar(demo.fetch, "mandacaru", novo);
  assert.equal(m1.status, 200); assert.equal(m1.res.novaConta, true);
  const copiada = await post(demo.fetch, `${ORIGENS.mandacaru}/entrar`, m1.corpo);
  assert.equal(copiada.status, 401); assert.equal((await copiada.json()).motivo, "desafio");
  const c1 = await entrar(demo.fetch, "caju", demo3);
  assert.equal(c1.status, 200); assert.equal(c1.res.verificacoes.provaStellar.aceita, true);
  assert.notEqual(c1.res.conta, (await entrar(demo.fetch, "mandacaru", demo3)).res.conta, "pseudonimos diferentes por site");

  // guardado no navegador: so dados publicos (compromisso e pseudonimos), nunca o segredo
  const guardado = nav.getItem(CHAVE_ESTADO);
  assert.ok(guardado.includes(novo.compromisso.toString()));
  assert.ok(!guardado.includes(novo.dados.identidade.secret) && !guardado.includes(novo.dados.identidade.trapdoor));

  demo = criarSitesNaPagina({ armazenamento: nav, stellar }); // pagina recarregada
  assert.equal((await (await demo.fetch(`${ORIGENS.registro}/arvore`)).json()).folhas.length, 17, "continua na lista");
  const m2 = await entrar(demo.fetch, "mandacaru", novo);
  assert.equal(m2.status, 200); assert.equal(m2.res.novaConta, false); assert.equal(m2.res.entradas, 2); assert.equal(m2.res.conta, m1.res.conta);
  const c2 = await entrar(demo.fetch, "caju", demo3);
  assert.equal(c2.res.novaConta, false); assert.equal(c2.res.conta, c1.res.conta);

  nav.setItem(CHAVE_ESTADO, "{isto nao e json"); // estado estragado: comeca do zero, sem quebrar a pagina
  assert.equal(criarSitesNaPagina({ armazenamento: nav, stellar }).registro.folhas.length, 16);
  nav.setItem(CHAVE_ESTADO, JSON.stringify({ cadastros: [{ convite: "CONVITE-DEMO-9", compromisso: "7" }], contas: { caju: [["<script>", { entradas: 1 }], 5], mandacaru: "x" } }));
  const sujo = criarSitesNaPagina({ armazenamento: nav, stellar });
  assert.equal(sujo.registro.folhas.length, 16); assert.equal(sujo.sites.caju.contas.size, 0);

  demo.recomecar();
  assert.equal(nav.getItem(CHAVE_ESTADO), null);
  demo = criarSitesNaPagina({ armazenamento: nav, stellar });
  assert.equal(demo.registro.folhas.length, 16);
  assert.equal((await post(demo.fetch, `${ORIGENS.registro}/cadastro`, { convite: "CONVITE-DEMO-1", compromisso: novo.compromisso.toString() })).status, 200, "convites de volta");
  assert.equal((await entrar(demo.fetch, "mandacaru", novo)).res.conta, m1.res.conta, "mesmo pseudonimo depois de recomecar");
});
