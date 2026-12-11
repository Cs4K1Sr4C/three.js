#!/bin/bash
# steady-state distribution of the scene of ten classes: per process 40 timed calls of Scene.updateMatrixWorld(),
# base ( dev ) and cand ( the branch ) back to back, the order alternates per round
# usage: run-steady.sh <devCheckout> <branchCheckout> <rounds> [outfile]     ( the run of the figure used 20 rounds and steady-dist.txt )
# Adapted from the script that wrote steady-dist.txt: the two checkouts and the number of rounds are arguments instead of fixed paths.
FL="--expose-gc --allow-natives-syntax --min-semi-space-size=64 --max-semi-space-size=64"
cd "$(dirname "$0")" || exit 1
BASE=$1; CAND=$2; ROUNDS=${3:-20}; OUT=${4:-steady-rerun.txt}
: > $OUT
for r in $(seq 1 $ROUNDS); do
  for m in clean polluted; do
    for g in fresh gc; do
      if [ $((r % 2)) -eq 1 ]; then A=base; B=cand; else A=cand; B=base; fi
      for side in $A $B; do
        root=$BASE; [ $side = cand ] && root=$CAND
        node $FL mix-steady.mjs $root $m _ 40 $g $side >> $OUT 2>/dev/null
      done
    done
  done
done
