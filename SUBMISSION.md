# Cofrão ZK

## 1. Nome
**Cofrão ZK**: um cofre de senhas de código aberto em que você entra nos sites integrados provando que faz parte, sem enviar senha, e cada site vê um pseudônimo diferente.

## 2. Problema
- **Senhas vazam.** Os sites guardam hashes de senha e, quando um banco de dados vaza, as senhas reutilizadas abrem outras contas.
- **Cofres centralizados são alvos fáceis.** Os gerenciadores de senha na nuvem guardam os cofres cifrados de muitos usuários em um só lugar, então uma única invasão pode expor muitos deles de uma vez.
- **O login expõe demais.** Digitar uma senha envia um segredo ao servidor. O "Entrar com Google/Apple" entrega a um terceiro o registro de todos os sites que você usa.
- **Uma identidade em todo lugar.** O mesmo e-mail ou a mesma conta liga a sua atividade entre os sites.
- **Metadados de rede.** Mesmo com boa criptografia, os endereços IP e os horários revelam quem entra onde.

## 3. Solução
O Cofrão ZK junta um cofre local cifrado com o "entrar com uma prova":
- **Login com conhecimento zero.** Nos sites integrados, o cofre gera uma prova de conhecimento zero de que você está na lista de membros do site. O segredo nunca sai do seu aparelho; o site nunca recebe uma senha.
- **Uma identidade diferente por site.** A prova fica presa à origem do site, então cada site vê um pseudônimo estável, diferente do que os outros sites veem.
- **Desafio de uso único.** Cada login responde a um desafio aleatório novo, que expira e não pode ser repetido.
- **Lista de membros ancorada na Stellar.** A raiz da lista de membros fica no nosso próprio contrato Soroban na testnet da Stellar. Quando a ancoragem está ligada com a chave de administrador do registro, cada cadastro novo atualiza a raiz com uma transação real na testnet. No repositório público ela vem desligada por padrão.
- **Mixnet da Nym, opcional, para as leituras da Stellar feitas pelo cofre.** Antes de provar, o cofre pergunta a um RPC público da Stellar se a raiz da lista é conhecida. Essa leitura pode passar pela mixnet da Nym com o SDK público da Nym, de modo que o RPC não vê o IP do usuário nessa chamada. Conferimos isso à mão na testnet: um servidor externo viu um IP diferente, e um login cuja conferência de raiz passou pela mixnet foi aceito. Ela vem desligada por padrão, levou de 8 a 33 s para conectar nas nossas execuções e acrescenta segundos ao login. O registro e os sites de demonstração são sempre chamados diretamente. Na demonstração local, o servidor da Loja Caju roda na mesma máquina e faz as próprias chamadas diretas ao RPC, então o RPC ainda vê o IP dessa máquina; o benefício vale quando o site roda no próprio servidor. O Véu, nosso SDK de código fechado feito sobre a Nym, também funciona no mesmo lugar e não é necessário para rodar o projeto.

## 4. Como funciona
1. **Criar um cofre.** O cofre gera uma identidade e guarda o segredo localmente, cifrado com scrypt + AES-GCM.
2. **Cadastrar.** Com um convite, o cofre envia à lista de membros só um compromisso público derivado da identidade. O segredo nunca é enviado.
3. **Ancorar.** Com a ancoragem ligada, o registro grava a nova raiz da lista no nosso contrato Soroban na testnet da Stellar. O nosso contrato precisa da nossa chave de administrador. Quem roda o repositório pode criar a própria conta descartável e o próprio contrato com `npm run setup:testnet`, ou usar o membro público de teste, que já está na lista ancorada.
4. **Entrar.** O site envia um desafio aleatório de uso único. O cofre calcula uma prova de pertencimento Groth16 presa à origem do site e ao desafio.
5. **Verificar.** O site confere a prova, a origem, o desafio e a raiz da lista e aceita um pseudônimo próprio daquele site. Na demonstração, um dos sites também confere a raiz e simula a verificação da prova nos contratos da testnet da Stellar; o outro só verifica localmente.

**Por que a Stellar.**
- Os contratos Soroban conseguem verificar provas Groth16 sobre BLS12-381, e a conferência da raiz é uma leitura on-chain.
- Taxas baixas e previsíveis tornam viável uma âncora pública da lista de membros.
- Já tínhamos construído um verificador Groth16 para a testnet da Stellar com o toolkit Caatinga em um projeto anterior (uma lista de acesso privada), e o Cofrão ZK reaproveita o código dele.

