# GLB export, skin weights and data URIs: figures, harness and raw data

Measurements of the pull request that changes `GLTFExporter` (one buffer for a GLB), `SkinnedMesh.normalizeSkinWeights()` (Float32 weights) and
`LoaderUtils.resolveURL()` (data URIs), branch `claude/draco-glb-round-21`, Cs4K1Sr4C/three.js#102 (ten commits; the figures and tables quote the code of the last one). Chromium 158 (headless, software GL) and Node 22.23.5
(V8) on a shared four-core machine, noise about 3 to 10 %. Every number in the pull request comes from the files below; nothing was measured on a real GPU or in
another browser engine.

## Figures

| File | What it shows |
|---|---|
| `fig-glb-export.svg`, `fig-glb-export.png` | time of one binary export of a mesh with 1,048,576 vertices for four versions of the exporter (before; plus the minimum and maximum from the typed array; plus the bytes copied into the buffer views; plus the GLB written into one buffer), in four cases (Float32 or quantized attributes, clean or polluted page), and the speedup of the final version against the number of vertices |
| `fig-glb-assets.svg`, `fig-glb-assets.png` | the 37 real glb files of `examples/models/gltf` that load, exported again with `{ binary: true }` without their textures: the time before against how many times as fast the export is after (geometric mean 3.17, all files together 1729 to 617 ms) |
| `fig-glb-small.svg`, `fig-glb-small.png` | `normalizeSkinWeights()` of the final code for Float32 weights in nanoseconds per vertex (clean and polluted process) and `resolveURL()` for data URIs of 1 KB to 16 MB (the old expression, an expression with a character class, and the `indexOf` calls of the pull request) |

The SVG files have a tooltip with the numbers on every marker. The colors are two hues (orange and green) that were checked for color vision deficiencies; the
contrast of both against white is below 3:1, so every line and every group is labeled directly. "Polluted" means that the page or the process has also used
attributes of other typed array types before, which makes the accessors of `BufferAttribute` megamorphic; "clean" means that it used Float32 only.

## Raw data

