// Registro (o "porteiro" da lista de convidados): guarda so COMPROMISSOS publicos e publica a raiz.
// Ele decide quem entra na lista (aqui: codigo de convite ficticio). Nunca ve o segredo do usuario.
// Cadastro: folha nova no fim; a raiz de cada tamanho fica no historico (prefixo n -> raiz).
// Revogacao: a folha vira 0 e nasce uma raiz nova. Raizes ANTERIORES a revogacao deixam de ser aceitas
// (conhece) e saem do historico publico, porque ainda contem a folha revogada.
import { buildTree, LEAVES } from "./tree.mjs";
import { canonico } from "./campo.mjs";

const erro = (msg, codigo) => Object.assign(new Error(msg), { codigo });

export class Registro {
  constructor({ convites = [], folhasIniciais = [] } = {}) {
    this.convites = new Set(convites); // cada convite vale 1 cadastro
    this.folhas = folhasIniciais.map(BigInt);
    this.historico = [{ n: this.folhas.length, raiz: this.raiz() }];
    this.inicioValido = 0; // indice no historico da 1a raiz ainda aceita (muda a cada revogacao)
    this.ancoragens = new Map(); // raiz (string) -> { ok, tx, erro }
  }
  raiz() { return buildTree(this.folhas).root; }
  validas() { return this.historico.slice(this.inicioValido); }
  /** Politica "registro": aceita a raiz atual e as anteriores so enquanto nao houve revogacao depois delas. */
  conhece(raiz) { const r = BigInt(raiz); return this.validas().some((h) => h.raiz === r); }

  cadastrar({ convite, compromisso }) {
    if (!this.convites.has(convite)) throw erro("convite invalido ou ja usado", "convite");
    let c;
    try { c = BigInt(compromisso); } catch { c = -1n; }
    if (!canonico(c) || c === 0n) throw erro("compromisso invalido", "compromisso");
    if (this.folhas.some((f) => f === c)) throw erro("compromisso ja cadastrado", "duplicado");
    if (this.folhas.length >= LEAVES) throw erro("lista cheia (32)", "cheia");
    this.convites.delete(convite);
    this.folhas.push(c);
    const raiz = this.raiz();
    this.historico.push({ n: this.folhas.length, raiz });
    return { indice: this.folhas.length - 1, raiz };
  }

  /** Revoga um compromisso (so o operador do registro chama). */
  revogar({ compromisso }) {
    let c;
    try { c = BigInt(compromisso); } catch { c = -1n; }
    const i = c > 0n ? this.folhas.findIndex((f) => f === c) : -1;
    if (i < 0) throw erro("compromisso nao esta na lista", "desconhecido");
    this.folhas[i] = 0n;
    const raiz = this.raiz();
    this.historico.push({ n: this.folhas.length, raiz, revogacao: true });
    this.inicioValido = this.historico.length - 1;
    return { indice: i, raiz };
  }

  publico() {
    const anc = (r) => this.ancoragens.get(r.toString()) ?? null;
    return {
      folhas: this.folhas.map(String),
      raiz: this.raiz().toString(),
      historico: this.validas().map((h) => ({ n: h.n, raiz: h.raiz.toString() })),
      ancoragem: { raiz: this.raiz().toString(), ...(anc(this.raiz()) ?? { ok: false, nota: "raiz nao ancorada na Stellar" }) },
    };
  }
}
