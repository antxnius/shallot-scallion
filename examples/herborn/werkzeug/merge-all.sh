#!/bin/bash
# merge-all.sh : pack + all light models (pack/out-city*/models.glb) -> the program. One at a time.
S=${HERBORN_ARBEIT:?}; cd $S/hb
for i in $(seq 1 60); do mkdir merge-lock 2>/dev/null && break; sleep 1; done; trap 'rmdir merge-lock 2>/dev/null' EXIT
node merge-glb.mjs base.glb $S/pack/out-city*/models.glb prog/models/models.tmp && mv -f prog/models/models.tmp prog/models/models.glb
