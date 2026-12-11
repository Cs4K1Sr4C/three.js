# Measurements of Cs4K1Sr4C/three.js#96

Raw data, harness and figure of the pull request `claude/core-performance-round-17` against `dev` ( 0af19d9ab9 ).
Nothing in this branch is part of three.js; it only makes the numbers of the pull request inspectable.

| File | What it is |
|---|---|
| `fig-r17.png`, `fig-r17.svg` | The figure of the pull request comment. |
| `final-dev.jsonl`, `final-new.jsonl` | One record per key and mode, `dev` and the branch, from one paired run. |
| `harness.mjs` | The harness: one Node process per operation and mode, `heapUsed + external` before and after for the allocation. |
| `keys-final.txt` | The 41 keys of the paired run. |
| `run-ab.sh` | The paired runner ( dev, then branch, clean, then polluted ). |
| `ab.py` | Prints the paired table: `python3 ab.py final-dev.jsonl final-new.jsonl`. |
| `make-tables.py`, `make-figure.py` | The tables and the figure of the pull request from the two result files. |
| `remove-scaling.mjs`, `scaling.txt` | Time to remove all children newest first for 2,000 to 100,000 children ( the chart of the pull request ). |
| `kinds-step.mjs`, `kinds.txt` | Time per vertex of `BufferAttribute.applyMatrix3()` after the accessors have seen 1 to 7 kinds of typed arrays ( the step at the fifth kind ). |

```bash
node --expose-gc --allow-natives-syntax --min-semi-space-size=64 --max-semi-space-size=64 harness.mjs <checkout> clean out.jsonl "<key>"
node --expose-gc --allow-natives-syntax --min-semi-space-size=64 --max-semi-space-size=64 harness.mjs <checkout> polluted out.jsonl "<key>"
node --expose-gc remove-scaling.mjs <checkout> 50000 5
```

clean: a fresh process that only runs the operation. polluted: before the measurement the process has run the accessors of
`BufferAttribute` and `InterleavedBufferAttribute`, `Vector3.fromBufferAttribute()` and the geometry methods on Float32, Uint16,
Uint32, Uint8, Int16, Int8 and Float64 attributes ( plain, normalized and interleaved ), which is the state of an application with
several kinds of attributes. V8 compiles those shared accessors for at most four kinds of typed arrays.

Node 22.23.5 on a shared 4-core virtual machine, single runs: the noise is about 10 %, sub-millisecond cases and the scene
update 30 % and more. V8 only; no GPU is involved.
