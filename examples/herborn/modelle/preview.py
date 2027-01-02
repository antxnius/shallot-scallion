# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Pictures for judging the models. Reads the finished models.glb, so the export is tested as well.

blender -b --factory-startup --python-exit-code 1 -P models/blender/preview.py -- MODELS_FOLDER OUT_FOLDER [picture ...]

pictures: sheet, near, scene, roof, wall, fence, or the name of one model for a single close-up from 2 metres.
roof, wall and fence lay the pieces the way the kits do: parts used by the thousand are judged there,
not one by one.
"""

import math
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True

import bpy  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Vector as V  # noqa: E402

from toolkit import sheet as paint  # noqa: E402

HAZE = (.72, .69, .61)
MODELS = {}


def lin(c):
    return tuple(((x + .055) / 1.055) ** 2.4 if x > .04045 else x / 12.92 for x in c)


def reset():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    for block in (bpy.data.materials, bpy.data.meshes, bpy.data.images, bpy.data.worlds):
        for x in list(block):
            block.remove(x)


def load(folder):
    reset()
    bpy.ops.import_scene.gltf(filepath=os.path.join(folder, "models.glb"))
    for o in list(bpy.context.scene.objects):
        MODELS[o.name] = o
        o.hide_render = True


def material(name, image, colour=True, cut=False, fog=0.0, haze=HAZE):
    """Texture x corner colour, matt, with haze that grows with distance. Pixels stay hard."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = not cut
    t = mat.node_tree
    out = next(n for n in t.nodes if n.type == "OUTPUT_MATERIAL")
    bsdf = next(n for n in t.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = 1
    bsdf.inputs["Specular IOR Level"].default_value = .1
    tex = t.nodes.new("ShaderNodeTexImage")
    tex.image, tex.interpolation = image, "Linear"
    base = tex.outputs["Color"]
    if colour:
        col = t.nodes.new("ShaderNodeVertexColor")
        mix = t.nodes.new("ShaderNodeMix")
        mix.data_type, mix.blend_type = "RGBA", "MULTIPLY"
        mix.inputs[0].default_value = 1
        t.links.new(base, mix.inputs[6])
        t.links.new(col.outputs["Color"], mix.inputs[7])
        base = mix.outputs[2]
    t.links.new(base, bsdf.inputs["Base Color"])
    last = bsdf.outputs[0]
    if fog:
        cam = t.nodes.new("ShaderNodeCameraData")
        f = t.nodes.new("ShaderNodeMath")
        f.operation = "MULTIPLY"
        f.inputs[1].default_value = -fog
        t.links.new(cam.outputs["View Distance"], f.inputs[0])
        e = t.nodes.new("ShaderNodeMath")
        e.operation = "EXPONENT"
        t.links.new(f.outputs[0], e.inputs[0])
        glow = t.nodes.new("ShaderNodeEmission")
        glow.inputs[0].default_value = (*lin(haze), 1)
        mixs = t.nodes.new("ShaderNodeMixShader")
        t.links.new(e.outputs[0], mixs.inputs[0])
        t.links.new(glow.outputs[0], mixs.inputs[1])
        t.links.new(last, mixs.inputs[2])
        last = mixs.outputs[0]
    if cut:
        clear = t.nodes.new("ShaderNodeBsdfTransparent")
        test = t.nodes.new("ShaderNodeMath")
        test.operation = "GREATER_THAN"
        test.inputs[1].default_value = .5
        t.links.new(tex.outputs["Alpha"], test.inputs[0])
        mixs = t.nodes.new("ShaderNodeMixShader")
        t.links.new(test.outputs[0], mixs.inputs[0])
        t.links.new(clear.outputs[0], mixs.inputs[1])
        t.links.new(last, mixs.inputs[2])
        last = mixs.outputs[0]
        mat.surface_render_method = "DITHERED"
    t.links.new(last, out.inputs["Surface"])
    return mat


def prepare(fog):
    img = next(n.image for n in next(iter(MODELS.values())).data.materials[0].node_tree.nodes if n.type == "TEX_IMAGE")
    a, b = material("p-sheet", img, fog=fog), material("p-cut", img, cut=True, fog=fog)
    for o in MODELS.values():
        o.data.materials[0] = b if o.data.materials[0].name.startswith("sheet-cut") else a


def put(name, x, y, z=0.0, turn=0.0, tilt=(0, 0), scale=1.0):
    o = MODELS[name].copy()
    o.hide_render = False
    o.rotation_mode = "XYZ"
    o.location = (x, y, z)
    o.rotation_euler = (math.radians(tilt[0]), math.radians(tilt[1]), math.radians(turn))
    o.scale = scale if isinstance(scale, tuple) else (scale,) * 3
    bpy.context.scene.collection.objects.link(o)
    return o


def picture(name, rgb):
    h, w, _ = rgb.shape
    img = bpy.data.images.new(name, w, h)
    img.pixels = np.dstack([rgb[::-1], np.ones((h, w))]).astype(np.float32).ravel()
    img.pack()
    return img


def ground(size, fog, far=300):
    """Meadow with a worn path, only for the pictures."""
    paint.W, old = 1024, paint.W
    n = 1024
    v = .5 + paint.noise(n, 9, 110, 901) * .16 + paint.dabs(n, 902, 3, 2) * .16 + paint.dabs(n, 903, 2) * .12
    y, x = np.mgrid[0:n, 0:n].astype(np.float32) / n
    path = np.exp(-(((x - .478 - .012 * np.sin(y * 6.28 * 2)) / .030) ** 2))
    mud = path * 1.1 + paint.noise(n, 14, 70, 904) * .30 + paint.dabs(n, 905, 4, 2) * .16 > .50
    green = paint.paint(np.clip(v, 0, .999), paint.hexes("3b4224 4b5430 5b643a 6b7344 7b8250 8c905e"))
    brown = paint.paint(np.clip(v, 0, .999), paint.hexes("4a3b2b 5a4937 6a5843 7a6750 8a765d"))
    img = picture("ground", np.where(mud[..., None], brown, green))
    paint.W = old
    me = bpy.data.meshes.new("ground")
    s = size / 2
    me.from_pydata([(-far, -far, 0), (far, -far, 0), (far, far, 0), (-far, far, 0)], [], [(0, 1, 2, 3)])
    uv = me.uv_layers.new(name="UVMap").data
    for i, (a, b) in enumerate(((-far, -far), (far, -far), (far, far), (-far, far))):
        uv[i].uv = ((a + s) / size, (b + s) / size)
    me.materials.append(material("ground", img, colour=False, fog=fog))
    o = bpy.data.objects.new("ground", me)
    bpy.context.scene.collection.objects.link(o)


def hills(fog):
    """Wooded ridges far away, already blue with haze."""
    for k, (dist, high, tone) in enumerate(((70, 6.5, (.53, .54, .42)), (110, 13, (.62, .61, .51)), (160, 23, (.70, .67, .58)))):
        pts, faces = [], []
        rng = random.Random(k)
        n = 220
        for i in range(n + 1):
            x = (i / n - .5) * dist * 3.4
            h = high * (.62 + .25 * math.sin(x / dist * 4 + k * 2) + .10 * math.sin(x / dist * 11 + k)) + rng.uniform(0, .7)
            pts += [(x, dist, -2), (x, dist, h)]
        for i in range(n):
            faces.append((i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1))
        me = bpy.data.meshes.new("hill")
        me.from_pydata(pts, [], faces)
        mat = bpy.data.materials.new("hill")
        mat.use_nodes = True
        t = mat.node_tree
        e = t.nodes.new("ShaderNodeEmission")
        e.inputs[0].default_value = (*lin(tone), 1)
        t.links.new(e.outputs[0], next(q for q in t.nodes if q.type == "OUTPUT_MATERIAL").inputs[0])
        me.materials.append(mat)
        o = bpy.data.objects.new("hill", me)
        o.visible_shadow = False
        bpy.context.scene.collection.objects.link(o)


def light(sun=5.2, height=23, side=-58, sky=.95, warm=(1.0, .83, .60), plain=None):
    s = bpy.context.scene
    l = bpy.data.lights.new("sun", "SUN")
    l.energy, l.color, l.angle = sun, warm, math.radians(1.6)
    o = bpy.data.objects.new("sun", l)
    o.rotation_euler = (math.radians(90 - height), 0, math.radians(side))
    s.collection.objects.link(o)
    w = bpy.data.worlds.new("sky")
    s.world = w
    w.use_nodes = True
    t = w.node_tree
    bg = next(n for n in t.nodes if n.type == "BACKGROUND")
    bg.inputs[1].default_value = sky
    if plain:
        bg.inputs[0].default_value = (*lin(plain), 1)
    else:
        geo = t.nodes.new("ShaderNodeTexCoord")
        sep = t.nodes.new("ShaderNodeSeparateXYZ")
        ramp = t.nodes.new("ShaderNodeValToRGB")
        t.links.new(geo.outputs["Generated"], sep.inputs[0])
        t.links.new(sep.outputs[2], ramp.inputs[0])
        r = ramp.color_ramp
        r.elements[0].color, r.elements[1].color = (*lin((.84, .77, .63)), 1), (*lin((.47, .58, .70)), 1)
        r.elements[0].position, r.elements[1].position = .0, .55
        e = r.elements.new(.14)
        e.color = (*lin((.76, .75, .69)), 1)
        t.links.new(ramp.outputs[0], bg.inputs[0])


def camera(at, to, lens=28, ortho=None):
    c = bpy.data.cameras.new("cam")
    o = bpy.data.objects.new("cam", c)
    o.location = at
    o.rotation_euler = (V(to) - V(at)).to_track_quat("-Z", "Y").to_euler()
    c.lens, c.clip_end = lens, 1000
    if ortho:
        c.type, c.ortho_scale = "ORTHO", ortho
    bpy.context.scene.collection.objects.link(o)
    bpy.context.scene.camera = o


def render(path, w, h, samples=48):
    s = bpy.context.scene
    s.render.engine = "BLENDER_EEVEE"
    s.eevee.taa_render_samples = samples
    s.view_settings.view_transform = "Standard"
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = w, h, 100
    if os.environ.get("QUIET"):  # beside a game: processor only, two threads, smaller picture
        s.render.engine = "CYCLES"; c = s.cycles
        c.device, c.samples, c.use_adaptive_sampling, c.use_denoising = "CPU", 24, True, False
        c.max_bounces, c.diffuse_bounces, c.transparent_max_bounces = 3, 2, 24
        s.render.threads_mode, s.render.threads = "FIXED", int(os.environ.get("QUIET_THREADS", 2))
        k = min(1, 1000 / w); s.render.resolution_x, s.render.resolution_y = int(w * k), int(h * k)
    s.render.filter_size = 1.0
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print("picture", os.path.basename(path))


def person(x, y):
    """Outline of a person, 1.75 m, for scale."""
    half = [(.0, 1.75), (.07, 1.73), (.10, 1.66), (.095, 1.57), (.055, 1.50), (.07, 1.46), (.20, 1.41), (.235, 1.30), (.255, 1.05), (.27, .80), (.225, .79), (.19, 1.08), (.165, 1.18), (.155, 1.0), (.185, .80), (.165, .45), (.15, .08), (.17, .0), (.045, .0), (.045, .45), (.0, .78)]
    pts = half + [(-a, b) for a, b in half[-2:0:-1]]
    me = bpy.data.meshes.new("person")
    me.from_pydata([(a, 0, b) for a, b in pts], [], [tuple(range(len(pts)))])
    mat = bpy.data.materials.new("person")
    mat.use_nodes = True
    next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"].default_value = (.045, .045, .05, 1)
    me.materials.append(mat)
    o = bpy.data.objects.new("person", me)
    o.location = (x, y, 0)
    bpy.context.scene.collection.objects.link(o)


def floor(colour=(.55, .54, .50)):
    me = bpy.data.meshes.new("floor")
    me.from_pydata([(-60, -60, 0), (60, -60, 0), (60, 60, 0), (-60, 60, 0)], [], [(0, 1, 2, 3)])
    mat = bpy.data.materials.new("floor")
    mat.use_nodes = True
    b = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*lin(colour), 1)
    b.inputs["Roughness"].default_value = 1
    b.inputs["Specular IOR Level"].default_value = 0
    me.materials.append(mat)
    o = bpy.data.objects.new("floor", me)
    bpy.context.scene.collection.objects.link(o)


