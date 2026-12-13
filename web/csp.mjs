// CSP (politica de seguranca de conteudo) das paginas. O Vite poe a politica no <head> de cada pagina (vite.config.mjs).
// Para que serve: se um texto vindo de um site ou do RPC escapar do esc() e virar HTML, o navegador ainda assim
// nao roda script nem estilo que nao seja arquivo deste proprio endereco.
//
// Pagina do cofre:
//  - script: so arquivos deste endereco. 'wasm-unsafe-eval' libera apenas compilar WebAssembly (snarkjs e o SDK da Nym);
//    eval() e new Function() continuam proibidos. Nenhum script escrito dentro do HTML.
//  - worker: o snarkjs e a Nym criam os workers a partir de blob:.
//  - estilo: so arquivos .css deste endereco (nenhum atributo style no HTML).
//  - rede: as tres portas locais da demonstracao e servidores publicos por https/wss. Nao da para listar os servidores
//    um a um porque a entrada da mixnet da Nym muda a cada conexao; o que fica barrado e http sem TLS para fora.
//  - em desenvolvimento (npm run web) entra ws: para o recarregamento automatico do Vite.
// Pagina do Combinado (arquivo unico): nao fala com a rede e nao carrega arquivo nenhum.
//  - script: so os dois que estao escritos na propria pagina, conferidos pelo sha256 do texto.
//  - estilo: o <style> da propria pagina ('unsafe-inline'; nao ha arquivo .css para apontar).
//  - fonte e imagem vem embutidas (data:). Rede: nenhuma.
// Limite conhecido: frame-ancestors nao vale em <meta>; quem serve a pagina manda X-Frame-Options (ver scripts/montar-publico.mjs).
import { createHash } from "node:crypto";

const LOCAIS = ["http://127.0.0.1:4100", "http://127.0.0.1:4101", "http://127.0.0.1:4102"];
const juntar = (regras) => Object.entries(regras).map(([k, v]) => `${k} ${v.join(" ")}`).join("; ");

export function politicaCofre({ dev = false } = {}) {
  return juntar({
    "default-src": ["'self'"],
    "script-src": ["'self'", "'wasm-unsafe-eval'"],
    "worker-src": ["'self'", "blob:"],
    "style-src": ["'self'"],
    "img-src": ["'self'", "data:"],
    "font-src": ["'self'"],
    "connect-src": ["'self'", ...LOCAIS, "https:", "wss:", ...(dev ? ["ws:"] : [])],
    "object-src": ["'none'"],
    "base-uri": ["'none'"],
    "form-action": ["'none'"],
  });
}

/** Tag pronta para o <head>. */
export const metaCsp = (politica) => `<meta http-equiv="Content-Security-Policy" content="${politica}">`;

/** sha256 de cada <script> escrito dentro do HTML (sem src), no formato que a CSP espera. */
export function hashesDosScripts(html) {
  return [...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => `'sha256-${createHash("sha256").update(m[1].replace(/\r\n?/g, "\n"), "utf8").digest("base64")}'`);
}

export function politicaCombinado(html) {
  return juntar({
    "default-src": ["'none'"],
    "script-src": hashesDosScripts(html),
    "style-src": ["'unsafe-inline'"],
    "img-src": ["'self'", "data:"],
    "font-src": ["data:"],
    "connect-src": ["'none'"],
    "object-src": ["'none'"],
    "base-uri": ["'none'"],
    "form-action": ["'none'"],
  });
}
