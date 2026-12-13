pragma circom 2.1.6;
// Poseidon sobre BLS12-381 Fr (alpha=5), constantes de poseidon_bls_constants.circom.
// Estrutura Hades simples (sem otimizacao de matriz esparsa), igual a lib/poseidon.mjs.
include "poseidon_bls_constants.circom";

template Sigma5() {
    signal input in;
    signal output out;
    signal in2; signal in4;
    in2 <== in * in;
    in4 <== in2 * in2;
    out <== in4 * in;
}

// nIn = 1 ou 2 (t = nIn + 1)
template PoseidonBls(nIn) {
    signal input inputs[nIn];
    signal output out;

    var t = nIn + 1;
    var RF = POSEIDON_RF();
    var RP = POSEIDON_RP(t);
    var C[t * (RF + RP)] = POSEIDON_C(t);
    var M[t][t] = POSEIDON_M(t);
    var R = RF + RP;

    // state[r] = estado de entrada da rodada r; state[R] = final
    signal state[R + 1][t];
    signal mid[R][t];       // apos ARK + sbox
    component sb[R][t];

    state[0][0] <== 0;
    for (var i = 0; i < nIn; i++) state[0][i + 1] <== inputs[i];

    for (var r = 0; r < R; r++) {
        var full = (r < RF \ 2) || (r >= RF \ 2 + RP);
        for (var i = 0; i < t; i++) {
            var useS = full;
            if (i == 0) { useS = 1; }
            if (useS == 1) {
                sb[r][i] = Sigma5();
                sb[r][i].in <== state[r][i] + C[r * t + i];
                mid[r][i] <== sb[r][i].out;
            } else {
                mid[r][i] <== state[r][i] + C[r * t + i];
            }
        }
        for (var i = 0; i < t; i++) {
            var acc = 0;
            for (var j = 0; j < t; j++) acc = acc + M[i][j] * mid[r][j];
            state[r + 1][i] <== acc;
        }
    }
    out <== state[R][0];
}
