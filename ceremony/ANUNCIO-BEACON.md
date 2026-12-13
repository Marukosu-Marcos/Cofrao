# Anúncio do beacon (feito antes de o ledger existir)

Anunciado em 2026-12-08 ~20:25 UTC, antes das contribuições.

- **Fase 1 (powers of tau, bls12-381, 2^13):** beacon = hash do **primeiro ledger da Stellar testnet com `closed_at` ≥ 2026-12-08 22:00:00 UTC**.
- **Fase 2 (zkey do circuito `main`):** beacon = hash do **primeiro ledger da Stellar testnet com `closed_at` ≥ 2026-12-08 23:00:00 UTC**.
- `numIterationsExp = 10` nas duas fases.
- Fonte para conferir: Horizon testnet, `GET https://horizon-testnet.stellar.org/ledgers?order=asc&limit=1&cursor=…`, campo `hash`, ou qualquer explorador da testnet.

Dois beacons, e não um só, para que nenhum participante da fase 2 conheça de antemão o beacon que fecha a fase 2.

Se as contribuições de uma fase não terminarem antes do horário dela, um novo horário será anunciado **neste arquivo, antes** do horário antigo, e a mudança fica registrada aqui.

## Alteração 1 (anunciada às 20:33:10 UTC, antes do novo horário)

As 3 contribuições da fase 1 terminaram às 20:33 UTC (verify OK). O beacon da **fase 1** passa a ser o hash do **primeiro ledger da Stellar testnet com `closed_at` ≥ 2026-12-08 20:45:00 UTC** (antes: ≥ 22:00 UTC). Como não há mais contribuições na fase 1, ninguém pode ajustar a própria contribuição a esse beacon. O beacon da fase 2 será definido do mesmo jeito: anunciado aqui só depois da última contribuição da fase 2, para um ledger futuro.


## Alteração 2 (anunciada às 20:48:04 UTC, antes do novo horário)

As 3 contribuições da fase 2 terminaram (subagente C, subagente D, MP Lab). O beacon da **fase 2** passa a ser o hash do **primeiro ledger da Stellar testnet com `closed_at` ≥ 2026-12-08 20:54:00 UTC** (antes: ≥ 23:00 UTC), `numIterationsExp = 10`. Como não há mais contribuições na fase 2, ninguém pode ajustar a própria contribuição a esse beacon.