# ---- the pictures ------------------------------------------------------------------------------

def studio():
    light(sun=2.6, height=42, side=-38, sky=.95, warm=(1, .93, .82), plain=(.70, .73, .76))


def picture_sheet(out):
    """Every piece at the same scale."""
    prepare(0)
    floor()
    studio()
    names = list(MODELS)
    big = [n for n in names if max(MODELS[n].dimensions) > 1.9 and MODELS[n].dimensions.z > .5]
    small = [n for n in names if n not in big]
    x = 0
    for n in sorted(big, key=lambda n: -MODELS[n].dimensions.z):
        w = max(.9, max(MODELS[n].dimensions.xy) * 1.02)
        put(n, x + w / 2, 3.2, 0, turn=-28)
        x += w + .35
    width = x
    total = sum(max(.42, MODELS[n].dimensions.x) for n in small)
    gap = (width - 1.0 - total) / len(small)
    person(.4, -1.3)
    x = 1.0
    for n in small:
        w = max(.42, MODELS[n].dimensions.x)
        put(n, x + w / 2, -1.3, 0, turn=-28)
        x += w + gap
    e = math.radians(16)
    c = V((width / 2 - .2, 0, 3.62))
    camera(c + V((0, -math.cos(e), math.sin(e))) * 40, c, ortho=width + .6)
    render(os.path.join(out, "sheet.png"), 2600, int(2600 / (width + .6) * 9.3))


