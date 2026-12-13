// Combinado do Cofrão on Stellar TESTNET: real transactions, throwaway accounts funded by friendbot, no real funds.
//   A. login with a Cofrão proof, then an order paid in 3 parts -> the merchant receives the total
//   B. order paid in part, deadline passes                      -> the buyer gets the part back
// Also checks that an overpayment and an early refund are refused (by simulation: nothing is sent).
// Usage: node scripts/combinado-demo.mjs   (CARNE_ID=C... to use another contract)
// Exit code 0 only if every result is the expected one.
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { Keypair, Networks, contract, rpc } from "@stellar/stellar-sdk";
import { TEST_MEMBERS, commitment, buildTree } from "../lib/tree.mjs";
import { poseidon } from "../lib/poseidon.mjs";
import { escopoDoSite, signalDoDesafio, hexAleatorio } from "../lib/campo.mjs";
import { provar, verificarLocal, encerrar } from "../lib/zk.mjs";

const RPC = "https://soroban-testnet.stellar.org";
const XLM = 10_000_000n; // stroops
const SITE = "https://loja-caju.cofrao.example";
const server = new rpc.Server(RPC);
const tx = (hash) => `https://stellar.expert/explorer/testnet/tx/${hash}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const CARNE_ID = process.env.CARNE_ID
  ?? JSON.parse(readFileSync(new URL("../caatinga.artifacts.json", import.meta.url), "utf8"))
    .networks?.testnet?.contracts?.carne?.contractId;
assert(CARNE_ID, "carne contract ID not found: run `ctg deploy carne` or set CARNE_ID");

async function account() {
  const kp = Keypair.random();
  const r = await fetch(`https://friendbot.stellar.org?addr=${kp.publicKey()}`);
  assert(r.ok, `friendbot refused (${r.status})`);
  return kp;
}

/** Logs in with a zero-knowledge proof of a public TEST member; returns the pseudonym this site sees. */
async function login() {
  const i = 2;
  const m = TEST_MEMBERS[i];
  const tree = buildTree(TEST_MEMBERS.map(commitment));
  const { proof, publicSignals } = await provar({
    identidade: { ...m, nullifierPara: (e) => poseidon([m.secret, e]) },
    arvore: tree, indice: i, eventId: escopoDoSite(SITE),
    signal: signalDoDesafio({ origem: SITE, id: "carne", nonce: hexAleatorio(16) }),
  });
  assert(await verificarLocal(proof, publicSignals), "login proof refused");
  return publicSignals[1];
}

/** The nonce keeps the pseudonym from being guessed from the public order id. The shop stores it. */
const orderId = (pseudonym) => createHash("sha256").update(`${SITE}|${pseudonym}|${randomBytes(16).toString("hex")}`).digest();

const ledgerTime = async () => Number((await server.getLatestLedger()).closeTime ?? Math.floor(Date.now() / 1000));

try {
  const pseudonym = await login();
  console.log(`login accepted, pseudonym on this site: ${String(pseudonym).slice(0, 12)}…`);

  const [buyer, merchant] = [await account(), await account()];
  const carne = await contract.Client.from({
    contractId: CARNE_ID, rpcUrl: RPC, networkPassphrase: Networks.TESTNET,
    publicKey: buyer.publicKey(), ...contract.basicNodeSigner(buyer, Networks.TESTNET),
  });
  const me = buyer.publicKey();

  const send = async (label, assembled) => {
    const a = await assembled;
    assert(a.result.isOk(), `${label}: refused in simulation`);
    const sent = await a.signAndSend();
    console.log(`${label}\n  ${tx(sent.sendTransactionResponse.hash)}`);
    return sent.result.unwrap();
  };
  const refused = async (label, assembled) => {
    const { result } = await assembled;
    assert(result.isErr(), `${label}: should have been refused`);
    console.log(`${label}: refused ${result.unwrapErr().message ?? ""}`);
  };
  const order = async (id) => (await carne.get({ buyer: me, order_id: id })).result.unwrap();

  console.log("\nA. paid in 3 parts");
  const a = orderId(pseudonym);
  await send("open order, 30 XLM", carne.open({ buyer: me, order_id: a, merchant: merchant.publicKey(), total: 30n * XLM, deadline: BigInt((await ledgerTime()) + 3600) }));
  await send("part 1, 10 XLM", carne.pay({ buyer: me, order_id: a, amount: 10n * XLM }));
  await refused("overpayment, 25 XLM", carne.pay({ buyer: me, order_id: a, amount: 25n * XLM }));
  await refused("refund before the deadline", carne.refund({ buyer: me, order_id: a }));
  await send("part 2, 10 XLM", carne.pay({ buyer: me, order_id: a, amount: 10n * XLM }));
  assert.equal(await send("part 3, 10 XLM: settles and pays the merchant", carne.pay({ buyer: me, order_id: a, amount: 10n * XLM })), 0n);
  assert.equal((await order(a)).status, 1, "order A should be Settled");

  console.log("\nB. partial payment, then refund");
  const b = orderId(pseudonym);
  const deadline = (await ledgerTime()) + 45;
  await send("open order, 30 XLM, short deadline", carne.open({ buyer: me, order_id: b, merchant: merchant.publicKey(), total: 30n * XLM, deadline: BigInt(deadline) }));
  await send("part 1, 10 XLM", carne.pay({ buyer: me, order_id: b, amount: 10n * XLM }));
  while (Math.floor(Date.now() / 1000) < deadline + 12) await sleep(2000);
  await refused("late part, 20 XLM", carne.pay({ buyer: me, order_id: b, amount: 20n * XLM }));
  assert.equal(await send("refund, 10 XLM back to the buyer", carne.refund({ buyer: me, order_id: b })), 10n * XLM);
  assert.equal((await order(b)).status, 2, "order B should be Refunded");

  console.log(`\nall as expected. contract: https://stellar.expert/explorer/testnet/contract/${CARNE_ID}`);
} catch (e) {
  console.error(`failed: ${e?.message ?? e}`);
  process.exitCode = 1;
} finally {
  await encerrar();
}
