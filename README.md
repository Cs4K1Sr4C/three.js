# Measurements of the pull request `claude/performance-round-19`

Raw data, harness, figures and checks of the branch `claude/performance-round-19` against `dev` ( 0af19d9ab9 ).
Nothing in this branch is part of three.js; it only makes the numbers of the pull request inspectable.

| File | What it is |
|---|---|
| `fig-b3-time.png`, `fig-b3-time.svg` | `Box3.applyMatrix4()`, `Box3.setFromObject()`, `InstancedMesh.computeBoundingBox()` and `BufferGeometry.toNonIndexed()`: time in a clean and in a polluted process and bytes allocated per call, dev against the branch. |
| `fig-b3-scenes.png`, `fig-b3-scenes.svg` | `Scene.updateMatrixWorld()` with the flag `matrixChildrenAutoUpdate` set on the static branch, with the flag never set ( `matrixAutoUpdate` true and false ) and `getWorldPosition()` of a chain of 20 objects. |
| `fig-b3-steady.png`, `fig-b3-steady.svg` | The scene of 20,000 objects of ten classes: the steady state of `updateMatrixWorld()` of every one of 20 processes per row and side. |
| `ab-r19f-base.jsonl`, `ab-r19f-cand.jsonl` | One record per key, mode and round, `base` = dev and `cand` = the branch ( 3 rounds ): the three rows of `Box3.applyMatrix4()`, the scene rows with the flag set and the scene rows with the flag never set. |
| `ab-uwm-base.jsonl`, `ab-uwm-cand.jsonl` | 5 rounds: `Box3.setFromObject()` of 10,000 meshes, `InstancedMesh.computeBoundingBox()` of 100k instances and `getWorldPosition()` of the leaf of a chain of 20 ( without a change and with the root marked before every call ). These rows replace the 3-round rows of the same keys in `ab-r19`. |
| `ab-g-base.jsonl`, `ab-g-cand.jsonl` | 5 rounds: `toNonIndexed()` of 300k triangles ( Float32, Int16 normalized, interleaved, Float64, mixed items ) and of 10k triangles. |
| `ab-gc-base.jsonl`, `ab-gc-cand.jsonl` | 5 rounds: the scene rows of `ab-r19f` again, after a garbage collection. |
| `ab-frz-base.jsonl`, `ab-frz-cand.jsonl` | 5 rounds: frozen scenes ( `matrixAutoUpdate` false on every object, flag never set ), before and after a garbage collection. |
| `ab-mix4-base.jsonl`, `ab-mix4-cand.jsonl` | 10 rounds: the scene of ten classes after a garbage collection, all objects move and nothing moves. |
| `ab-ctl-base.jsonl`, `ab-ctl-cand.jsonl` | 10 rounds of the first version of the ten-class row "nothing moves", without a garbage collection before the timing. Its rounds range from 0.37 to 1.72; the pull request quotes the twins of `ab-mix4`. |
| `ab-r19-base.jsonl`, `ab-r19-cand.jsonl` | The first run ( 3 rounds ) that contains all rows. `ab-r19f` is its part without the `toNonIndexed()` rows, which `ab-g` repeats with 5 rounds. The first values of `setFromObject()` and `computeBoundingBox()` in it are the ones that the description mentions as the first run. |
| `steady-dist.txt` | One line per process: side, mode, state ( `fresh` = the scene was built a moment before the first call, `gc` = a collection ran after it ) and 40 times in ms of `updateMatrixWorld()`. 20 processes per row and side. |
| `steady-dist.tables.txt` | The counts of the slow processes ( steady state above 6.5 ms, steady = median of the last 15 of 40 calls ) and the medians, made by `tab-steady.py`. |
| `steady-abl.txt` | The third condition of `steady-dist.txt` ( polluted process, scene built a moment before the first call ) for four variants, 20 processes each, same line format with the name of the variant in the first column: `vnofield` ( the branch without the constructor field ), `vctor` ( the old code with the constructor field and the lines of `copy()` and `toJSON()` ), `vnocheck` ( the branch without the early return of `updateMatrixWorld()` ) and `bplus1` ( the old code with the unrelated field `this.zzzA = true;` at the end of the constructor ). |
| `steady-neutral.txt` | The same for `neutral` ( the old code with the statement `if ( meta === 1234567 ) meta = null;` in `toJSON()`, which never runs ) and `base` ( the old code itself, the checkout of dev ), 20 processes each. |
| `steady-copy.txt` | The same for `old` ( the old code ) and `copy` ( a byte-identical copy of its `src` in another directory ), 20 processes each. It was made after the description was written, to check the statement about identical code. |
| `variants/*.diff` | The five variants as unified diffs of `src/core/Object3D.js`, the only file in which they differ from the checkout they were made from: `vnofield`, `vctor` and `vnocheck` against the branch, `bplus1` and `neutral` against dev. |
| `steady-slow-counts.txt`, `tab-steady-variants.py` | The counts of the slow processes of `steady-dist.txt` and of the three files above ( same rule as `tab-steady.py` ) and the script that prints them. |
| `harness5.mjs` | The harness: one Node process per key and mode, the median of the timed batches in ns per call, `heapUsed + external` before and after for the allocation. It imports `<checkout>/src/Three.Core.js`. |
| `run-ab5.sh` | The paired runner: for every key and round dev and the branch run one after the other, the order alternates per round, first clean, then polluted. |
| `keys-all.txt`, `keys-gather.txt`, `keys-gc.txt`, `keys-uwm.txt`, `keys-mix4.txt`, `keys-frz.txt` | The keys of the runs `ab-r19`, `ab-g`, `ab-gc`, `ab-uwm`, `ab-mix4` and `ab-frz`. |
| `mix-steady.mjs`, `run-steady.sh`, `run-steady-variants.sh`, `tab-steady.py` | The steady-state measurement of the scene of ten classes, its runner for dev against the branch, the runner for any list of checkouts ( the paths are arguments ) and the table of the counts. |
| `make-tables-all.py`, `tables-all.txt` | Every key of every result file with the medians of both sides, the ratio or "noise", the ratio of every paired round and the bytes allocated per call. All numbers of the description are in it. |
| `make-r19-tables.py`, `tables-r19.txt` | The text tables and the Mermaid charts of the description: the output for `ab-r19f` + `ab-g` + `ab-gc`. The rows of `setFromObject()` and `computeBoundingBox()` of the description are the ones of `ab-uwm` ( 5 rounds ), which this script prints when it is given `ab-uwm` alone. |
| `make-b3-figures.py` | The three figures from the result files. |
| `proto-umw.mjs`, `proto-pages.mjs`, `proto-sphere.mjs`, `run-protos.sh` | Prototypes of ideas that were measured and are not part of the branch ( measurement code, not product code ): per-object change detection in the update of the matrices ( `proto-umw.mjs`, variants A and B ), the world matrices in typed-array pages ( `proto-pages.mjs`: B1 and B2 have the pages as the data, C keeps the objects authoritative and gathers and scatters ) and an affine `Sphere.applyMatrix4()` ( `proto-sphere.mjs` ). `run-protos.sh <dev> <rounds>` runs all three with the variants in alternating order. |
| `proto-umw.jsonl`, `proto-pages.jsonl`, `proto-sphere.jsonl`, `tab-protos.py`, `proto-tables.txt` | Their output ( 3 rounds, one process per line ), the script that makes the tables and the tables ( medians of the rounds, the ratio of every round, the check that every variant writes the same world matrices ). |
| `equiv-box3.mjs`, `equiv-box3.out` | The comparison of the previous and the new `Box3.applyMatrix4()` on 3,000,000 random boxes and matrices with `Object.is()`: 2,354,146 non-empty boxes, 2,062,571 affine matrices, 1,416,717 cases with both, 1,015,605 of them with six finite bounds, 0 differences. |
| `equiv-nonindexed.mjs`, `equiv-nonindexed.out` | The same for `toNonIndexed()` on 12,000 random geometries: 124 with an index behind the data, 0 mismatches. |
| `equiv-object3d.mjs`, `equiv-object3d.out` | The same for `Object3D` on 900 random scene graphs in three modes ( flag never set against the old library; flag set with the contract kept against the old library; the same with random partial updates against a forced update of the old library ): 238,511,008 compared elements, 0 differences. |
| `mutation-r19.py`, `mutation-r19.json`, `mutants.txt` | The 68 defects that were injected into the new code, one at a time, and the tests that fail ( `mutants.txt` is the output of the run, `mutation-r19.json` the same as data ). 67 are caught; the survivor is `toNonIndexed()` with words of 2 bytes instead of words of 1 byte, which moves the same bytes in the same order. The script has the paths of the session ( `S`, `WT`, `KEEP` ) in its first lines: change them to a checkout of the branch. |