## 5. Tecnologia
- **Conhecimento zero:** circuito de pertencimento em Circom 2.2.3 (árvore de Merkle de profundidade 5) com hash Poseidon sobre BLS12-381, provas Groth16 com snarkjs 0.7.5, com uma cerimônia de trusted setup de 3 contribuições por fase mais um beacon público, conduzida por um único operador.
- **Caatinga:** o verificador Groth16 foi gerado com o toolkit Caatinga (`ctg zk`) no nosso projeto anterior e depois adaptado para ser imutável. Para o Cofrão ZK, implantamos uma nova instância na testnet com `ctg deploy`. O `@caatinga/zk` codifica as provas para ele.
- **Stellar:** contratos Soroban em Rust com soroban-sdk (lista de acesso com raízes recentes; verificador Groth16), `@stellar/stellar-sdk` 16 para as leituras de raiz e a simulação de transações, stellar-cli para as atualizações de raiz.
- **Cofre:** roda em Node.js e no navegador; cifrado com scrypt + AES-256-GCM (@noble/hashes, @noble/ciphers).
- **Nym (opcional):** `@nymproject/mix-fetch` 3.1.1, o SDK público, carregado só quando selecionado.
- **Demonstração:** interface web (Vite 6), dois sites locais de teste (Node.js) e um cofre de linha de comando.
- **IDs dos contratos (testnet):** lista de acesso do Cofrão ZK `CCW4RZ6ML4BUJRRYMWJ3UVKTQ72ACT3U6GEV46JO7BYR4LICLP6L465N`; verificador `CD6VCGT73NJKZAKJUEEZDVKK6J6PT4E53HAOBZOPGUMUTEBYQAP46FBQ`.
- **Reaproveitado do nosso projeto anterior:** o circuito, o trusted setup dele, o código-fonte do verificador e da lista de acesso. **Novo no Cofrão ZK:** o cofre, o login preso a cada site, o registro com convites, os dois sites de demonstração, a interface web, as nossas próprias implantações na testnet e os testes.

## 6. Situação atual e próximos passos
**Funciona hoje (protótipo na testnet, só com dados fictícios):**
- Cofre cifrado (web e linha de comando) e geração de identidade. As senhas de sites comuns podem ser guardadas cifradas; ainda não há preenchimento automático.
- Cadastro com convite de uso único e compromisso público; prova de pertencimento Groth16 presa à origem do site e ao desafio.
- Dois sites de demonstração: cada um aceita a prova e mostra um pseudônimo diferente. Uma prova repetida, um desafio vencido e um desafio repassado por outro site são recusados.
- Na testnet da Stellar: quando a ancoragem está ligada com a chave de administrador do registro (desligada por padrão no repositório público), cada cadastro novo atualiza a raiz da lista com uma **transação real** (`set_root`, [exemplo da nossa primeira implantação](https://stellar.expert/explorer/testnet/tx/f7613032a4f8c4a35a176a582b943c9569691a868d4b7b0070975d8cdf26f94d)). O login só lê a raiz (`is_known_root`) e **simula** o verificador da prova (`verify_proof_embedded`); ele não envia transação.
- Separadamente do login, enviamos transações reais na testnet pelos contratos do Cofrão ZK para mostrar a verificação on-chain: uma [prova válida aceita](https://stellar.expert/explorer/testnet/tx/4009dc782adfb79356407cf3da44d32c8456a3837118b127368900b78520d312), uma [prova adulterada recusada](https://stellar.expert/explorer/testnet/tx/b254c8d74ade42461b628c37a8884aa141fef4afafef2410f5c800c6921ea15e), uma [prova com o desafio trocado recusada](https://stellar.expert/explorer/testnet/tx/85168a24856e45e50670626be61cda4ff556d9c5c379ffefb9b072defd65acbb) e uma [prova repetida recusada](https://stellar.expert/explorer/testnet/tx/8191c5d119d1609415a925028354b159db460ad35bc4e93433f9c768d3a3f45e).
- Revogação de membros no registro local.
- Testes automatizados, unitários e de ponta a ponta, do fluxo de login, mais um teste separado contra a testnet da Stellar. A interface web foi conferida à mão.

**Próximos passos:**
1. Revogação de membros on-chain; hoje o contrato ainda aceita as últimas 6 raízes.
2. Listas de membros maiores (circuito novo e uma cerimônia com contribuintes externos).
3. Transporte pela mixnet para sites reais e para o registro, com teste automatizado. Hoje ele cobre só as leituras da Stellar feitas pelo cofre.
4. Backup e recuperação de conta. Feito depois da entrega: o arquivo cifrado do cofre pode ser baixado e restaurado em outro navegador, e só abre com a mesma senha mestra. Está conferido em `tests/recuperacao.test.mjs`: a cópia não traz segredo em claro, um arquivo estranho é recusado ao restaurar, um conteúdo alterado não abre, e cada site continua vendo o mesmo pseudônimo depois da restauração. Ainda falta: recuperar um cofre cuja senha mestra foi esquecida (hoje não tem volta, nem com a cópia), fazer a cópia de forma automática ou em mais de um lugar, e um teste automatizado dos botões de cópia na tela.
5. Extensão de navegador e preenchimento automático para sites comuns (não integrados).
6. Auditoria independente do circuito, do cofre e dos contratos.

**Limites que declaramos abertamente:** sem auditoria; só para demonstração, com dados fictícios; no máximo 32 membros, e os 16 iniciais são identidades de teste cujos segredos são públicos; quem opera o registro decide quem está na lista; os dados, os convites e as contas dos sites de demonstração ficam na memória; um pseudônimo por site é uma propriedade criptográfica, não uma garantia de anonimato (listas pequenas, rede e horário podem correlacionar usuários).

## 7. Equipe
- **Marcos Lustosa**: fundador, líder de projeto e líder técnico. Responsável pelo produto e pelo código.
- **Rodrigo Schonel**: pesquisa e comunidade. Descoberta do problema, mapeamento de concorrentes, pitch, ecossistema e grants.
