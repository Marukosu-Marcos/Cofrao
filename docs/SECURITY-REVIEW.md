# Cofrão ZK: revisão de segurança (protótipo)

Revisor: QA/segurança, equipe do hackathon. Escopo: `lib/*.mjs` (sem `lib/transporte/`), `sites/server.mjs`, `cofre/cli.mjs`, `contracts/access-list`, artefatos de `zk/`, `package.json`/lockfile, histórico do git.
Base: commit `2b8ed9f` (branch `feat/cofrao-hackathon`). Os números de linha se referem a esse commit; o CORE está editando `lib/` em paralelo, então as linhas podem se deslocar. A coluna Status é atualizada a cada nova revisão.

Esta é uma revisão interna da equipe. Ela **não** é uma auditoria independente e não deve ser apresentada como tal.

Antes de hospedar o registro, revisar e ocultar detalhes dos erros de ancoragem em `/arvore`: eles podem revelar caminhos locais. Esta pendência não foi corrigida nesta rodada.

Nota: neste arquivo, "access-list/contrato/administrador/repositório do Caatinga" quer dizer o nosso próprio projeto anterior, feito com o toolkit Caatinga, e não algo operado pela equipe do Caatinga.

Nota: este é um retrato antigo. Alguns itens listados como abertos já foram corrigidos (H-2, L-2 e parte do M-5), e o commit de base `2b8ed9f` e os números de linha citados não existem neste repositório. Depois desta revisão, `scripts/prova-onchain.mjs` e `scripts/setup-testnet.mjs` passaram a assinar e enviar transações reais na testnet com contas descartáveis do friendbot; o caminho de login dos sites (`lib/stellar.mjs`) continua sendo simulação somente de leitura.

## Resumo da lista de ações (para o CORE, em ordem)

| ID | Sev | Título | Responsável | Status |
|---|---|---|---|---|
| C-1 | crítica | A Loja Caju confia na access-list do *Caatinga*: qualquer pessoa com os segredos públicos de TESTE entra, e o Cofrão ZK não controla quem está nessa lista | CORE | corrigido em parte: a Caju agora lê a access-list do próprio Cofrão ZK (`deploy/testnet.json`); a raiz dela ainda = 16 membros públicos de TESTE, declarado no README |
| H-1 | alta | Sem revogação: toda raiz histórica é aceita para sempre (política do registro) / últimas 6 raízes (contrato) | CORE | corrigido em parte: revogação no registro + raízes antigas descartadas (testado em e2e); on-chain continua o anel de 6 |
| H-2 | alta | Senha mestra por variável de ambiente e por **argv** (`senha-guardar <site> <user> <password>`) | CORE | aberto |
| H-3 | alta | Armazenamento de desafios sem limite + `POST /desafio` sem autenticação + 2 chamadas ao RPC público por `/entrar` = DoS barato / amplificação de RPC; sem limite de taxa | CORE | corrigido em parte: limitador por IP + teto de desafios pendentes acrescentados (`lib/limite.mjs`), sem teste de carga |
| H-4 | alta | Os códigos de convite são fixos no código e públicos (`CONVITE-DEMO-1..3`); o registro é a única âncora de confiança para a lista de membros, sem autenticação nem auditoria | CORE | aberto (aceitável para a demonstração, se declarado) |
| M-1 | média | A prova não fica presa ao cliente/sessão que a envia: quem vê o corpo primeiro (HTTP sem criptografia) pode enviá-lo | CORE | aberto |
| M-2 | média | O site confia na resposta de `is_known_root` (e no resultado da simulação) de um único RPC público, sem verificação | CORE | aberto (documentar) |
| M-3 | média | `/estado` e a página HTML publicam a linha do tempo de logins, com prefixos de pseudônimo, para qualquer pessoa | CORE | aberto |
| M-4 | média | Conjunto de anonimato pequeno (no máximo 32 folhas, 16 delas membros de TESTE com segredos públicos) | produto | por projeto, documentar |
| M-5 | média | Cofre: scrypt N=2^16 abaixo da recomendação atual; o AAD não prende o cabeçalho (versão, parâmetros do KDF, sal) | CORE | aberto |
| M-6 | média | Sem conferência do cabeçalho Host nos servidores em 127.0.0.1 (DNS rebinding consegue ler `/arvore`, `/estado`) | CORE | aberto |
| M-7 | média | A verificação da cerimônia não é reproduzível a partir deste repositório (sem `.ptau`, sem `main.r1cs`, hash do wasm não fixado) | docs/CORE | aberto (documentar) |
| L-1 | baixa | Faixas com circunflexo (caret) no `package.json` (`@noble/*`, `@stellar/stellar-sdk`, vite; nym fixado depois) | CORE | aberto (`npm ci` + lockfile reduz o risco) |
| L-2 | baixa | `.gitignore` sem `target/`, `dist/`, `.env*` (já existe um `target/` não rastreado) | CORE/líder | aberto |
| L-3 | baixa | Senha mestra mantida em texto puro no objeto `Cofre` durante todo o processo | CORE | aberto |
| L-4 | baixa | Um atacante que descobre um `desafioId` pode queimá-lo (ele é consumido antes da validação) | - | aceito (correto contra repetição) |
| L-5 | baixa | O comando `entrar` da CLI imprime o nullifier completo + detalhes da verificação na saída padrão | CORE | aberto |
| L-6 | baixa | Textos de erro do RPC / de exceções são devolvidos aos clientes (`detalhe`, `erro`) | CORE | aberto |
| L-7 | baixa | O modo `0o600` é ignorado no Windows; sobra um `.tmp` antigo se o processo cair | CORE | aberto |
| I-x | info | Coisas conferidas e consideradas OK (veja o fim) | - | - |

