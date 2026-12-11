#!/bin/bash
# base, base2 ( control: same code twice ), cand with the real textures; then base, cand without textures
S=/tmp/claude-0/s/109114456749/scratchpad
cd $S/work/r21/p1
O=$S/work/r21/out
rm -f $O/export-equiv2.done
node export-equiv.cjs $S/snap-dev21 $O/ee-real-base.json all 2 base real > $O/ee-real-base.log 2>&1
node export-equiv.cjs $S/snap-dev21 $O/ee-real-base2.json all 2 base2 real > $O/ee-real-base2.log 2>&1
node export-equiv.cjs $S/snap-cand-exp $O/ee-real-cand.json all 2 cand real > $O/ee-real-cand.log 2>&1
node export-equiv.cjs $S/snap-dev21 $O/ee-none-base.json all 5 base none > $O/ee-none-base.log 2>&1
node export-equiv.cjs $S/snap-cand-exp $O/ee-none-cand.json all 5 cand none > $O/ee-none-cand.log 2>&1
node export-equiv.cjs $S/snap-dev21 $O/ee-none-base2.json all 5 base2 none > $O/ee-none-base2.log 2>&1
node export-equiv.cjs $S/snap-cand-exp $O/ee-none-cand2.json all 5 cand2 none > $O/ee-none-cand2.log 2>&1
touch $O/export-equiv2.done
