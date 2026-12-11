# BVHMesh: figures, harness and raw data

Measurements of the pull request that adds `BVHMesh` (`examples/jsm/objects/BVHMesh.js`, branch `claude/bvh-mesh`). Node 22.23.5 (V8) on a shared four-core machine,
software WebGL and WebGPU adapters only, noise about 5 to 10 %. Every number in the pull request comes from the files below; nothing was measured in a browser or on a
real GPU.

## Figures

| File | What it shows |
|---|---|
| `fig-bvh-time.svg`, `fig-bvh-time.png` | time of one raycast of `Mesh` and of `BVHMesh` against the number of triangles, one panel per geometry, both axes logarithmic |
| `fig-bvh-speedup.svg`, `fig-bvh-speedup.png` | `Mesh` divided by `BVHMesh`: all sizes (left) and the sizes around the default of `minTriangles` with the lowest and the highest of the 5 rounds (right) |
| `fig-bvh-build.svg`, `fig-bvh-build.png` | microseconds per triangle to build the hierarchy (first build of the process, and the builds after it), and bytes per triangle that the hierarchy and the build take |

The SVG files have a tooltip with the numbers on every marker; the colors are one hue per geometry (validated for color vision deficiencies and for the adjacent pairs) and
every line is labeled directly, because the contrast of three of the hues against white is below 3:1.

## Raw data

| File | Content |
|---|---|
| `out-final-clean.jsonl` | the final benchmark, clean process: 400 rows = 40 sizes of 4 geometries x 2 classes x 5 rounds that alternate between `Mesh` and `BVHMesh`, median / min / max of 7 samples per row (the tables of the pull request have 37 of the 40 sizes: the sizes below 24 triangles are left out, except for the terrain) |
| `out-final-polluted.jsonl` | the same in a process that has raycast other geometries first: 160 rows = 16 sizes x 2 classes x 5 rounds |
| `out-final-build.jsonl` | build time and memory of the hierarchy (`bvhBytes`, `peakArrayBuffers`, nodes, depth); the `warmMedianMs` of this file is inflated by the `gc()` between its builds, the build times of the pull request are in `build-small-4.jsonl` |
| `build-small-4.jsonl` | one process per row, 3 rounds: first build (`coldMs`), builds 2 to 21 (`earlyMedianMs`), second half of the builds (`lateMedianMs`), minimum and the 90th percentile |
| `build-small-1.txt`, `build-small-2.txt`, `build-small-3.jsonl` | the earlier measurements of the build (40 builds per row; the rows of about 100 triangles were still being compiled during them) |
| `breakeven-final.txt` | the build time divided by the time that a raycast saves, from `out-final-clean.jsonl` and `build-small-4.jsonl` (`python3 make-breakeven.py > breakeven-final.txt`) |
| `out-bench-fallback-1.jsonl` | a `BVHMesh` without a hierarchy (`unbuilt`) against a `Mesh`: 144 rows = 6 sizes x 2 classes x clean and polluted x 6 rounds |
| `out-bench-cross-1.jsonl` | the sizes around the crossover, an earlier run: 384 rows = 16 sizes x 2 classes x clean and polluted x 6 rounds |
| `out-bench-leaf-1.jsonl`, `out-bench-cost-1.jsonl` | the alternatives that were measured: the maximum size of a leaf (192 rows) and the cost of a triangle in the split rule (288 rows) |
| `out-bench-core-unfixed.jsonl`, `out-bench-core-fixed.jsonl` | `Mesh.raycast()` of the core with and without the change of `Ray.intersectTriangle()` for parallel rays (`pair-core.py` pairs them) |
| `out-equiv1-final-fixed-committed.txt`, `out-equiv2-final-fixed-committed.txt` | the differential run on the code of the pull request with the fix of `Ray.intersectTriangle()`: 600 seeds of `equiv-bvh.mjs` (463667 queries) and 390 seeds of `equiv-bvh2.mjs` (292104 queries), together 0 differences in 755771 queries (607271 directed, 755033 through the hierarchy, 1299057 intersections, 1444 of them with a NaN distance) |
| `out-equiv2-final-unfixed-committed.txt`, `out-equiv2-handoff-unfixed.txt` | the same on `dev` without the fix (the second one on the branch that is based on mrdoob's `dev`): 387 differences in 288555 queries |
| `out-mut-final-v2.txt` | the 27 runs (26 different changes: `m01` and `m26` are the same) of the final code against `equiv-bvh2.mjs`, 390 seeds, 292104 queries each: 15 are caught, 11 are not (0 differences) |
| `out-trace-sphere100.txt` | `node --trace-opt --trace-deopt build-trace.mjs <root> sphere 100 400`: V8 finished optimizing `buildBVH` during the 38th build and did not deoptimize it |

## Harness

| File | Purpose |
|---|---|
| `bench-bvh2.mjs` | one measurement row: `node [--expose-gc] bench-bvh2.mjs <root> <mesh\|bvh> <geom> <tris> <clean\|polluted> <outfile> [samples]`; `<root>` is a checkout with `src/` and `examples/jsm/objects/BVHMesh.js`. `run-bench-final.sh` is the loop of the final benchmark |
| `build-small2.mjs` | one row of the build time, in a process of its own: `node --expose-gc build-small2.mjs <root> <geom> <tris> [reps]`; `run-build-small4.sh` is the loop of `build-small-4.jsonl` |
| `build-trace.mjs` | `build-small2.mjs` with one line that prints the number of the build, for the trace of the optimizing compiler |
| `build-small.mjs`, `bench-build.mjs`, `retained-check.mjs` | the earlier build measurements and the check of the retained bytes (`retained-check.mjs` imports the checkout by a relative path, adjust it; with the garbage collected, the memory of a hierarchy of a sphere of 65024 triangles is 36.1 bytes per triangle, which is its `byteLength`, and 140.1 right after the build) |
| `equiv-bvh.mjs`, `equiv-bvh2.mjs` | the differential harness: `node equiv-bvh2.mjs <root> <seeds> <rays> [first seed]` compares `Mesh.raycast()` with `BVHMesh.raycast()`, not sorted, field by field with `Object.is()`; the hierarchies are built with `{ minTriangles: 1 }` (`equiv-bvh.mjs` still passes a `maxLeafSize`, which the final code ignores) |
| `make-mutants.py`, `run-mutants2.sh` | the 27 mutants (one change each, made from the committed file) and their run against `equiv-bvh2.mjs` |
| `make-bvh-figures.py` | the three figures from the raw files (`python3 make-bvh-figures.py [outdir]`); `make-pr101-tables.py` the tables of the pull request (`main`, `polluted`, `build`), `make-breakeven.py` the file of the break-even |

## Reproduce

```bash
node --expose-gc bench-bvh2.mjs <root> bvh sphere 65536 clean out.jsonl
node --expose-gc bench-bvh2.mjs <root> mesh sphere 65536 clean out.jsonl
node --expose-gc build-small2.mjs <root> sphere 65536
node equiv-bvh2.mjs <root> 390 150 1
python3 make-bvh-figures.py .
```

The scripts were run in a scratch directory and some of them keep its path in a constant (`S`, `gen`, `P5`, `D` and the `wt-` checkouts in `make-mutants.py` and `retained-check.mjs`); replace it by your own before running them. The harness writes a copy of `BVHMesh.js` whose `import` of `'three'` points at the checkout to a `gen` directory and imports that.

Disclosures: V8 only; software adapters; the timing rows alternate between the two classes in 5 rounds and are compared by their medians and by the rounds; a row whose rounds
are on both sides of 1.0 makes no claim.