---

## Crítica

### C-1. A Loja Caju aceita qualquer raiz da access-list do Caatinga, inclusive a raiz dos membros de TESTE com segredos públicos
- Onde: `lib/stellar.mjs:11` (`accessList: CBOPQY44…` = contrato do Caatinga), `lib/site.mjs:48-52`, `lib/tree.mjs:7-11` (`testMember(i) = {secret: 1000+i, trapdoor: 5000+i}`), `sites/server.mjs:73`.
- Impacto: A raiz dos 16 membros de TESTE está ancorada na testnet da Stellar. Os segredos deles estão no repositório. Qualquer pessoa pode produzir uma prova válida para qualquer uma das 16 identidades e entrar na Caju com aquele pseudônimo (e calcular o pseudônimo de todo membro de TESTE em todos os sites, já que `nullifier = Poseidon(secret, escopo)` é público para eles). O Cofrão ZK também não tem controle de administrador sobre essa lista: novos membros do Cofrão ZK nunca podem ser ancorados ali (o README já admite que a Caju os recusa), e o administrador do Caatinga pode acrescentar raízes que o Cofrão ZK não conhece.
- Correção: (1) Implantar a access-list específica do Cofrão ZK (CORE, em andamento), ler o ID dela de `deploy/testnet.json` e ancorar só raízes do registro do Cofrão ZK. (2) Manter os membros de TESTE só atrás de uma flag `--demo` explícita e marcar os pseudônimos como públicos na interface e no README. (3) No README, dizer com clareza que as identidades de TESTE são públicas e que o "login" como membro de TESTE não prova nada sobre a pessoa.

## Alta

