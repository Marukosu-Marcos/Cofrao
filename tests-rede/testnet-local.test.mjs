// Caminho do jurado, na Stellar TESTNET de verdade (envia UMA transacao set_root paga pela conta local de .dados).
// Opt-in. Antes: npm run setup:testnet. Rode com:
//   TESTNET_LOCAL=1 node --test --test-force-exit tests-rede/testnet-local.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { subirTudo } from "../sites/server.mjs";
import { Cofre } from "../lib/cofre.mjs";
import { armazemArquivo } from "../lib/armazem-arquivo.mjs";
import { cadastrar, entrarNoSite } from "../lib/cliente.mjs";
import { encerrar } from "../lib/zk.mjs";
import { raizNaStellar, TESTNET } from "../lib/stellar.mjs";
import { lerTestnetLocal } from "../lib/testnet-local.mjs";

const local = lerTestnetLocal();
const PULAR = process.env.TESTNET_LOCAL !== "1" ? "set TESTNET_LOCAL=1 (sends a real testnet tx)" : !local ? "run npm run setup:testnet first" : false;
const dir = mkdtempSync(path.join(tmpdir(), "cofrao-testnet-local-"));
let s;

before(async () => { if (!PULAR) s = await subirTudo({ portas: [4320, 4321, 4322], ancorarStellar: true, convites: ["CONVITE-REDE-1"] }); });
after(async () => { await s?.fechar(); await encerrar(); });

test("judge path: new identity registers, local account sends set_root, Loja Caju accepts", { skip: PULAR, timeout: 180_000 }, async () => {
  assert.equal(s.stellar.accessList, local.contrato);
  assert.notEqual(local.contrato, TESTNET.accessList, "must be the judge's own contract instance");
  const arvore = await (await fetch(s.urls.registro + "/arvore")).json();
  assert.equal(arvore.stellar.accessList, local.contrato);
  assert.equal(arvore.ancoragem.contrato, local.contrato);

  const novo = await Cofre.criar(armazemArquivo(path.join(dir, "novo.json")), "fictional-master-password-rede");
  const c = await cadastrar({ cofre: novo, urlRegistro: s.urls.registro, convite: "CONVITE-REDE-1" });
  assert.equal(c.ancoragem.ok, true, JSON.stringify(c.ancoragem));
  assert.match(c.ancoragem.tx, /^[0-9a-f]{64}$/);
  assert.deepEqual([c.ancoragem.contrato, c.ancoragem.via], [local.contrato, "js"]);
  console.log(`  set_root tx ${c.ancoragem.tx} (contract ${local.contrato})`);

  // the new root is known ONLY by the judge's contract, not by the maintainers' one
  assert.equal((await raizNaStellar(c.raiz, { contrato: local.contrato })).conhecida, true);
  assert.equal((await raizNaStellar(c.raiz)).conhecida, false);

  const desafio = await (await fetch(s.urls.caju + "/desafio", { method: "POST" })).json();
  assert.equal(desafio.contratoRaiz, local.contrato);
  const r = await entrarNoSite({ cofre: novo, urlSite: s.urls.caju, urlRegistro: s.urls.registro });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.verificacoes.raiz.conhecida, true);
  assert.equal(r.verificacoes.provaStellar.aceita, true);
  console.log(`  Loja Caju accepted: ledger ${r.verificacoes.provaStellar.ledger}`);
});
