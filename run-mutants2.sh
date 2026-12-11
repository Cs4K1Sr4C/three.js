#!/bin/bash
# usage: run-mutants.sh <root> <seeds> <rays> <outfile>
R=$1; SEEDS=$2; RAYS=$3; OUT=$4
D=/tmp/claude-0/s/109114456749/scratchpad/work/r20/p5
: > $OUT
for f in $D/mut/*.js; do
  n=$(basename $f .js)
  if [ -n "$ONLY" ] && ! echo "$n" | grep -Eq "$ONLY"; then continue; fi
  res=$(BVH_FILE=$f node $D/equiv-bvh2.mjs $R $SEEDS $RAYS 1 2>&1 | tail -1)
  echo "$n $res" | python3 -c "
import sys,json
line=sys.stdin.read().strip()
name,rest=line.split(' ',1)
try:
    d=json.loads(rest)
    print(name,'differences=',d['differences'],'queries=',d['queries'],'first=',(d['firstDiffs'][0]['bad'] if d['firstDiffs'] else '-'))
except Exception as e:
    print(name,'ERROR',rest[:200])
" >> $OUT
done
touch $OUT.done