### H-1. Sem revogação; raízes antigas aceitas para sempre
- Onde: `lib/registro.mjs:14` (`conhece` = qualquer raiz do histórico completo), `lib/registro.mjs:11,25` (só acrescenta), `sites/server.mjs:75`; o contrato `contracts/access-list/src/lib.rs:85-108` mantém um anel de 6 raízes, sem remoção.
- Impacto: Um membro removido/comprometido continua provando que faz parte com qualquer raiz antiga que o continha. Pela política do registro, para sempre. On-chain, até que 6 raízes mais novas a empurrem para fora (não depende do atacante, é controlado pelo administrador).
- Correção: (a) Revogação = trocar a folha do membro por 0 (ou por uma lápide) e publicar uma nova raiz; (b) os sites aceitam só a raiz **atual**, ou a atual + raízes mais novas que uma janela curta (por exemplo, 1-2 raízes / N minutos) e, o ponto crítico, **descartam todas as raízes anteriores a uma revogação** (contrato: `revoke`/`set_root` com uma flag `reset_ring`; registro: `historico` limpo na revogação). (c) Acrescentar um teste: membro revogado recusado nos dois sites (o teste e2e já está escrito e fica pulado até isso entrar).

### H-2. Senha mestra por variável de ambiente e por argumentos do processo
- Onde: `cofre/cli.mjs:16` (`COFRE_SENHA`), `cofre/cli.mjs:7,33` (`senha-guardar <site> <usuario> <senha>` coloca uma senha guardada no argv).
- Impacto: o argv fica visível para todo processo local (`ps`, Gerenciador de Tarefas, WMI `Win32_Process.CommandLine`), para o histórico do shell e para relatórios de falha. Variáveis de ambiente são herdadas pelos processos filhos e legíveis por processos do mesmo usuário; `$env:COFRE_SENHA='…'` vai parar no histórico do PSReadLine (`ConsoleHost_history.txt`). Para um cofre de senhas, este é o segredo principal.
- Correção: ler a senha mestra do TTY com o eco desligado (`readline` com saída silenciada, ou `process.stdin.setRawMode`), com alternativa por pipe na entrada padrão para os testes; manter `COFRE_SENHA` só atrás de `--senha-env`, para CI, e imprimir um aviso. No `senha-guardar`, pedir a senha do site de forma interativa, nunca pelo argv. Documentar no README.

### H-3. DoS: desafios sem limite, sem limite de taxa, amplificação de RPC
- Onde: `lib/site.mjs:23,27-33` (o Map cresce; só as entradas vencidas são removidas, e só no próximo `novoDesafio`), `sites/server.mjs:47` (`POST /desafio` sem autenticação, que também é uma "requisição simples" de CORS que qualquer página web pode disparar), `lib/site.mjs:49,60` (cada `/entrar` com formato válido dispara `is_known_root` + a simulação de `verify_proof_embedded` no RPC público **antes** da verificação local, para a conferência da raiz), `sites/server.mjs:21-24` (corpo de 64 KB, tudo bem).
- Impacto: ~1M de `POST /desafio` em 120 s mantém ~1M de entradas vivas (centenas de MB). Cada `/entrar` forjado custa um desafio, mas faz o servidor chamar o RPC público do Soroban; o RPC vai limitar o IP do servidor e quebrar o login de todo mundo (falha fechada → `stellar_indisponivel`). Além disso, o `snarkjs.verify` pesa na CPU (pairing) a cada requisição.
- Correção: limitar o mapa de desafios (por exemplo, 10k, recusando com 429 quando estiver cheio) e limpar com um temporizador; balde de fichas (token bucket) por IP em `/desafio` e `/entrar`; rodar primeiro o `verificarLocal` **local** e as conferências baratas, e só depois a conferência da raiz na Stellar e a simulação (ordem: formato → escopo → signal → verificação local → raiz na Stellar → simulação on-chain opcional); guardar em cache os resultados de `is_known_root` por raiz, com um TTL curto.

