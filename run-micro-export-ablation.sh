#!/bin/bash
# Chromium, GLTFExporter ( binary ) on synthetic geometry: final ( s3 ) against the final tree without the typed min/max ( s3m )
S=/tmp/claude-0/s/109114456749/scratchpad; R21=$S/work/r21; cd $R21/p1
O=$R21/out/micro-export-ablation.jsonl
rm -f $O $R21/out/micro-export-ablation.done
ROOTS=( "s3:$S/snap-cand-final" "s3m:$S/snap-state-S3m" )
for pass in 1 2 3 4; do
  order=( "${ROOTS[@]}" )
  if (( pass % 2 == 0 )); then order=( "${ROOTS[1]}" "${ROOTS[0]}" ); fi
  for kind in plain int; do
    for mode in clean polluted; do
      for entry in "${order[@]}"; do
        label=${entry%%:*}; root=${entry#*:}
        node micro-export.cjs $root $O 5 16384,131072,1048576 $mode "$label-p$pass" $kind
      done
    done
  done
done
touch $R21/out/micro-export-ablation.done
