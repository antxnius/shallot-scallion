# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""From a list of models to Blender objects, to models.glb and to the .blend file."""

import json
import math
import os
import re
import struct

import bpy
from mathutils import Vector

from . import solid
from .model import Model

V = Vector
REGISTRY = {}


def model(mesh, de, en, group, size, axis="x", variants=1, collider="none", material="sheet", tris=(60, 800)):
    """Decorator for a building function f(m, v): m is an empty Model, v the variant number.
    size is [length X, height Y, depth Z] as in the exported file; one size, or one per variant."""
    def register(build):
        if mesh in REGISTRY:
            raise ValueError("two models are called " + mesh)
        REGISTRY[mesh] = dict(mesh=mesh, de=de, en=en, group=group, size=size, axis=axis, variants=variants,
                              collider=collider, material=material, tris=tris, build=build)
        return build
    return register


def seed_of(name):
    n = 7
    for c in name:
        n = (n * 131 + ord(c)) % 1000003
    return n


def make(info, v):
    """Build one variant. Returns (Blender object, report)."""
    name = info["mesh"] if info["variants"] == 1 else f"{info['mesh']}.{v}"
    size = info["size"][v] if isinstance(info["size"][0], (list, tuple)) else info["size"]
    m = Model(seed_of(name))
    info["build"](m, v)
    for f in m.faces:                       # Blender would crash without a word
        if len({solid.key(p) for p in f.points}) < len(f.points):
            raise ValueError(f"{name}, part {f.part}: a face uses the same corner twice")
    foliage = info["material"] == "sheet-cut"
    stretch, misses = m.fit((size[0], size[2], size[1]))
    solids = solid.bodies(m)
    errors = misses + solid.problems(m, solids, foliage) + solid.uv_problems(m)
    hidden = 0 if foliage else solid.cull(m, solids)
    solid.grime(m)
    solid.bake(m)
    ob = to_object(m, name, info["material"])
    count = sum(len(f.points) - 2 for f in m.faces)
    if not info["tris"][0] <= count <= info["tris"][1]:
        errors.append(f"{count} triangles, allowed {info['tris'][0]} to {info['tris'][1]}")
    extras = dict(size=[round(s, 4) for s in size], axis=info["axis"], nameDe=info["de"], nameEn=info["en"], group=info["group"], collider=info["collider"])
    ob["scallion"] = json.dumps(extras, ensure_ascii=False)
    worst = max(stretch, key=lambda s: abs(s - 1))
    return ob, dict(name=name, triangles=count, hidden=hidden, parts=len(solids), stretch=round(worst, 3), errors=errors)


def to_object(m, name, material):
    points, index, polys = [], {}, []
    for f in m.faces:
        poly = []
        for p in f.points:
            k = (f.part,) + solid.key(p)
            if k not in index:
                index[k] = len(points)
                points.append(p)
            poly.append(index[k])
        polys.append(poly)
    me = bpy.data.meshes.new(name)
    me.from_pydata(points, [], polys)
    uv = me.uv_layers.new(name="UVMap").data
    col = me.color_attributes.new("Color", "BYTE_COLOR", "CORNER").data
    flat, around = [], {}
    for f, poly in zip(m.faces, polys):
        n = V()
        for i in range(1, len(f.points) - 1):
            n += (f.points[i] - f.points[0]).cross(f.points[i + 1] - f.points[0])
        flat.append(n)
        for i in poly:
            around.setdefault(i, []).append(n)
    normals, k = [], 0
    for f, poly, n in zip(m.faces, polys, flat):
        unit = n.normalized()
        limit = math.cos(math.radians(f.smooth)) - 1e-4
        for i, corner in enumerate(poly):
            uv[k].uv = f.uvs[i]
            col[k].color = (*(max(0.0, min(1.0, t)) for t in f.tones[i]), 1)
            if f.normals:
                normals.append(f.normals[i])
            elif f.smooth:
                normals.append(sum((o for o in around[corner] if o.normalized().dot(unit) >= limit), V()).normalized())
            else:
                normals.append(unit)
            k += 1
    me.polygons.foreach_set("use_smooth", [True] * len(polys))
    me.update()
    me.normals_split_custom_set(normals)
    if me.validate():
        print("WARNING: Blender repaired", name)
    me.color_attributes.active_color = me.color_attributes["Color"]
    me.materials.append(sheet_material(material))
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


SHEET = None


def load_sheet(path):
    global SHEET
    SHEET = bpy.data.images.load(path)
    SHEET.name = "sheet"


