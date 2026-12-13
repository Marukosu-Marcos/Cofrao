// Limite simples de requisicoes por chave (ex.: IP + rota), janela fixa. Memoria limitada por `maxChaves`.
export function criarLimitador({ max = 60, janelaMs = 60_000, maxChaves = 10_000, agora = () => Date.now() } = {}) {
  const contas = new Map(); // chave -> { inicio, n }
  return {
    /** true = pode seguir; false = passou do limite nesta janela. */
    permitir(chave) {
      const t = agora();
      let c = contas.get(chave);
      if (!c || t - c.inicio >= janelaMs) {
        if (!c && contas.size >= maxChaves) {
          for (const [k, v] of contas) if (t - v.inicio >= janelaMs) contas.delete(k);
          if (contas.size >= maxChaves) return false; // tabela cheia: recusa em vez de crescer
        }
        c = { inicio: t, n: 0 };
        contas.set(chave, c);
      }
      c.n++;
      return c.n <= max;
    },
    get tamanho() { return contas.size; },
  };
}
