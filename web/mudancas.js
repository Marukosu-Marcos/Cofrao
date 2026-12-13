const { tag, itens } = __HISTORICO_ZK__;
const repo = "https://github.com/Marukosu-Marcos/Cofrao";
const retorno = document.querySelector("#versao-enviada");
retorno.href = import.meta.env.VITE_VERSAO_ENVIADA || repo + "/tree/" + tag;
const dataLocal = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short", timeStyle: "medium", timeZone: "America/Sao_Paulo"
});

function elemento(tipo, texto) {
  const no = document.createElement(tipo);
  no.textContent = texto;
  return no;
}

const lista = document.getElementById("historico-zk");
for (const item of itens || []) {
  const li = document.createElement("li");
  const data = elemento("time", dataLocal.format(new Date(item.data)));
  data.dateTime = item.data;
  const selo = elemento("span", item.visual ? "Visual e texto" : "Funcionamento");
  selo.className = item.visual ? "visual" : "funcional";
  const codigo = elemento("code", item.hash.slice(0, 7));
  codigo.title = item.hash;
  li.append(data, selo, elemento("b", item.titulo), codigo);
  lista.append(li);
}
if (!itens?.length) {
  lista.replaceWith(elemento("p", itens ? "Não há alterações registradas desde a entrega." :
    "Histórico indisponível nesta cópia. Confira as versões enviadas nos links acima."));
}

const pagina = document.getElementById("mudancas");
function exibirHistorico() {
  const mostrar = location.hash === "#mudancas";
  pagina.hidden = !mostrar;
  document.querySelector("main").hidden = mostrar;
  document.querySelector("#abrir-historico").hidden = mostrar;
  if (mostrar) {
    for (const b of document.querySelectorAll("#lista-senhas button")) {
      if (b.textContent === "Ocultar") b.click();
    }
    pagina.querySelector("h2").focus({ preventScroll: true });
  }
  window.scrollTo(0, 0);
}
document.querySelector("#trancar").addEventListener("click", () => {
  if (location.hash === "#mudancas") location.hash = "cofre";
});
window.addEventListener("hashchange", exibirHistorico);
if (location.hash === "#mudancas") exibirHistorico();