### H-4. Confiança no registro: códigos de convite públicos, sem autenticação de administrador, o registro decide sozinho quem é membro
- Onde: `sites/server.mjs:72` (`CONVITE-DEMO-1..3` no código-fonte), `lib/registro.mjs:15-27`, `sites/server.mjs:63-66` (`POST /cadastro`, sem autenticação, sem limite de taxa).
- Impacto: Qualquer pessoa que leia o repositório pode cadastrar 3 identidades em uma demonstração em execução; o operador do registro pode acrescentar folhas Sybil em silêncio (inflando/esvaziando o anonimato, colocando a si mesmo em todas as listas). Os clientes recebem `/arvore` sem autenticação (a solidez continua garantida pela conferência da raiz feita pelo site, então é uma questão de confiança/privacidade, não de falsificação).
- Correção: Para a demonstração, gerar convites aleatórios na inicialização e mostrá-los no console do operador (ou ler do ambiente), e dizer isso. Documentar que "o registro/administrador é confiável para decidir quem é membro; a ancoragem na Stellar torna as mudanças públicas e auditáveis, mas não dispensa a confiança". Como opção, assinar as respostas de `/arvore` com a chave do administrador e deixar o cliente comparar a raiz com a Stellar.

## Média

### M-1. A prova não fica presa ao cliente que a envia
- Onde: `lib/campo.mjs:16-17` (signal = H(origin | id | nonce)), `lib/site.mjs:37-72`.
- Impacto: O desafio de uso único impede a repetição *depois* do uso, mas um observador da rede (a demonstração usa `http://` sem criptografia) ou um intermediário/extensão malicioso que veja o corpo primeiro pode enviá-lo e conseguir o login. Hoje não se emite sessão/token, então o impacto se limita à demonstração, mas um produto entregaria a sessão ao atacante.
- Correção: incluir no signal uma chave pública efêmera do cliente (ou o TLS exporter / o hash do cookie de sessão) e exigir que a sessão seguinte seja assinada por essa chave; servir por HTTPS fora de localhost.

### M-2. A conferência da raiz e a verificação on-chain dependem de um único RPC público
- Onde: `lib/stellar.mjs:9,18-26`, `lib/site.mjs:49-52,59-64`.
- Impacto: As respostas de `simulateTransaction` não são autenticadas além do TLS. Um RPC comprometido ou falsificado que devolva `true` para `is_known_root` deixa um atacante entrar com uma árvore feita por ele (a verificação local do Groth16 continua passando para essa raiz). "Verificado na Stellar" aqui quer dizer "uma simulação em um RPC público devolveu true", não uma transação no ledger.
- Correção: documentar com precisão ("simulação, sem transação, sem taxa"); como opção, consultar dois provedores de RPC, ou manter um conjunto de raízes em cache local, atualizado a partir dos eventos do contrato; nunca chamar o resultado de "verificação on-chain" sem o hash de uma transação enviada.

### M-3. Linha do tempo de logins exposta publicamente
- Onde: `sites/server.mjs:29-40,52`; `lib/site.mjs:71`.
- Impacto: Qualquer pessoa pode consultar `/estado` repetidamente e ver cada login com o horário e os 8 primeiros caracteres hex do pseudônimo → isso correlaciona a atividade de um usuário ao longo do tempo; combinado com o horário de `/cadastro` no registro, permite ligar um cadastro novo ao primeiro login dele.
- Correção: colocar `/estado` atrás de uma flag de demonstração ou remover os prefixos de pseudônimo; mostrar só contagens agregadas.

### M-4. O conjunto de anonimato é minúsculo e em parte público
- Onde: `lib/tree.mjs:4-5` (profundidade 5 → 32 folhas), `sites/server.mjs:73` (16 folhas de TESTE com segredos públicos).
- Impacto: O conjunto de anonimato real de um usuário novo = (número de membros reais), hoje 1-3 em uma demonstração. O limite inferior do índice da folha vaza pelo prefixo de raiz usado (`lib/cliente.mjs:15`), quando os sites aceitam raízes antigas. Os pseudônimos não podem ser ligados entre sites por meios criptográficos (`event_id` diferente), mas os metadados de rede (IP, horário) os ligam, a menos que o transporte os esconda (o caminho opcional pela Nym cobre só as leituras da Stellar feitas pelo cofre).
- Correção: documentar; não alegar anonimato; uma árvore maior no futuro exige um circuito novo e uma cerimônia nova.

