#!/bin/bash
# the nine glTF files with embedded base64 buffers: three pairs of processes, base = dev ( snap-dev21 ), cand = the final code ( snap-final ), the order alternates between the pairs
S=/tmp/claude-0/s/109114456749/scratchpad; R21=$S/work/r21; cd $R21/p1
OUT=${1:-$R21/out/el2}; mkdir -p $OUT
run() { node embedded-load.cjs $2 $R21/data/embedded $OUT/el-$1-$3.json 5 $1-$3; }
BASE=$S/snap-dev21; CAND=$S/snap-final
run base $BASE 1; run cand $CAND 1
run cand $CAND 2; run base $BASE 2
run base $BASE 3; run cand $CAND 3
touch $OUT/done
