#!/bin/bash
# usage: run-kinds-mesh.sh <outprefix> <devCheckout> <branchCheckout> <rounds>   ( one process per K, side and round; the order alternates per round )
cd "$(dirname "$0")" || exit 1
FL="--expose-gc --allow-natives-syntax --min-semi-space-size=64 --max-semi-space-size=64"
OUT=$1; BASE=$2; CAND=$3; ROUNDS=${4:-5}
: > $OUT-base.jsonl; : > $OUT-cand.jsonl
for r in $(seq 1 $ROUNDS); do
  for K in 1 2 3 4 5 6 7; do
    if [ $((r % 2)) -eq 1 ]; then A=base; B=cand; else A=cand; B=base; fi
    for side in $A $B; do
      root=$BASE; [ $side = cand ] && root=$CAND
      echo "{\"round\":$r,\"side\":\"$side\",\"r\":$(node $FL kinds-step-mesh.mjs $root $K)}" >> $OUT-$side.jsonl
    done
  done
done
touch $OUT.done
