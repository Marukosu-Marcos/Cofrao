# Modelo de ameaças: Cofrão ZK (protótipo)

O Cofrão ZK é um protótipo de hackathon com dados fictícios. Não passou por auditoria. Este arquivo resume o [`SECURITY-REVIEW.md`](SECURITY-REVIEW.md), que traz referências de arquivo:linha e as correções.

## 0. O que é demonstrado de verdade
- Cofre local (arquivo no Node ou localStorage no navegador), cifrado com scrypt (N=2^16) + AES-256-GCM.
- Registro com convites de uso único em `127.0.0.1:4100`. Ele guarda só compromissos, e o administrador pode revogar com um token de portador (bearer).
- Dois sites de demonstração em localhost:
  - A **Loja Caju** aceita só raízes ancoradas na access-list do Cofrão ZK na testnet da Stellar (`CCW4RZ6M…`, ou a instância do próprio jurado depois de `npm run setup:testnet`). Ela também *simula* o verificador Groth16 (`CD6VCGT7…`, código-fonte do nosso projeto anterior, gerado com o toolkit Caatinga e implantado com `ctg deploy`).
  - O **Clube Mandacaru** aceita as raízes do registro e verifica as provas localmente.
- Nenhum login cria transação na Stellar. As transações reais são os deploys, o `set_root` do administrador e as chamadas `access()` enviadas à parte por `npm run prova:onchain` (uma prova válida aceita; duas provas inválidas e uma repetição recusadas). Os hashes estão em `deploy/testnet.json`.
- O tráfego de rede é direto por padrão. Como opção, as leituras públicas da Stellar feitas pelo cofre passam pela mixnet da Nym (SDK público) ou pelo Véu; isso foi conferido só à mão. As chamadas ao registro e aos sites são sempre diretas.

## 0.1 O que a prova garante
Se o setup do Groth16 é sólido (premissa 3) e o verificador aceita, então quem fez a prova conhecia:
- um segredo e um trapdoor cujo compromisso é uma folha da árvore de Merkle com a raiz pública informada;
- o mesmo segredo do qual sai o nullifier público (o pseudônimo por site) para o `event_id` informado (o escopo do site).

A prova também fica presa ao `signal` informado (o desafio): mudar qualquer entrada pública a invalida. Ela não revela o segredo, o trapdoor nem qual folha foi usada.

Ela **não** garante quem é a pessoa, que quem envia é quem gerou a prova, que a lista é honesta, que a raiz é a atual, nem anonimato na rede. O site ou o contrato precisa conferir a raiz, o escopo, o desafio e o nullifier. Veja as seções 3 a 6.

## 1. Ativos
- A senha mestra do cofre e o segredo/trapdoor da identidade guardados dentro do cofre.
- As senhas comuns de sites guardadas no cofre (fictícias).
- A impossibilidade de ligar os pseudônimos de uma mesma pessoa entre sites.
- A integridade da lista de membros: quem pode provar que faz parte.
- A integridade do login: uma prova responde a exatamente um desafio de uma origem.

## 2. Atores
- **Usuário / dono do cofre.**
- **Operador do registro e administrador do contrato.** Decide quem é membro, revoga, chama `set_root`. É confiável.
- **Site integrado.** Honesto, mas curioso: quer ligar os usuários entre si. Também pode ser malicioso, por exemplo repassando desafios.
- **Site de phishing.** Uma origem diferente que repassa o desafio de um site real.
- **Observador da rede.** Na demonstração é HTTP sem criptografia em localhost; em uma implantação seria o provedor de internet ou o Wi-Fi.
- **Operador do RPC público da Stellar.**
- **Participantes da cerimônia.**
- **Qualquer pessoa que leia o repositório.** Conhece os segredos de TESTE e os códigos de convite da demonstração.

