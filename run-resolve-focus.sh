#!/bin/bash
# 3-way A/B of LoaderUtils.resolveURL: orig (baseline), cand (character class regexp), cand3 (four indexOf calls)
# usage: run-resolve-focus.sh <out.jsonl> <rounds> <kinds> <sizes>
S=/tmp/claude-0/s/109114456749/scratchpad; R21=$S/work/r21; cd $R21/p1
export ROOT_ORIG=$S/snap-dev21 ROOT_CAND=$S/snap-cand-final ROOT_CAND3=$S/snap-cand3
OUT=$1; ROUNDS=$2; KINDS=$3; SIZES=$4
rm -f $OUT
orders=( "orig cand cand3" "cand3 orig cand" "cand cand3 orig" )
for round in $(seq 1 $ROUNDS); do
  for kind in $KINDS; do
    for size in $SIZES; do
      for v in ${orders[$(( (round - 1) % 3 ))]}; do
        node --expose-gc micro-resolve-real3.mjs x $v $size 15 $kind | sed "s/^{/{\"round\":$round,/" >> $OUT
      done
    done
  done
done
touch $OUT.done
