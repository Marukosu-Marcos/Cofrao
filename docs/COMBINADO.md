# Combinado do Cofrão

**Pay for an order in parts, with no credit card, after logging in with a zero-knowledge proof.** Testnet prototype, not audited, no real funds.

## Problem

Many people want to buy something they cannot pay for at once and have no credit card limit for. If they pay the shop ahead in parts, the shop holds the money, and a buyer who stops halfway depends on the shop to get it back.

Combinado ("agreed", in Portuguese) is one agreement between one buyer and one shop, kept by a contract: the buyer sets money aside in parts, and the shop is paid only when the total is complete.

## How it works

1. The buyer logs in to the shop with a Cofrão proof. The shop sees a pseudonym, not a name, e-mail or password.
2. `open`: the buyer opens an order with merchant, total and deadline.
3. `pay`: each part goes to the contract. The part that completes the total pays the merchant in the same transaction.
4. `refund`: if the deadline passes first, anyone can trigger the refund, and only the buyer receives it.

| State | Where the money is | What can happen next |
|---|---|---|
| Open, 0 paid | With the buyer | `pay`, or `refund` after the deadline (returns 0) |
| Open, partly paid | In the contract | `pay`, or `refund` after the deadline |
| Settled | With the merchant | Nothing |
| Refunded | Back with the buyer | Nothing |

The contract has no admin, no upgrade and no fee. The asset is native XLM through its Stellar Asset Contract, set at deploy time. A stablecoin would use the same code with another asset address; we did not test that.

This is a prepaid plan: the buyer receives the goods after the last part. It is not credit, and nobody lends money.

## Run it

```sh
npx -y -p @caatinga/cli@3.14.1 ctg build carne
npx -y -p @caatinga/cli@3.14.1 ctg deploy carne --network testnet --source <identity> --force --no-generate   # only to deploy your own copy
npm run combinado:demo   # about 2 minutes; uses the contract in caatinga.artifacts.json; no key needed
```

## Transactions and costs

Naming: the contract was built and deployed under the working name `carne`. Its folder, its Caatinga entry and the logs in `docs/carne/` keep that name because they record what was actually run. The logs show the demo under its earlier command, `carne:demo`.

