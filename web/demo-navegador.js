// Liga a demonstracao no navegador (ver lib/sites-na-pagina.mjs): o registro e os dois sites de teste passam a
// rodar dentro desta pagina. So entra no pacote montado por `npm run web:publico` (ou `npm run web:demo`);
// em `npm run web` este arquivo nao e carregado e o cofre fala com os servidores locais de `npm run sites`.
// Precisa rodar ANTES do main.js: por isso instala o fetch simulado ja na carga do modulo, sem esperar nada.
import { criarSitesNaPagina, ORIGENS } from "../lib/sites-na-pagina.mjs";

let armazenamento = null;
try { armazenamento = globalThis.localStorage; } catch { /* navegador sem armazenamento: so memoria */ }

const fetchDoNavegador = globalThis.fetch.bind(globalThis);
const demo = criarSitesNaPagina({ armazenamento, fetchOriginal: fetchDoNavegador });
globalThis.fetch = demo.fetch;

function faixa() {
  if (document.getElementById("faixa-demo")) return;
  const el = document.createElement("aside");
  el.id = "faixa-demo";
  el.setAttribute("aria-label", "Aviso da demonstração");
  el.style.cssText = "margin:0;padding:.75rem 1rem;font:500 .9375rem/1.45 system-ui,sans-serif;background:var(--marca-clara,#eaf1ff);color:var(--tinta,#101d36);border-bottom:1px solid var(--borda,#d7e0ef);display:flex;flex-wrap:wrap;gap:.5rem 1rem;align-items:center;justify-content:center;text-align:center";
  const texto = document.createElement("span");
  texto.textContent = `Demonstração no navegador, com dados fictícios. O registro e os dois sites de teste rodam dentro desta página: os endereços ${new URL(ORIGENS.registro).host}, ${new URL(ORIGENS.caju).host} e ${new URL(ORIGENS.mandacaru).host} são simulados e nada é enviado a um servidor nosso. As consultas à testnet da Stellar são reais.`;
  const botao = document.createElement("button");
  botao.type = "button";
  botao.textContent = "Recomeçar a demonstração";
  botao.title = "Zera a lista de membros, os convites e as contas dos sites de teste. O seu cofre continua guardado.";
  botao.style.cssText = "font:inherit;font-weight:600;padding:.375rem .875rem;border-radius:999px;border:1px solid var(--marca,#1454d9);background:transparent;color:var(--realce,#134fc7);cursor:pointer;min-height:2.5rem";
  botao.addEventListener("click", () => {
    if (!confirm("Zerar a lista de membros, os convites e as contas dos sites de teste? O seu cofre continua guardado neste navegador.")) return;
    demo.recomecar();
    location.reload();
  });
  el.append(texto, botao);
  document.body.prepend(el);
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", faixa); else faixa();
