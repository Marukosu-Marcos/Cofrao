// Testes locais (sem rede): a Stellar e substituida por um duble que imita o contrato real
// (conhece so a raiz dos 16 membros de teste). O teste com a Stellar de verdade esta em tests-rede/.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Cofre } from "../lib/cofre.mjs";
import { armazemArquivo } from "../lib/armazem-arquivo.mjs";
import { Registro } from "../lib/registro.mjs";
import { criarSite } from "../lib/site.mjs";
import { prepararLogin } from "../lib/cliente.mjs";
import { verificarLocal, encerrar } from "../lib/zk.mjs";
import { TEST_MEMBERS, commitment, buildTree, testMember } from "../lib/tree.mjs";

after(encerrar);

const RAIZ_ON_CHAIN = buildTree(TEST_MEMBERS.map(commitment)).root;
const stellarFalsa = {
  raizNaStellar: async (r) => ({ ok: true, conhecida: BigInt(r) === RAIZ_ON_CHAIN, ledger: 0 }),
  verificarNaStellar: async (p, s) => { const a = await verificarLocal(p, s); return { ok: true, aceita: a, ledger: 0 }; },
};
const dir = mkdtempSync(path.join(tmpdir(), "cofre-zk-"));
const SENHA = "senha-ficticia-de-teste-123";

function cenario() {
  const registro = new Registro({ convites: ["C1"], folhasIniciais: TEST_MEMBERS.map(commitment) });
  const relogio = { t: 1_000_000 };
  const comum = { stellar: stellarFalsa, agora: () => relogio.t };
  const caju = criarSite({ nome: "Caju", origem: "http://127.0.0.1:4101", politicaRaiz: "stellar", verificarStellar: true, ...comum });
  const manda = criarSite({ nome: "Mandacaru", origem: "http://127.0.0.1:4102", politicaRaiz: "registro", registroConhece: (r) => registro.conhece(r), ...comum });
  return { registro, caju, manda, relogio };
}
let n = 0;
const cofreDeTeste = (i) => Cofre.criar(armazemArquivo(path.join(dir, `c${n++}.json`)), SENHA, { identidade: { secret: String(testMember(i).secret), trapdoor: String(testMember(i).trapdoor) } });

async function loginEm(site, cofre, registro, { origemAberta = site.origem, desafio = site.novoDesafio() } = {}) {
  const corpo = await prepararLogin({ cofre, desafio, origemAberta, registro: registro.publico(), stellar: stellarFalsa });
  return { corpo, res: await site.entrar(corpo) };
}

test("cofre: cifrado em disco, senha errada nao abre, nada do segredo em claro", async () => {
  const arq = path.join(dir, "cofre-cripto.json");
  const c = await Cofre.criar(armazemArquivo(arq), SENHA);
  await c.guardarSenha({ site: "exemplo.test", usuario: "ana.ficticia", senha: "SenhaFicticia!9" });
  const bruto = readFileSync(arq, "utf8");
  assert.ok(!bruto.includes(c.dados.identidade.secret));
  assert.ok(!bruto.includes("SenhaFicticia!9"));
  await assert.rejects(Cofre.abrir(armazemArquivo(arq), "outra-senha-qualquer"), /senha mestra errada/);
  assert.equal((await Cofre.abrir(armazemArquivo(arq), SENHA)).senhaDe("exemplo.test").usuario, "ana.ficticia");
  await assert.rejects(Cofre.criar(armazemArquivo(path.join(dir, "curta.json")), "curta"), /12\+/);
});

test("login nos dois sites: conta nova, pseudonimo estavel no mesmo site e diferente entre sites", async () => {
  const { registro, caju, manda } = cenario();
  const cofre = await cofreDeTeste(3);
  const a1 = (await loginEm(caju, cofre, registro)).res;
  const a2 = (await loginEm(caju, cofre, registro)).res;
  const b1 = (await loginEm(manda, cofre, registro)).res;
  assert.equal(a1.ok, true); assert.equal(a1.novaConta, true);
  assert.equal(a2.ok, true); assert.equal(a2.novaConta, false); assert.equal(a2.entradas, 2);
  assert.equal(a1.conta, a2.conta);
  assert.equal(b1.ok, true);
  assert.notEqual(a1.conta, b1.conta, "mesma pessoa, sites diferentes: pseudonimos nao ligaveis");
  assert.equal(a1.verificacoes.raiz.fonte, "stellar:is_known_root");
  assert.equal(a1.verificacoes.provaStellar.aceita, true);
});