def sheet_material(name):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = name == "sheet"
    t = mat.node_tree
    bsdf = next(n for n in t.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = 1.0
    bsdf.inputs["Metallic"].default_value = 0.0
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = .2
    tex = t.nodes.new("ShaderNodeTexImage")
    tex.image, tex.interpolation = SHEET, "Closest"
    tex.location = (-700, 200)
    col = t.nodes.new("ShaderNodeVertexColor")
    col.layer_name = "Color"
    col.location = (-700, -120)
    mix = t.nodes.new("ShaderNodeMix")
    mix.data_type, mix.blend_type = "RGBA", "MULTIPLY"
    mix.inputs[0].default_value = 1.0
    mix.location = (-350, 100)
    t.links.new(tex.outputs["Color"], mix.inputs[6])
    t.links.new(col.outputs["Color"], mix.inputs[7])
    t.links.new(mix.outputs[2], bsdf.inputs["Base Color"])
    if name == "sheet-cut":
        cut = t.nodes.new("ShaderNodeMath")
        cut.operation = "GREATER_THAN"
        cut.inputs[1].default_value = .5
        cut.location = (-350, -200)
        t.links.new(tex.outputs["Alpha"], cut.inputs[0])
        t.links.new(cut.outputs[0], bsdf.inputs["Alpha"])
    return mat


# ---- files -------------------------------------------------------------------------------------

def export_glb(objects, path):
    for o in bpy.context.scene.objects:
        o.select_set(o in objects)
    places = {o: o.location.copy() for o in objects}
    for o in objects:
        o.location = (0, 0, 0)
    bpy.context.view_layer.update()
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_yup=True, export_apply=False,
                              export_animations=False, export_cameras=False, export_lights=False, export_extras=False,
                              export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_normals=True,
                              export_tangents=False, export_materials="EXPORT", export_image_format="AUTO")
    for o, p in places.items():
        o.location = p
    settle(path, {o.name: json.loads(o["scallion"]) for o in objects})


def settle(path, extras):
    """Write down what Blender does not: hard pixels, exact material settings, the facts per node."""
    data = open(path, "rb").read()
    n = struct.unpack("<I", data[12:16])[0]
    g = json.loads(data[20:20 + n])
    rest = data[20 + n:]
    for s in g.get("samplers", []):
        s.update(magFilter=9728, minFilter=9986, wrapS=10497, wrapT=33071)
    for mat in g["materials"]:
        mat.pop("extensions", None)
        mat["pbrMetallicRoughness"].update(metallicFactor=0, roughnessFactor=1)
        if mat["name"] == "sheet-cut":
            mat.update(alphaMode="MASK", alphaCutoff=.5, doubleSided=True)
        else:
            mat.pop("alphaMode", None)
            mat.pop("doubleSided", None)
    g.pop("extensionsUsed", None)
    for node in g["nodes"]:
        node["extras"] = extras[node["name"]]
    text = json.dumps(g, ensure_ascii=False, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 20 + len(text) + len(rest)) + struct.pack("<I4s", len(text), b"JSON") + text + rest)


def save_blend(objects, path):
    """All models side by side for looking at; no path of this computer stays in the file."""
    x = y = row = 0.0
    for o in objects:
        w, d = o.dimensions.x, o.dimensions.y
        if x + w > 14:
            x, y, row = 0.0, y - row - 1.2, 0.0
        o.location = (x + w / 2, y - d / 2, 0)
        x += w + .6
        row = max(row, d)
    s = bpy.context.scene
    s.render.filepath = "//"
    SHEET.filepath = "//../sheet.png"
    SHEET.filepath_raw = "//../sheet.png"
    for w in bpy.data.workspaces:
        for screen in w.screens:
            for area in screen.areas:
                for space in area.spaces:
                    if space.type == "VIEW_3D":
                        space.shading.type = "MATERIAL"
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=path, compress=False, relative_remap=False)
    data = open(path, "rb").read()
    # Blender leaves full paths in unused places of the file. Overwrite them with zeros: everything
    # in the file has a fixed place, so the length must stay. Whole texts only, never numbers.
    text = rb"[\x20-\x7e]"
    names = [n for n in re.split(r"[\\/]", os.path.dirname(os.path.abspath(path))) if len(n) > 7]
    names.append(os.path.basename(os.path.expanduser("~")))
    for pattern in [rb"[A-Za-z]:[\\/]" + text + rb"{8,}"] + [text + rb"*" + re.escape(n.encode()) + text + rb"*" for n in names if len(n) > 3]:
        data = re.sub(pattern, lambda hit: b"\0" * len(hit.group()), data, flags=re.I)
    with open(path, "wb") as f:
        f.write(data)
