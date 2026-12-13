// Armazem de arquivo para o Cofre (SO NODE). Gravacao atomica (tmp + rename), permissao 0600 onde o SO respeita.
import { readFileSync, writeFileSync, renameSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";

export function armazemArquivo(arquivo) {
  return {
    arquivo,
    existe: () => existsSync(arquivo),
    ler: () => (existsSync(arquivo) ? readFileSync(arquivo, "utf8") : null),
    gravar: (conteudo) => {
      mkdirSync(path.dirname(arquivo), { recursive: true });
      const tmp = arquivo + ".tmp";
      writeFileSync(tmp, conteudo, { mode: 0o600 });
      renameSync(tmp, arquivo);
    },
  };
}
