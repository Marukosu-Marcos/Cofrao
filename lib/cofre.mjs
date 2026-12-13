// Cofre do usuario: um objeto cifrado que so abre com a senha mestra. ISOMORFICO (Node + navegador).
// scrypt (N=2^16, r=8, p=1) -> chave de 256 bits; AES-256-GCM com AAD fixo. Nada sai daqui em claro.
// Guarda: a identidade ZK (secret, trapdoor), os cadastros feitos e senhas de sites comuns (dados ficticios).
//
// Armazenamento separado da cripto: o Cofre recebe um "armazem" { ler(), gravar(conteudo), existe() }
// (metodos sync ou async; `conteudo` e uma string JSON). No Node: armazemArquivo (lib/armazem-arquivo.mjs).
// No navegador: armazemLocalStorage (abaixo) ou qualquer objeto com a mesma forma.
import { scryptAsync } from "@noble/hashes/scrypt.js";
import { gcm } from "@noble/ciphers/aes.js";
import { bytesAleatorios, campoAleatorio } from "./campo.mjs";
import { poseidon } from "./poseidon.mjs";

export const VERSAO = 1; // formato do arquivo (igual ao da versao com node:crypto: le cofres antigos)
const AAD = new TextEncoder().encode("cofre-zk/v1");
export const KDF = Object.freeze({ nome: "scrypt", N: 1 << 16, r: 8, p: 1 });
const TAG = 16;

const b64 = (u8) => { let s = ""; for (const b of u8) s += String.fromCharCode(b); return btoa(s); };
const deB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** Deriva a chave AES da senha. Assincrono (no navegador nao trava a pagina; ~1-3 s). */
export async function derivarChave(senha, sal, kdf = KDF) {
  if (kdf.nome !== "scrypt") throw new Error("kdf desconhecida");
  const N = kdf.N, r = kdf.r, p = kdf.p;
  if (N > 1 << 20 || r > 16 || p > 4) throw new Error("parametros de kdf fora do limite");
  return scryptAsync(new TextEncoder().encode(String(senha).normalize("NFKC")), sal, { N, r, p, dkLen: 32, maxmem: 256 * 1024 * 1024 });
}

/** Cifra `obj` com uma chave ja derivada (o sal vai junto no arquivo). IV novo a cada gravacao.
 *  `kdf` = os parametros com que a chave FOI derivada: sao eles que vao no arquivo, nao o padrao de hoje. */
export function cifrarComChave(obj, chave, sal, kdf = KDF) {
  const iv = bytesAleatorios(12);
  const saida = gcm(chave, iv, AAD).encrypt(new TextEncoder().encode(JSON.stringify(obj)));
  return {
    versao: VERSAO, kdf: { nome: kdf.nome, N: kdf.N, r: kdf.r, p: kdf.p }, sal: b64(sal), iv: b64(iv),
    tag: b64(saida.subarray(saida.length - TAG)), dados: b64(saida.subarray(0, saida.length - TAG)),
  };
}

/** Decifra com chave ja derivada. Erro generico para senha errada ou arquivo alterado. */
export function decifrarComChave(arq, chave) {
  if (arq?.versao !== VERSAO) throw new Error("versao de cofre desconhecida");
  const dados = deB64(arq.dados), tag = deB64(arq.tag), junto = new Uint8Array(dados.length + tag.length);
  junto.set(dados); junto.set(tag, dados.length);
  try { return JSON.parse(new TextDecoder().decode(gcm(chave, deB64(arq.iv), AAD).decrypt(junto))); }
  catch { throw new Error("senha mestra errada ou cofre alterado"); }
}

/** Atalhos com senha (derivam a chave). */
export async function cifrarCofre(obj, senha) { const sal = bytesAleatorios(16); return cifrarComChave(obj, await derivarChave(senha, sal), sal); }
export async function decifrarCofre(arq, senha) {
  if (arq?.versao !== VERSAO) throw new Error("versao de cofre desconhecida");
  return decifrarComChave(arq, await derivarChave(senha, deB64(arq.sal), arq.kdf));
}

/** Armazem do navegador (localStorage). Exemplo: armazemLocalStorage("cofrao/cofre"). */
export function armazemLocalStorage(chave = "cofrao/cofre", ls = globalThis.localStorage) {
  return { ler: () => ls.getItem(chave), gravar: (c) => ls.setItem(chave, c), existe: () => ls.getItem(chave) !== null };
}
/** Armazem em memoria (testes). */
export function armazemMemoria() {
  let c = null;
  return { ler: () => c, gravar: (x) => { c = x; }, existe: () => c !== null };
}

/** Identidade ZK: segredo e trapdoor aleatorios; o compromisso (folha publica) = Poseidon(secret, trapdoor). */
export function novaIdentidade() { return { secret: campoAleatorio().toString(), trapdoor: campoAleatorio().toString() }; }

export class Cofre {
  // Guarda a CHAVE derivada (nao a senha): gravar de novo nao repete o scrypt.
  constructor(armazem, chave, sal, dados, kdf = KDF) { this.armazem = armazem; this._chave = chave; this._sal = sal; this.dados = dados; this._kdf = kdf; }

  static async criar(armazem, senha, { identidade } = {}) {
    if (await armazem.existe()) throw new Error("ja existe um cofre neste armazem");
    if (String(senha).length < 12) throw new Error("senha mestra precisa de 12+ caracteres");
    const sal = bytesAleatorios(16);
    const c = new Cofre(armazem, await derivarChave(senha, sal), sal, { identidade: identidade ?? novaIdentidade(), cadastros: [], senhas: [] });
    await c.salvar();
    return c;
  }
  static async abrir(armazem, senha) {
    const bruto = await armazem.ler();
    if (bruto == null) throw new Error("nenhum cofre neste armazem");
    const arq = typeof bruto === "string" ? JSON.parse(bruto) : bruto;
    if (arq?.versao !== VERSAO) throw new Error("versao de cofre desconhecida");
    const kdf = arq.kdf ?? KDF, sal = deB64(arq.sal), chave = await derivarChave(senha, sal, kdf);
    return new Cofre(armazem, chave, sal, decifrarComChave(arq, chave), kdf); // regravar mantem a kdf deste arquivo
  }
  async salvar() { await this.armazem.gravar(JSON.stringify(cifrarComChave(this.dados, this._chave, this._sal, this._kdf), null, 1)); }

  get identidade() {
    const secret = BigInt(this.dados.identidade.secret), trapdoor = BigInt(this.dados.identidade.trapdoor);
    return { secret, trapdoor, nullifierPara: (eventId) => poseidon([secret, BigInt(eventId)]) };
  }
  /** A unica coisa da identidade que sai do cofre no cadastro. */
  get compromisso() { const { secret, trapdoor } = this.identidade; return poseidon([secret, trapdoor]); }

  async registrarCadastro(c) { this.dados.cadastros.push(c); await this.salvar(); }
  async guardarSenha({ site, usuario, senha }) { this.dados.senhas.push({ site, usuario, senha }); await this.salvar(); }
  senhaDe(site) { return this.dados.senhas.find((s) => s.site === site) ?? null; }
}
