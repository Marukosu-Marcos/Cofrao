// Mesma pessoa, mesma senha mestra, mesma conta: depois de trancar e reabrir, depois de reiniciar o navegador
// (aqui: um Cofre novo lido do arquivo em disco), depois de restaurar a copia de seguranca em outro navegador
// e depois de reiniciar os sites. So a prova copiada e recusada.
// Sem rede: a Stellar e o mesmo duble de tests/login.test.mjs (conhece so a raiz dos 16 membros de teste).
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Cofre, armazemMemoria } from "../lib/cofre.mjs";
import { armazemArquivo } from "../lib/armazem-arquivo.mjs";
import { exportarCopia, restaurarCopia, conferirCopia, nomeDaCopia, TAMANHO_MAX } from "../lib/backup.mjs";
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
const dir = mkdtempSync(path.join(tmpdir(), "cofrao-recuperacao-"));
const SENHA = "senha-ficticia-de-teste-123";
const membro3 = () => ({ secret: String(testMember(3).secret), trapdoor: String(testMember(3).trapdoor) });

/** Registro e sites novos, como depois de `npm run sites` (tudo em memoria, convites de volta). */
function subirSites() {
  const registro = new Registro({ convites: ["CONVITE-DEMO-1"], folhasIniciais: TEST_MEMBERS.map(commitment) });
  const caju = criarSite({ nome: "Caju", origem: "http://127.0.0.1:4101", politicaRaiz: "stellar", verificarStellar: true, stellar: stellarFalsa });
  const manda = criarSite({ nome: "Mandacaru", origem: "http://127.0.0.1:4102", politicaRaiz: "registro", registroConhece: (r) => registro.conhece(r), stellar: stellarFalsa });
  return { registro, caju, manda };
}
async function entrar(site, cofre, registro) {
  const corpo = await prepararLogin({ cofre, desafio: site.novoDesafio(), origemAberta: site.origem, registro: registro.publico(), stellar: stellarFalsa });
  return { corpo, res: await site.entrar(corpo) };
}

test("copia de seguranca: arquivo cifrado, restaura em outro armazem e abre com a mesma senha mestra", async () => {
  const origem = armazemMemoria(), destino = armazemMemoria();
  const cofre = await Cofre.criar(origem, SENHA);
  await cofre.guardarSenha({ site: "exemplo.test", usuario: "ana.ficticia", senha: "SenhaFicticia!9" });
  const { nome, conteudo } = await exportarCopia(origem, { data: new Date(2026, 11, 13) });
  assert.equal(nome, "cofrao-zk-copia-2026-12-13.json");
  assert.equal(nomeDaCopia(new Date(2027, 0, 5)), "cofrao-zk-copia-2027-01-05.json");
  assert.ok(!conteudo.includes(cofre.dados.identidade.secret), "o segredo nao aparece em claro na copia");
  assert.ok(!conteudo.includes("SenhaFicticia!9") && !conteudo.includes("ana.ficticia"));
  assert.deepEqual(Object.keys(JSON.parse(conteudo)).sort(), ["dados", "iv", "kdf", "sal", "tag", "versao"]);

  await restaurarCopia(destino, conteudo);
  await assert.rejects(Cofre.abrir(destino, "outra-senha-qualquer"), /senha mestra errada/);
  const restaurado = await Cofre.abrir(destino, SENHA);
  assert.equal(restaurado.compromisso, cofre.compromisso);
  assert.equal(restaurado.senhaDe("exemplo.test").senha, "SenhaFicticia!9");

  // nao troca um cofre existente sem pedido explicito
  const ocupado = armazemMemoria();
  const outro = await Cofre.criar(ocupado, SENHA);
  await assert.rejects(restaurarCopia(ocupado, conteudo), /ja existe um cofre/);
  assert.equal((await Cofre.abrir(ocupado, SENHA)).compromisso, outro.compromisso);
  await restaurarCopia(ocupado, conteudo, { substituir: true });
  assert.equal((await Cofre.abrir(ocupado, SENHA)).compromisso, cofre.compromisso);
  await assert.rejects(exportarCopia(armazemMemoria()), /nenhum cofre/);
});

test("copia de seguranca: arquivo estranho ou alterado e recusado", async () => {
  const origem = armazemMemoria();
  await Cofre.criar(origem, SENHA);
  const { conteudo } = await exportarCopia(origem);
  const com = (mudanca) => JSON.stringify({ ...JSON.parse(conteudo), ...mudanca });
  for (const ruim of ["", "isto nao e json", "[]", "null", com({ versao: 2 }), com({ kdf: { nome: "pbkdf2", N: 65536, r: 8, p: 1 } }),
    com({ kdf: { nome: "scrypt", N: 1 << 21, r: 8, p: 1 } }), com({ kdf: { nome: "scrypt", N: 1024, r: 8, p: 1 } }), com({ kdf: { nome: "scrypt", N: 65537, r: 8, p: 1 } }),
    com({ sal: "AAAA" }), com({ iv: "nao-base64!" }), com({ tag: 7 }), com({ dados: "" }), "x".repeat(TAMANHO_MAX + 1)]) {
    assert.throws(() => conferirCopia(ruim), /copia|versao/, `devia recusar: ${ruim.slice(0, 40)}`);
    await assert.rejects(restaurarCopia(armazemMemoria(), ruim));
  }
  // campo a mais nao e guardado
  assert.ok(!conferirCopia(com({ extra: "<script>" })).includes("extra"));
  // conteudo cifrado trocado: a forma passa, mas o cofre nao abre (AES-GCM acusa a alteracao)
  const a = JSON.parse(conteudo);
  const alterado = JSON.stringify({ ...a, dados: (a.dados[0] === "A" ? "B" : "A") + a.dados.slice(1) });
  const destino = armazemMemoria();
  await restaurarCopia(destino, alterado);
  await assert.rejects(Cofre.abrir(destino, SENHA), /senha mestra errada ou cofre alterado/);
});

