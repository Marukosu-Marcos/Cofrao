// Demo ponta a ponta por HTTP, com a Stellar TESTNET de verdade (leitura/simulacao; com ANCORAR_STELLAR=1 o cadastro da Bia gera set_root). Dados ficticios.
// Saida: tabela no console e docs/resultado-demo.json.
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { subirTudo } from "../sites/server.mjs";
import { Cofre } from "../lib/cofre.mjs";
import { armazemArquivo } from "../lib/armazem-arquivo.mjs";
import { cadastrar, entrarNoSite, prepararLogin } from "../lib/cliente.mjs";
import { encerrar } from "../lib/zk.mjs";
import { testMember } from "../lib/tree.mjs";

const SENHA = "senha-mestra-ficticia-demo";
const dir = mkdtempSync(path.join(tmpdir(), "cofre-zk-demo-"));
const s = await subirTudo();
const passos = [];
const anota = (passo, r) => { const linha = { passo, ok: r.ok ?? false, motivo: r.motivo ?? r.erro ?? null, conta: r.conta ? r.conta.slice(0, 12) + "…" : null, novaConta: r.novaConta ?? null, raiz: r.verificacoes?.raiz?.fonte ?? null, stellarLedger: r.verificacoes?.provaStellar?.ledger ?? r.verificacoes?.raiz?.ledger ?? null, stellarInstrucoes: r.verificacoes?.provaStellar?.instrucoes ?? null, msProva: r.msProva ?? null }; passos.push(linha); console.log(passo.padEnd(58), linha.ok ? "OK " : "NAO", linha.motivo ?? linha.conta ?? ""); };

try {
  const m = testMember(3);
  const ana = await Cofre.criar(armazemArquivo(path.join(dir, "ana.json")), SENHA, { identidade: { secret: String(m.secret), trapdoor: String(m.trapdoor) } });
  anota("1. Ana (membro de teste) entra na Loja Caju [Stellar]", await entrarNoSite({ cofre: ana, urlSite: s.urls.caju, urlRegistro: s.urls.registro }));
  anota("2. Ana entra de novo na Loja Caju (mesma conta)", await entrarNoSite({ cofre: ana, urlSite: s.urls.caju, urlRegistro: s.urls.registro }));
  anota("3. Ana entra no Clube Mandacaru [registro] (outra conta)", await entrarNoSite({ cofre: ana, urlSite: s.urls.mandacaru, urlRegistro: s.urls.registro }));

  // replay por HTTP: captura o corpo enviado e reenvia
  const reg = await (await fetch(s.urls.registro + "/arvore")).json();
  const d = await (await fetch(s.urls.caju + "/desafio", { method: "POST" })).json();
  const corpo = JSON.stringify(await prepararLogin({ cofre: ana, desafio: d, origemAberta: s.urls.caju, registro: reg }));
  const post = async (url) => (await fetch(url + "/entrar", { method: "POST", headers: { "content-type": "application/json" }, body: corpo })).json();
  anota("4. corpo de login valido (1a vez)", await post(s.urls.caju));
  anota("5. o MESMO corpo reenviado (replay)", await post(s.urls.caju));
  anota("6. o mesmo corpo levado ao Mandacaru", await post(s.urls.mandacaru));

  const bia = await Cofre.criar(armazemArquivo(path.join(dir, "bia.json")), SENHA);
  const c = await cadastrar({ cofre: bia, urlRegistro: s.urls.registro, convite: "CONVITE-DEMO-1" });
  console.log(`   Bia cadastrada na posicao ${c.indice} (so o compromisso saiu do cofre)`);
  anota("7. Bia (cadastro novo) entra no Clube Mandacaru", await entrarNoSite({ cofre: bia, urlSite: s.urls.mandacaru, urlRegistro: s.urls.registro }));
  try { await entrarNoSite({ cofre: bia, urlSite: s.urls.caju, urlRegistro: s.urls.registro }); }
  catch (e) { anota("8. Bia tenta a Loja Caju (raiz nova nao esta na Stellar)", { ok: false, motivo: e.message }); }
  anota("9. Ana continua entrando na Loja Caju (raiz antiga ancorada)", await entrarNoSite({ cofre: ana, urlSite: s.urls.caju, urlRegistro: s.urls.registro }));

  writeFileSync(new URL("../docs/resultado-demo.json", import.meta.url), JSON.stringify({ em: new Date().toISOString(), rede: "stellar testnet (simulateTransaction, nenhuma tx enviada)", passos }, null, 2));
} finally {
  await s.fechar();
  await encerrar();
}
