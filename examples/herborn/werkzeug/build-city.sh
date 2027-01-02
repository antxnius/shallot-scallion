#!/bin/bash
# build-city.sh SUBJECT MESH... : builds these light models (from blender/pieces/*.py) into pack/out-city-SUBJECT and puts them into the program.
# Always name ALL meshes of your subject, the folder is written anew. Errors about edges or size are printed.
S=${HERBORN_ARBEIT:?}; cd $S/pack; n=$1; shift
# One Blender at a time: several at once fill the memory, and Windows then fills drive C:.
L=$S/hb/blender-lock; got=; for i in $(seq 1 80); do [ -d $L ] && [ $(( $(date +%s) - $(stat -c %Y $L 2>/dev/null || date +%s) )) -gt 170 ] && rmdir $L 2>/dev/null; mkdir $L 2>/dev/null && { got=1; break; }; sleep 1; done
[ -z "$got" ] && { echo "NOT BUILT: another build is still running, try again in a minute"; exit 3; }; trap 'rmdir $L 2>/dev/null' EXIT
[ $(df -Pm /c | awk 'NR==2{print $4}') -lt 150 ] && { echo "NOT BUILT: drive C: has less than 150 MB left"; exit 4; }
timeout 160 "${BLENDER:-blender}" -b --factory-startup --python-exit-code 1 -P blender/build.py -- "$@" --draft "$S/pack/out-city-$n" 2>&1 | grep -v "^Blender\|^$\|INFO\|Info:\|Warning: \|glTF\|SKIPPED"
bash $S/hb/merge-all.sh
