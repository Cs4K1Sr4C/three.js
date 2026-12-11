#!/bin/bash
# 4-way A/B of normalizeSkinWeights: orig = dev, orig2 = dev again ( the control ), cand = the final code of the pull request ( the loop in a function at module level,
# the generic loop still in the method ), cand2 = a thin method that calls one function for Float32 weights and one for all other weights ( the generic loop moved )
# usage: run-skin-disp.sh <out.jsonl> <rounds> <kinds> <modes> <sizes>
S=/tmp/claude-0/s/109114456749/scratchpad; R21=$S/work/r21; cd $R21/p1
export ROOT_ORIG=$S/snap-dev21 ROOT_ORIG2=$S/snap-orig2 ROOT_CAND=$S/snap-final ROOT_CAND2=$S/snap-disp
OUT=$1; ROUNDS=$2; KINDS=$3; MODES=$4; SIZES=$5
rm -f $OUT $OUT.done
orders=( "orig cand orig2 cand2" "cand orig2 cand2 orig" "orig2 cand2 orig cand" "cand2 orig cand orig2" )
for round in $(seq 1 $ROUNDS); do
  for kind in $KINDS; do
    for mode in $MODES; do
      for N in $SIZES; do
        for v in ${orders[$(( (round - 1 + ${ROT:-0}) % 4 ))]}; do
          node --expose-gc micro-skin-real3.mjs x $v $mode $N 15 $kind | sed "s/^{/{\"round\":$round,/" >> $OUT
        done
      done
    done
  done
done
touch $OUT.done
