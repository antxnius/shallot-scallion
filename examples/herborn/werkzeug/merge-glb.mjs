// merge-glb.mjs BASE ADD... OUT : puts the models of several files into one; the picture and materials of the first stay.
import { readFileSync, writeFileSync } from "node:fs";
const files = process.argv.slice(2), out = files.pop();
const read = (f) => { const b = readFileSync(f), n = b.readUInt32LE(12); return { json: JSON.parse(b.subarray(20, 20 + n).toString("utf8")), bin: b.subarray(28 + n, 28 + n + b.readUInt32LE(20 + n)) }; };
const [base, ...more] = files.map(read), j = base.json, bins = [base.bin]; let size = base.bin.length;
const nameOf = (x) => x.replace(/\.\d+$/, "");
for (const { json: k, bin } of more) {
  const fresh = new Set(k.nodes.map((n) => nameOf(n.name)));
  const scene = j.scenes[j.scene ?? 0]; scene.nodes = scene.nodes.filter((i) => !fresh.has(nameOf(j.nodes[i].name)));
  const pad = (4 - (size % 4)) % 4; if (pad) { bins.push(Buffer.alloc(pad)); size += pad; }
  const views = new Map(), acc = new Map(), mats = k.materials.map((m) => j.materials.findIndex((q) => q.name === m.name));
  const view = (i) => { if (!views.has(i)) { const v = k.bufferViews[i]; views.set(i, j.bufferViews.push({ ...v, buffer: 0, byteOffset: (v.byteOffset ?? 0) + size }) - 1); } return views.get(i); };
  const accessor = (i) => { if (!acc.has(i)) { const a = k.accessors[i]; acc.set(i, j.accessors.push({ ...a, bufferView: view(a.bufferView) }) - 1); } return acc.get(i); };
  for (const i of k.scenes[k.scene ?? 0].nodes) {
    const n = k.nodes[i], m = k.meshes[n.mesh];
    const mesh = j.meshes.push({ ...m, primitives: m.primitives.map((p) => ({ ...p, material: mats[p.material], indices: accessor(p.indices), attributes: Object.fromEntries(Object.entries(p.attributes).map(([a, x]) => [a, accessor(x)])) })) }) - 1;
    scene.nodes.push(j.nodes.push({ ...n, mesh }) - 1);
  }
  bins.push(bin); size += bin.length;
}
// Models of the old pack that no kit of the town names stay out (weglassen.json): the program takes at most 64 MB.
const left = new Set(JSON.parse(readFileSync(new URL("./weglassen.json", import.meta.url), "utf8")));
// Nodes nobody uses any more go, so that the program does not find a name twice.
const scene = j.scenes[j.scene ?? 0], keep = scene.nodes.map((i) => j.nodes[i]).filter((n) => !left.has(nameOf(n.name))); j.nodes = keep; scene.nodes = keep.map((_, i) => i);
const used = [...new Set(keep.map((n) => n.mesh))], map = new Map(used.map((m, i) => [m, i])); j.meshes = used.map((i) => j.meshes[i]); keep.forEach((n) => (n.mesh = map.get(n.mesh)));
// Only what is still used goes into the file: every added file carries its own copy of the shared picture.
const old = Buffer.concat(bins), usedAcc = new Set(), views2 = new Map(), parts = []; let end0 = 0;
for (const m of j.meshes) for (const p of m.primitives) { usedAcc.add(p.indices); Object.values(p.attributes).forEach((a) => usedAcc.add(a)); }
const keepView = (i) => { if (!views2.has(i)) { const v = j.bufferViews[i], from = v.byteOffset ?? 0, pad = (4 - (end0 % 4)) % 4; if (pad) { parts.push(Buffer.alloc(pad)); end0 += pad; } parts.push(old.subarray(from, from + v.byteLength)); views2.set(i, { at: views2.size, v: { ...v, byteOffset: end0 } }); end0 += v.byteLength; } return views2.get(i).at; };
const accs = [...usedAcc], accAt = new Map(accs.map((a, i) => [a, i])); j.accessors = accs.map((a) => ({ ...j.accessors[a], bufferView: keepView(j.accessors[a].bufferView) }));
for (const m of j.meshes) for (const p of m.primitives) { p.indices = accAt.get(p.indices); p.attributes = Object.fromEntries(Object.entries(p.attributes).map(([n, a]) => [n, accAt.get(a)])); }
for (const im of j.images ?? []) if (im.bufferView !== undefined) im.bufferView = keepView(im.bufferView);
j.bufferViews = [...views2.values()].map((q) => q.v); size = end0;
j.buffers = [{ byteLength: size }];
let text = Buffer.from(JSON.stringify(j)); if (text.length % 4) text = Buffer.concat([text, Buffer.alloc(4 - (text.length % 4), 32)]);
const body = Buffer.concat(parts), end = Buffer.concat([body, Buffer.alloc((4 - (body.length % 4)) % 4)]);
const head = Buffer.alloc(20); head.write("glTF", 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + text.length + end.length, 8); head.writeUInt32LE(text.length, 12); head.write("JSON", 16);
const mid = Buffer.alloc(8); mid.writeUInt32LE(end.length, 0); mid.write("BIN\0", 4, "latin1");
writeFileSync(out, Buffer.concat([head, text, mid, end])); console.log(keep.length, "models,", ((28 + text.length + end.length) / 1e6).toFixed(1), "MB");
