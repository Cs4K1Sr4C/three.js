#!/bin/bash
# the checks of AGENTS.md on the worktree W2 at the head of claude/draco-glb-round-21
S=/tmp/claude-0/s/109114456749/scratchpad; R21=$S/work/r21; W2=$S/wt-merge-sf82; O=$R21/out
cd $W2 || exit 1
git rev-parse HEAD > $O/final-checks.head
node $S/tools/run-unit-wt.cjs $W2 "" UnitTests.html 900000 > $O/unit-core-W2-final.txt 2>&1; echo "core exit $?" > $O/final-checks.status
node $S/tools/run-unit-wt.cjs $W2 "" UnitTestsAddons.html 600000 > $O/unit-addons-W2-final.txt 2>&1; echo "addons exit $?" >> $O/final-checks.status
npx eslint examples/jsm/exporters/GLTFExporter.js src/loaders/LoaderUtils.js src/objects/SkinnedMesh.js test/unit/addons/exporters/GLTFExporter.tests.js test/unit/three.addons.unit.js test/unit/src/loaders/LoaderUtils.tests.js test/unit/src/objects/SkinnedMesh.tests.js > $O/eslint-final.txt 2>&1; echo "eslint exit $?" >> $O/final-checks.status
npm run build > $O/build-final.txt 2>&1; echo "build exit $?" >> $O/final-checks.status
npm run test-treeshake > $O/treeshake-final.txt 2>&1; echo "treeshake exit $?" >> $O/final-checks.status
git checkout -- build/ 2>> $O/final-checks.status; git status --short >> $O/final-checks.status
echo finished >> $O/final-checks.status
