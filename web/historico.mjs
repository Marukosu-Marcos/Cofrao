import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

// Só metadados públicos. Nenhum autor, e-mail ou caminho local entra no pacote.
export function historico(raiz) {
  const pagamentos = existsSync(join(raiz, "combinado/index.html"));
  const base = pagamentos ? "226ffa4a06c7bd9a00c56e988439cbce62a3acd8" : "2b689b95cbefaa0f83b474d521da533983c6b46c";
  const tag = pagamentos ? "submission-payments" : "submission-zk";
  const git = (...args) => execFileSync("git", args, { cwd: raiz, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  try {
    git("merge-base", "--is-ancestor", base, "HEAD");
    const linhas = git("log", "--date-order", "--format=%H%x09%cI%x09%s", base + "..HEAD");
    const itens = linhas ? linhas.split("\n").map(linha => {
      const [hash, data, assunto] = linha.split("\t");
      const titulo = hash.startsWith("2b689b9") ? "Ajustes de texto e de layout no celular" : assunto
        .replace(/\u2014/g, ",").replace(/carn\u00ea/gi, "pagamento em partes");
      const visual = /^(Traduz|Traz a tela e o guia|Ajustes de texto|Cofrão ZK: identidade|README|docs:|Documenta|Atualiza as capturas|Visual:)/i.test(titulo);
      const resumo = titulo.replace(/\b[A-Za-z]:[\\/].*|\S+@\S+/g, "[omitido]").replace(/roadmap/gi, "planos futuros");
      return { hash, data, titulo: resumo, visual };
    }) : [];
    return { tag, itens };
  } catch {
    return { tag, itens: null };
  }
}
