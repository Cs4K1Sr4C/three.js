#!/bin/bash
# paired A/B: usage run-ab3.sh <keysfile> <outprefix> <devCheckout> <branchCheckout> <rounds>
# output: <outprefix>-base.jsonl ( dev ) and <outprefix>-cand.jsonl ( branch )
# for every key and round: clean then polluted, base and candidate back to back, the order alternates per round
FL="--expose-gc --allow-natives-syntax --min-semi-space-size=64 --max-semi-space-size=64"
cd "$(dirname "$0")" || exit 1
KEYS=$1; OUT=$2; BASE=$3; CAND=$4; ROUNDS=${5:-3}
: > $OUT-base.jsonl; : > $OUT-cand.jsonl; rm -f $OUT.done $OUT.err
N=$(wc -l < $KEYS); I=0
while IFS= read -r k; do
  I=$((I+1))
  for r in $(seq 1 $ROUNDS); do
    for m in clean polluted; do
      if [ $((r % 2)) -eq 1 ]; then A=base; B=cand; else A=cand; B=base; fi
      for side in $A $B; do
        root=$BASE; [ $side = cand ] && root=$CAND
        node $FL harness3.mjs $root $m $OUT-$side.jsonl "$k" 2>>$OUT.err || echo "{\"key\":\"$k\",\"mode\":\"$m\",\"error\":\"exit $?\"}" >> $OUT-$side.jsonl
      done
    done
  done
  echo "$I/$N $k" > $OUT.progress
done < $KEYS
echo "done $N" >> $OUT.progress
touch $OUT.done
