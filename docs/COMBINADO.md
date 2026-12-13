# Combinado do Cofrão

**Pague um pedido em partes, sem cartão de crédito, depois de entrar com uma prova de conhecimento zero.** Protótipo na testnet, sem auditoria, sem dinheiro de verdade.

## Problema

Muita gente quer comprar algo que não consegue pagar de uma vez e para o qual não tem limite no cartão de crédito. Se a pessoa paga a loja adiantado, em partes, a loja fica com o dinheiro, e o comprador que para no meio do caminho depende da loja para receber de volta.

O Combinado é um acordo entre um comprador e uma loja, guardado por um contrato: o comprador separa o dinheiro em partes, e a loja só recebe quando o total se completa.

## Como funciona

1. O comprador entra na loja com uma prova do Cofrão ZK. A loja vê um pseudônimo, não um nome, e-mail ou senha.
2. `open`: o comprador abre um pedido com lojista, total e prazo.
3. `pay`: cada parte vai para o contrato. A parte que completa o total paga o lojista na mesma transação.
4. `refund`: se o prazo vencer antes, qualquer pessoa pode acionar a devolução, e só o comprador a recebe.

| Estado | Onde está o dinheiro | O que pode acontecer depois |
|---|---|---|
| Aberto, 0 pago | Com o comprador | `pay`, ou `refund` depois do prazo (devolve 0) |
| Aberto, pago em parte | No contrato | `pay`, ou `refund` depois do prazo |
| Quitado | Com o lojista | Nada |
| Devolvido | De volta com o comprador | Nada |

O contrato não tem administrador, nem atualização, nem taxa. O ativo é o XLM nativo, por meio do Stellar Asset Contract dele, definido na hora do deploy. Uma stablecoin usaria o mesmo código com outro endereço de ativo; isso nós não testamos.

Este é um plano pré-pago: o comprador recebe a mercadoria depois da última parte. Não é crédito, e ninguém empresta dinheiro.

## Como rodar

```sh
npx -y -p @caatinga/cli@3.14.1 ctg build carne
npx -y -p @caatinga/cli@3.14.1 ctg deploy carne --network testnet --source <identity> --force --no-generate   # só para implantar a sua própria cópia
npm run combinado:demo   # cerca de 2 minutos; usa o contrato que está em caatinga.artifacts.json; não precisa de chave
```

## Transações e custos

Sobre os nomes: o contrato foi compilado e implantado com o nome de trabalho `carne`. A pasta dele, a entrada dele no Caatinga e os logs em `docs/carne/` mantêm esse nome porque registram o que foi rodado de fato. Os logs mostram a demonstração com o comando antigo, `carne:demo`.

