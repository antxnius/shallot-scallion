# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Builds everything: sheet.png, models.glb and blender/scallion-models.blend.

blender -b --factory-startup --python-exit-code 1 -P models/blender/build.py -- [names] [--draft FOLDER]

names          only these meshes (for trying out; needs --draft)
--draft FOLDER write there and leave the finished files alone
"""

import importlib
import os
import pkgutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True

import bpy  # noqa: E402

import pieces  # noqa: E402
from toolkit import finish  # noqa: E402
import shutil  # noqa: E402


def everything(names=()):
    for p in sorted(pkgutil.iter_modules(pieces.__path__), key=lambda p: p.name):
        try:
            importlib.import_module("pieces." + p.name)
        except Exception as e:  # several people work here at once: only the file you build has to be sound
            if not names:
                raise
            print("   SKIPPED", p.name, type(e).__name__, e)
    return finish.REGISTRY


def build(names=(), sheet_path=None):
    """Models into the open scene. Returns the objects and the reports."""
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    finish.load_sheet(sheet_path)
    objects, reports = [], []
    known = everything(names)
    for n in names:
        if n not in known:
            raise SystemExit("no model called " + n)
    for mesh, info in known.items():
        if names and mesh not in names:
            continue
        for v in range(info["variants"]):
            ob, r = finish.make(info, v)
            objects.append(ob)
            reports.append(r)
            print(f"{r['name']:16} {r['triangles']:5} triangles {r['parts']:3} parts {r['hidden']:4} hidden faces removed, fitted by {r['stretch']}")
            for e in r["errors"][:12]:
                print("   ERROR", e)
    return objects, reports


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    out = os.path.dirname(HERE)
    draft = None
    if "--draft" in args:
        i = args.index("--draft")
        draft = args[i + 1]
        args = args[:i] + args[i + 2:]
    if args and not draft:
        raise SystemExit("single models only with --draft, or models.glb would lose the others")
    target = draft or out
    os.makedirs(target, exist_ok=True)
    png = os.path.join(target, "sheet.png")
    shutil.copyfile(os.path.join(os.path.dirname(HERE), "sheet.png"), png) if os.path.abspath(target) != os.path.dirname(HERE) else None
    objects, reports = build(args, png)
    finish.export_glb(objects, os.path.join(target, "models.glb"))
    finish.save_blend(objects, os.path.join(target if draft else HERE, "scallion-models.blend"))
    bad = sum(bool(r["errors"]) for r in reports)
    print(f"{len(objects)} models, {sum(r['triangles'] for r in reports)} triangles, {bad} with errors")
    if bad:
        raise SystemExit(1)