VIEWS = {   # name: (picture height in metres at the object, eye height, distance, turn)
    "handcart": (1.6, 2.6, -32), "haystack": (1.6, 4.4, 0), "oak": (1.6, 2.3, 0), "door": (1.6, 2.3, -24), "barrel": (1.6, 1.7, 0),
    "gate": (1.6, 2.0, -20),
}


def picture_near(out, name):
    prepare(0)
    floor((.42, .41, .35))
    studio()
    eye, dist, turn = VIEWS.get(name.split(".")[0], (1.6, 1.6, -28))
    o = MODELS[name]
    d = o.dimensions
    lift = 0
    if d.z < .5 and name not in ("handcart",):              # small things on a block at table height
        lift = .75
        me = bpy.data.meshes.new("block")
        s, h = max(d.x, d.y) * .8 + .1, lift
        me.from_pydata([(-s, -s, 0), (s, -s, 0), (s, s, 0), (-s, s, 0), (-s, -s, h), (s, -s, h), (s, s, h), (-s, s, h)], [],
                       [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (3, 0, 4, 7)])
        me.materials.append(bpy.data.materials["floor"])
        b = bpy.data.objects.new("block", me)
        b.rotation_euler.z = math.radians(turn)
        bpy.context.scene.collection.objects.link(b)
    put(name, 0, 0, lift, turn)
    z = lift + min(d.z, 2.7) / 2
    wide = min(3.4, max(d.z if d.z < 3 else 2.7, math.hypot(d.x, d.y) * .9, .5)) * 1.25
    camera((0, -dist - d.y / 2, eye), (0, 0, z), lens=36 * math.hypot(dist + d.y / 2, eye - z) / wide)
    render(os.path.join(out, f"near-{name}.png"), 1100, 1100)


