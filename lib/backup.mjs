// Copia de seguranca do cofre: exporta o MESMO arquivo cifrado que o armazem guarda e restaura em outro armazem
// (outro navegador, outro computador). ISOMORFICO. Nada e decifrado aqui: quem abre a copia e Cofre.abrir, com a
// mesma senha mestra. Senha mestra esquecida continua sem volta.
// O arquivo vem de fora, entao a restauracao confere a forma e os limites antes de gravar e so guarda os campos conhecidos.
import { VERSAO } from "./cofre.mjs";

export const TAMANHO_MAX = 1024 * 1024; // 1 MB de texto: um cofre de teste tem poucos KB
const B64 = /^[A-Za-z0-9+/]+={0,2}$/;
const erro = (msg) => new Error(msg);

function bytesB64(valor, nome, tamanho) {
  if (typeof valor !== "string" || !B64.test(valor) || valor.length % 4 !== 0) throw erro(`copia invalida: campo ${nome}`);
  const n = (valor.length / 4) * 3 - (valor.endsWith("==") ? 2 : valor.endsWith("=") ? 1 : 0);
  if (tamanho != null && n !== tamanho) throw erro(`copia invalida: campo ${nome}`);
  return n;
}

/** Confere um arquivo de copia (texto JSON) e devolve o texto normalizado, pronto para o armazem. */
export function conferirCopia(texto) {
  if (typeof texto !== "string" || texto.length === 0) throw erro("copia vazia");
  if (texto.length > TAMANHO_MAX) throw erro("copia grande demais");
  let a;
  try { a = JSON.parse(texto); } catch { throw erro("copia invalida: nao e um arquivo de cofre"); }
  if (a === null || typeof a !== "object" || Array.isArray(a)) throw erro("copia invalida: nao e um arquivo de cofre");
  if (a.versao !== VERSAO) throw erro("versao de cofre desconhecida");
  const k = a.kdf;
  if (k === null || typeof k !== "object" || k.nome !== "scrypt") throw erro("copia invalida: kdf desconhecida");
  const inteiro = (x, min, max) => Number.isInteger(x) && x >= min && x <= max;
  // mesmos tetos de derivarChave; N precisa ser potencia de 2 e nao pode ser fraco demais
  if (!inteiro(k.N, 1 << 14, 1 << 20) || (k.N & (k.N - 1)) !== 0 || !inteiro(k.r, 1, 16) || !inteiro(k.p, 1, 4)) throw erro("copia invalida: parametros de kdf fora do limite");
  bytesB64(a.sal, "sal", 16);
  bytesB64(a.iv, "iv", 12);
  bytesB64(a.tag, "tag", 16);
  if (bytesB64(a.dados, "dados") < 2) throw erro("copia invalida: campo dados");
  return JSON.stringify({ versao: a.versao, kdf: { nome: k.nome, N: k.N, r: k.r, p: k.p }, sal: a.sal, iv: a.iv, tag: a.tag, dados: a.dados }, null, 1);
}

/** Nome sugerido para o arquivo (a data vem de quem chama, para o teste ser fixo). */
export function nomeDaCopia(data = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `cofrao-zk-copia-${data.getFullYear()}-${p(data.getMonth() + 1)}-${p(data.getDate())}.json`;
}

/** Le o cofre cifrado do armazem e devolve { nome, conteudo }. Funciona com o cofre trancado: nao precisa da senha. */
export async function exportarCopia(armazem, { data } = {}) {
  const bruto = await armazem.ler();
  if (bruto == null) throw erro("nenhum cofre neste armazem");
  return { nome: nomeDaCopia(data), conteudo: conferirCopia(typeof bruto === "string" ? bruto : JSON.stringify(bruto)) };
}

/**
 * Grava a copia no armazem. Se ja houver um cofre ali, so troca com { substituir: true }.
 * Nao pede a senha: o conteudo continua cifrado e so abre com a senha mestra de quando a copia foi feita.
 */
export async function restaurarCopia(armazem, texto, { substituir = false } = {}) {
  const conteudo = conferirCopia(texto);
  if ((await armazem.existe()) && !substituir) throw erro("ja existe um cofre neste armazem");
  await armazem.gravar(conteudo);
  return { bytes: conteudo.length };
}
