import { defineConfig } from "@caatinga/core";

// Caatinga (ctg) project file for Cofrão. TESTNET only.
// `ctg build verifier` and `ctg deploy verifier --network testnet --source <identity>` use this file;
// `caatinga.artifacts.json` is written by `ctg deploy` and is never edited by hand.
export default defineConfig({
  project: "cofrao",
  defaultNetwork: "testnet",
  contracts: {
    verifier: {
      path: "./zk/contracts/verifier",
      wasm: "./zk/contracts/verifier/target/wasm32v1-none/release/verifier.wasm",
      // Immutable verifier: no constructor, no admin, no upgrade. So no deployArgs.
    },
    // Payment in parts. Constructor: the Stellar Asset Contract of testnet native XLM.
    carne: {
      path: "./contracts/carne",
      wasm: "./contracts/carne/target/wasm32v1-none/release/carne.wasm",
      deployArgs: { token: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC" },
    },
  },
  networks: {
    testnet: {
      rpcUrl: "https://soroban-testnet.stellar.org",
      networkPassphrase: "Test SDF Network ; September 2015",
    },
  },
  zk: {
    circuits: {
      main: {
        path: "./zk/circuits",
        protocol: "groth16",
        curve: "bls12381",
        verifierContract: "verifier",
      },
    },
  },
});