| File | Content |
|---|---|
| `micro-export-states.jsonl` | the exporter on synthetic geometry, four versions (`base`, `s1` typed minimum and maximum, `s2` plus byte copy, `s3` plus one buffer = the final code), 3 sizes, Float32 and quantized, clean and polluted, 3 processes of 5 exports each (the first table and `fig-glb-export` of the pull request) |
| `micro-export-ablation.jsonl` | the final code (`s3`) against the final code without the typed minimum and maximum (`s3m`), 4 passes (the ablation table) |
| `ee-none-base.json`, `ee-none-base2.json`, `ee-none-cand.json`, `ee-none-cand2.json` | every real glb of the folder loaded and exported again without textures, 5 exports per file and two processes per version in the order base, cand, base2, cand2; the SHA-256 of every file is in the rows (`fig-glb-assets`, the equivalence counts) |
| `ee-real-base.json`, `ee-real-base2.json`, `ee-real-cand.json` | the same with the real textures (the images are encoded by the browser; two processes of the old code and one of the new code; the files of two runs of the same code differ in the order of the images) |
| `micro-skin-real.jsonl` | `normalizeSkinWeights()` of the real source trees, run as one process per measurement: `orig` is the code of `dev`, `cand` the final code of the pull request (`normalizeSkinWeights()` is a test and two calls, one function at module level for the Float32 weights and one for all other weights), `orig2` a second copy of the code of `dev` (the A/A control: `orig2` against `orig` is the noise of a pair of processes). Float32, degenerate Float32 and normalized Uint8, 3 sizes, clean and polluted, 8 rounds; the order of the three processes of a row rotates from round to round (the skin table and `fig-glb-small`) |
| `skin-final-u8-131k.jsonl` | the same three copies, 16 rounds, normalized Uint8 weights, 131072 vertices, clean process: the row in which the loop for these weights was slower while the method also held the Float32 loop or its call |
| `skin-9th-commit.jsonl`, `skin-9th-commit-u8-131k.jsonl` | the same two runs (8 rounds of everything, 16 rounds of the Uint8 row) for the code of the ninth commit, `f2468b7005`: the Float32 loop in a function at module level and the old loop still in the method. `orig` and `orig2` are the code of `dev`. The Float32 rows are the same as in the final code, the Uint8 row at 131072 vertices is 0.94 and 0.96 times as fast as before |
| `skin-disp-u8-131k.jsonl`, `skin-disp-u8-131k-rot2.jsonl`, `skin-disp-u8-131k-pooled32.jsonl`, `skin-disp-u8-other.jsonl` | the four-way runs that decided the last commit (`run-skin-disp.sh`): `orig` (`dev`), `orig2` (the same code again), `cand` (the ninth commit) and `cand2` (the final code); 16 rounds of the Uint8 row at 131072 vertices in two orders of the processes (`ROT=2` for the second file), together 32 rounds (`skin-disp-u8-131k-pooled32.jsonl` is the two files in one, the rounds of the second one numbered 17 to 32), and 8 rounds of the other Uint8 rows (16384 and 1M vertices, clean and polluted). Pooled over the 32 rounds the ninth commit is 0.97 times as fast as the old code by the medians (0.98 by the median over the rounds of the fastest call of each process) and the final code is 1.02 times (1.01), against 1.00 and 1.00 for the second copy of the old code (`analyze-rounds.py`) |
| `micro-skin-inline-5rounds.jsonl` | the rows of the previous commit (the Float32 loop inline in `normalizeSkinWeights()`): `orig` and `cand` only, 5 rounds, no control; the numbers in the message of `b2fbb3a7c4` come from it; its Uint8 rows (0.83 to 1.53 times) are not noise, as that message says, because the method that they call had become larger (the clean row at 131072 vertices, 0.83 times, is the slowdown that the last two commits remove) |
| `skin-focus-f32.jsonl`, `skin-focus-u8-131k.jsonl` | the first three-way runs (old code, the inline fast path, the fast path in a function at module level; the first is one round of the Float32 rows, the second is the 12 rounds of the Uint8 row at 131072 vertices) |
| `skin-focus4-u8.jsonl`, `skin-focus4-f32.jsonl`, `skin-focus4-u8-131k.jsonl` | the four-way runs that found the slowdown: `orig` (`dev`), `orig2` (the same code again, the control), `cand` (the loop inline in the method, the sixth commit) and `cand2` (the loop in a function at module level, the ninth commit); 8 rounds of Uint8 and Float32 weights (3 sizes, clean and polluted) and 16 rounds of Uint8 at 131072 vertices; the order rotates over four cyclic shifts. The `-analysis.txt` files are the output of `analyze-multi.py` |
| `skin-weights-types.txt` | the type of the `skinWeight` attribute of every mesh of the 50 glTF files of `examples/models/gltf` (`node skin-weights-types.mjs`): 9 files have skin weights and all of them are Float32, which is why only the Float32 case has a fast path |
| `resolve-focus-a.jsonl`, `resolve-focus-b.jsonl` | `resolveURL()` of the real source trees on data URIs of 1 KB to 64 MB (`b64`: a base64 payload; `b64-nl`: the same with a line feed about every 64 KB); `cand` is the first candidate (an expression with a character class, according to the header of `run-resolve-focus.sh`) and `cand3` is the code of the pull request (the `indexOf` calls; only a comment differs) |
| `el-base-1.json` ... `el-cand-3.json` | 9 glTF files with embedded base64 buffers (made by `embedded-make.cjs` from real files) loaded by the old code and by the final code, 3 pairs of processes (the order alternates between the pairs, `run-embedded-final.sh`; the embedded-load table). The first set of runs, made with the code of the sixth commit, gave 1.06 times in total instead of 1.07 and is not kept |
| `pe-base.json`, `pe-base2.json`, `pe-cand.json` | the geometry hash of every glTF of the folder after `GLTFLoader` (old code twice and the final code once): 47 equal, 0 different, 3 identical errors (`python3 compare-pe.py pe-base.json pe-base2.json pe-cand.json`) |
| `final-checks-summary.txt` | the checks of `AGENTS.md` on the head of the branch (`run-final-checks.sh`): the core and the addon unit tests, ESLint, `npm run build` and `npm run test-treeshake` |
| `baseline-warm.jsonl`, `baseline-warm2.jsonl`, `baseline-cold.jsonl` | the loads of the baseline in Chromium with real workers: warm (25 and 28 files, 6 and 8 rounds) and cold (a fresh browser per load) |
| `cold-ab.jsonl` | the cold start with and without a WebAssembly module that the page compiles once and gives to the workers (4 files, 6 alternating rounds): not changed in the pull request |
| `profile-base.jsonl`, `profile-base.*.profile.json` | Chromium CPU profiles of the main thread while a file loads (the share of `_invokeOne()` and `_invokeAll()`) |
| `draco-node-base.jsonl`, `draco-cpuprofiles/*.cpuprofile`, `draco-profile-share.txt` | the code of the Draco worker run in Node on the Draco files (8 decodes of each, 14 files): the profiles and the share of WebAssembly, of the JavaScript of the worker and of the rest (`node draco-profile-share.mjs draco-cpuprofiles/*.cpuprofile`) |
| `draco-index-saving.txt` | for every Draco file: how many bytes 16-bit indices would save and what the accessors declare (the decision about 16-bit indices) |
| `mutants-exporter-1.txt`, `mutants-exporter-2.txt`, `mutants-small-1.txt` ... `mutants-small-6.txt` | the runs of deliberate changes through the new tests, in the order in which they were made: 59 of the exporter (52 caught, 7 with identical output); of `SkinnedMesh` 34 (32 caught, 2 equivalent: never taking the fast path, and leaving out `normalized` attributes, for which Float32 normalization is the identity) in `mutants-small-6.txt`, which is the run of the final code (`-5.txt` is the run of the ninth commit, 33 changes of which 31 were caught; in `mutants-small-1.txt` and `-2.txt` five survivors and then one were closed by tests, `-3.txt` has the four variants of the division, `-4.txt` is the last run of `resolveURL()` below); of `resolveURL()` 24 (21 caught, 3 equivalent). The definitions are `mutants-exporter.json`, `mutants-skin.json` and `mutants-resolveurl.json`; `mutate-small.py S` and `mutate-small.py L` make the last two |
| `*-analysis.txt`, `export-equiv-analysis.txt`, `export-real-time-analysis.txt` | the output of the analysis scripts for the files above; the geometric mean of the 37 files is 3.1745, which `export-assets-time-analysis.txt` prints as 3.175 and the pull request quotes as 3.17 |
| `pr-table-*.md` | the tables of the description of the pull request, made by `make-pr-tables.py` |