def roof(x0, y0, length, rows, pitch, rng, eaves=2.2):
    """Thatch laid as gable-roof.ts lays it: 0.7 m wide, half a metre visible, every piece tipped a little."""
    a = math.radians(pitch)
    for r in range(rows):
        reach = 1.35 if r < rows - 1 else 1
        u = -.35 * (r % 2)
        while u < length:
            l = .7 * rng.uniform(.88, 1.12)
            lo, hi = max(u, 0), min(u + l, length)
            if hi - lo > .1:
                put(f"thatch.{rng.randrange(3)}", x0 + (lo + hi) / 2, y0 + r * .5 * math.cos(a) - .14 * math.sin(a), eaves + r * .5 * math.sin(a) + .14 * math.cos(a), 0,
                    (-(90 - pitch) - 57.3 * .1 / (.5 * reach), 0), ((hi - lo) / .6, 1, .5 * reach / .7))
            u += l
    me = bpy.data.meshes.new("slope")                           # boards below, so that no light comes through
    d = rows * .5
    me.from_pydata([(x0, y0, eaves - .05), (x0 + length, y0, eaves - .05), (x0 + length, y0 + d * math.cos(a), eaves - .05 + d * math.sin(a)), (x0, y0 + d * math.cos(a), eaves - .05 + d * math.sin(a))], [], [(0, 1, 2, 3)])
    mat = bpy.data.materials.new("slope")
    mat.use_nodes = True
    next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"].default_value = (.05, .04, .03, 1)
    me.materials.append(mat)
    bpy.context.scene.collection.objects.link(bpy.data.objects.new("slope", me))


