#!/bin/bash
# usage: run-build-small4.sh <root> <rounds> <out.jsonl>   waits for the other jobs ( markers ), then measures the 24 rows one process each, <rounds> times
root=$1; rounds=$2; out=$3
P5=/tmp/claude-0/s/109114456749/scratchpad/work/r20/p5
until [ -f $P5/out-mut-final-v2.txt.done ] && [ -f $P5/unit-mirror.done ]; do sleep 15; done
: > $out
for round in $(seq 1 $rounds); do
	for g in sphere terrain soup soupbig; do
		for t in 100 256 1024 8192 65536 524288; do
			node --expose-gc $P5/build-small2.mjs $root $g $t >> $out 2>> $out.err
		done
	done
	echo "round $round done $(date +%T)" >> $out.log
done
touch $out.done
