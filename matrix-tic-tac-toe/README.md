# Rapfi in Matrix Tic-Tac-Toe

This repository holds the source for the [Rapfi](https://github.com/dhbloo/rapfi) engine files that the Matrix Tic-Tac-Toe app ships from version 4.2.16. Rapfi is by the Rapfi developers (see [AUTHORS](../AUTHORS)) and is licensed under the GNU GPL, version 3 or later (see [Copying.txt](../Copying.txt)). It comes with no warranty.

## Where the shipped files come from

| Shipped file | Source |
| --- | --- |
| `rapfi-single-simd128.wasm` | Unmodified build from gomocalc.com, dated 2025-07-27. Source: [`Rapfi/`](../Rapfi) |
| `rapfi-single-simd128.js` | From the same build, with its file table changed by `scripts/fetch-rapfi.js` |
| `rapfi.data` | Files from [`Networks/`](../Networks), trimmed by `scripts/fetch-rapfi.js` |

The build does not record its commit. `Rapfi/` is at upstream commit `f6f05b2e66bafea930ac5802f544a35547fc70ce` (2025-07-10), the last upstream commit before the build date, and the messages inside the `.wasm` match it. We have not rebuilt the engine to confirm an identical result.

`Networks/` is a copy of [rapfi-networks](https://github.com/dhbloo/rapfi-networks) at commit `918b757a129258e9e765f77fe17d507c2bb1a60b`. Its files are CC0 (see [Networks/LICENSE](../Networks/LICENSE)).

SHA-256 of the shipped files:

```
3579fd405653641e705f000b8e08e8031ae863185477f03bcce5a029ed569607  rapfi-single-simd128.js
e9ad428a43d6f99c2f5394ddfd05a7e6132408fb85463477a5a9aa173a12c386  rapfi-single-simd128.wasm
9d0fc004c4f8d381b31b7e11055aa8928555dee120cbfbe4cad84ca5d6caadf0  rapfi.data
```

## What we changed

2026-12-26, in the shipped files:

- `rapfi.data`: removed the networks for the Renju and Standard rule sets, and their entries in `config.toml`.
- `rapfi-single-simd128.js`: updated the file table to match the smaller `rapfi.data`.
- Added `src/workers/rapfiWorker.js`, the web worker that loads the engine and talks to it.

2026-12-27, in this repository:

- Replaced the `Networks` submodule with a copy of its files.
- Added this folder, and a note at the top of `Readme.md`.

The engine's C++ source is unchanged. The files in this folder are licensed under the GNU GPL, version 3 or later.

## Recreate the shipped files

With Node.js 18 or later, from this folder:

```bash
node scripts/fetch-rapfi.js
```

This downloads the original build from gomocalc.com, checks it against pinned hashes and writes the trimmed files to `public/rapfi/`.

## Build the engine from source

With the [Emscripten SDK](https://emscripten.org/docs/getting_started/downloads.html) (the shipped build used clang 21) and CMake, from the top of this repository:

```bash
emcmake cmake -S Rapfi -B build/wasm -DCMAKE_BUILD_TYPE=Release -DNO_COMMAND_MODULES=ON -DNO_MULTI_THREADING=ON -DUSE_WASM_SIMD=ON
```

```bash
cmake --build build/wasm
```

This makes `rapfi-single-simd128.js`, `.wasm` and `.data`. The app calls the last one `rapfi.data`. The app also works with the full, untrimmed files. We have not tested these build commands ourselves.
