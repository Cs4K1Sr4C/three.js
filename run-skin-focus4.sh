#!/bin/bash
# 4-way A/B of normalizeSkinWeights with an A/A control:
#   orig  = the code of dev, orig2 = a second copy of the same code ( the control: the ratio orig2/orig is the noise of a pair of processes ),
#   cand  = the code of the pull request ( the fast path inline in the method ), cand2 = the fast path in a function at module level
# usage: run-skin-focus4.sh <out.jsonl> <rounds> <kinds> <modes> <sizes>
S=/tmp/claude-0/s/109114456749/scratchpad; R21=$S/work/r21; cd $R21/p1
export ROOT_ORIG=$S/snap-dev21 ROOT_ORIG2=$S/snap-orig2 ROOT_CAND=$S/snap-cand-final ROOT_CAND2=$S/snap-cand2
OUT=$1; ROUNDS=$2; KINDS=$3; MODES=$4; SIZES=$5
rm -f $OUT $OUT.done
orders=( "orig cand orig2 cand2" "cand orig2 cand2 orig" "orig2 cand2 orig cand" "cand2 orig cand orig2" )
for round in $(seq 1 $ROUNDS); do
  for kind in $KINDS; do
    for mode in $MODES; do
      for N in $SIZES; do
        for v in ${orders[$(( (round - 1) % 4 ))]}; do
          node --expose-gc micro-skin-real3.mjs x $v $mode $N 15 $kind | sed "s/^{/{\"round\":$round,/" >> $OUT
        done
      done
    done
  done
done
touch $OUT.done
