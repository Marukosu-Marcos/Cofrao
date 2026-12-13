// node --test lib/transporte/transporte.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { criarTransporte, ERRO_VEU_AUSENTE, ehLocal } from "./index.mjs";

test("'direto' usa o fetch global", async () => {
  const srv = http.createServer((req, res) => res.end(JSON.stringify({ ok: true, metodo: req.method }))).listen(0, "127.0.0.1");
  await new Promise((r) => srv.once("listening", r));
  try {
    const t = await criarTransporte("direto");
    assert.equal(t.modo, "direto");
    const r = await t.fetch(`http://127.0.0.1:${srv.address().port}/`, { method: "POST" });
    assert.deepEqual(await r.json(), { ok: true, metodo: "POST" });
  } finally { srv.close(); }
});

test("'veu' sem o SDK instalado da o erro claro", async () => {
  await assert.rejects(criarTransporte("veu"), { message: ERRO_VEU_AUSENTE });
});

test("'nym' fora do navegador explica que precisa do navegador", async () => {
  await assert.rejects(criarTransporte("nym"), /only in the browser/);
});

test("modo desconhecido e recusado; ehLocal reconhece 127.0.0.1", async () => {
  await assert.rejects(criarTransporte("tor"), /unknown transport/);
  assert.equal(ehLocal("http://127.0.0.1:4101/x"), true);
  assert.equal(ehLocal("https://soroban-testnet.stellar.org"), false);
});
