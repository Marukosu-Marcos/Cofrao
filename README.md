# Cofrão ZK

> Trabalho posterior ao prazo do Caatinga Bounties; o que foi enviado está nas tags submission-zk e submission-payments.

**Protótipo.** Um cofre de senhas de código aberto em que, para entrar nos sites integrados, basta uma prova de conhecimento zero: nenhuma senha é enviada, cada site vê um pseudônimo diferente e a raiz da lista de membros fica ancorada em um contrato Soroban na testnet da Stellar.

> Protótipo de hackathon com dados fictícios. Sem auditoria. Não use senhas reais, identidades reais nem contas da mainnet.

## Como se usa

Maquetes das telas, nos modos claro e escuro, só com dados de teste. Elas mostram o desenho da próxima versão da tela; a tela deste repositório pode ter pequenas diferenças.

| Passo | Modo claro | Modo escuro |
|---|---|---|
| **1. Crie o cofre.** Invente uma senha mestra de 12 caracteres ou mais. O cofre fica cifrado só neste navegador. | ![Criar o cofre, modo claro](docs/telas/02-criar-claro.webp) | ![Criar o cofre, modo escuro](docs/telas/02-criar-escuro.webp) |
| **2. Entre em um site com a prova.** O site recebe uma prova e um pseudônimo, nunca a sua senha. Uma prova copiada é recusada. | ![Entrar com prova, modo claro](docs/telas/04-prova-claro.webp) | ![Entrar com prova, modo escuro](docs/telas/04-prova-escuro.webp) |
| **3. Pague um pedido em partes.** Na aba **Combinado do Cofrão**, o contrato guarda cada parte e paga a loja quando o valor se completa. É a reprodução de uma execução gravada na testnet. | ![Pagar em partes no Combinado, modo claro](docs/telas/05-pagar-claro.webp) | ![Pagar em partes no Combinado, modo escuro](docs/telas/05-pagar-escuro.webp) |

Para abrir: rode `npm run sites` em um terminal, `npm run web` em outro e abra `http://127.0.0.1:4199`. O botão no canto superior direito troca entre claro e escuro, e a escolha fica guardada no navegador.
O site tem duas abas no topo: **Gerenciador de senhas** (azul) e **Combinado do Cofrão** (verde).

## Teste rápido (uns 5 minutos)

Não precisa de carteira nem de conta na Stellar. Você só precisa do Node.js 22 ou mais novo e de internet. O cofre roda no seu computador e lê a testnet da Stellar.

1. Na pasta do projeto, rode `npm ci`.
2. Em um terminal, rode `npm run sites` e deixe aberto.
3. Em outro terminal, rode `npm run web` e abra `http://127.0.0.1:4199`.
4. Crie o cofre com uma senha inventada de 12 ou mais caracteres e escolha **Membro de demonstração nº 3**.
5. Clique em **Entrar na Loja Caju** e depois em **Entrar no Clube Mandacaru**. Os dois mostram `ACEITO`, cada um com um pseudônimo diferente.
6. Clique em **Repetir a última prova**. O site mostra `REPETIÇÃO RECUSADA`.

O login não envia transação: ele lê a testnet e simula o verificador. Para enviar transações reais na testnet, rode `npm run prova:onchain`. O programa cria e abastece uma conta descartável sozinho.

## Roteiro completo (uns 5 minutos, sem nenhuma chave nossa)

Você precisa do Node.js 22 ou mais novo (`node -v`), do npm e de internet. Não precisa de conta na Stellar, de Rust nem do stellar CLI. Rode tudo na pasta do repositório.

| # | Comando | O que você deve ver |
|---|---|---|
| 1 | `npm ci` | Instala as dependências (avisos do npm audit são esperados) |
| 2 | `npm test` | `pass 22`, `fail 0` (sem internet) |
| 3 | `npm run prova:onchain` | Quatro links do stellar.expert: caso 1 `SUCCESS`, casos 2 e 3 `FAILED (contract error #5)`, caso 4 `FAILED (contract error #4)`. São transações reais na testnet, pagas por uma conta descartável criada pelo próprio programa |
| 4 | `npm run setup:testnet` | Cria a sua conta descartável na testnet e o seu contrato access-list; termina com `is_known_root = true` e os links |
| 5 | Terminal 1, bash: `ANCORAR_STELLAR=1 npm run sites` | `ancoragem Stellar: LIGADA` e três endereços locais (portas 4100, 4101 e 4102). Deixe rodando |
|   | Terminal 1, PowerShell: `$env:ANCORAR_STELLAR='1'; npm run sites` | O mesmo |
| 6 | Terminal 2: `npm run web` | O Vite serve o cofre em `http://127.0.0.1:4199`. Deixe rodando |
| 7 | No navegador, em `http://127.0.0.1:4199`: crie um cofre (senha fictícia, 12 caracteres ou mais, "Nova identidade aleatória") e clique em **Entrar** com `CONVITE-DEMO-1` | "Você entrou na posição 16" e, em seguida, a raiz nova "ancorada na testnet da Stellar", com o link da transação. Leva de 5 a 10 segundos: é uma transação real, assinada pela sua conta descartável |
| 8 | Clique em **Entrar na Loja Caju** e depois em **Entrar no Clube Mandacaru**. O painel "Etapas ao vivo" mostra cada etapa na hora em que acontece, com o tempo | `ACEITO` nos dois, com dois pseudônimos diferentes |
| 9 | Clique em **Repetir a última prova** | `REPETIÇÃO RECUSADA` |