### M-5. KDF e AAD do cofre
- Onde: `lib/cofre.mjs:11-12,14,19,27`.
- Impacto: scrypt N=2^16, r=8, p=1 (64 MiB) fica abaixo do mínimo atual da OWASP (N=2^17, r=8, p=1). O AAD é a constante `"cofre-zk/v1"`, então o cabeçalho (versão, parâmetros do KDF, sal) não é autenticado; `decifrar` ignora `arq.kdf` e usa a constante, então hoje não há downgrade, mas uma versão futura que lesse os parâmetros do arquivo ficaria exposta.
- Correção: N=2^17 (maxmem ≥ 256 MiB já está definido); AAD = JSON canônico de `{versao, kdf, sal}`; ler os parâmetros do KDF do cabeçalho ao abrir e conferir os limites (recusar abaixo do mínimo). Manter o teste que já existe para senha errada.

### M-6. Sem validação de Host / Origin nos servidores em localhost
- Onde: `sites/server.mjs:42-56,58-70`.
- Impacto: Um DNS rebinding a partir de qualquer página web deixa um atacante ler `GET /arvore` e `/estado` e acionar `POST /cadastro` com um convite vazado. A lista de origens permitidas do CORS (`http://127.0.0.1:4199`) está correta, mas não impede o rebinding.
- Correção: recusar requisições cujo `Host` não seja `127.0.0.1:<port>` / `localhost:<port>`; recusar `POST` com um cabeçalho `Origin` fora da lista permitida.

### M-7. Procedência dos artefatos só em parte verificável
- Conferido: sha256 de `zk/circuit_final.zkey` = `f195c2ab04c2f7edbf0998d16caf98b570957c85353ba0bc0555267a152f44f4` e de `zk/verification_key.json` = `e3e6246087904890401c2d228596daf6df50a31bd91cf8f6c4c9e4615f522477`. **Os dois batem** com a transcrição da cerimônia (`ceremony/TRANSCRIPT.md:49-50`, `ceremony/README.md:33-34`). O `ceremony/phase2/verification_key.json` tem o mesmo hash.
- Lacuna: o `ceremony/README.md` manda o leitor verificar com `phase1/pot13_final.ptau`, `phase2/main_final.zkey` e `main.r1cs`, e nenhum deles está neste repositório; o `zk/main.wasm` (sha256 `d97edc8e2d374a8d08d5e34e7fac16fcbbc51da9c6a7c473a4212505c2870c4f`) não está fixado na transcrição. `zk/main.circom` e `zk/circuits/main.circom` diferem só nos fins de linha. Os participantes da cerimônia foram agentes de IA em uma máquina, conduzidos por um operador (declarado em `ceremony/README.md`), então a premissa de "pelo menos um participante honesto" é fraca.
- Correção: acrescentar `scripts/verify-artifacts.mjs` (conferência de sha256, CORE) e dizer no README onde obter o `.ptau`/`r1cs` (repositório do Caatinga), ou então remover as instruções; declarar a ressalva da cerimônia no README.

## Baixa

