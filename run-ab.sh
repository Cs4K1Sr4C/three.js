#!/bin/bash
# Paired A/B of the batch harness: for every key, the code before and the code after, clean process then polluted process,
# so that both sides see the same state of the machine.
# usage: bash run-ab.sh <root of the checkout before> <root of the checkout after> [keys file]
# The roots are checkouts of three.js ( the harness imports src/Three.Core.js from them ). Results: final-dev.jsonl, final-new.jsonl.
DEV=$1; NEW=$2; KEYS=${3:-keys-final.txt}
FL="--expose-gc --allow-natives-syntax --min-semi-space-size=64 --max-semi-space-size=64"
: > final-dev.jsonl; : > final-new.jsonl
while IFS= read -r k; do
  for m in clean polluted; do
    node $FL harness.mjs "$DEV" $m final-dev.jsonl "$k" 2>>final.err || echo "{\"key\":\"$k\",\"mode\":\"$m\",\"error\":\"exit $?\"}" >> final-dev.jsonl
    node $FL harness.mjs "$NEW" $m final-new.jsonl "$k" 2>>final.err || echo "{\"key\":\"$k\",\"mode\":\"$m\",\"error\":\"exit $?\"}" >> final-new.jsonl
  done
done < "$KEYS"
