# Measurements of the pull request `claude/performance-round-18`

Raw data, harness, figure and checks of the branch `claude/performance-round-18` against `dev` ( 0af19d9ab9 ).
Nothing in this branch is part of three.js; it only makes the numbers of the pull request inspectable.

| File | What it is |
|---|---|
| `fig-b2.png`, `fig-b2.svg` | The figure of the pull request comment. |
| `ab-final-base.jsonl`, `ab-final-cand.jsonl` | One record per key, mode and round ( 5 rounds ), `base` = dev and `cand` = the branch: the raycast of `Mesh`, `Line`, `LineSegments`, `LineLoop` and `Points`, and `generateUUID()`. |
| `ab-ld4-base.jsonl`, `ab-ld4-cand.jsonl` | The same for `computeLineDistances()` ( 7 rounds ). |
| `ab-final.tables.txt`, `ab-ld4.tables.txt` | The paired tables of the two result sets: median ns per unit in a clean and in a polluted process, and bytes per unit. |
| `ab-rounds.txt` | The ratio of the branch to dev of every paired round ( minimum, median, maximum ) and the spread of the seven timed batches. |
| `harness3.mjs`, `harness4.mjs` | The harness: one Node process per key and mode, `heapUsed + external` before and after for the allocation. `harness4.mjs` is `harness3.mjs` plus two experiment operations ( `VARIANT ...` ); the keys of the tables are the same in both. |
| `keys-final.txt`, `keys-ld.txt` | The 20 and the 4 keys of the two runs. |
| `run-ab3.sh`, `run-ab4.sh` | The paired runners: for every key and round dev and the branch run one after the other, the order alternates, first clean, then polluted. |
| `ab2.py`, `make-rounds-table.py`, `make-b2-figure.py` | The paired table, the table of the rounds and the figure from the result files. |
| `equiv-raycast.mjs`, `equiv-linedist.mjs`, `equiv-uuid.mjs` | The comparison of the previous and the new implementation, bit for bit. |
| `equiv-raycast.out`, `equiv-linedist.out`, `equiv-uuid.out` | The output of the runs that are quoted in the pull request. |
| `mutants.txt` | The 65 defects that were injected into the new code, one at a time, and the tests that fail. |

```bash
# <dev> and <branch>: absolute paths of a checkout of dev ( 0af19d9ab9 ) and of the branch; the harness only imports src/Three.Core.js
./run-ab3.sh keys-final.txt ab-final <dev> <branch> 5
./run-ab4.sh keys-ld.txt ab-ld4 <dev> <branch> 7
python3 ab2.py ab-final-base.jsonl ab-final-cand.jsonl
python3 make-rounds-table.py ab-final-base.jsonl,ab-ld4-base.jsonl ab-final-cand.jsonl,ab-ld4-cand.jsonl
python3 make-b2-figure.py ab-final-base.jsonl,ab-ld4-base.jsonl ab-final-cand.jsonl,ab-ld4-cand.jsonl fig-b2.svg
node equiv-raycast.mjs <dev> <branch> 1500
node equiv-linedist.mjs <dev> <branch>
node equiv-uuid.mjs <dev> <branch>
```

The runners change into their own directory and write the result files there, so the keys file and the output prefix are relative to it.

clean: a fresh process that only runs the operation. polluted: before the measurement the process has used the accessors of
`BufferAttribute` and `InterleavedBufferAttribute`, `Vector3.fromBufferAttribute()` and `Box3.setFromBufferAttribute()` with Float32,
Uint16, Uint32, Uint8, Int16, Int8 and Float64 attributes ( plain, normalized and interleaved ), which is the state of an application with
several kinds of attributes. V8 compiles those shared accessors for at most four kinds of typed arrays. A record holds the median of seven
timed batches in ns per unit ( triangle, segment, point or id ) and the bytes allocated per unit.

Round r of dev is paired with round r of the branch. The rows that take the new Float32 path ( the first group of the figure ) are faster in every round. The rows of the other kinds of
attributes are not: the ratio of the branch to dev of the single rounds ranges from 0.57 to 2.23 for Int16 normalized positions in a clean
process ( `ab-rounds.txt` ), so no gain is claimed for them. Node 22.23.5 on a shared 4-core virtual machine; V8 only; no GPU is involved.
