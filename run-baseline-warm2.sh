#!/bin/bash
# one browser per asset (warm mode), textures stubbed; sequential
S=/tmp/claude-0/s/109114456749/scratchpad; R21=$S/work/r21; cd $R21/p1
ROOT=${1:-$S/snap-dev21}; OUT=${2:-$R21/out/baseline-warm.jsonl}; TEX=${3:-stub}; ROUNDS=${4:-6}
rm -f "$OUT" "$OUT.done"
ASSETS="venice_mask.glb CarbonFrameBike.glb coffeemat.glb facecap.glb LittlestTokyo.glb IridescentDishWithOlives.glb nemetona.glb ferrari.glb rolex.glb kira.glb bath_day.glb pool.glb tennyson-bust.glb AVIFTest/forest_house.glb ShaderBall2.glb gears.glb duck.glb dungeon_warkarma.glb DragonAttenuation.glb PrimaryIonDrive.glb space_ship_hallway.glb steampunk_camera.glb SheenChair.glb Michelle.glb Xbot.glb Soldier.glb readyplayer.me.glb RobotExpressive/RobotExpressive.glb"
for a in $ASSETS; do
  node glb-macro2.cjs "$ROOT" "$OUT" $ROUNDS warm "$a" $TEX base 2>&1 | grep -v '^$'
done
touch "$OUT.done"
