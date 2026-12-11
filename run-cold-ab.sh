#!/bin/bash
# alternating cold-start A/B: one fresh browser per measurement
S=/tmp/claude-0/s/109114456749/scratchpad; R21=$S/work/r21; cd $R21/p1
BASE=${1:-$S/snap-dev21}; CAND=${2:-$S/wt-merge-sf82}; OUT=${3:-$R21/out/cold-ab.jsonl}; ROUNDS=${4:-6}; ASSETS=${5:-"duck.glb venice_mask.glb ferrari.glb CarbonFrameBike.glb"}
rm -f "$OUT" "$OUT.done"
for r in $(seq 1 $ROUNDS); do
  for a in $ASSETS; do
    if (( r % 2 == 1 )); then order="base cand"; else order="cand base"; fi
    for v in $order; do
      if [ $v = base ]; then root=$BASE; else root=$CAND; fi
      node glb-macro2.cjs $root $OUT 1 cold $a stub $v >/dev/null 2>&1
    done
  done
done
touch "$OUT.done"
