#!/bin/bash
# like run-steady.sh, polluted process and scene built a moment ago only, for the variants given on the command line ( name=checkout )
# usage: run-steady-variants.sh <outfile> <rounds> name=checkout [name=checkout ...]
# Adapted from steady-dist2.sh, which wrote steady-abl.txt and steady-neutral.txt: the number of rounds and the directory are arguments.
FL="--expose-gc --allow-natives-syntax --min-semi-space-size=64 --max-semi-space-size=64"
cd "$(dirname "$0")" || exit 1
OUT=$1; ROUNDS=$2; shift 2; : > $OUT; rm -f $OUT.done
for r in $(seq 1 $ROUNDS); do
  for v in "$@"; do
    name=${v%%=*}; root=${v#*=}
    node $FL mix-steady.mjs $root polluted _ 40 fresh $name >> $OUT 2>/dev/null
  done
  echo $r > $OUT.progress
done
touch $OUT.done
