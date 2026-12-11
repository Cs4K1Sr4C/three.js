#!/bin/bash
# focused 3-way A/B of normalizeSkinWeights: orig (baseline), cand (inline fast path), cand2 (fast path in a module-level function)
# usage: run-skin-focus.sh <out.jsonl> <rounds> <kinds> <modes> <sizes>
S=/tmp/claude-0/s/109114456749/scratchpad; R21=$S/work/r21; cd $R21/p1
export ROOT_ORIG=$S/snap-dev21 ROOT_CAND=$S/snap-cand-final ROOT_CAND2=$S/snap-cand2
OUT=$1; ROUNDS=$2; KINDS=$3; MODES=$4; SIZES=$5
rm -f $OUT
orders=( "orig cand cand2" "cand2 orig cand" "cand cand2 orig" )
for round in $(seq 1 $ROUNDS); do
  for kind in $KINDS; do
    for mode in $MODES; do
      for N in $SIZES; do
        for v in ${orders[$(( (round - 1) % 3 ))]}; do
          node --expose-gc micro-skin-real3.mjs x $v $mode $N 15 $kind | sed "s/^{/{\"round\":$round,/" >> $OUT
        done
      done
    done
  done
done
touch $OUT.done
