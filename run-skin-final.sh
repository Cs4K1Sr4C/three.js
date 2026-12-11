#!/bin/bash
# A/B of normalizeSkinWeights with the FINAL code of the pull request and an A/A control, real sources, one process per measurement:
#   orig  = the code of dev ( snap-dev21 ), orig2 = a second copy of the same code ( the control: orig2 / orig is the noise of a pair of processes ),
#   cand  = the final code of the pull request ( snap-final: normalizeSkinWeights() is a thin method that calls one function for the Float32 weights and one for the others )
# usage: run-skin-final.sh <out.jsonl> <rounds> <kinds> <modes> <sizes>
# The order of the three processes of a row rotates from round to round.
S=/tmp/claude-0/s/109114456749/scratchpad; R21=$S/work/r21; cd $R21/p1
export ROOT_ORIG=$S/snap-dev21 ROOT_ORIG2=$S/snap-orig2 ROOT_CAND=$S/snap-final
OUT=$1; ROUNDS=$2; KINDS=$3; MODES=$4; SIZES=$5
rm -f $OUT $OUT.done
orders=( "orig cand orig2" "cand orig2 orig" "orig2 orig cand" )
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
