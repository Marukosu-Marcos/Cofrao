#!/usr/bin/env node
// Cofre na linha de comando. Senha mestra pedida no terminal SEM ECO (nunca em argumento de processo).
// --senha-env: le COFRE_SENHA do ambiente. SO para demonstracao/automacao com dados ficticios (o ambiente
//              do processo pode ser lido por outros programas do mesmo usuario).
// Arquivo: COFRE_ARQUIVO (padrao .dados/cofre.json). Registro: COFRE_REGISTRO (padrao http://127.0.0.1:4100).
//   criar [--teste N]          cria o cofre (com --teste N importa o membro de TESTE N do nosso projeto anterior, segredo publico)
//   cadastrar <convite>        manda SO o compromisso ao registro e entra na lista
//   entrar <url-do-site>       login por prova (sem senha)
//   senha-guardar <site> <usuario>   site comum: o cofre pede a senha do site (sem eco) e guarda cifrada
//   senha-ver <site>           mostra usuario e senha mascarada
import { Cofre } from "../lib/cofre.mjs";
import { armazemArquivo } from "../lib/armazem-arquivo.mjs";
import { cadastrar, entrarNoSite } from "../lib/cliente.mjs";
import { encerrar } from "../lib/zk.mjs";
import { testMember } from "../lib/tree.mjs";

const ARQ = process.env.COFRE_ARQUIVO || ".dados/cofre.json";
const REG = process.env.COFRE_REGISTRO || "http://127.0.0.1:4100";
const argv = process.argv.slice(2);
const usarEnv = argv.includes("--senha-env");
const [cmd, ...args] = argv.filter((a) => a !== "--senha-env");

/** Le uma linha do terminal sem mostrar o que e digitado. */
export function perguntarOculto(pergunta) {
  const { stdin, stderr } = process;
  if (!stdin.isTTY) return Promise.reject(new Error("sem terminal interativo: rode num terminal ou use --senha-env (so demo)"));
  return new Promise((resolve, reject) => {
    let s = "";
    stderr.write(pergunta);
    stdin.setRawMode(true); stdin.resume(); stdin.setEncoding("utf8");
    const fim = (erro) => { stdin.setRawMode(false); stdin.pause(); stdin.off("data", aoDigitar); stderr.write("\n"); erro ? reject(erro) : resolve(s); };
    function aoDigitar(ch) {
      for (const c of ch) {
        if (c === "\r" || c === "\n") return fim();
        if (c === "\u0003") return fim(new Error("cancelado"));
        if (c === "\u007f" || c === "\b") s = s.slice(0, -1);
        else if (c >= " ") s += c;
      }
    }
    stdin.on("data", aoDigitar);
  });
}

async function senhaMestra() {
  if (usarEnv) { const s = process.env.COFRE_SENHA; if (!s) throw new Error("--senha-env sem COFRE_SENHA definida"); return s; }
  return perguntarOculto("senha mestra: ");
}
const armazem = armazemArquivo(ARQ);
const abrir = async () => Cofre.abrir(armazem, await senhaMestra());

try {
  if (cmd === "criar") {
    const i = args.indexOf("--teste");
    const identidade = i >= 0 ? (({ secret, trapdoor }) => ({ secret: String(secret), trapdoor: String(trapdoor) }))(testMember(Number(args[i + 1]))) : undefined;
    if (armazem.existe()) throw new Error("ja existe um cofre neste arquivo");
    const senha = await senhaMestra();
    if (!usarEnv && senha !== (await perguntarOculto("repita a senha mestra: "))) throw new Error("as senhas nao conferem");
    const c = await Cofre.criar(armazem, senha, { identidade });
    console.log(`cofre criado em ${ARQ}${identidade ? " (identidade de TESTE, segredo publico)" : ""}\ncompromisso: ${c.compromisso.toString(16).slice(0, 16)}…`);
  } else if (cmd === "cadastrar") {
    const r = await cadastrar({ cofre: await abrir(), urlRegistro: REG, convite: args[0] });
    console.log(`cadastrado na posicao ${r.indice}; nova raiz ${BigInt(r.raiz).toString(16).slice(0, 16)}…`);
    console.log(r.ancoragem?.ok ? `raiz ancorada na Stellar testnet: tx ${r.ancoragem.tx}` : `raiz NAO ancorada na Stellar (${r.ancoragem?.nota || r.ancoragem?.erro || "sem informacao"})`);
  } else if (cmd === "entrar") {
    const r = await entrarNoSite({ cofre: await abrir(), urlSite: args[0], urlRegistro: REG });
    console.log(JSON.stringify(r, null, 2));
    process.exitCode = r.ok ? 0 : 2;
  } else if (cmd === "senha-guardar") {
    if (args.length > 2) throw new Error("a senha do site nao vai em argumento: ela e pedida no terminal");
    const c = await abrir();
    const senhaSite = usarEnv ? process.env.COFRE_SENHA_SITE : await perguntarOculto(`senha de ${args[1]} em ${args[0]}: `);
    if (!senhaSite) throw new Error("senha do site vazia");
    await c.guardarSenha({ site: args[0], usuario: args[1], senha: senhaSite });
    console.log("guardada (cifrada no cofre)");
  } else if (cmd === "senha-ver") {
    const s = (await abrir()).senhaDe(args[0]);
    console.log(s ? `${s.usuario} / ${"*".repeat(s.senha.length)}` : "nenhuma senha para este site");
  } else {
    console.log("uso: criar [--teste N] | cadastrar <convite> | entrar <url> | senha-guardar <site> <usuario> | senha-ver <site>   [--senha-env: so demo]");
  }
} catch (e) { console.error("erro:", e.message); process.exitCode = 1; }
await encerrar();
