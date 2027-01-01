#!/bin/bash
# Make every file in src/scans/people. Run it in an empty folder, with MPFB set (see README.md).
set -e
here=$(cd "$(dirname "$0")" && pwd); repo=$here/../..; py=${PYTHON:-python3}; mkdir -p out
$py -c "from fontTools.ttLib import TTFont; f=TTFont('$repo/node_modules/@fontsource/michroma/files/michroma-latin-400-normal.woff2'); f.flavor=None; f.save('mich.ttf')"
$py $here/pose.py
$py $here/cloth2.py .12 .5 cloth
printf 'helmet neck\nchest\npack belt\narms\nlegs boots\n' | xargs -P4 -I{} sh -c "$py $here/kit.py {}"
$py $here/base.py 1536 26000 7000 && $py $here/pack.py suit
for set in guard bulwark meridian; do ($py $here/sets.py $set && $py $here/setbake.py $set 1024 13000 3800 && $py $here/pack.py $set) & done; wait
cp out/*.bin out/*.jpg $repo/src/scans/people/