test("replay: a mesma prova reenviada e recusada (desafio de uso unico)", async () => {
  const { registro, caju } = cenario();
  const { corpo, res } = await loginEm(caju, await cofreDeTeste(4), registro);
  assert.equal(res.ok, true);
  const de_novo = await caju.entrar(corpo);
  assert.deepEqual([de_novo.ok, de_novo.motivo], [false, "desafio"]);
});

test("prova feita para o site A nao serve no site B", async () => {
  const { registro, caju, manda } = cenario();
  const cofre = await cofreDeTeste(5);
  const dB = manda.novoDesafio();
  // atacante (ou site A malicioso) tenta usar no B uma prova gerada para A, com o id do desafio de B
  const corpoA = await prepararLogin({ cofre, desafio: { ...dB, origem: caju.origem, politicaRaiz: "registro" }, origemAberta: caju.origem, registro: registro.publico() });
  const r = await manda.entrar({ ...corpoA, desafioId: dB.id });
  assert.deepEqual([r.ok, r.motivo], [false, "escopo"]);
});

test("prova para outro desafio do mesmo site e recusada (signal amarrado ao desafio)", async () => {
  const { registro, caju } = cenario();
  const cofre = await cofreDeTeste(6);
  const d1 = caju.novoDesafio(), d2 = caju.novoDesafio();
  const corpo1 = await prepararLogin({ cofre, desafio: d1, origemAberta: caju.origem, registro: registro.publico(), stellar: stellarFalsa });
  const r = await caju.entrar({ ...corpo1, desafioId: d2.id });
  assert.deepEqual([r.ok, r.motivo], [false, "signal"]);
});

test("sinais publicos adulterados: a prova nao verifica", async () => {
  const { registro, manda } = cenario();
  const cofre = await cofreDeTeste(7);
  const d = manda.novoDesafio();
  const corpo = await prepararLogin({ cofre, desafio: d, origemAberta: manda.origem, registro: registro.publico() });
  const torto = [...corpo.publicSignals]; torto[1] = (BigInt(torto[1]) + 1n).toString(); // outro pseudonimo
  const r = await manda.entrar({ ...corpo, publicSignals: torto });
  assert.deepEqual([r.ok, r.motivo], [false, "prova"]);
});

test("desafio expirado e recusado", async () => {
  const { registro, manda, relogio } = cenario();
  const d = manda.novoDesafio();
  const corpo = await prepararLogin({ cofre: await cofreDeTeste(8), desafio: d, origemAberta: manda.origem, registro: registro.publico() });
  relogio.t += 121_000;
  const r = await manda.entrar(corpo);
  assert.deepEqual([r.ok, r.motivo], [false, "expirado"]);
});

test("phishing: cofre recusa desafio que diz ser de outra origem", async () => {
  const { registro, caju } = cenario();
  // site falso em :4666 repassa o desafio do Caju; o cofre abriu :4666
  await assert.rejects(prepararLogin({ cofre: await cofreDeTeste(9), desafio: caju.novoDesafio(), origemAberta: "http://127.0.0.1:4666", registro: registro.publico() }), /possivel phishing/);
});

test("cadastro: so o compromisso vai ao registro; convite de uso unico; quem nao esta na lista nao prova", async () => {
  const { registro, caju, manda } = cenario();
  const novo = await Cofre.criar(armazemArquivo(path.join(dir, "novo.json")), SENHA);
  await assert.rejects(prepararLogin({ cofre: novo, desafio: manda.novoDesafio(), origemAberta: manda.origem, registro: registro.publico() }), /nao esta na lista/);
  const r = registro.cadastrar({ convite: "C1", compromisso: novo.compromisso.toString() });
  assert.equal(r.indice, 16);
  assert.throws(() => registro.cadastrar({ convite: "C1", compromisso: "123" }), /convite/);
  const ok = (await loginEm(manda, novo, registro)).res;
  assert.equal(ok.ok, true, "site com lista do registro aceita o novo membro");
  // Caju so aceita raiz ancorada na Stellar; a raiz com o novo membro nao esta la
  await assert.rejects(loginEm(caju, novo, registro), /ancorada na Stellar/);
  // membro antigo continua entrando no Caju: o cofre escolhe a raiz antiga (16 folhas), que esta na Stellar
  const velho = (await loginEm(caju, await cofreDeTeste(10), registro)).res;
  assert.equal(velho.ok, true);
});
