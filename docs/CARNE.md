# Carnê do Cofrão

**Pay for an order in parts, with no credit card, after logging in with a zero-knowledge proof.** Testnet prototype, not audited, no real funds.

## Problem

In Brazil, the *carnê* (a booklet of monthly slips) lets people pay a shop in parts without a credit card. The usual version asks for personal data up front, and a buyer who stops halfway depends on the shop to get the money back.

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
npx ctg build carne
npx ctg deploy carne --network testnet --source <identity>
node scripts/carne-demo.mjs
```

## Transactions and costs

<!-- CYBER: paste the contract ID, the demo output links and the `ctg estimate` output. Do not fill by hand. -->

## Risks and compliance

This is our own reading, not legal advice.

- **Payer privacy.** The Stellar account, amounts and dates are public. The proof hides who logged in, not who paid. The shop can link the pseudonym to the account.
- **Holding customer money.** The contract holds parts until settlement or refund. A real service in Brazil must check with a lawyer whether payment and virtual-asset rules of the Central Bank apply.
- **Identification.** A shop still has its own duties, such as invoices and anti-money-laundering checks. Pseudonymous login does not remove them.
- **Consumer rights.** The contract does not handle returns, delivery disputes or cancellation after settlement. The shop must.
- **Early exit.** The buyer cannot cancel before the deadline; the money waits until then (90 days at most).
- **Price.** XLM changes in value between parts. A stablecoin would reduce this and add issuer risk: issuers may freeze accounts.
- **Wrong merchant.** The buyer signs the merchant address. A fake shop could show its own; the app must display it clearly.
- **Contract.** Not audited. No upgrade means no rescue if there is a bug.