- **L-1 cadeia de suprimentos** (`package.json`): `@noble/ciphers ^2.5.0`, `@noble/hashes ^2.5.0`, `@stellar/stellar-sdk ^16.0.1`, `@nymproject/mix-fetch-full-fat ^1.4.4`, `vite ^6.4.6` são faixas; `snarkjs 0.7.5` e `@caatinga/zk 3.14.1` estão fixados. Depois desta revisão, o pacote da Nym foi trocado por `@nymproject/mix-fetch`, fixado em 3.1.1. O `package-lock.json` existe, com hashes de integridade, e resolve `@caatinga/zk` a partir do registro público do npm. Correção: fixar versões exatas; o README diz `npm ci` (não `npm install`).
- **L-2 `.gitignore`**: só `node_modules/` e `.dados/`. Acrescentar `target/`, `dist/`, `.env*`, `*.tmp`, `test-results/`, `playwright-report/`.
- **L-3** `lib/cofre.mjs:44,54`: o texto da senha fica guardado no objeto para cifrar de novo. Correção: guardar a chave derivada + o sal (reusar o sal por arquivo, ou derivar de novo só quando houver um salvamento explícito).
- **L-4** `lib/site.mjs:40`: consumir o desafio antes da validação é a escolha correta contra repetição; o efeito colateral é que qualquer pessoa que descubra um id pode cancelar aquele login. Aceito.
- **L-5** `cofre/cli.mjs:30`: imprime o pseudônimo completo do site e os metadados da verificação. Tudo bem para uma demonstração; em um produto, imprimir só os primeiros bytes.
- **L-6** `sites/server.mjs:54,68`, `lib/site.mjs:51,62`: mensagens de exceção e erros do RPC são devolvidos ao cliente (truncados). O melhor é usar códigos de erro fixos.
- **L-7** `lib/cofre.mjs:33-38`: `mode: 0o600` não tem efeito no Windows; o `.tmp` fica para trás se o processo morrer entre a escrita e o rename. Baixa.

## Conferido e OK (info)

- **Ciclo de vida do desafio / repetição** (`lib/site.mjs:27-45`): id de 96 bits, nonce de 128 bits vindo de `crypto.randomBytes`; TTL de 120 s; apagado de forma síncrona *antes* de qualquer `await`, então dois envios simultâneos não conseguem passar os dois. A repetição de um corpo já aceito é recusada (`motivo: "desafio"`), com teste unitário e teste e2e.
- **Vínculo com a origem** (`lib/cliente.mjs:27-30`, `lib/site.mjs:44-45`): o cliente tira o `event_id` e o `signal` da URL **que ele abriu**, não do desafio; o site confere os dois com a própria origem configurada. Um desafio repassado a partir de uma origem de phishing produz uma prova que o site real recusa (`escopo`/`signal`), e o cliente recusa antes, quando `desafio.origem` é diferente. No aplicativo web, a "origem aberta" precisa vir de algo que o usuário controla (barra de endereço / extensão), não do conteúdo da página: WEB deve confirmar.
- **Pseudônimos**: `nullifier = Poseidon(secret, escopo(origin))`. Estável por site (a ligação dentro de um mesmo site é intencional), diferente entre sites; sem o segredo, os sites não conseguem ligar os dois. Note que `http` ou `https` e a porta fazem parte da origem, então o mesmo site em outra porta é outra conta.
- **Entradas públicas canônicas**: `lib/site.mjs:42` exige exatamente 4 sinais, todos `0 ≤ x < r`; `campoDeTexto` trunca o SHA-256 para 248 bits, então escopo/signal ficam sempre `< r`; o contrato também confere as entradas canônicas (`lib.rs:37-39,120`). O Poseidon recusa entradas fora do campo.
- **Validação de entrada do registro** (`lib/registro.mjs:18-21`): o compromisso precisa ser canônico, diferente de zero e não duplicado; lista limitada a 32.
- **Criptografia do cofre**: AES-256-GCM, sal novo de 16 bytes e IV novo de 12 bytes a cada salvamento, tag de autenticação conferida, senha errada → erro genérico; o segredo não aparece no arquivo (teste unitário).
- **O caminho de código da Stellar é somente de leitura**: `lib/stellar.mjs` só monta e simula; sem assinatura, sem chave secreta no código nem no histórico (conferido com regex). Toda afirmação de "verificação on-chain" precisa dizer "simulada".
- **Logs**: os servidores não escrevem logs no console; os eventos dos sites guardam só os 8 primeiros caracteres hex do pseudônimo (mas veja o M-3).