Se algo der errado:
- **Porta em uso (`EADDRINUSE`)**: outro programa está usando a 4100, 4101, 4102 ou 4199. Feche esse programa e rode o comando de novo.
- **A página mostra "Abra o seu cofre" em vez de "Crie o seu cofre"**: este navegador tem um cofre de uma execução anterior. Clique em **Apagar cofre local** (isso remove só o cofre de teste local).
- **A entrada na lista ou a Loja Caju recusa depois que você reiniciou `npm run sites`**: o registro recomeça dos 16 membros de teste e os convites voltam ao início. Não precisa apagar o cofre: entre na lista de novo com `CONVITE-DEMO-1` e cada site volta a ver o mesmo pseudônimo de antes (conferido em `tests/recuperacao.test.mjs`). O membro de demonstração nº 3 entra direto, sem convite.
- **Os passos 3 ou 4 falham com erro de rede ou do friendbot**: a testnet da Stellar ou a torneira de moedas de teste está fora do ar. Espere um minuto e rode o comando de novo; os dois podem ser repetidos sem risco. Depois do `npm ci`, `npm test` e `npm run test:e2e` funcionam sem internet; `npm run demo` precisa do RPC da testnet da Stellar.
- **Começar do zero**: pare os dois terminais, apague a pasta `.dados` e repita a partir do passo 4.

