# API do núcleo (lib/) para o navegador

Todos os módulos abaixo são isomórficos (Node + navegador), sem `node:*` no topo. Só Node: `lib/armazem-arquivo.mjs`, `lib/zk-node.mjs`, `lib/ancora-stellar.mjs`, `lib/limite.mjs`.

## Cofre: `lib/cofre.mjs`
Armazém = `{ ler(): string|null, gravar(conteudo: string), existe(): boolean }` (sync ou async).
- `armazemLocalStorage(chave = "cofrao/cofre", ls = localStorage)`, `armazemMemoria()`
- `await Cofre.criar(armazem, senha, { identidade? })`: senha com 12+ caracteres; erro se já existir.
- `await Cofre.abrir(armazem, senha)`: erro `"senha mestra errada ou cofre alterado"`.
- `cofre.compromisso: bigint` (a folha pública), `cofre.identidade`, `cofre.dados`
- `await cofre.guardarSenha({ site, usuario, senha })`, `cofre.senhaDe(site)`, `await cofre.salvar()`
- Baixo nível: `derivarChave(senha, sal, kdf?)`, `cifrarCofre(obj, senha)`, `decifrarCofre(arq, senha)`, `novaIdentidade()`
- KDF: scrypt N=2^16, r=8, p=1 (`scryptAsync`, cerca de 1 a 3 s no navegador) e AES-256-GCM. Formato v1, igual ao da versão anterior baseada em node:crypto.

## ZK: `lib/zk.mjs`
- No navegador, chame **antes** de provar: `configurarZk({ wasm: "/zk/main.wasm", zkey: "/zk/circuit_final.zkey" })` (URLs).
- `VK` (já embutida), `await provar({ identidade, arvore, indice, eventId, signal })`, `await verificarLocal(proof, publicSignals, vk?)`

## Login e cadastro: `lib/cliente.mjs`
- `await cadastrar({ cofre, urlRegistro, convite, fetchImpl? })` retorna `{ indice, raiz, ancoragem: { ok, tx?, erro?, nota? } }`
- `await entrarNoSite({ cofre, urlSite, urlRegistro, fetchImpl?, fetchStellar? })` retorna a resposta do site: `{ ok, conta, novaConta, entradas, verificacoes, msProva }` ou `{ ok:false, motivo, detalhe }`.
- `await prepararLogin({ cofre, desafio, origemAberta, registro, fetchStellar? })` retorna `{ desafioId, proof, publicSignals, msProva }`. Lança erro de phishing se `desafio.origem !== origemAberta`.
- `await escolherArvore({ registro, compromisso, politicaRaiz, fetchStellar? })` retorna `{ arvore, indice, raizStellar }`.
- `fetchImpl` cobre registro e sites. `fetchStellar` é usado só na leitura pública `is_known_root` (pode ser o mixFetch da Nym).

## Stellar (testnet, só leitura): `lib/stellar.mjs`
- `TESTNET`: `{ rpc, verifier, accessList (Cofrão), accessListCaatinga, fonteSimulacao }`, lido de `deploy/testnet.json`.
- `await raizNaStellar(raiz, { fetchImpl?, rpcUrl?, contrato? })` retorna `{ ok, conhecida, ledger, ms, erro? }`.
- `await verificarNaStellar(proof, publicSignals, vk, { fetchImpl?, rpcUrl? })` retorna `{ ok, aceita, ledger, instrucoes, ms }`.
- `await simular(contrato, metodo, argsScVal, { fetchImpl })`: faz o POST JSON-RPC `simulateTransaction` com `fetchImpl`.

## Campo e árvore
- `lib/campo.mjs`: `escopoDoSite(origem)`, `signalDoDesafio({ origem, id, nonce })`, `hex32(x)`, `campoAleatorio()`
- `lib/tree.mjs`: `buildTree(folhas)`, `testMember(i)` (somente TESTE, segredo público), `commitment(m)`

## HTTP (sites/server.mjs)
- Registro (:4100): `GET /arvore` retorna `{ folhas, raiz, historico, ancoragem }`; `POST /cadastro {convite, compromisso}`; `POST /revogar {compromisso}` (só existe se `REGISTRO_TOKEN_ADMIN` estiver definido; exige `Authorization: Bearer`).
- Sites (:4101 Caju/Stellar, :4102 Mandacaru/registro): `POST /desafio`, `POST /entrar`, `GET /estado`. Limite por IP: 429.
- CORS: `http://127.0.0.1:4199`, `http://localhost:4199`, mais as origens em `CORS_ORIGENS` (separadas por vírgula).
- `subirTudo()` agora é **async**.
