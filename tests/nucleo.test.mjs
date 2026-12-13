// Testes rapidos (sem rede) das pecas novas: cripto isomorfica, armazem, limite, revogacao, cofre v1 antigo.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Cofre, armazemMemoria, cifrarCofre, decifrarCofre, cifrarComChave, derivarChave, KDF } from "../lib/cofre.mjs";
import { criarLimitador } from "../lib/limite.mjs";
import { Registro } from "../lib/registro.mjs";
import { criarSite, MAX_EVENTOS } from "../lib/site.mjs";
import { chaveDoLimite } from "../sites/server.mjs";
import { politicaCofre, politicaCombinado, hashesDosScripts } from "../web/csp.mjs";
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

test("cofre criado com outra kdf continua abrindo depois de salvar (grava os parametros usados, nao o padrao)", async () => {
  const kdf = { nome: "scrypt", N: 1 << 15, r: 8, p: 1 }, sal = new Uint8Array(16).fill(7);
  assert.notEqual(kdf.N, KDF.N);
  const dados = { identidade: { secret: "1", trapdoor: "2" }, cadastros: [], senhas: [] };
  const armazem = armazemMemoria();
  armazem.gravar(JSON.stringify(cifrarComChave(dados, await derivarChave(SENHA, sal, kdf), sal, kdf)));
  const c = await Cofre.abrir(armazem, SENHA);
  await c.guardarSenha({ site: "exemplo.test", usuario: "ana.ficticia", senha: "SenhaFicticia!9" }); // regrava o arquivo
  assert.deepEqual(JSON.parse(armazem.ler()).kdf, kdf, "o arquivo guarda a kdf com que a chave foi derivada");
  assert.equal((await Cofre.abrir(armazem, SENHA)).senhaDe("exemplo.test").usuario, "ana.ficticia");
});

test("limite por IP: URL inventada nao cria chave nova (um IP nao enche a tabela)", () => {
  assert.equal(chaveDoLimite("1.2.3.4", "/entrar"), "1.2.3.4|/entrar");
  assert.notEqual(chaveDoLimite("1.2.3.4", "/entrar"), chaveDoLimite("1.2.3.4", "/desafio"));
  const chaves = new Set(Array.from({ length: 1000 }, (_, i) => chaveDoLimite("1.2.3.4", "/inventada-" + i)));
  assert.deepEqual([...chaves], ["1.2.3.4|outra"]);
  const lim = criarLimitador({ max: 5, maxChaves: 10 });
  for (let i = 0; i < 1000; i++) lim.permitir(chaveDoLimite("1.2.3.4", "/x" + i + "?y=" + i));
  assert.equal(lim.tamanho, 1);
  assert.equal(lim.permitir(chaveDoLimite("5.6.7.8", "/entrar")), true, "outro visitante continua entrando");
});

test("site: prova invalida e recusada sem chamar a Stellar; o log de tentativas tem teto", async () => {
  let chamadas = 0;
  const stellar = { raizNaStellar: async () => { chamadas++; return { ok: true, conhecida: true, ledger: 0 }; }, verificarNaStellar: async () => { chamadas++; return { ok: true, aceita: true, ledger: 0 }; } };
  const reg = new Registro({ folhasIniciais: TEST_MEMBERS.map(commitment) });
  const site = criarSite({ nome: "C", origem: "http://127.0.0.1:4101", politicaRaiz: "stellar", verificarStellar: true, stellar });
  const cofre = await Cofre.criar(armazemMemoria(), SENHA, { identidade: { secret: String(testMember(3).secret), trapdoor: String(testMember(3).trapdoor) } });
  const corpo = await prepararLogin({ cofre, desafio: site.novoDesafio(), origemAberta: site.origem, registro: reg.publico(), stellar });
  chamadas = 0; // o cofre tambem consulta a raiz ao preparar; aqui conta so o site
  const ruim = structuredClone(corpo);
  ruim.proof.pi_a[0] = ruim.proof.pi_a[0] === "1" ? "2" : "1";
  const res = await site.entrar(ruim);
  assert.equal(res.ok, false);
  assert.equal(res.motivo, "prova");
  assert.equal(chamadas, 0, "nenhuma chamada a Stellar para prova invalida");
  for (let i = 0; i < MAX_EVENTOS + 50; i++) await site.entrar({ desafioId: "nao-existe" });
  assert.equal(site.eventos.length, MAX_EVENTOS);
});

test("CSP da pagina do cofre: sem script nem estilo dentro do HTML, sem eval; a pagina cabe na politica", () => {
  const p = politicaCofre();
  assert.match(p, /script-src 'self' 'wasm-unsafe-eval';/);
  assert.match(p, /style-src 'self';/);
  assert.ok(!/unsafe-inline|'unsafe-eval'/.test(p), "nada de unsafe-inline nem unsafe-eval");
  assert.ok(!/ ws:/.test(p) && / ws:/.test(politicaCofre({ dev: true })), "ws: so em desenvolvimento");
  const html = readFileSync(new URL("../web/index.html", import.meta.url), "utf8");
  assert.deepEqual(hashesDosScripts(html), [], "web/index.html nao pode ter <script> sem src");
  assert.ok(!/\sstyle=|<style[\s>]|\son[a-z]+=/i.test(html), "web/index.html nao pode ter style=, <style> nem on...=");
  assert.equal(hashesDosScripts("<script>a()</script><script src=x.js></script>").length, 1);
});

test("CSP calcula o mesmo hash para finais de linha LF, CRLF e CR", () => {
  const html = "<script>primeira()\nsegunda()</script><script>terceira()\nquarta()</script>";
  assert.deepEqual(hashesDosScripts(html.replace(/\n/g, "\r\n")), hashesDosScripts(html));
  assert.deepEqual(hashesDosScripts(html.replace(/\n/g, "\r")), hashesDosScripts(html));
});

test("CSP da pagina do Combinado: so os dois scripts da propria pagina, sem rede e sem arquivo de fora", () => {
  const html = readFileSync(new URL("../combinado/index.html", import.meta.url), "utf8");
  const p = politicaCombinado(html);
  assert.equal(hashesDosScripts(html).length, 2);
  assert.match(p, /default-src 'none';/);
  assert.match(p, /script-src 'sha256-[^']+' 'sha256-[^']+';/);
  assert.match(p, /connect-src 'none';/);
  assert.ok(!/script-src[^;]*unsafe/.test(p), "script so por sha256");
  assert.ok(!/\son[a-z]+=|<script[^>]*\ssrc=|<link\s|fetch\(|XMLHttpRequest|url\((?!data:)/i.test(html), "a pagina nao pode ter on...=, script de fora, <link> nem chamada de rede");
});
