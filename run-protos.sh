#!/bin/bash
# The three prototypes that were measured and not shipped: per-object change detection in the update of the matrices ( proto-umw.mjs, variants A and B ),
# the world matrices in typed-array pages ( proto-pages.mjs ) and an affine Sphere.applyMatrix4() ( proto-sphere.mjs ). One process per line of output,
# a line is a JSON object; the round is added in front. The variants alternate their order from round to round.
# usage: run-protos.sh <dev> <rounds>      <dev> = absolute path of a checkout of dev ( 0af19d9ab9 )
FL="--expose-gc --allow-natives-syntax"
cd "$(dirname "$0")" || exit 1
DEV=$1; ROUNDS=$2
rm -f run-protos.done
: > proto-umw.jsonl; : > proto-pages.jsonl; : > proto-sphere.jsonl
tag() { sed "s/^{/{\"round\":$1,/"; }
for r in $(seq 1 $ROUNDS); do
  if (( r % 2 )); then order="dev A B"; else order="B A dev"; fi
  for shape in flat tree; do for frac in 0 0.1 1; do for v in $order; do
    node $FL proto-umw.mjs $DEV $v $shape 20000 $frac 2>/dev/null | tag $r >> proto-umw.jsonl
  done; done; done
  for mode in clean polluted; do for classes in 1 2 4 5 8; do
    node $FL proto-pages.mjs $DEV 20000 $mode $classes 2>/dev/null | tag $r >> proto-pages.jsonl
  done; done
  if (( r % 2 )); then sorder="dev affine"; else sorder="affine dev"; fi
  for v in $sorder; do node $FL proto-sphere.mjs $DEV $v 2>/dev/null | tag $r >> proto-sphere.jsonl; done
  echo $r > run-protos.progress
done
touch run-protos.done
