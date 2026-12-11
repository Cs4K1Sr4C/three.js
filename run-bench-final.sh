#!/bin/bash
# the final code: clean and polluted matrices, builds
S=/tmp/claude-0/s/109114456749/scratchpad
D=$S/work/r20/p5
W2=$S/wt-merge-sf82
export BVH_FILE=$D/gen/BVHMesh-snap2.js
cd $D
echo "clean $(date +%T)" > final.log
bash run-bench-matrix2.sh $W2 $D/out-final-clean.jsonl 5 "clean" "sphere terrain soup soupbig" "16 36 64 100 144 256 1024 8192 65536 524288" "mesh bvh"
echo "polluted $(date +%T)" >> final.log
bash run-bench-matrix2.sh $W2 $D/out-final-polluted.jsonl 5 "polluted" "sphere terrain soup soupbig" "36 100 1024 65536" "mesh bvh"
echo "build $(date +%T)" >> final.log
for round in 1 2 3; do for geom in sphere terrain soup soupbig; do for tris in 1024 8192 65536 524288; do
  node --expose-gc bench-build.mjs $W2 bvh $geom $tris clean $D/out-final-build.jsonl 5 2>>$D/out-final-build.jsonl.err || echo "FAILED build $geom $tris" >> $D/out-final-build.jsonl.err
done; done; done
echo "done $(date +%T)" >> final.log
touch $D/final.done