```bash
# <dev> and <branch>: absolute paths of a checkout of dev ( 0af19d9ab9 ) and of the branch; the harness only imports src/Three.Core.js
./run-ab5.sh keys-gather.txt rerun-g <dev> <branch> 5
./run-ab5.sh keys-uwm.txt rerun-uwm <dev> <branch> 5
./run-ab5.sh keys-all.txt rerun-all <dev> <branch> 3
./run-steady.sh <dev> <branch> 20 rerun-steady.txt
python3 tab-steady.py rerun-steady.txt
python3 make-tables-all.py ab-r19f ab-uwm ab-g ab-gc ab-frz ab-mix4
python3 make-r19-tables.py ab-r19f-base.jsonl,ab-g-base.jsonl,ab-gc-base.jsonl ab-r19f-cand.jsonl,ab-g-cand.jsonl,ab-gc-cand.jsonl
python3 make-b3-figures.py .
./run-protos.sh <dev> 3
python3 tab-protos.py
python3 tab-steady-variants.py steady-dist.txt steady-abl.txt steady-neutral.txt steady-copy.txt
node equiv-box3.mjs <dev> <branch> 3000000
node equiv-nonindexed.mjs <dev> <branch>
node equiv-object3d.mjs <dev> <branch> 300 123
```

The runners change into their own directory and write the result files there, so the keys file and the output prefix are relative to it.
`harness5.mjs` is the final version of the harness. Some of the result files were written by earlier versions of it: they have the same measurement
loop and lack rows that were added later ( the mixed-gather row, the scene rows after a garbage collection and in frozen scenes, the rows of
`getWorldPosition()` ) and carry two debugging switches ( `GCMODE`, `SAMPLES` ) that the final version does not have. `run-steady.sh` is the script that wrote
`steady-dist.txt`, with the fixed paths of the session replaced by arguments; `run-steady-variants.sh` is the script that wrote `steady-copy.txt` and, in the form
it had before the number of rounds became an argument, `steady-abl.txt` and `steady-neutral.txt`.

