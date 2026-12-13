// Testes rapidos (sem rede) das pecas novas: cripto isomorfica, armazem, limite, revogacao, cofre v1 antigo.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Cofre, armazemMemoria, cifrarCofre, decifrarCofre } from "../lib/cofre.mjs";
import { criarLimitador } from "../lib/limite.mjs";
import { Registro } from "../lib/registro.mjs";
import { criarSite } from "../lib/site.mjs";
import { prepararLogin } from "../lib/cliente.mjs";
import { encerrar } from "../lib/zk.mjs";
import { TEST_MEMBERS, commitment, testMember } from "../lib/tree.mjs";

after(encerrar);
const SENHA = "senha-ficticia-de-teste-123";

test("cripto: ida e volta; senha errada falha", async () => {
  const arq = await cifrarCofre({ a: 1 }, SENHA);
  assert.deepEqual(await decifrarCofre(arq, SENHA), { a: 1 });
  await assert.rejects(decifrarCofre(arq, "outra-senha-errada"), /senha mestra errada/);
});

test("cofre gravado pela versao node:crypto (v1) abre com a nova", async () => {
  const bruto = readFileSync(new URL("./fixtures/cofre-v1-node-crypto.json", import.meta.url), "utf8");
  const c = await Cofre.abrir({ ler: () => bruto, gravar: () => {}, existe: () => true }, SENHA);
  assert.equal(c.senhaDe("exemplo.test").usuario, "ana.ficticia");
  assert.equal(c.compromisso, commitment(testMember(3)));
});

test("armazem em memoria: criar, nao sobrescrever, reabrir", async () => {
  const a = armazemMemoria();
  const c = await Cofre.criar(a, SENHA);
  await assert.rejects(Cofre.criar(a, SENHA), /ja existe/);
  assert.equal((await Cofre.abrir(a, SENHA)).compromisso, c.compromisso);
});

test("limite por chave: passa ate max, depois recusa; janela nova libera", () => {
  const t = { v: 0 }, l = criarLimitador({ max: 2, janelaMs: 1000, agora: () => t.v });
  assert.deepEqual([l.permitir("ip"), l.permitir("ip"), l.permitir("ip")], [true, true, false]);
  t.v = 1000; assert.equal(l.permitir("ip"), true);
});

test("teto de desafios pendentes", () => {
  const s = criarSite({ nome: "x", origem: "http://127.0.0.1:1", politicaRaiz: "registro", maxDesafios: 2 });
  s.novoDesafio(); s.novoDesafio();
  assert.throws(() => s.novoDesafio(), /muitos desafios/);
});

test("revogacao: membro revogado nao entra; raizes antigas deixam de valer; outro membro entra", async () => {
  const reg = new Registro({ folhasIniciais: TEST_MEMBERS.map(commitment) });
  const site = criarSite({ nome: "M", origem: "http://127.0.0.1:4102", politicaRaiz: "registro", registroConhece: (r) => reg.conhece(r) });
  const cofre = (i) => Cofre.criar(armazemMemoria(), SENHA, { identidade: { secret: String(testMember(i).secret), trapdoor: String(testMember(i).trapdoor) } });
  const ana = await cofre(3), bia = await cofre(4);
  const corpoVelho = await prepararLogin({ cofre: ana, desafio: site.novoDesafio(), origemAberta: site.origem, registro: reg.publico() });
  const raizVelha = reg.raiz();
  reg.revogar({ compromisso: ana.compromisso.toString() });
  assert.equal(reg.conhece(raizVelha), false);
  assert.equal((await site.entrar(corpoVelho)).motivo, "raiz", "prova com raiz anterior a revogacao e recusada");
  await assert.rejects(prepararLogin({ cofre: ana, desafio: site.novoDesafio(), origemAberta: site.origem, registro: reg.publico() }), /nao esta na lista/);
  const ok = await site.entrar(await prepararLogin({ cofre: bia, desafio: site.novoDesafio(), origemAberta: site.origem, registro: reg.publico() }));
  assert.equal(ok.ok, true);
});