def wall(x0, y0, length, turn, rng):
    """A dry stone wall from the three stones and the coping stone, laid with broken joints."""
    c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))

    def lay(name, u, w, z, l, h, d, extra=0):
        o = MODELS[name].dimensions
        put(name, x0 + u * c - w * s, y0 + u * s + w * c, z, turn + extra, scale=(l / o.x, d / o.y, h / o.z))

    z = -.05
    for row, h in enumerate((.23, .21, .19, .18, .16)):
        for face in (-1, 1):
            u = -rng.uniform(0, .25)
            while u < length:
                l = rng.uniform(.26, .56)
                deep = .30 - row * .012
                lay(f"fieldStone.{rng.randrange(3)}", u + l / 2, face * (.155 - row * .013), z, l * 1.03, h * 1.05, deep, extra=180 * rng.randrange(2))
                u += l
        z += h
    u = 0
    while u < length:
        l = rng.uniform(.10, .15)
        lay(f"coping.{rng.randrange(3)}", u + l / 2, 0, z - .01, l * 1.05, rng.uniform(.20, .27), .42, extra=rng.uniform(-4, 4) + 180 * rng.randrange(2))
        u += l


def laid(out, name):
    """Pieces in use, near and far."""
    prepare(0)
    floor((.42, .43, .33))
    light(sun=3.4, height=38, side=-42, sky=.9, warm=(1, .92, .80), plain=(.66, .72, .78))
    rng = random.Random(3)
    if name == "roof":
        roof(-3.2, 0, 6.4, 7, 45, rng)
        views = (("near", (-.6, -2.3, 2.9), (.1, .7, 3.0), 32), ("far", (-6, -13.5, 1.7), (0, 1, 2.9), 50))
    elif name == "wall":
        wall(-2.6, 0, 5.2, 0, rng)
        views = (("near", (-.9, -2.1, 1.6), (.1, 0, .62), 30), ("far", (-4, -14, 1.7), (0, 0, .7), 60))
    else:
        for i in range(4):
            put(f"post.{i % 3}", -3.3 + 2.2 * i, 0, 0, 7 * i)
        for i in range(3):
            for k, z in enumerate((.36, .72, 1.02)):
                put(f"rail.{(i + k) % 3}", -2.2 + 2.2 * i, 0, z, 180 * ((i + k) % 2))
        put("ropeCoil", -1.1, 0, .82, 0, scale=1.03)
        for i in range(12):
            put(f"stake.{rng.randrange(3)}", -1.4 + i * .235, 1.6, 0, rng.uniform(0, 360), scale=(1, 1, rng.uniform(.96, 1.04)))
        views = (("near", (-1.9, -2.2, 1.6), (-.6, .3, .85), 26), ("far", (-3, -13.5, 1.7), (0, 0, 1.0), 60))
    for n, at, to, lens in views:
        camera(at, to, lens)
        render(os.path.join(out, f"{name}-{n}.png"), 1600, 900)


