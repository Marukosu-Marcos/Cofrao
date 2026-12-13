// SO NODE: ancora uma raiz no access-list do Cofrao (Stellar TESTNET) chamando o stellar CLI.
// A chave do admin fica no keystore do CLI (alias `cofrao-admin`): nenhum segredo no codigo, no env ou nos logs.
// Ativado no servidor com ANCORAR_STELLAR=1. Sem isso, o registro funciona so localmente.
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { TESTNET } from "./stellar.mjs";
import { hex32 } from "./campo.mjs";

export function caminhoStellarCli() {
  if (process.env.STELLAR_CLI) return process.env.STELLAR_CLI;
  const local = path.join(process.env.USERPROFILE || process.env.HOME || "", ".local", "bin", process.platform === "win32" ? "stellar.exe" : "stellar");
  return existsSync(local) ? local : "stellar";
}

let fila = Promise.resolve(); // uma transacao por vez (mesma conta: numero de sequencia)

/** set_root(raiz) no contrato. Resolve { ok, tx, erro }. Nunca lanca. */
export function ancorarRaiz(raiz, { contrato = TESTNET.accessList, fonte = process.env.STELLAR_FONTE || "cofrao-admin", cli = caminhoStellarCli() } = {}) {
  const args = ["contract", "invoke", "--id", contrato, "--source", fonte, "--network", "testnet", "--send=yes", "--", "set_root", "--root", hex32(raiz)];
  const tarefa = fila.then(() => new Promise((resolve) => {
    execFile(cli, args, { timeout: 90_000, windowsHide: true }, (erro, stdout, stderr) => {
      const saida = `${stdout}\n${stderr}`;
      const tx = saida.match(/tx\/([0-9a-f]{64})/)?.[1] ?? saida.match(/Signing transaction: ([0-9a-f]{64})/)?.[1] ?? null;
      if (erro) return resolve({ ok: false, tx, erro: String(stderr || erro.message).split("\n").filter(Boolean).slice(-2).join(" ").slice(0, 200) });
      resolve({ ok: true, tx });
    });
  }));
  fila = tarefa;
  return tarefa;
}
