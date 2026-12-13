# Third-party notices

Cofrão is licensed under Apache-2.0 (see `LICENSE`). The parts below come from third parties and keep their own license.

## Caatinga (MIT)

Source: https://github.com/Dione-b/caatinga

- `zk/contracts/verifier` is derived from the Caatinga scaffold `packages/core/scaffolds/zk-verifier`.
  Changes we made: removed the constructor/admin and the `upgrade` function, so the verifier is immutable; the verification key embedded in it comes from our circuit.
- `@caatinga/zk` 3.14.1 is used as an npm dependency (not copied into this repo), under the same MIT license.

License text:

```
MIT License

Copyright (c) Caatinga contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Nym (Apache-2.0)

- `@nymproject/mix-fetch` 3.1.1 (and its dependency `@nymproject/mix-tunnel` 0.3.6) is used as an npm dependency, not copied into this repo. Its package metadata declares the Apache-2.0 license. Source: https://github.com/nymtech/nym

## Hanken Grotesk (font)

`web/fontes/hanken-grotesk-latin.woff2` is the Latin subset of Hanken Grotesk, taken from the npm package `@fontsource-variable/hanken-grotesk` 5.3.1. The same subset font is embedded in `combinado/index.html`.
Copyright 2021 The Hanken Grotesk Project Authors (https://github.com/marcologous/hanken-grotesk). SIL Open Font License 1.1, full text in `web/fontes/OFL.txt`.
