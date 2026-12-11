#!/bin/bash
# Chromium, GLTFExporter ( binary ) on synthetic geometry: base, S1 ( typed min/max ), S2 ( + byte copy ), S3 ( + direct GLB, final )
S=/tmp/claude-0/s/109114456749/scratchpad; R21=$S/work/r21; cd $R21/p1
O=$R21/out/micro-export-states.jsonl
rm -f $O $R21/out/micro-export-states.done
ROOTS=( "base:$S/snap-dev21" "s1:$S/snap-state-S1" "s2:$S/snap-state-S2" "s3:$S/snap-cand-final" )
for pass in 1 2 3; do
  # rotate the order in every pass
  order=( "${ROOTS[@]}" )
  for (( k=0; k<pass-1; k++ )); do first=${order[0]}; order=( "${order[@]:1}" "$first" ); done
  for kind in plain int; do
    for mode in clean polluted; do
      for entry in "${order[@]}"; do
        label=${entry%%:*}; root=${entry#*:}
        node micro-export.cjs $root $O 5 16384,131072,1048576 $mode "$label-p$pass" $kind
      done
    done
  done
done
touch $R21/out/micro-export-states.done