test("membro de demonstracao n. 3: mesma conta depois de trancar, de reiniciar o navegador e de restaurar a copia", async () => {
  const { registro, caju, manda } = subirSites();
  const arq = path.join(dir, "membro3.json");
  let cofre = await Cofre.criar(armazemArquivo(arq), SENHA, { identidade: membro3() });
  const c1 = (await entrar(caju, cofre, registro)).res, m1 = (await entrar(manda, cofre, registro)).res;
  assert.equal(c1.ok, true); assert.equal(c1.novaConta, true);
  assert.equal(m1.ok, true); assert.notEqual(c1.conta, m1.conta);

  cofre = null; // trancar: a tela joga o cofre aberto fora
  cofre = await Cofre.abrir(armazemArquivo(arq), SENHA); // reabrir, ou navegador reiniciado: so o arquivo cifrado sobrou
  const c2 = await entrar(caju, cofre, registro), m2 = (await entrar(manda, cofre, registro)).res;
  assert.equal(c2.res.ok, true); assert.equal(c2.res.novaConta, false); assert.equal(c2.res.entradas, 2);
  assert.equal(c2.res.conta, c1.conta, "Caju: mesmo pseudonimo depois de reabrir");
  assert.equal(m2.conta, m1.conta, "Mandacaru: mesmo pseudonimo depois de reabrir");

  const copiada = await caju.entrar(c2.corpo); // so a prova copiada e recusada
  assert.equal(copiada.ok, false); assert.equal(copiada.motivo, "desafio");

  const outroNavegador = armazemMemoria(); // copia restaurada em outro navegador
  await restaurarCopia(outroNavegador, (await exportarCopia(armazemArquivo(arq))).conteudo);
  const c3 = (await entrar(caju, await Cofre.abrir(outroNavegador, SENHA), registro)).res;
  assert.equal(c3.ok, true); assert.equal(c3.novaConta, false); assert.equal(c3.entradas, 3); assert.equal(c3.conta, c1.conta);
});

test("identidade aleatoria com convite: mesma conta depois de trancar, de reiniciar o navegador e de restaurar a copia", async () => {
  const { registro, caju, manda } = subirSites();
  const arq = path.join(dir, "aleatoria.json");
  let cofre = await Cofre.criar(armazemArquivo(arq), SENHA);
  await assert.rejects(entrar(manda, cofre, registro), /nao esta na lista/);
  assert.equal(registro.cadastrar({ convite: "CONVITE-DEMO-1", compromisso: cofre.compromisso.toString() }).indice, 16);
  const m1 = (await entrar(manda, cofre, registro)).res;
  assert.equal(m1.ok, true); assert.equal(m1.novaConta, true);
  // sem ancoragem, a raiz nova nao esta na Stellar: a Loja Caju nao serve para membro novo (o cofre para antes de provar)
  await assert.rejects(entrar(caju, cofre, registro), /ancorada na Stellar/);

  cofre = null;
  cofre = await Cofre.abrir(armazemArquivo(arq), SENHA);
  const m2 = await entrar(manda, cofre, registro);
  assert.equal(m2.res.ok, true); assert.equal(m2.res.novaConta, false); assert.equal(m2.res.entradas, 2);
  assert.equal(m2.res.conta, m1.conta, "mesmo pseudonimo depois de reabrir");
  assert.equal((await manda.entrar(m2.corpo)).ok, false, "prova copiada recusada");

  const outroNavegador = armazemMemoria();
  await restaurarCopia(outroNavegador, readFileSync(arq, "utf8"));
  const m3 = (await entrar(manda, await Cofre.abrir(outroNavegador, SENHA), registro)).res;
  assert.equal(m3.ok, true); assert.equal(m3.novaConta, false); assert.equal(m3.conta, m1.conta);
});

test("sites reiniciados: o membro de demonstracao entra direto; a identidade com convite precisa entrar na lista de novo e volta ao mesmo pseudonimo", async () => {
  const antes = subirSites();
  const demo = await Cofre.criar(armazemMemoria(), SENHA, { identidade: membro3() });
  const novo = await Cofre.criar(armazemMemoria(), SENHA);
  antes.registro.cadastrar({ convite: "CONVITE-DEMO-1", compromisso: novo.compromisso.toString() });
  const demoAntes = (await entrar(antes.manda, demo, antes.registro)).res, novoAntes = (await entrar(antes.manda, novo, antes.registro)).res;
  assert.equal(demoAntes.ok, true); assert.equal(novoAntes.ok, true);

  const depois = subirSites(); // `npm run sites` de novo: lista volta aos 16 membros de teste, contas dos sites zeradas
  const demoDepois = (await entrar(depois.manda, demo, depois.registro)).res;
  assert.equal(demoDepois.ok, true);
  assert.equal(demoDepois.conta, demoAntes.conta, "mesmo pseudonimo");
  assert.equal(demoDepois.novaConta, true, "o site esqueceu as contas (memoria), por isso diz conta nova para o mesmo pseudonimo");

  await assert.rejects(entrar(depois.manda, novo, depois.registro), /nao esta na lista/, "fica de fora ate entrar na lista de novo");
  depois.registro.cadastrar({ convite: "CONVITE-DEMO-1", compromisso: novo.compromisso.toString() });
  const novoDepois = (await entrar(depois.manda, novo, depois.registro)).res;
  assert.equal(novoDepois.ok, true);
  assert.equal(novoDepois.conta, novoAntes.conta, "mesma identidade, mesmo pseudonimo, sem apagar o cofre");
});
