pragma circom 2.1.6;
// Lista de acesso privada (estilo Semaphore), arvore de Merkle profundidade 5.
include "poseidon_bls.circom";

template Membership(DEPTH) {
    // privados
    signal input secret;
    signal input trapdoor;
    signal input pathElements[DEPTH];
    signal input pathIndices[DEPTH];
    // publicos (ordem fixa: root, nullifier, event_id, signal)
    signal input root;
    signal input nullifier;
    signal input event_id;
    signal input signal_;

    // folha = Poseidon(secret, trapdoor)
    component leaf = PoseidonBls(2);
    leaf.inputs[0] <== secret;
    leaf.inputs[1] <== trapdoor;

    // caminho de Merkle
    component hashers[DEPTH];
    signal cur[DEPTH + 1];
    signal l[DEPTH]; signal r[DEPTH];
    signal sel[DEPTH];
    cur[0] <== leaf.out;
    for (var i = 0; i < DEPTH; i++) {
        pathIndices[i] * (pathIndices[i] - 1) === 0; // bit
        // idx=0: (cur, el); idx=1: (el, cur)
        sel[i] <== pathIndices[i] * (pathElements[i] - cur[i]);
        l[i] <== cur[i] + sel[i];
        r[i] <== pathElements[i] - sel[i];
        hashers[i] = PoseidonBls(2);
        hashers[i].inputs[0] <== l[i];
        hashers[i].inputs[1] <== r[i];
        cur[i + 1] <== hashers[i].out;
    }
    root === cur[DEPTH];

    // nullifier = Poseidon(secret, event_id)
    component nul = PoseidonBls(2);
    nul.inputs[0] <== secret;
    nul.inputs[1] <== event_id;
    nullifier === nul.out;

    // amarra o signal ao proof (truque Semaphore)
    signal signalSquare;
    signalSquare <== signal_ * signal_;
}

component main {public [root, nullifier, event_id, signal_]} = Membership(5);