def picture_scene(out):
    fog = .0075
    prepare(fog)
    ground(16, fog)
    hills(fog)
    light()
    rng = random.Random(4)
    # fence along the meadow, with the gate standing open
    y = 5.2
    posts = [-7.4, -5.3, -3.2, -1.15, .45, 2.5]
    for i, x in enumerate(posts):
        strong = i in (3, 4)
        put(f"post.{(0, 1, 2, 0, 0, 1)[i]}", x, y + rng.uniform(-.03, .03), -.06, rng.uniform(-9, 9), (rng.uniform(-1.6, 1.6), rng.uniform(-1.6, 1.6)), 1.12 if strong else 1.0)
    for a, b in ((0, 1), (1, 2), (2, 3), (4, 5)):
        for k, z in enumerate((.36, .72, 1.02)):
            x0, x1 = posts[a], posts[b]
            put(f"rail.{(a + k) % 3}", (x0 + x1) / 2, y + rng.uniform(-.012, .012), z + rng.uniform(-.02, .02), 180 * ((a * 2 + k) % 2), (0, rng.uniform(-1, 1)), ((x1 - x0) / 2.2, 1, 1))
    put("gate.0", -1.08 + .70 * math.cos(math.radians(-38)), y - .10 + .70 * math.sin(math.radians(-38)), .06, -38)
    wall(3.0, y + .1, 5.2, -9, rng)
    put("oak.0", -5.2, 9.2, 0, 40)
    put("oak.1", 10.5, 19, 0, 200, scale=1.12)
    put("oak.1", -13.5, 24, 0, 120, scale=1.2)
    put("haystack.1", 4.3, 11.8, 0, 28)
    put("handcart", 2.35, 3.0, 0, 160)
    put("barrel", -2.35, 4.45, 0, 25)
    put("basket", -1.72, 4.1, 0, 40)
    put("fieldStone.0", 4.35, 3.95, -.03, 30)
    put("fieldStone.2", 4.75, 4.12, -.04, 100, scale=.8)
    put("bush.0", -7.6, 6.4, 0, 0, scale=1.15)
    put("bush.1", 8.4, 6.6, 0, 80, scale=1.3)
    put("bush.2", -2.6, 9.8, 0, 130, scale=1.0)
    for i in range(190):
        x, yy = rng.uniform(-9, 9), rng.uniform(.6, 13)
        if abs(x + .4) < .8 or (.6 < x < 4.2 and 2.0 < yy < 4.4) or (-2.8 < x < -1.3 and 3.6 < yy < 4.8):
            if rng.random() < .9:
                continue
        put(f"tuft.{rng.randrange(3)}", x, yy, -.02, rng.uniform(0, 360), scale=rng.uniform(.55, 1.05))
    for i, x in enumerate(posts + [3.1, 3.9, 4.8, 5.9, 6.6]):
        put(f"tuft.{i % 3}", x + rng.uniform(-.15, .15), y - .28 if x > 2.9 else y - .1, -.02, rng.uniform(0, 360), scale=rng.uniform(.6, .9))
    camera((-.6, -2.1, 1.65), (.15, 5, 1.45), lens=25)
    render(os.path.join(out, "scene.png"), 1600, 900, samples=64)


if __name__ == "__main__":
    folder, out, *wanted = sys.argv[sys.argv.index("--") + 1:]
    os.makedirs(out, exist_ok=True)
    for w in wanted or ["sheet", "near", "scene"]:
        load(folder)
        if w == "sheet":
            picture_sheet(out)
        elif w == "scene":
            picture_scene(out)
        elif w in ("roof", "wall", "fence"):
            laid(out, w)
        else:
            for n in ("post.0", "door.0", "barrel", "basket", "handcart", "haystack.0", "haystack.1", "oak.0") if w == "near" else (w,):
                load(folder)
                picture_near(out, n)
