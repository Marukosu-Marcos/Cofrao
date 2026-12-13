const modulos = import.meta.glob("./backup.js", { eager: true });
const backupDisponivel = Boolean(modulos["./backup.js"]);
const el = id => document.getElementById(id);
const menu = document.querySelector(".interno");
let anterior = "cadeado";

export function prepararEntrada(existe) {
  el("comecar").textContent = existe ? "Abrir meu cofre" : "Criar meu cofre";
  el("orientacao").textContent = existe
    ? "Use a mesma senha mestra. Ao entrar novamente em um site com este cofre, você volta à mesma conta."
    : "Esta é uma conta local. Se esquecer a senha mestra, não será possível recuperá-la.";
  navegar(existe ? "cadeado" : "guia");
}

export function navegar(destino) {
  const aberto = !el("tela-cofre").hidden;
  menu.hidden = !aberto;
  if (destino === "copia") {
    anterior = el("guia").hidden ? "cadeado" : "guia";
    el("msg-backup").textContent = "";
    el("msg-backup").className = "msg";
    el("importar-cofre").value = "";
    if (!backupDisponivel) {
      el("importar-cofre").disabled = el("exportar-cofre").disabled = true;
      el("msg-backup").textContent = "Prévia visual. A cópia e a restauração ainda não estão disponíveis nesta versão.";
      el("msg-backup").className = "msg aviso-txt";
    }
  }
  el("voltar-copia").hidden = aberto;
  el("exportar-cofre").hidden = el("sem-importar").hidden = !aberto;
  el("escolher-arquivo").hidden = el("sem-exportar").hidden = aberto;
  el("tela-cadeado").hidden = destino !== "cadeado";
  for (const id of ["guia", "copia", "senhas", "provas"]) el(id).hidden = id !== destino;
  for (const b of menu.querySelectorAll("button")) {
    if (b.dataset.ir === destino) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  }
  if (destino !== "senhas") {
    for (const b of el("lista-senhas").querySelectorAll("button")) {
      if (b.textContent === "Ocultar") b.click();
    }
    el("form-senha").reset();
    el("aviso-senhas").textContent = "";
    el("aviso-senhas").className = "msg";
  }
  if (destino !== "cadeado") {
    el("senha").value = el("senha2").value = "";
    if (el("ver-senha").checked) el("ver-senha").click();
  }
  const foco = destino === "cadeado" ? el("senha") :
    destino === "provas" ? el("titulo-cofre") : el(destino).querySelector("h2");
  foco.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}
for (const b of document.querySelectorAll("[data-ir]")) {
  b.addEventListener("click", () => navegar(b.id === "voltar-copia" ? anterior : b.dataset.ir));
}
