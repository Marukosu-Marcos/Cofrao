# Cofrão: submission

## English

**Cofrão** — an open-source password vault (prototype) where signing in to integrated sites takes only a zero-knowledge proof: no password sent, a different pseudonym per site, member-list root anchored on Stellar.

**Problem.** Passwords leak, get reused and get phished. Social login removes passwords but gives one provider a record of where you sign in and links all your accounts.

**Solution.** A local vault holds a secret ZK identity. After joining a member list with an invite (only a public commitment leaves the vault), the vault answers each site's one-time challenge with a Groth16 proof of membership bound to that site's origin and that challenge. The site learns only "a member answered", plus a pseudonym stable for that site and unlinkable to the pseudonym used on other sites.

**How it works.** Commitment = Poseidon(secret, trapdoor) in a depth-5 Merkle tree. Pseudonym = Poseidon(secret, scope(origin)). The proof's public inputs are root, pseudonym, scope and challenge signal; the site checks scope and challenge, verifies the proof, and checks that the root is anchored in our Soroban access-list contract on testnet. Replay, phishing (other origin) and expired challenges are refused, and end-to-end tests cover all three.

**Why Stellar.** Soroban has native BLS12-381 host functions, so a Groth16 verifier runs as a contract. The list root lives in a public contract that anyone can read, so a site does not need to trust a private database to know the current list. Reads are cheap simulations; only the admin's root update is a transaction.

**Tech stack (in this repo).** Node.js (ES modules), Circom circuit + snarkjs 0.7.5 (Groth16, BLS12-381), Soroban contract in Rust (soroban-sdk 27), @stellar/stellar-sdk, @noble/ciphers and @noble/hashes for the vault, node:test, Vite for the web vault.

**Done.** Encrypted vault; invite registration; ZK login on two demo sites with per-site pseudonyms; replay, phishing and expiry refused, revoked member refused by the registry-policy site (e2e tested); Cofrão access-list deployed on testnet with an initial root (`CC6T6KZB…AHC5`, tx hashes in README); each new registration writes the new list root on testnet with a real `set_root` transaction when the registry runs with the admin key; basic per-IP rate limiting and a cap on pending challenges; web vault that proves in the browser; proof check by simulating the on-chain verifier.

**Next.** On-chain revocation; binding proofs to a client session key; load-tested rate limiting; browser extension; larger list (new circuit and an open ceremony); Véu/Nym integration; independent review.

**Honest limitations.** Prototype, not audited, fictional data. The 16 initial members are public TEST identities. On-chain verification at login is simulated, not a transaction. Registry/admin is trusted for membership. Anonymity set ≤ 32. Véu/Nym network privacy is a next step: lib/transporte is an adapter interface only, not integrated; our closed-source Véu SDK is not included. Circuit, ceremony and verifier contract are reused from our earlier testnet project, a private access list built with the Caatinga toolkit; the ceremony contributors ran on one machine.

**Team.** Marcos Lustosa (founder, project and technical lead) · Rodrigo Schonel (research and community)

---

## Português

**Cofrão** — um cofre de senhas de código aberto (protótipo) em que entrar nos sites integrados exige só uma prova de conhecimento zero: nenhuma senha enviada, um pseudônimo diferente por site, raiz da lista de membros ancorada na Stellar.

**Problema.** Senhas vazam, são reutilizadas e caem em phishing. O login social tira a senha, mas dá a um provedor o registro de onde você entra e liga todas as suas contas.

**Solução.** Um cofre local guarda uma identidade ZK secreta. Depois de entrar na lista com um convite (só um compromisso público sai do cofre), o cofre responde ao desafio de uso único de cada site com uma prova Groth16 de pertença, amarrada à origem do site e ao desafio. O site só fica sabendo que "um membro respondeu", mais um pseudônimo estável para ele e impossível de ligar ao pseudônimo usado em outros sites.

**Como funciona.** Compromisso = Poseidon(secret, trapdoor) numa árvore de Merkle de profundidade 5. Pseudônimo = Poseidon(secret, escopo(origem)). As entradas públicas são raiz, pseudônimo, escopo e signal do desafio; o site confere escopo e desafio, verifica a prova e checa se a raiz está ancorada no nosso contrato access-list (Soroban, testnet). Repetição, phishing (outra origem) e desafio expirado são recusados, e os testes ponta a ponta cobrem os três casos.

**Por que Stellar.** O Soroban tem funções nativas de BLS12-381, então o verificador Groth16 roda como contrato. A raiz da lista fica num contrato público que qualquer um lê. As leituras são simulações baratas; só a atualização de raiz pelo admin é transação.

**Tecnologias (no repositório).** Node.js (ES modules), circuito Circom + snarkjs 0.7.5 (Groth16, BLS12-381), contrato Soroban em Rust (soroban-sdk 27), @stellar/stellar-sdk, @noble/ciphers e @noble/hashes no cofre, node:test, Vite no cofre web.

**Pronto.** Cofre cifrado; cadastro por convite; login ZK em dois sites de demonstração com pseudônimo por site; repetição, phishing e expiração recusados, membro revogado recusado no site com lista do registro (testes ponta a ponta); contrato access-list do Cofrão publicado na testnet com raiz inicial (hashes no README); cada cadastro novo grava a nova raiz da lista na testnet por transação real `set_root` quando o registro roda com a chave do admin; limite básico de requisições por IP e teto de desafios pendentes; cofre web que gera a prova no navegador; conferência da prova por simulação do verificador on-chain.

**Próximos passos.** Revogação on-chain; amarrar a prova a uma chave de sessão do cliente; limite de requisições testado sob carga; extensão de navegador; lista maior (novo circuito e cerimônia aberta); integração Véu/Nym; revisão independente.

**Limitações honestas.** Protótipo, sem auditoria, dados fictícios. Os 16 membros iniciais são identidades de TESTE públicas. A verificação on-chain no login é simulada, não é transação. O registro/admin é confiável para decidir quem entra. Conjunto de anonimato ≤ 32. Privacidade de rede via Véu/Nym é próximo passo: lib/transporte é só uma interface de adaptador, não integrada; o SDK fechado Véu não está incluído. Circuito, cerimônia e contrato verificador vêm do nosso projeto anterior na testnet, uma lista de acesso privada feita com o toolkit Caatinga; os participantes da cerimônia rodaram numa só máquina.

**Equipe.** Marcos Lustosa (founder, project and technical lead) · Rodrigo Schonel (research and community)