## 3. Premissas de confiança
1. O administrador do registro é honesto sobre quem é membro. A Stellar torna as mudanças de raiz públicas e datadas, mas não dispensa a confiança.
2. Os sites confiam em **um** RPC público (`soroban-testnet.stellar.org`) para o `is_known_root` e para o resultado da simulação.
3. A solidez do Groth16 depende da cerimônia de setup do nosso projeto anterior (várias contribuições, um operador; não foi conduzida pela equipe do Caatinga). Todos os contribuintes (agentes de IA) rodaram em **uma máquina, sob um operador**. Os hashes batem com a transcrição, mas "pelo menos um participante honesto" é uma declaração, não algo que possamos provar.
4. Os 16 membros iniciais são **identidades de TESTE cujos segredos estão no repositório** (`lib/tree.mjs`). Qualquer pessoa pode provar como eles, e qualquer pessoa pode calcular os pseudônimos deles em todos os sites. A raiz inicial ancorada contém exatamente esses 16 membros; as raízes seguintes acrescentam os cadastros da demonstração.
5. O aparelho e o navegador do usuário não estão comprometidos.

## 4. Ameaças e mitigações por componente

| Componente | Ameaça | Mitigação no código | Lacuna |
|---|---|---|---|
| Cofre | Adivinhação offline da senha mestra | scrypt N=2^16, r=8, p=1; mínimo de 12 caracteres | N abaixo da recomendação atual (2^17); o AAD não cobre o cabeçalho |
| Cofre | Vazamento da senha pelo processo | a CLI pede a senha mestra sem eco | `--senha-env` lê `COFRE_SENHA` do ambiente (só para demonstrações) |
| Cofre | Adulteração do arquivo do cofre | tag do GCM; o erro não diz se a senha estava errada ou se o arquivo foi alterado | nenhuma |
| Registro | Abuso de convites / Sybil | convites de uso único, lista limitada a 32, limite por IP | os códigos de convite são públicos no repositório; o operador pode acrescentar qualquer folha |
| Registro | Membro revogado continua com acesso | folha definida como 0; raízes antigas retiradas do conjunto aceito (testado em e2e) | vale só para a política do registro |
| Sites | Repetição (replay) | o desafio é de uso único, apagado antes de qualquer `await`; TTL de 120 s | nenhuma |
| Sites | Phishing / reuso entre sites | escopo e signal saem da origem que o cofre abriu; o site confere os dois | no navegador, a "origem aberta" vem do aplicativo web, não de uma extensão |
| Sites | Prova capturada e enviada antes por outra pessoa | nenhuma | a prova não fica presa a uma chave do cliente nem a uma sessão |
| Sites | DoS | limitador por IP, teto de desafios pendentes, limite de 64 KB no corpo | sem teste de carga; cada login dispara chamadas ao RPC |
| Sites | Rastreamento de atividade | os logs guardam só um prefixo de 8 hex do pseudônimo | `/estado` publica a linha do tempo |
| Circuito | Prova forjada | Groth16 com os artefatos da cerimônia (hashes conferidos) | ressalva da cerimônia (premissa 3) |
| Circuito | Alias de campo (x vs x+r) | os sites exigem 4 entradas `< r`; o contrato recusa entradas não canônicas | nenhuma |
| Contrato | Raiz desconhecida aceita | `is_known_root` sobre um anel das 6 raízes mais recentes; só o administrador pode chamar `set_root` | sem revogação; uma raiz antiga continua válida até que 6 raízes mais novas a empurrem para fora |
| Rede | IP e horário ligam pseudônimos; o RPC vê quem confere qual raiz | mixnet da Nym, opcional, para as leituras de RPC do cofre (esconde o IP do RPC) | desligada por padrão; o registro e os sites veem o IP; o horário e o conteúdo da leitura continuam visíveis |

## 5. O que NÃO está protegido
- Anonimato diante de observadores da rede, do RPC ou do registro (horário, IP).
- Logins como membros de TESTE. Eles não provam nada sobre quem é a pessoa.
- Um aparelho comprometido, uma senha mestra perdida (não há recuperação) ou roubo de sessão (nenhuma sessão é criada depois do login).
- A solidez, se todos os participantes da cerimônia tiverem combinado entre si ou guardado a própria entropia.
- A disponibilidade da testnet ou do RPC público.

## 6. Riscos residuais
- O conjunto de anonimato tem no máximo 32 membros, e na demonstração ele é, na prática, só o dos membros reais (1-3).
- Um usuário que está em uma lista ancorada só com membros de TESTE na Caju não tem privacidade nenhuma.
- O circuito, os contratos, o cofre e as dependências não foram auditados.
- Algumas versões de dependências usam faixas com circunflexo (caret); `npm ci` com o lockfile reduz esse risco.