Contrato (testnet), implantado com `ctg deploy carne`: [`CBYK5RFRVXTNYPYLDHIGXROLMM3IB2JBD574DSFOBNSHQRDZPXZV224B`](https://stellar.expert/explorer/testnet/contract/CBYK5RFRVXTNYPYLDHIGXROLMM3IB2JBD574DSFOBNSHQRDZPXZV224B). Ativo: XLM nativo, por meio do Stellar Asset Contract `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`. Log do deploy: `docs/carne/deploy-carne.txt`. Saída completa da demonstração: `docs/carne/demo-output.txt`.

Transações reais de uma execução da demonstração, hoje `npm run combinado:demo` (12/12, contas descartáveis do friendbot). A taxa é o `feeCharged` lido de volta do RPC para cada transação.

| Passo | Resultado | Taxa cobrada (stroops) | Taxa (XLM) | Transação |
|---|---|---|---|---|
| A. `open`, 30 XLM (primeira chamada depois do deploy) | SUCCESS | 287630171 | 28.7630171 | [`95e32a77…`](https://stellar.expert/explorer/testnet/tx/95e32a77f07e4a1b57b138190b1831171e06228bcb3d27aab049d12aaa6ff931) |
| A. `pay` parte 1, 10 XLM | SUCCESS | 252996 | 0.0252996 | [`70518754…`](https://stellar.expert/explorer/testnet/tx/705187548bb48b070a44108227a03ba109d237495de3a24207458f1bdf245cb4) |
| A. `pay` de 25 XLM quando faltam 20 | recusado na simulação (`Overpayment`), nada enviado | 0 | 0 | nenhuma |
| A. `refund` antes do prazo | recusado na simulação, nada enviado | 0 | 0 | nenhuma |
| A. `pay` parte 2, 10 XLM | SUCCESS | 8784 | 0.0008784 | [`05a4eab0…`](https://stellar.expert/explorer/testnet/tx/05a4eab01b9650b4c6e30892dfe613b2102ec6041ea9d23eec04e9bfd82ad092) |
| A. `pay` parte 3, 10 XLM: quita e paga 30 XLM ao lojista | SUCCESS | 11490 | 0.0011490 | [`46ac5605…`](https://stellar.expert/explorer/testnet/tx/46ac56054f782f1df9d5c253c669864767469182fd62d935c268d4c323f5e157) |
| B. `open`, 30 XLM, prazo curto | SUCCESS | 1957717 | 0.1957717 | [`ba979018…`](https://stellar.expert/explorer/testnet/tx/ba979018fb74e49e2fdc786af9f5ed1337e3ecc00ef6abbd77d5ae054b80f844) |
| B. `pay` parte 1, 10 XLM | SUCCESS | 8784 | 0.0008784 | [`a4617df2…`](https://stellar.expert/explorer/testnet/tx/a4617df201aed218feb2bcf817880f124a13af80a171ec5b9ee23a155b165e60) |
| B. `pay` de 20 XLM depois do prazo | recusado na simulação, nada enviado | 0 | 0 | nenhuma |
| B. `refund`: 10 XLM de volta para o comprador | SUCCESS | 8026 | 0.0008026 | [`d56915a3…`](https://stellar.expert/explorer/testnet/tx/d56915a382884c87396460f7a1e63fca84d88bb8128d40185ae607e753c7cf8f) |

Análise de custo (medida na testnet, uma execução; as taxas mudam com as configurações da rede):
- Uma parte (`pay`) ou um `refund` custa cerca de 0.0008 a 0.0011 XLM depois que o pedido existe.
- Abrir um pedido custa cerca de 0.196 XLM. Nossa leitura: a maior parte é aluguel de armazenamento, porque o contrato mantém a entrada do pedido viva por 150 dias para que a devolução continue possível.
- A **primeira** chamada depois do deploy custou 28.76 XLM, e o primeiro `pay` custou 0.025 XLM. Nossa leitura: essa chamada estendeu a vida da instância e do código do contrato para 150 dias, e esse aluguel caiu sobre o primeiro comprador. Em uma implantação real, o operador deve estender o TTL do contrato logo depois do deploy, para que nenhum comprador pague por isso. Não mudamos o contrato para fazer isso.
- Saída de `ctg estimate deploy carne --network testnet`: taxa de inclusão de 100 stroops, taxa de recursos de 61119 stroops, total de 61219 stroops (indicativo). O `ctg estimate` 3.14.1 só tem `deploy` e `verify`; ele não consegue estimar uma chamada de contrato, então os custos de `open`, `pay` e `refund` acima vêm das transações reais, não do `ctg estimate`.

Não testado: uma stablecoin ou qualquer ativo que não seja o XLM nativo, um lojista que não consiga receber o ativo, mais de uma execução para os números de custo, uma tela web para a loja.


## Riscos e conformidade

Esta é a nossa própria leitura, não um parecer jurídico.

- **Privacidade de quem paga.** A conta Stellar, os valores e as datas são públicos. A prova esconde quem entrou, não quem pagou. A loja consegue ligar o pseudônimo à conta.
- **Guarda do dinheiro do cliente.** O contrato guarda as partes até a quitação ou a devolução. Um serviço real no Brasil precisa conferir com um advogado se as regras do Banco Central sobre pagamentos e ativos virtuais se aplicam.
- **Preço recebido antecipadamente.** Vender mercadorias ao público recebendo o preço antecipadamente pode exigir autorização prévia do Ministério da Fazenda no Brasil (Lei 5.768/1971, art. 7, II). Aqui a loja só recebe quando o total se completa, mas não temos parecer jurídico de que isso basta.
- **Identificação.** A loja continua com as próprias obrigações, como notas fiscais e controles de prevenção à lavagem de dinheiro. O login com pseudônimo não as elimina.
- **Direitos do consumidor.** O contrato não trata de devoluções de mercadoria, disputas de entrega nem cancelamento depois da quitação. Isso cabe à loja.
- **Saída antecipada.** O comprador não pode cancelar antes do prazo; o dinheiro espera até lá (90 dias no máximo).
- **Preço.** O XLM muda de valor entre uma parte e outra. Uma stablecoin reduziria isso e acrescentaria o risco do emissor: emissores podem congelar contas.
- **Lojista errado.** O comprador assina o endereço do lojista. Uma loja falsa poderia mostrar o dela; o aplicativo precisa exibir esse endereço com clareza.
- **Contrato.** Não auditado. Sem atualização, não há resgate se houver um defeito.