## Harness

| File | Purpose |
|---|---|
| `harness.cjs`, `instrument.js` | the Chromium page that the scripts below open (`withPage( { codeRoot }, fn )`: an HTTP server for `src/` and `examples/jsm/` of the checkout `codeRoot` and for the models of the working tree, an import map for `three`); `instrument.js` is injected unless the script passes `noInstrument` |
| `run-final-checks.sh`, `run-embedded-final.sh` | the checks of the head of the branch in the worktree where it was developed, and the three pairs of loads of the nine glTF files with embedded buffers (both keep the paths of my scratch directory) |
| `micro-export.cjs`, `run-micro-export-states.sh`, `run-micro-export-ablation.sh` | the exporter on synthetic geometry in Chromium: `node micro-export.cjs <codeRoot> <out.jsonl> <rounds> <vertexCounts> <clean\|polluted> [label] [plain\|skin\|int]` |
| `export-equiv.cjs`, `run-export-equiv2.sh` | every real glb loaded and exported again: `node export-equiv.cjs <codeRoot> <out.json> <assets\|all> [exportRounds] [label] [real\|none]` |
| `analyse-equiv2.cjs`, `analyse-equiv2-time.cjs`, `analyse-real-time.cjs` | the comparison of the export runs (bytes, JSON chunk, canonical hash, time) |
| `micro-skin-real3.mjs`, `micro-skin-real.mjs`, `run-skin-final.sh`, `run-skin-disp.sh`, `run-skin-focus4.sh`, `run-skin-focus.sh` | `normalizeSkinWeights()`: `ROOT_ORIG=<root> ROOT_CAND=<root> node --expose-gc micro-skin-real3.mjs x <orig\|orig2\|cand\|cand2> <clean\|polluted> <N> [samples] [f32\|u8\|u16\|f32-degenerate]` (the variant selects the code root from `ROOT_<VARIANT>`); `run-skin-final.sh` is the three-way run of the final code, `run-skin-focus4.sh` and `run-skin-disp.sh` the four-way runs; the first argument (`x`) is not used, and `micro-skin-real.mjs`, the earlier two-variant version of `micro-skin-real3.mjs`, is not called by any script of this branch |
| `micro-resolve-real3.mjs`, `run-resolve-focus.sh` | `resolveURL()` on data URIs: `ROOT_ORIG=<root> ROOT_CAND3=<root> node --expose-gc micro-resolve-real3.mjs x <orig\|cand\|cand3> <size> [samples] [b64\|b64-nl]` (the variant selects the code root from `ROOT_<VARIANT>`, the first argument is not used) |
| `embedded-make.cjs`, `embedded-load.cjs`, `analyze-embedded.py` | glTF files with embedded buffers made by the exporter and loaded again |
| `parse-equiv.cjs`, `compare-pe.py` | the geometry hash of every glTF after `GLTFLoader`, and the comparison of two runs |
| `glb-macro2.cjs`, `glb-macro.cjs`, `run-baseline-warm.sh`, `run-baseline-warm2.sh`, `run-cold-ab.sh`, `analyze-ab.py` | the loads of real glb files in Chromium (cold, warm, profile) and the alternating cold A/B |
| `draco-node.mjs`, `draco-profile-share.mjs`, `run-draco-profile-rest.sh`, `draco-index-saving.mjs` | the Draco worker code in Node (`node --expose-gc --cpu-prof draco-node.mjs <codeRoot> <asset.glb> <rounds>`), the share of the profile, and the index sizes |
| `gltf-parse-node.mjs`, `count-invoke.mjs`, `cpuprof-top.mjs` | `GLTFLoader.parse()` in Node with stubbed images, the number of dispatch calls per parse, and the top functions of a profile |
| `mutate-exporter.py`, `mutate-small.py` | the deliberate changes (one each, made from the committed file) and their run |
| `analyze-export-states.py`, `analyze-export-ablation.py`, `analyze-micro.py`, `analyze-multi.py`, `analyze-rounds.py`, `skin-weights-types.mjs` | the medians, the minima and the pairing of rounds of the files above; `analyze-rounds.py <jsonl> mode,N` prints, for every variant against `orig`, the ratio of the medians of the rounds (`med`), the ratio of the medians over the rounds of the fastest call of each process (`fast`, less sensitive to one lucky call than the fastest call of all rounds) and the rounds in which it is faster (`wins`) |
| `make-pr-tables.py`, `make-glb-figures.py` | the tables of the description and the three figures from the raw files (`python3 -I make-glb-figures.py <dir with the raw files> [outdir]`) |

