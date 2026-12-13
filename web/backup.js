// Cópia de segurança na tela: baixa o cofre cifrado e restaura um arquivo em outro navegador.
// A regra fica em lib/backup.mjs; aqui só há os botões. O módulo se liga sozinho pelos ids
// #exportar-cofre (botão), #importar-cofre (input type=file) e #msg-backup (texto); id que não existir é ignorado.
// Nada é decifrado aqui: depois de restaurar, a página recarrega e pede a senha mestra.
import { armazemLocalStorage } from "../lib/cofre.mjs";
import { exportarCopia, restaurarCopia, TAMANHO_MAX } from "../lib/backup.mjs";

const armazem = armazemLocalStorage("cofrao/cofre"); // a mesma chave de web/main.js
const $ = (id) => document.getElementById(id);
const dizer = (texto, classe = "") => { const m = $("msg-backup"); if (m) { m.textContent = texto; m.className = "msg " + classe; } };

const TEXTOS = [
  [/nenhum cofre/, "Este navegador ainda não tem um cofre para copiar."],
  [/grande demais/, "O arquivo é grande demais para ser uma cópia do cofre."],
  [/versao de cofre desconhecida/, "Esta cópia é de uma versão que este cofre não conhece."],
  [/copia vazia|copia invalida/, "Este arquivo não é uma cópia do cofre."],
];
const traduzir = (m) => TEXTOS.find(([re]) => re.test(m))?.[1] ?? "Não deu para concluir. Tente de novo.";

$("exportar-cofre")?.addEventListener("click", async () => {
  try {
    const { nome, conteudo } = await exportarCopia(armazem);
    const url = URL.createObjectURL(new Blob([conteudo], { type: "application/json" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: nome });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    dizer(`Cópia baixada: ${nome}. O arquivo está cifrado e só abre com a sua senha mestra.`, "ok");
  } catch (e) { dizer(traduzir(String(e.message)), "erro"); }
});

$("importar-cofre")?.addEventListener("change", async (ev) => {
  const campo = ev.target, arquivo = campo.files?.[0];
  if (!arquivo) return;
  try {
    if (arquivo.size > TAMANHO_MAX) throw new Error("copia grande demais");
    const texto = await arquivo.text();
    const existe = armazem.existe();
    if (existe && !confirm("Este navegador já tem um cofre. Trocar pelo cofre da cópia? O cofre atual será apagado e não dá para desfazer.")) { dizer("Nada foi alterado."); return; }
    await restaurarCopia(armazem, texto, { substituir: existe });
    dizer("Cópia restaurada. Abra o cofre com a senha mestra de quando a cópia foi feita.", "ok");
    setTimeout(() => location.reload(), 1200); // recarrega: a tela volta trancada, pedindo a senha mestra
  } catch (e) { dizer(traduzir(String(e.message)), "erro"); } finally { campo.value = ""; }
});
