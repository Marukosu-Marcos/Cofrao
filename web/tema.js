(() => {
  const raiz = document.documentElement;
  const botao = document.querySelector('.zk-tema');
  function aplicar(escuro) {
    raiz.dataset.tema = escuro ? 'escuro' : 'claro';
    botao.setAttribute('aria-label', escuro ? 'Usar modo claro' : 'Usar modo escuro');
    botao.title = botao.getAttribute('aria-label');
  }
  let tema;
  try { tema = localStorage.getItem('cofrao.aparencia'); } catch {}
  aplicar(tema ? tema === 'escuro' : matchMedia('(prefers-color-scheme: dark)').matches);
  botao.addEventListener('click', () => {
    aplicar(raiz.dataset.tema !== 'escuro');
    try { localStorage.setItem('cofrao.aparencia', raiz.dataset.tema); } catch {}
  });
})();