clean: a fresh process that only runs the operation. polluted: before the measurement the process has used the accessors of
`BufferAttribute` and `InterleavedBufferAttribute`, `Vector3.fromBufferAttribute()` and `Box3.setFromBufferAttribute()` with Float32,
Uint16, Uint32, Uint8, Int16, Int8 and Float64 attributes ( plain, normalized and interleaved ), which is the state of an application with
several kinds of attributes. V8 compiles those shared accessors for at most four kinds of typed arrays. A record holds the median of the
timed batches in ns per call and the bytes allocated per call. The records of the scene rows have no byte counts.

Round r of dev is paired with round r of the branch. A ratio is only given where the rounds agree on the direction ( "noise" otherwise ): the rows of
`Box3.applyMatrix4()` and of `toNonIndexed()` with Float32 data are faster in every round, the control ( a perspective matrix, which takes the old
code on both sides ), normalized Int16 and Float64 positions in a clean process, and the scenes that do not use the flag are within noise or a few
percent slower ( see the description for the frozen scenes, 1.07 slower in the polluted process in five of five rounds ). Node 22.23.5 on a shared
4-core virtual machine; V8 only; no GPU is involved.

The garbage that the old `setFromObject()` and `computeBoundingBox()` leave behind is bimodal from process to process ( 471 B or 1.92 MB, 1.96 KB or 19.2 MB per
call ), so the median of the rounds of dev in the byte column of `ab-uwm` is one of the two values and no ratio is given for it in the figure.

The scene of ten classes after a fresh build in a polluted process ( `steady-dist.txt`, third condition ) has 11 of 20 processes in the slow state with the new code
and 2 of 20 with the old one ( Fisher's exact test p = 0.006 ); the cause is not established, see the description of the pull request. The other three conditions
do not differ between the two sides ( 3 of 20 and 2 of 20 clean, 3 of 20 and 0 of 20 clean after a collection, 0 of 20 and 2 of 20 polluted after a collection ).
In the three series of 20 processes in which the old code ran in the third condition ( `steady-dist.txt`, `steady-neutral.txt`, `steady-copy.txt` ) it had 2, 2 and 0
slow processes ( 4 of 60 ) and its byte-identical copy 0 of 20; the variants had 3 ( `vnofield` ), 7 ( `vctor` ), 3 ( `vnocheck` ), 2 ( `bplus1` ) and 0 ( `neutral` ) of 20.
No variant reproduces the 11 of 20 of the branch; `vctor` is the highest ( 7 of 20 against 2 of 20 for the old code: p = 0.13 ). `steady-slow-counts.txt` lists all of them.
