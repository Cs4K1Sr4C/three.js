#!/bin/bash
# usage: run-micro.sh <outprefix> <devCheckout> <branchCheckout> <rounds>   ( the order alternates per round, first clean, then polluted )
cd "$(dirname "$0")" || exit 1
FL="--expose-gc --allow-natives-syntax --min-semi-space-size=64 --max-semi-space-size=64"
OUT=$1; BASE=$2; CAND=$3; ROUNDS=${4:-5}
: > $OUT-base.jsonl; : > $OUT-cand.jsonl
node $FL micro.mjs $BASE clean /dev/null --list > $OUT.keys
while IFS= read -r k; do
  for r in $(seq 1 $ROUNDS); do
    for m in clean polluted; do
      if [ $((r % 2)) -eq 1 ]; then A=base; B=cand; else A=cand; B=base; fi
      for side in $A $B; do
        root=$BASE; [ $side = cand ] && root=$CAND
        node $FL micro.mjs $root $m $OUT-$side.jsonl "$k" 2>>$OUT.err
      done
    done
  done
done < $OUT.keys
touch $OUT.done
