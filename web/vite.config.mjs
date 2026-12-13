// Vite do cofre web (Cofrão). Uso: npm run web  /  npm run web:build
//  - Serve os artefatos zk (../zk) em /zk/* sem duplicar binarios no repositorio (copiados so no build, para dist/).
//  - '@veu/core' (SDK fechado) e OPCIONAL: so resolve se instalado localmente (npm link) ou se a variavel
//    VEU_CORE_DIR apontar para a pasta do pacote, FORA deste repositorio. Sem ele, vira um modulo vazio
//    e o seletor mostra "not installed". O build nunca falha por falta do Véu.
import { historico } from "./historico.mjs";
import { politicaCofre } from "./csp.mjs";
import { defineConfig } from "vite";
import { createReadStream, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, "..");
const ZK = path.join(RAIZ, "zk");
const ARTEFATOS = ["main.wasm", "circuit_final.zkey", "verification_key.json"];

function artefatosZk() {
  return {
    name: "cofrao-artefatos-zk",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const nome = req.url?.startsWith("/zk/") && req.url.slice(4).split("?")[0];
        if (!nome || !ARTEFATOS.includes(nome)) return next();
        res.setHeader("content-type", nome.endsWith(".json") ? "application/json" : "application/octet-stream");
        createReadStream(path.join(ZK, nome)).pipe(res);
      });
    },
    generateBundle() {
      for (const nome of ARTEFATOS) this.emitFile({ type: "asset", fileName: `zk/${nome}`, source: readFileSync(path.join(ZK, nome)) });
    },
  };
}

function veuOpcional() {
  const VAZIO = "\0veu-ausente";
  return {
    name: "cofrao-veu-opcional",
    enforce: "pre",
    async resolveId(id, importer) {
      if (id !== "@veu/core") return null;
      const dir = process.env.VEU_CORE_DIR;
      if (dir) {
        const entrada = path.join(path.resolve(dir), "dist", "index.js");
        if (existsSync(entrada)) return entrada;
        this.warn(`VEU_CORE_DIR=${dir} has no dist/index.js; Véu disabled`);
        return VAZIO;
      }
      const r = await this.resolve(id, importer, { skipSelf: true }).catch(() => null);
      return r ?? VAZIO;
    },
    load(id) {
      if (id === VAZIO) return "export const ausente = true;";
    },
  };
}

// Modulos do nucleo que sao SO NODE (importados sob demanda, nunca no navegador): trocados por um stub.
function soNode() {
  const STUB = "\0cofrao-so-node";
  return {
    name: "cofrao-so-node",
    enforce: "pre",
    resolveId(id) { if (/(^|\/)(zk-node|armazem-arquivo)\.mjs$/.test(id)) return STUB; },
    load(id) { if (id === STUB) return "export const artefatosNode = () => { throw new Error('Node-only module'); }; export const armazemArquivo = artefatosNode;"; },
  };
}

// CSP da pagina do cofre (regras e motivos em csp.mjs). Vai como <meta> para valer em qualquer hospedagem estatica.
function csp() {
  let dev = false;
  return {
    name: "cofrao-csp",
    configResolved(c) { dev = c.command === "serve"; },
    transformIndexHtml: { order: "post", handler: () => [{ tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: politicaCofre({ dev }) }, injectTo: "head-prepend" }] },
  };
}

export default defineConfig({
  root: AQUI,
  define: { __HISTORICO_ZK__: JSON.stringify(historico(RAIZ)) },
  plugins: [veuOpcional(), soNode(), artefatosZk(), csp()],
  server: { fs: { allow: [RAIZ] } },
  optimizeDeps: { exclude: ["@nymproject/mix-fetch", "@nymproject/mix-tunnel", "@veu/core"] },
  build: { outDir: path.join(AQUI, "dist"), emptyOutDir: true, target: "esnext", chunkSizeWarningLimit: 30000 },
  esbuild: { target: "esnext" },
});
