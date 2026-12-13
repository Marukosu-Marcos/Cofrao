// Monta as pastas do link publico de demonstracao (nada e publicado aqui: so gera arquivos em .dados/publico).
//
//   npm run web:publico   -> .dados/publico/atual     esta pasta de trabalho (a versao nova)
//                            .dados/publico/enviada   a versao entregue, tirada da tag (submission-zk, ou
//                                                     submission-payments quando a pasta tem o Combinado)
//   npm run web:demo      -> a versao nova no ar so neste computador (127.0.0.1:4197), sem `npm run sites`
//
// Nos dois casos a pagina leva um arquivo a mais, web/demo-navegador.js: o registro e os dois sites de teste rodam
// dentro da pagina (lib/sites-na-pagina.mjs), porque um link publico nao alcanca o 127.0.0.1 de quem visita.
// A versao enviada e montada com o codigo exato da tag; os unicos acrescimos sao esses dois arquivos e a linha
// que carrega o primeiro. Isso fica escrito em build-info.json de cada pasta.
// Enderecos: VITE_VERSAO_ENVIADA=https://... diz a versao nova para onde vai o botao "Voltar a versao enviada".
// Seguranca: paginas estaticas, so testnet, dados ficticios, sem ancoragem (nenhuma chave entra no pacote).
import { build, createServer } from "vite";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SAIDA = path.join(RAIZ, ".dados", "publico");
const ACRESCIMOS = ["web/demo-navegador.js", "lib/sites-na-pagina.mjs"];
const LIMITE_ARQUIVO = 25 * 1024 * 1024; // teto por arquivo do Cloudflare Pages
const CABECALHOS = "/*\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n  Referrer-Policy: no-referrer\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n";

const git = (...a) => execFileSync("git", a, { cwd: RAIZ, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

// so a pagina do cofre recebe a demonstracao (ela e a unica que chama o registro e os sites de teste)
const demoNaPagina = () => ({
  name: "cofrao-demo-navegador",
  transformIndexHtml: {
    order: "pre",
    handler: (html) => (html.includes('src="./main.js"') ? [{ tag: "script", attrs: { type: "module", src: "./demo-navegador.js" }, injectTo: "head-prepend" }] : []),
  },
});

function conferir(pasta) {
  let total = 0, arquivos = 0, maior = { nome: "", bytes: 0 };
  const andar = (d) => {
    for (const n of readdirSync(d)) {
      const p = path.join(d, n), s = statSync(p);
      if (s.isDirectory()) { andar(p); continue; }
      total += s.size; arquivos++;
      if (s.size > maior.bytes) maior = { nome: path.relative(pasta, p).replace(/\\/g, "/"), bytes: s.size };
    }
  };
  andar(pasta);
  if (maior.bytes > LIMITE_ARQUIVO) throw new Error(`${maior.nome} passa de 25 MiB (${maior.bytes} bytes): o Cloudflare Pages recusa`);
  return { arquivos, megabytes: +(total / 1048576).toFixed(1), maiorArquivo: maior.nome, maiorMegabytes: +(maior.bytes / 1048576).toFixed(1) };
}

async function montar({ nome, fontes, origem, commit, acrescimos }) {
  const destino = path.join(SAIDA, nome);
  await build({ configFile: path.join(fontes, "web", "vite.config.mjs"), root: path.join(fontes, "web"), logLevel: "warn", plugins: [demoNaPagina()], build: { outDir: destino, emptyOutDir: true } });
  // versao enviada do Combinado: a pagina e um arquivo unico da tag, copiado sem mudar um byte (fica em /combinado/)
  const combinado = path.join(fontes, "combinado", "index.html");
  if (existsSync(combinado) && !existsSync(path.join(destino, "combinado.html"))) cpSync(combinado, path.join(destino, "combinado", "index.html"));
  writeFileSync(path.join(destino, "_headers"), CABECALHOS);
  const info = { versao: nome, origem, commit, montadoEm: new Date().toISOString(), rede: "testnet", dados: "ficticios", ancoragem: "desligada", acrescimosParaRodarSemServidor: acrescimos, nota: "O registro e os dois sites de teste rodam dentro da pagina. As leituras na testnet da Stellar sao reais." };
  writeFileSync(path.join(destino, "build-info.json"), JSON.stringify(info, null, 2) + "\n");
  const medida = conferir(destino);
  console.log(`${nome}: ${origem} ${commit.slice(0, 7)} -> .dados/publico/${nome} (${medida.arquivos} arquivos, ${medida.megabytes} MB; maior: ${medida.maiorArquivo}, ${medida.maiorMegabytes} MB)`);
}

if (process.argv.includes("--dev")) {
  const servidor = await createServer({ configFile: path.join(RAIZ, "web", "vite.config.mjs"), root: path.join(RAIZ, "web"), plugins: [demoNaPagina()], server: { port: 4197, strictPort: true, host: "127.0.0.1" } });
  await servidor.listen();
  console.log("Demonstração no navegador (sem `npm run sites`): http://127.0.0.1:4197\nCtrl+C para parar.");
} else {
  const sujo = git("status", "--porcelain") !== "";
  await montar({ nome: "atual", fontes: RAIZ, origem: `branch ${git("rev-parse", "--abbrev-ref", "HEAD")}${sujo ? " (com mudanças não commitadas)" : ""}`, commit: git("rev-parse", "HEAD"), acrescimos: [] });

  const tag = existsSync(path.join(RAIZ, "combinado", "index.html")) ? "submission-payments" : "submission-zk";
  const fontes = path.join(SAIDA, "fontes", tag), pacote = path.join(SAIDA, "fontes", `${tag}.tar`);
  rmSync(fontes, { recursive: true, force: true });
  mkdirSync(fontes, { recursive: true });
  git("-c", "core.autocrlf=false", "archive", "--format=tar", "-o", pacote, tag); // o conteudo exato da tag, sem tocar em branch nem em tag
  execFileSync("tar", ["-xf", path.relative(fontes, pacote), "-C", "."], { cwd: fontes });
  rmSync(pacote);
  for (const a of ACRESCIMOS) cpSync(path.join(RAIZ, a), path.join(fontes, a));
  const antes = process.env.VITE_VERSAO_ENVIADA;
  delete process.env.VITE_VERSAO_ENVIADA;
  await montar({ nome: "enviada", fontes, origem: `tag ${tag}`, commit: git("rev-parse", `${tag}^{commit}`), acrescimos: [...ACRESCIMOS, "uma linha em index.html que carrega web/demo-navegador.js"] });
  if (antes !== undefined) process.env.VITE_VERSAO_ENVIADA = antes;
  rmSync(path.join(SAIDA, "fontes"), { recursive: true, force: true });
  if (!process.env.VITE_VERSAO_ENVIADA) console.log("Aviso: VITE_VERSAO_ENVIADA não foi definida; o botão \"Voltar à versão enviada\" da versão nova aponta para a tag no GitHub.");
}