Contract (testnet), deployed with `ctg deploy carne`: [`CBYK5RFRVXTNYPYLDHIGXROLMM3IB2JBD574DSFOBNSHQRDZPXZV224B`](https://stellar.expert/explorer/testnet/contract/CBYK5RFRVXTNYPYLDHIGXROLMM3IB2JBD574DSFOBNSHQRDZPXZV224B). Asset: native XLM through its Stellar Asset Contract `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`. Deploy log: `docs/carne/deploy-carne.txt`. Full demo output: `docs/carne/demo-output.txt`.

Real transactions from one run of the demo, now `npm run combinado:demo` (12/12, throwaway friendbot accounts). Fee is the `feeCharged` read back from the RPC for each transaction.

| Step | Result | Fee charged (stroops) | Fee (XLM) | Transaction |
|---|---|---|---|---|
| A. `open`, 30 XLM (first call after deploy) | SUCCESS | 287630171 | 28.7630171 | [`95e32a77…`](https://stellar.expert/explorer/testnet/tx/95e32a77f07e4a1b57b138190b1831171e06228bcb3d27aab049d12aaa6ff931) |
| A. `pay` part 1, 10 XLM | SUCCESS | 252996 | 0.0252996 | [`70518754…`](https://stellar.expert/explorer/testnet/tx/705187548bb48b070a44108227a03ba109d237495de3a24207458f1bdf245cb4) |
| A. `pay` 25 XLM when 20 are due | refused in simulation (`Overpayment`), nothing sent | 0 | 0 | none |
| A. `refund` before the deadline | refused in simulation, nothing sent | 0 | 0 | none |
| A. `pay` part 2, 10 XLM | SUCCESS | 8784 | 0.0008784 | [`05a4eab0…`](https://stellar.expert/explorer/testnet/tx/05a4eab01b9650b4c6e30892dfe613b2102ec6041ea9d23eec04e9bfd82ad092) |
| A. `pay` part 3, 10 XLM: settles and pays the merchant 30 XLM | SUCCESS | 11490 | 0.0011490 | [`46ac5605…`](https://stellar.expert/explorer/testnet/tx/46ac56054f782f1df9d5c253c669864767469182fd62d935c268d4c323f5e157) |
| B. `open`, 30 XLM, short deadline | SUCCESS | 1957717 | 0.1957717 | [`ba979018…`](https://stellar.expert/explorer/testnet/tx/ba979018fb74e49e2fdc786af9f5ed1337e3ecc00ef6abbd77d5ae054b80f844) |
| B. `pay` part 1, 10 XLM | SUCCESS | 8784 | 0.0008784 | [`a4617df2…`](https://stellar.expert/explorer/testnet/tx/a4617df201aed218feb2bcf817880f124a13af80a171ec5b9ee23a155b165e60) |
| B. `pay` 20 XLM after the deadline | refused in simulation, nothing sent | 0 | 0 | none |
| B. `refund`: 10 XLM back to the buyer | SUCCESS | 8026 | 0.0008026 | [`d56915a3…`](https://stellar.expert/explorer/testnet/tx/d56915a382884c87396460f7a1e63fca84d88bb8128d40185ae607e753c7cf8f) |

Cost analysis (measured on testnet, one run; fees change with network settings):
- A part (`pay`) or a `refund` costs about 0.0008 to 0.0011 XLM once the order exists.
- Opening an order costs about 0.196 XLM. Our reading: most of it is storage rent, because the contract keeps the order entry alive for 150 days so the refund stays reachable.
- The **first** call after deploy cost 28.76 XLM, and the first `pay` cost 0.025 XLM. Our reading: that call extended the life of the contract instance and code to 150 days, and that rent fell on the first buyer. A real deployment should have the operator extend the contract TTL right after deploy, so no buyer pays for it. We did not change the contract to do this.
- `ctg estimate deploy carne --network testnet` output: inclusion fee 100 stroops, resource fee 61119 stroops, total 61219 stroops (advisory). `ctg estimate` 3.14.1 only has `deploy` and `verify`; it cannot estimate a contract call, so the costs of `open`, `pay` and `refund` above come from the real transactions, not from `ctg estimate`.

Not tested: a stablecoin or any asset other than native XLM, a merchant that cannot receive the asset, more than one run for the cost numbers, a web screen for the shop.


## Risks and compliance

This is our own reading, not legal advice.

- **Payer privacy.** The Stellar account, amounts and dates are public. The proof hides who logged in, not who paid. The shop can link the pseudonym to the account.
- **Holding customer money.** The contract holds parts until settlement or refund. A real service in Brazil must check with a lawyer whether payment and virtual-asset rules of the Central Bank apply.
- **Price received in advance.** Selling goods to the public with the price received in advance may need prior authorization from the Ministry of Finance in Brazil (Law 5,768/1971, art. 7, II). Here the shop is paid only when the total is complete, but we have no legal opinion that this is enough.
- **Identification.** A shop still has its own duties, such as invoices and anti-money-laundering checks. Pseudonymous login does not remove them.
- **Consumer rights.** The contract does not handle returns, delivery disputes or cancellation after settlement. The shop must.
- **Early exit.** The buyer cannot cancel before the deadline; the money waits until then (90 days at most).
- **Price.** XLM changes in value between parts. A stablecoin would reduce this and add issuer risk: issuers may freeze accounts.
- **Wrong merchant.** The buyer signs the merchant address. A fake shop could show its own; the app must display it clearly.
- **Contract.** Not audited. No upgrade means no rescue if there is a bug.
