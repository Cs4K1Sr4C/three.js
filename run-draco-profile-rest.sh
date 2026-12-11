#!/bin/bash
# R21: node --cpu-prof of the DRACOLoader worker code ( draco-node.mjs ) on the Draco files that run-draco-profile-share did not cover yet.
S=/tmp/claude-0/s/109114456749/scratchpad
R21=$S/work/r21
for a in CarbonFrameBike IridescentDishWithOlives ShaderBall2 bath_day duck gears pool; do
	mkdir -p $R21/out/prof3/$a
	node --expose-gc --cpu-prof --cpu-prof-dir=$R21/out/prof3/$a $R21/p1/draco-node.mjs $S/snap-dev21 $a.glb 8 base > $R21/out/prof3/$a.log 2>&1
	f=$(ls $R21/out/prof3/$a/*.cpuprofile | head -1)
	cp "$f" $R21/out/prof3/$a.cpuprofile
done
echo done > $R21/out/prof3/rest.done