## Reproduce

```bash
node micro-export.cjs <root> out.jsonl 5 16384,131072,1048576 clean base plain
node export-equiv.cjs <root> out.json all 5 base none
ROOT_ORIG=<dev root> ROOT_CAND=<pull request root> node --expose-gc micro-skin-real3.mjs x orig clean 131072 15 f32
ROOT_ORIG=<dev root> ROOT_CAND3=<pull request root> node --expose-gc micro-resolve-real3.mjs x cand3 1048576 15 b64
node --expose-gc --cpu-prof --cpu-prof-dir=prof draco-node.mjs <root> nemetona.glb 8
python3 -I make-glb-figures.py . .
```

`<root>` is a directory with `src/` and `examples/jsm/` of a checkout. The scripts were run in a scratch directory and keep its path in constants (`S`, `R21`,
the `snap-` and `wt-` checkouts in the `run-*.sh` files and in the `root` field of the rows, `harness.cjs`, and `/home/user/three.js/examples/models/gltf` for the
models); replace it by your own before you run them.

Disclosures: V8 only (Node 22.23.5 and Chromium 158); software adapters; a shared four-core machine; the rows alternate between the versions and are compared by
their medians and by the fastest calls, and a row whose rounds lie on both sides of 1.0 makes no claim. The A/A rows (`orig2`) show how far two copies of the same code are apart: 0.99 to 1.02 times for the medians of 8 rounds in the Float32 rows and 1.00 to 1.08 in the Uint8 rows (1.08 for 16384 vertices, a call of 2 ms). The worker pool of `DRACOLoader` (4 workers) could not be
checked on a larger machine.