Os detalhes de cada passo estão em [Como rodar](#como-rodar).

## Prova on-chain (testnet da Stellar)

Transações reais, não simulações. Elas chamam `access()` no contrato access-list do Cofrão ZK, que confere a raiz e o nullifier e pede ao verificador Groth16 (implantado com `ctg deploy`) que confira a prova. Rode você mesmo com `npm run prova:onchain` (sem chave: o programa cria uma conta descartável abastecida pelo friendbot).

| Caso | Resultado on-chain | Transação |
|---|---|---|
| Prova válida | SUCCESS | [`4009dc78…20d312`](https://stellar.expert/explorer/testnet/tx/4009dc782adfb79356407cf3da44d32c8456a3837118b127368900b78520d312) |
| Mesma prova, com o desafio (signal) trocado | FAILED, erro 5 do contrato, `InvalidProof` | [`85168a24…65acbb`](https://stellar.expert/explorer/testnet/tx/85168a24856e45e50670626be61cda4ff556d9c5c379ffefb9b072defd65acbb) |
| Prova adulterada (ponto A substituído) | FAILED, erro 5 do contrato, `InvalidProof` | [`b254c8d7…1ea15e`](https://stellar.expert/explorer/testnet/tx/b254c8d74ade42461b628c37a8884aa141fef4afafef2410f5c800c6921ea15e) |
| Prova aceita enviada de novo (repetição) | FAILED, erro 4 do contrato, `NullifierUsed` | [`8191c5d1…a3f45e`](https://stellar.expert/explorer/testnet/tx/8191c5d119d1609415a925028354b159db460ad35bc4e93433f9c768d3a3f45e) |

## Requisitos do bounty: onde está cada um

| Requisito (trilha ZK & Privacy) | Onde |
|---|---|
| Fluxo ZK do Caatinga (`ctg zk init`, `ctg zk build`) ou alternativa justificada | Rodado no nosso projeto anterior, não neste repositório. Justificativa: o Cofrão ZK usa o mesmo circuito, e compilar de novo trocaria a chave de prova que saiu da cerimônia. Reaproveitamos os artefatos byte a byte (hashes em `ceremony/`) e usamos `ctg build` e `ctg deploy` aqui. Veja [Como o Caatinga é usado](#como-o-caatinga-é-usado) |
| Circuito original | `zk/circuits/main.circom` (pertencimento em árvore de Merkle + nullifier + signal). Reaproveitado do nosso projeto anterior, declarado em [Reaproveitado e novo](#reaproveitado-e-novo) |
| Verificador implantado na testnet com o Caatinga | `ctg deploy verifier`: [`CD6VCGT73NJKZAKJUEEZDVKK6J6PT4E53HAOBZOPGUMUTEBYQAP46FBQ`](https://stellar.expert/explorer/testnet/contract/CD6VCGT73NJKZAKJUEEZDVKK6J6PT4E53HAOBZOPGUMUTEBYQAP46FBQ); `caatinga.config.ts`, `caatinga.artifacts.json` (começou com o arquivo vazio do `ctg init --minimal`, veja o item 10 do FRICTION-LOG; todo o conteúdo foi escrito pelo `ctg deploy`, nunca editado à mão), registro em `docs/ctg/deploy-verifier.txt` |
| Prova válida aceita e prova inválida recusada on-chain | Tabela acima; `npm run prova:onchain`; hashes em `deploy/testnet.json` |
| Modelo de ameaças | [`docs/THREAT-MODEL.md`](docs/THREAT-MODEL.md) |
| Circuito, contrato verificador e scripts de prova no repositório | `zk/circuits/`, `zk/contracts/verifier/`, `contracts/access-list/`, `lib/zk.mjs`, `scripts/prova-onchain.mjs` |
| Instruções de implantação que podem ser repetidas | [Reproduzir](#reproduzir) |
| Teste automatizado que mostra uma prova inválida recusada | Sem internet: `npm test` (`tests/login.test.mjs`, sinais públicos adulterados). Na testnet: `npm run test:stellar` (simulação) e `npm run prova:onchain` (transações reais; termina com erro se as três recusas não falharem on-chain com o erro esperado). No contrato: `cargo test -p access-list --lib` (`contracts/access-list/src/test.rs`: prova ruim recusada sem guardar o nullifier, raiz desconhecida, entradas fora da forma canônica) |
| Vídeo de demonstração (até 3 min) | Link no formulário de inscrição |
| Registro de atritos com o Caatinga | [`FRICTION-LOG.md`](FRICTION-LOG.md) |
| `ctg doctor`, primeira e última execução | `docs/ctg/doctor-antes-sem-config.txt` (primeira execução neste repositório), `docs/ctg/doctor-antes.txt`, `docs/ctg/doctor-depois.txt` (última, "Status: ready"). As saídas do projeto anterior não foram guardadas |
| Métricas de uso (tempo até o primeiro `ctg deploy`, comandos usados e ignorados, versões, modelo inicial) | [`FRICTION-LOG.md`](FRICTION-LOG.md), item 10 |
| Só testnet; `caatinga.config.ts` e `caatinga.artifacts.json` no repositório | [`caatinga.config.ts`](caatinga.config.ts) (só testnet), [`caatinga.artifacts.json`](caatinga.artifacts.json); não existe implantação na mainnet |
| Licença de código aberto | Apache-2.0 ([LICENSE](LICENSE)), avisos de terceiros em [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) |

## Combinado do Cofrão (pagamento em partes)

Depois de entrar com uma prova do Cofrão ZK, o comprador paga um pedido em partes com um ativo da Stellar (XLM nativo na testnet). O contrato `carne` guarda as partes, paga a loja na mesma transação que completa o total e devolve as partes ao comprador se o prazo vencer antes. Sem administrador, sem atualização, sem taxa. Protótipo na testnet, sem auditoria e sem dinheiro real.

- Contrato, implantado com `ctg deploy carne`: [`CBYK5RFRVXTNYPYLDHIGXROLMM3IB2JBD574DSFOBNSHQRDZPXZV224B`](https://stellar.expert/explorer/testnet/contract/CBYK5RFRVXTNYPYLDHIGXROLMM3IB2JBD574DSFOBNSHQRDZPXZV224B); código em `contracts/carne/` (8 testes unitários: `cargo test --manifest-path contracts/carne/Cargo.toml --lib`).
- Para rodar: `npm run combinado:demo` (uns 2 minutos, transações reais na testnet a partir de contas descartáveis, sem chave). Termina com `all as expected`.
- Para ver passo a passo: com `npm run web` rodando, abra http://127.0.0.1:4199/combinado.html ou use a aba **Combinado do Cofrão** no topo do cofre (um site, duas abas). O arquivo [`combinado/index.html`](combinado/index.html) também abre sozinho no navegador, mas aí as abas não funcionam. É a reprodução, só para leitura, de uma execução gravada na testnet, com links para as 7 transações reais. Ela não faz login nem envia pagamentos.
- Liquidação: [`46ac5605…`](https://stellar.expert/explorer/testnet/tx/46ac56054f782f1df9d5c253c669864767469182fd62d935c268d4c323f5e157) (a terceira parte paga a loja). Devolução depois do prazo: [`d56915a3…`](https://stellar.expert/explorer/testnet/tx/d56915a382884c87396460f7a1e63fca84d88bb8128d40185ae607e753c7cf8f).
- O contrato foi implantado com o nome de trabalho `carne`; por isso a pasta e a entrada dele no Caatinga mantêm esse nome.
- Todas as transações, a análise de custo, os riscos e as notas de conformidade: [`docs/COMBINADO.md`](docs/COMBINADO.md).

## Problema

Senhas vazam, são reaproveitadas e caem em golpes de página falsa (phishing). "Entrar com X" resolve o reaproveitamento, mas entrega a uma só empresa o registro de todos os sites que você visita e liga as suas contas umas às outras.

## O que ele faz

- Um cofre local (arquivo cifrado, scrypt + AES-256-GCM) guarda uma identidade ZK e, para sites comuns, senhas normais.
- Cópia de segurança: o arquivo cifrado do cofre pode ser baixado e restaurado em outro navegador com a mesma senha mestra. Quem esquece a senha mestra não recupera o cofre, nem com a cópia.
- Você entra em uma lista de membros com um convite. Só um compromisso público sai do cofre.
- Para entrar em um site integrado, o cofre responde ao desafio de uso único do site com uma prova Groth16: "estou na lista", presa à origem daquele site e àquele desafio.
- O site recebe um pseudônimo estável para você (o nullifier da origem dele). Outro site recebe um pseudônimo diferente, que não dá para ligar ao primeiro.
- A raiz da lista é publicada em um contrato access-list Soroban na testnet da Stellar; um site pode conferir se a prova usa uma raiz ancorada.

## Para quem é

Desenvolvedores e sites que querem login sem senha e com privacidade para uma comunidade fechada (membros, clientes, convidados de um evento), sem manter um provedor de identidade que fica sabendo quem entra onde. O cofre consulta o registro antes de cada login; por isso o registro vê o IP e a hora, mas não o site.

## Arquitetura

```
  ┌───────── computador do usuário ────────┐
  │  Cofre (arquivo cifrado / navegador)   │
  │   segredo ──► gerador de prova Groth16 │
  └───────┬───────────────────┬────────────┘
          │ 1. compromisso    │ 3. prova (raiz, pseudônimo, escopo, desafio)
          ▼  (+ convite)      ▼
   ┌─────────────┐      ┌───────────────┐  2. desafio de uso único
   │  Registro   │      │  Site A / B   │◄────────────────────── cofre
   │ (lista de   │      │ confere       │
   │ compromis-  │      │ escopo,       │  4. is_known_root / verify (simulado)
   │ sos)        │      │ desafio,      ├──────────────┐
   └──────┬──────┘      │ prova e raiz  │              ▼
          │ set_root    └───────────────┘  ┌──────────────────────────┐
          ▼ (tx do admin)                  │ Testnet da Stellar       │
   ┌───────────────────────────────┐       │ (Soroban), leituras pelo │
   │ contrato access-list          │◄──────┤ RPC público              │
   │ (Cofrão ZK)                   │       └──────────────────────────┘
   │ verificador (Caatinga)        │          ▲
   └───────────────────────────────┘          │ opcional: as leituras do cofre
                                              │ pela mixnet da Nym (ou pelo Véu)
```

Demonstração local: registro em `127.0.0.1:4100`, "Loja Caju" em `:4101` (a raiz precisa estar ancorada na Stellar, e a prova também é conferida simulando o verificador on-chain), "Clube Mandacaru" em `:4102` (raiz do registro local, prova conferida localmente, sem blockchain). Cofre web (Vite) em `:4199`.

## Como rodar

Pré-requisitos: Node.js 22 ou mais novo (desenvolvido no Node 24, Windows), npm e internet para os passos da Stellar. Você não precisa de conta nem de chave da Stellar: os logins são leituras e simulações, e os dois passos opcionais que enviam transações (`npm run prova:onchain` e `npm run setup:testnet`) criam contas descartáveis na testnet, abastecidas pelo friendbot.

```sh
npm ci
npm run demo          # UM comando: sobe o registro e os 2 sites, roda o fluxo inteiro e sobrescreve docs/resultado-demo.json (arquivo versionado; o git status vai mostrar a mudança)
```

Testes:

```sh
npm test                          # testes unitários, sem internet (a Stellar é trocada por um dublê de teste)
npm run test:e2e                  # ponta a ponta por HTTP real, servidores no mesmo processo, sem internet
E2E_STELLAR=1 npm run test:e2e    # o mesmo, mais os passos da Loja Caju contra a testnet da Stellar (PowerShell: $env:E2E_STELLAR='1'; npm run test:e2e)
npm run test:stellar              # simulações reais na testnet da Stellar (is_known_root, verify_proof_embedded)
npm run test:transporte           # adaptadores de transporte (direto / nym / véu)
npm run prova:onchain             # transações REAIS na testnet: 1 prova aceita e 3 recusadas (imprime os links)
```

### Demonstração interativa (tela web + 2 sites)

```sh
npm run setup:testnet   # uma vez, opcional mas recomendado: a sua conta descartável na testnet + o seu contrato access-list
ANCORAR_STELLAR=1 npm run sites   # terminal 1 (PowerShell: $env:ANCORAR_STELLAR='1'; npm run sites). Sem o setup:testnet, rode só: npm run sites (no PowerShell, limpe antes: Remove-Item Env:ANCORAR_STELLAR)
#                     registro http://127.0.0.1:4100, Loja Caju http://127.0.0.1:4101, Clube Mandacaru http://127.0.0.1:4102
npm run web        # terminal 2: cofre web http://127.0.0.1:4199
```

Convites fictícios: `CONVITE-DEMO-1`, `CONVITE-DEMO-2`, `CONVITE-DEMO-3` (uso único; voltam ao início quando `npm run sites` reinicia).

**Demonstração no navegador, sem os servidores locais.** `npm run web:demo` abre o cofre em http://127.0.0.1:4197 com o registro e os dois sites de teste rodando dentro da própria página (`lib/sites-na-pagina.mjs`); não precisa de `npm run sites`. `npm run web:publico` monta em `.dados/publico` duas pastas estáticas prontas para hospedar: `atual` (esta versão) e `enviada` (o código exato da tag de entrega, com o mesmo acréscimo, descrito em `build-info.json`). Nessa demonstração a rede entre o cofre e os sites é simulada, as leituras na testnet da Stellar são reais e não há ancoragem (nenhuma chave entra no pacote). A lista e as contas de teste ficam no navegador de quem visita; o botão **Recomeçar a demonstração** zera tudo sem apagar o cofre.

Clique a clique:
1. Abra `http://127.0.0.1:4199`. Em "Crie o seu cofre", digite duas vezes uma senha mestra fictícia (12 caracteres ou mais).
2. Escolha "Nova identidade aleatória" e clique em **Criar cofre** (ele fica cifrado no localStorage deste navegador).
3. Em "Entre em uma lista", mantenha `CONVITE-DEMO-1` e clique em **Entrar**. Só o compromisso é enviado.
4. Em "Entrar com prova", clique em **Entrar no Clube Mandacaru**: aceito, e aparece um pseudônimo novo. Clique de novo: o mesmo pseudônimo.
5. Clique em **Repetir a última prova**: o site recusa (desafio de uso único).
6. A Loja Caju só aceita raízes ancoradas na Stellar. Se você rodou `npm run setup:testnet` e subiu os sites com `ANCORAR_STELLAR=1`, a sua entrada na lista (passo 3) enviou uma transação `set_root` real, assinada pela sua conta descartável (o hash da transação aparece na tela). Então clique em **Entrar na Loja Caju**: aceito, com um pseudônimo diferente do que o Mandacaru viu. Sem essa preparação, o login de um membro novo na Loja Caju para antes de enviar a prova (`PAROU`: a raiz da lista não está na Stellar, e a nossa chave de administrador não está no repositório). Para ver a Caju aceitar nesse caso, clique em **Trancar cofre**, depois em **Apagar cofre local**, recrie o cofre com "Membro de demonstração nº 3" (segredo público de TESTE) e entre nos dois sites.
7. Opcional, mixnet da Nym: mantenha o cofre que a Loja Caju aceitou no passo 6. Em "Caminho na rede", escolha **Mixnet da Nym (SDK público)** e espere aparecer `Ativo` (aqui levou de 8 a 33 s). Clique em **Conferir privacidade (IP)**: o cofre pergunta o seu IP a um serviço público de eco (api.ipify.org), direto e pela mixnet, e compara os dois. Depois clique em **Entrar na Loja Caju**: as etapas ao vivo mostram a leitura da Stellar passando pela mixnet; em "Detalhes técnicos", o resultado mostra `Cofre conferiu: raiz na Stellar … via mixnet da Nym (SDK público)`; e o registro de rede mostra o transporte de cada chamada ao registro, aos sites e à Stellar (as chamadas ao eco de IP não entram no registro).
8. Abra `http://127.0.0.1:4101` e `:4102` para ver o histórico de tentativas de cada site.
9. Para ver uma prova recusada pelo próprio contrato, rode `npm run prova:onchain` e abra os links impressos.

O `npm run setup:testnet` é JavaScript puro (`@stellar/stellar-sdk`; sem stellar CLI e sem Rust). Ele gera um par de chaves em `.dados/testnet-admin.json` (ignorado pelo git, nunca impresso, guardado sem cifra: só testnet), abastece a conta com o friendbot, cria uma instância nova do contrato access-list a partir do wasm já instalado na testnet (admin = a sua conta, verificador = o que foi implantado com `ctg deploy`), envia o `set_root` inicial (16 membros públicos de TESTE) e imprime os links do stellar.expert. Rodar de novo não muda nada; apague os dois arquivos de `.dados/` para começar do zero. Enquanto `.dados/testnet-local.json` existir, o registro e a Loja Caju usam o seu contrato (`COFRAO_TESTNET_LOCAL=0` ignora o arquivo).

O fluxo na tela web foi conferido só à mão; não há teste automatizado no navegador.

Alternativa pelo terminal: `node cofre/cli.mjs` (pede a senha mestra sem mostrar na tela; `--senha-env` lê `COFRE_SENHA`, só para demonstrações; use só valores fictícios; veja Riscos conhecidos).

## O que roda na Stellar (testnet)

De `deploy/testnet.json`:

| Item | ID / hash |
|---|---|
| Verificador Groth16, implantado com `ctg deploy verifier` (imutável: sem administrador e sem atualização) | [`CD6VCGT73NJKZAKJUEEZDVKK6J6PT4E53HAOBZOPGUMUTEBYQAP46FBQ`](https://stellar.expert/explorer/testnet/contract/CD6VCGT73NJKZAKJUEEZDVKK6J6PT4E53HAOBZOPGUMUTEBYQAP46FBQ) |
| Contrato access-list do Cofrão ZK (chama esse verificador) | [`CCW4RZ6ML4BUJRRYMWJ3UVKTQ72ACT3U6GEV46JO7BYR4LICLP6L465N`](https://stellar.expert/explorer/testnet/contract/CCW4RZ6ML4BUJRRYMWJ3UVKTQ72ACT3U6GEV46JO7BYR4LICLP6L465N) |
| Transação de implantação do access-list | [`ae248ef2…b9736f`](https://stellar.expert/explorer/testnet/tx/ae248ef22f28ac7735cc5fca9a802a887c5753734bc47ac95c0afb3a47b9736f) |
| Transação `set_root` (raiz inicial, 16 membros de TESTE) | [`df5ea115…a13089`](https://stellar.expert/explorer/testnet/tx/df5ea11545d2df6787d7d4425454796fd72ed92d8a4d3b58f6f73e17f6a13089) |
| Prova aceita / recusada (`access`) | veja [Prova on-chain](#prova-on-chain-testnet-da-stellar) |
| Administrador (só a chave pública) | `GC3K7SXUUUN35ACI2IW7PSBWU46SWEBD426QMPWNG66R77GV4SYMX5MM` |

O que os sites fazem no login é **só leitura**: `simulateTransaction` de `is_known_root` e de `verify_proof_embedded` no RPC público. Nenhum login cria transação. As transações reais são: o `set_root` do administrador (a cada entrada na lista, quando `ANCORAR_STELLAR=1`) e as chamadas `access` do `npm run prova:onchain`.

A primeira implantação (usada na primeira gravação da demonstração: access-list `CC6T6KZB…`, verificador `CCGET62Y…`, publicado com `stellar contract deploy`) fica guardada em `implantacaoAnterior`, dentro de `deploy/testnet.json`; o código não a usa mais.

Contratos na testnet expiram se ninguém estende o TTL (o prazo de vida do contrato), e o anel guarda só as 6 raízes mais recentes: depois de 6 entradas ancoradas no nosso contrato, a raiz dos 16 membros de TESTE sai do anel. Use `npm run setup:testnet` para ter a sua própria instância.

## Situação

| Recurso | Situação |
|---|---|
| Cofre cifrado, senha errada recusada | feito e testado (unitário + e2e) |
| Entrada com convite, só o compromisso é enviado, convite de uso único | feito e testado (e2e) |
| Login ZK, pseudônimo estável por site e diferente entre sites | feito e testado (e2e; entre sites com a Stellar ligada) |
| Repetição recusada, origem de phishing recusada, desafio vencido recusado | feito e testado (e2e) |
| Identidade fora da lista não consegue provar | feito e testado (e2e) |
| Raiz ancorada no access-list do Cofrão ZK na testnet | feito (implantação + transação `set_root` acima) |
| Verificador implantado com `ctg deploy` | feito (`caatinga.artifacts.json`) |
| Prova aceita e recusada pelo contrato, em transações reais | feito e conferido com `npm run prova:onchain` (links acima) |
| Caminho do jurado: conta e contrato próprios na testnet, membro novo aceito pela Loja Caju | feito e testado na testnet com o cliente Node (`TESTNET_LOCAL=1 node --test --test-force-exit tests-rede/testnet-local.test.mjs`; PowerShell: `$env:TESTNET_LOCAL='1'; node --test --test-force-exit tests-rede/testnet-local.test.mjs`) e à mão no navegador, a partir de um clone novo |
| Verificação on-chain da prova no login | **simulada** (`simulateTransaction`, sem transação). As transações reais são um programa separado, não o login do site |
| Revogação (regra do registro, token de administrador) | feito e testado (e2e, Mandacaru); não há fluxo de revogação on-chain |
| Limite básico por IP, teto de desafios pendentes | presente (núcleo), sem teste de carga |
| Cofre web (Vite) | presente; conferido só à mão |
| Privacidade de rede com Véu / Nym | **opcional, desligada por padrão**: as leituras públicas da Stellar feitas pelo cofre podem passar pela mixnet da Nym. Conferido à mão no navegador, na testnet; não há teste automatizado com a mixnet real. Todo o resto é direto |
| Sessão depois do login, extensão de navegador, preenchimento automático | não feito |

Medido na última execução (Windows, Node 24, 13/12): `npm test` 22 de 22; `npm run test:transporte` 4 de 4; `E2E_STELLAR=1 npm run test:e2e` 9 de 9 (sem internet: 8 passam e 1 é pulado). Cada login (prova + conferências) levou de 0,4 a 1,6 s no e2e; os logins na Caju com simulações na Stellar, cerca de 1,5 s.

## Mixnet da Nym (opcional)

Antes de gerar a prova, o cofre pergunta a um RPC público da Stellar se a raiz da lista de membros é conhecida. Chamado diretamente, esse RPC vê o IP do usuário no momento do login. Com **Mixnet da Nym (SDK público)** selecionada, essa leitura passa pela mixnet com o `@nymproject/mix-fetch` 3.1.1; assim qualquer pessoa pode testar a partir deste repositório, enquanto a rede pública da Nym estiver disponível.

Medido à mão em 12/12/2026, em um navegador e em uma rede (poucas execuções, não é um teste de desempenho):

| Conferência | SDK público da Nym | Véu |
|---|---|---|
| Conexão | 8 a 33 s | 8 a 11 s |
| Eco de IP: um IP diferente do direto | sim | sim |
| Leitura `is_known_root` durante um login na Loja Caju | HTTP 200 em 6,5 a 8,1 s, login aceito (as últimas 4 de 4 seguidas) | HTTP 200 em 6,1 s, login aceito |

Uma execução anterior conectou, mas a leitura estourou o tempo, e o cofre se recusou a continuar. Depois disso passamos a usar uma identidade nova de cliente Nym a cada carregamento da página; as 4 execuções acima vieram depois dessa mudança.

A rede pública da Nym está fora do nosso controle. Mais tarde, na mesma noite (23h23, horário de Brasília), a API pública dela (`validator.nymtech.net`) respondeu 502 e o cofre não conseguiu conectar: a tela mostrou o erro e voltou para Direto. Se isso acontecer com você, tente mais tarde; todo o resto funciona sem ela.

O que ela **não** faz:
- Vem desligada por padrão; com "Direto", o RPC vê o seu IP.
- Cobre só as leituras da Stellar feitas pelo próprio cofre (e o teste de eco de IP). O registro e os dois sites de demonstração rodam em `127.0.0.1` e são sempre chamados diretamente. O servidor da Loja Caju faz as suas próprias chamadas diretas ao RPC; nesta demonstração local ele roda no seu computador, então o RPC continua vendo o seu IP nessas chamadas. O benefício vale quando o site roda em um servidor próprio.
- Esconde do RPC o endereço IP, não o conteúdo da leitura. O horário e a lista pequena de membros ainda podem ligar um usuário às suas ações. Ela não deixa ninguém anônimo.
- Se a mixnet não conectar, a tela avisa e volta para Direto. Depois de conectada, uma leitura que falha não é refeita pelo caminho direto: o login falha. Até aparecer `Ativo`, as chamadas vão direto.

O Véu é o nosso SDK de código fechado, construído sobre a Nym. Ele **não** está neste repositório e não é necessário: só é carregado se um desenvolvedor o tiver instalado localmente.

## Riscos e limites conhecidos (resumo do modelo de ameaças)

Lista completa, com arquivo:linha e correções: [`docs/SECURITY-REVIEW.md`](docs/SECURITY-REVIEW.md). Modelo de ameaças: [`docs/THREAT-MODEL.md`](docs/THREAT-MODEL.md). Retorno para a equipe do Caatinga: [`FRICTION-LOG.md`](FRICTION-LOG.md).

- **As identidades de TESTE são públicas.** Os 16 membros iniciais usam segredos de teste determinísticos, que estão no repositório; qualquer pessoa pode entrar como eles. Existem só para a demonstração poder rodar.
- A revogação funciona só na regra do registro local; o contrato guarda as 6 últimas raízes e não tem fluxo de revogação demonstrado.
- **O registro e o administrador do contrato são de confiança** para decidir quem está na lista. A Stellar torna as mudanças de raiz públicas, mas não dispensa essa confiança. Os convites da demonstração são públicos.
- **Conjunto de anonimato pequeno** (árvore de profundidade 5 = no máximo 32 membros). Pela criptografia, os pseudônimos não podem ser ligados entre sites, mas o IP e o horário ainda podem ligá-los: o caminho opcional pela Nym cobre só as leituras da Stellar feitas pelo cofre, não as chamadas aos sites nem ao registro.
- A prova não é presa a uma chave do cliente: quem enviar primeiro um corpo capturado fica com o login (atenuado só pelos desafios de uso único e pelo uso em localhost).
- Os sites confiam em um único RPC público da Stellar para o `is_known_root`.
- O cofre lê o ID do contrato access-list que o site anuncia no desafio; uma implantação real deve fixar o contrato de cada site.
- O `npm run setup:testnet` guarda uma chave descartável da testnet sem cifra em `.dados/`.
- O terminal pede a senha mestra sem mostrar na tela; `--senha-env` lê `COFRE_SENHA`, só para demonstrações. O limite de requisições é básico e não foi testado sob carga.
- Cerimônia: várias contribuições, um operador; todos os contribuidores rodaram em uma só máquina (veja `ceremony/README.md`). Os hashes dos artefatos (`zk/circuit_final.zkey` `f195c2ab…44f4`, `zk/verification_key.json` `e3e62460…2477`) batem com a transcrição; a reverificação completa precisa do `.ptau` e do `r1cs` do nosso projeto anterior.
- Não houve auditoria do circuito, dos contratos, do cofre nem das dependências.

## Como o Caatinga é usado

O [Caatinga](https://www.npmjs.com/package/@caatinga/zk) é o conjunto de ferramentas dos organizadores (o CLI `ctg` e o pacote `@caatinga/zk`). Não é o nosso projeto.

| Peça | Veio das ferramentas do Caatinga? |
|---|---|
| Estrutura e compilação do circuito (`zk/main.wasm`, zkey, chave de verificação) | Sim, no nosso projeto anterior: `ctg zk init`, `ctg zk build --embed-vk`, depois `ctg zk import-ceremony` / `ctg zk verify-ceremony`. O Cofrão ZK reaproveita esses artefatos byte a byte (hashes em `ceremony/`); o `ctg zk build` não foi rodado de novo aqui |
| Verificador Groth16 `CD6VCGT7…` | Sim. Código gerado pelo modelo zk-verifier das ferramentas no nosso projeto anterior e adaptado por nós para ser imutável (sem construtor, sem administrador, sem atualização). Neste repositório: `caatinga.config.ts`, `ctg build verifier`, depois `ctg deploy verifier --network testnet`, que escreveu o `caatinga.artifacts.json` |
| `ctg doctor` | Saídas em `docs/ctg/` |
| Codificação da prova para o verificador | `@caatinga/zk` 3.14.1 (dependência de terceiros) |
| Contrato access-list do Cofrão ZK `CCW4RZ6M…` | Não: Rust para Soroban, compilado com `cargo` e implantado com `stellar contract deploy` |
| Cofre, escopo por site, ligação ao desafio, registro, sites, tela web | Não: escritos para o Cofrão ZK |

## Reproduzir

1. `npm ci`
2. `npm test` (22 testes, sem internet), `npm run test:e2e` (sem internet; acrescente `E2E_STELLAR=1` para os passos na testnet), `npm run test:stellar` (leituras na testnet).
3. `npm run demo` roda o fluxo inteiro em um comando; `npm run sites` + `npm run web` sobem o cofre web; `npm run prova:onchain` envia as provas aceita e recusadas; `npm run setup:testnet` cria o seu próprio contrato.
4. Contrato: `cargo build --release --target wasm32v1-none -p access-list`; o SHA-256 do wasm deve bater com o de `deploy/testnet.json`. Testes: `cargo test -p access-list --lib`.
5. Verificador com o Caatinga (precisa de Rust com o alvo `wasm32v1-none`, do stellar CLI e de uma identidade com saldo na testnet, por exemplo `stellar keys generate me --network testnet --fund`): `npx -y -p @caatinga/cli@3.14.1 ctg doctor --network testnet --source me`, `npx -y -p @caatinga/cli@3.14.1 ctg build verifier`, `npx -y -p @caatinga/cli@3.14.1 ctg deploy verifier --network testnet --source me --force --no-generate`. A ferramenta reescreve o `caatinga.artifacts.json` com o ID do seu contrato. Para usá-lo, implante uma instância do access-list que aponte para ele e coloque os dois IDs em `deploy/testnet.json`.
6. Artefatos: compare o SHA-256 de `zk/circuit_final.zkey` e de `zk/verification_key.json` com `ceremony/`.

O que não dá para reproduzir só com este repositório: recompilar o circuito e refazer a conferência da cerimônia (precisa do `.ptau` e do `r1cs` do projeto anterior) e ancorar raízes novas no **nosso** contrato (precisa da nossa chave de administrador; o `npm run setup:testnet` cria o seu).

## Reaproveitado e novo

Reaproveitado do nosso projeto anterior na testnet, uma lista de acesso privada feita com as ferramentas do Caatinga (declarado): o circuito Circom (pertencimento em árvore de Merkle de profundidade 5 + nullifier + signal, Poseidon sobre BLS12-381); os artefatos de prova `zk/main.wasm`, `zk/circuit_final.zkey` e `zk/verification_key.json`, produzidos naquele projeto com o CLI do Caatinga (`ctg zk build`, depois `ctg zk import-ceremony` da cerimônia, que teve várias contribuições e um operador; o SHA-256 do zkey é o mesmo que está em `zk/.artifacts/zk/main/` daquele projeto); o código do verificador Groth16 (implantado de novo para o Cofrão ZK com `ctg deploy`, ID novo acima); o código do contrato access-list. Dependência de terceiros (não é nossa): o pacote npm `@caatinga/zk` 3.14.1, usado só para codificar as provas para o verificador. O Cofrão ZK não rodou `ctg zk init` nem `ctg zk build`; neste repositório o `ctg` foi usado para `doctor`, `build verifier` e `deploy verifier`.

Novo no Cofrão ZK: o `ctg deploy` do verificador e o programa que mostra a prova aceita e as recusadas on-chain, o caminho do jurado com conta descartável na testnet, o cofre, o escopo por origem e a ligação ao desafio, o registro com convites, os dois sites de demonstração e as suas regras de raiz, a implantação do access-list do Cofrão ZK, os adaptadores de transporte, o cofre web e os testes.

## Roadmap

Já funciona neste protótipo (testado na demonstração): o mesmo segredo entra em vários sites sem ligar um ao outro. Cada site vê um pseudônimo diferente, que é o `nullifier` do circuito: um número calculado a partir do segredo e do identificador do site.

Planejado, ainda não feito:

- **Prova enviada pela mixnet.** Hoje só as leituras públicas da Stellar feitas pelo cofre podem passar pela mixnet da Nym, e isso é opcional. O plano é o gerenciador local gerar a prova e enviá-la ao site e ao registro pela mixnet, sem revelar o IP, com teste automatizado.
- **Extensão de navegador**, para que a origem do site aberto venha do próprio navegador.
- **Pagamento em reais (Pix)** com um parceiro autorizado, começando pelo Combinado do Cofrão. Depende de revisão jurídica; hoje o Combinado só usa XLM de teste.
- Revogação on-chain, prova ligada a uma chave de sessão do cliente e limite de tentativas.
- Árvore maior (circuito novo e cerimônia com participantes externos) e revisão independente.

## Licença

Apache-2.0, veja [LICENSE](LICENSE). O `zk/contracts/verifier` é derivado do Caatinga (MIT), veja [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
