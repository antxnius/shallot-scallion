// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { PartDef, PartMesh, Vec3 } from "../../src/core/types.ts";
import { buildTexture, createPartLibrary, materialNames, materials, partCatalog, partLibrary } from "../../src/parts/index.ts";

const OPTIONS: Record<string, Record<string, (string | boolean)[]>> = {
  post: { top: ["flat", "point", "bevel"] },
  picket: { top: ["point", "slant", "round", "flat"] },
  crop: { kind: ["cabbage", "grain"] },
  crate: { open: [true, false] },
  basket: { filled: ["none", "apples", "bread", "cabbage"] },
  produce: { kind: ["apples", "bread", "cabbage", "turnips"] },
  awning: { stripes: ["red", "blue", "green", "ochre", "none"] },
  cloth: { stripes: ["red", "blue", "green", "ochre", "none"] },
};

function* definitions(): Generator<[string, PartDef]> {
  for (const info of partCatalog) {
    for (let variant = 0; variant < info.variants; variant++) {
      const looks: PartDef["options"][] = [{ variant }];
      for (const [name, values] of Object.entries(OPTIONS[info.mesh] ?? {})) for (const v of values) looks.push({ variant, [name]: v });
      for (const options of looks) {
        for (const k of [1, 0.75, 1.5]) {
          const size = info.size.map((v) => Math.round(v * k * 1000) / 1000) as Vec3;
          yield [`${info.mesh} ${JSON.stringify(options)} x${k}`, { mesh: info.mesh, size, axis: info.axis, options }];
        }
      }
    }
  }
  for (const mesh of ["plank", "beam", "pole", "rail", "log", "post", "firewood"]) {
    yield [`${mesh} along x`, { mesh, size: [1.5, 0.1, 0.12], axis: "x" }];
    yield [`${mesh} along y`, { mesh, size: [0.1, 1.5, 0.12], axis: "y" }];
    yield [`${mesh} along z`, { mesh, size: [0.1, 0.12, 1.5], axis: "z" }];
  }
}

const point = (m: PartMesh, i: number): Vec3 => [m.positions[i * 3], m.positions[i * 3 + 1], m.positions[i * 3 + 2]];

/** Problems of a mesh: open edges, wrong winding, bad numbers. */
function inspect(m: PartMesh): string[] {
  const problems = new Set<string>();
  const names = new Map<string, number>();
  const id = (i: number): number => {
    const key = point(m, i).map((v) => Math.round(v * 1e5)).join();
    if (!names.has(key)) names.set(key, names.size);
    return names.get(key)!;
  };
  for (const a of [m.positions, m.normals, m.uvs, m.colors]) if (!a.every(Number.isFinite)) problems.add("number");
  const edges = new Map<string, number>();
  const parent: number[] = [];
  const root = (v: number): number => {
    while (parent[v] !== undefined && parent[v] !== v) v = parent[v];
    return v;
  };
  const triangles: { ids: number[]; volume: number }[] = [];
  for (let t = 0; t < m.indices.length; t += 3) {
    const [i, j, k] = [m.indices[t], m.indices[t + 1], m.indices[t + 2]];
    const [a, b, c] = [point(m, i), point(m, j), point(m, k)];
    const u = b.map((v, x) => v - a[x]);
    const w = c.map((v, x) => v - a[x]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const area = Math.hypot(...n) / 2;
    const ids = [id(i), id(j), id(k)];
    if (area > 1e-7) for (const v of [i, j, k]) if (n[0] * m.normals[v * 3] + n[1] * m.normals[v * 3 + 1] + n[2] * m.normals[v * 3 + 2] < 0) problems.add("normal against winding");
    for (let e = 0; e < 3; e++) {
      const [p, q] = [ids[e], ids[(e + 1) % 3]];
      if (p === q) continue;
      edges.set(`${Math.min(p, q)},${Math.max(p, q)}`, (edges.get(`${Math.min(p, q)},${Math.max(p, q)}`) ?? 0) + (p < q ? 1 : -1));
      parent[root(p)] = root(q);
      parent[root(q)] ??= root(q);
    }
    triangles.push({ ids, volume: (a[0] * n[0] + a[1] * n[1] + a[2] * n[2]) / 6 });
  }
  let open = 0;
  for (const v of edges.values()) if (v !== 0) open++;
  if (open) problems.add(`${open} open edges`);
  const volumes = new Map<number, number>();
  for (const t of triangles) volumes.set(root(t.ids[0]), (volumes.get(root(t.ids[0])) ?? 0) + t.volume);
  for (const v of volumes.values()) if (v < 1e-9) problems.add(`inside out (${v.toExponential(1)})`);
  for (let i = 0; i < m.normals.length; i += 3) if (Math.abs(Math.hypot(m.normals[i], m.normals[i + 1], m.normals[i + 2]) - 1) > 1e-4) problems.add("normal length");
  return [...problems];
}

test("every mesh is closed, faces outwards and has sane numbers", () => {
  const bad: string[] = [];
  for (const [name, def] of definitions()) {
    const problems = inspect(partLibrary.build(def));
    if (problems.length) bad.push(`${name}: ${problems.join(", ")}`);
  }
  assert.deepEqual(bad, []);
});

test("bounding box equals the wanted size, origin at the bottom centre", () => {
  for (const [name, def] of definitions()) {
    const m = partLibrary.build(def);
    for (let c = 0; c < 3; c++) {
      let lo = Infinity;
      let hi = -Infinity;
      for (let i = c; i < m.positions.length; i += 3) {
        lo = Math.min(lo, m.positions[i]);
        hi = Math.max(hi, m.positions[i]);
      }
      const from = c === 1 ? 0 : -def.size[c] / 2;
      assert.ok(Math.abs(lo - from) < 1e-5 && Math.abs(hi - from - def.size[c]) < 1e-5, `${name} axis ${c}: ${lo} to ${hi}`);
    }
    assert.deepEqual(m.size, def.size);
    assert.equal(m.positions.length, m.normals.length);
    assert.equal(m.positions.length, m.colors.length);
    assert.equal((m.positions.length / 3) * 2, m.uvs.length);
    assert.ok(m.indices.every((i) => i < m.positions.length / 3));
    assert.ok(m.colors.every((v) => v >= 0 && v <= 1));
  }
});

test("meshes stay low-poly", () => {
  for (const info of partCatalog) {
    for (let variant = 0; variant < info.variants; variant++) {
      const triangles = partLibrary.build({ mesh: info.mesh, size: info.size, axis: info.axis, options: { variant } }).indices.length / 3;
      assert.ok(triangles >= 4 && triangles <= 620, `${info.mesh}: ${triangles} triangles`);
    }
  }
});

test("building is repeatable and variants differ", () => {
  const library = createPartLibrary();
  for (const info of partCatalog) {
    const build = (variant: number): PartMesh => partLibrary.build({ mesh: info.mesh, size: info.size, axis: info.axis, options: { variant } });
    assert.deepEqual(build(0), build(0));
    for (let v = 1; v < info.variants; v++) assert.notDeepEqual([build(v).positions, build(v).colors], [build(0).positions, build(0).colors], info.mesh);
    const def: PartDef = { mesh: info.mesh, size: info.size, axis: info.axis };
    assert.equal(library.build(def), library.build({ ...def }));
  }
  assert.ok(!partLibrary.has("nonsense") && !partLibrary.has("constructor"));
  assert.throws(() => partLibrary.build({ mesh: "nonsense", size: [1, 1, 1] }), /Unknown part mesh/);
});

test("textures are small, coarse, seamless in value and have several shades", () => {
  for (const name of materialNames) {
    const t = buildTexture(name);
    assert.equal(t.data.length, t.width * t.height * 4);
    const shades = new Set<number>();
    let seam = 0;
    let inner = 0;
    const at = (x: number, y: number): number => t.data[((y % 64) * 64 + (x % 64)) * 4];
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        shades.add(at(x, y));
        const step = Math.abs(at(x + 1, y) - at(x, y)) + Math.abs(at(x, y + 1) - at(x, y));
        if (x === 63 || y === 63) seam += step / 127;
        else inner += step / (63 * 63);
      }
    }
    assert.ok(shades.size >= 3 && shades.size <= 6, `${name}: ${shades.size} shades`);
    assert.ok(seam < inner * 1.8 + 2, `${name}: visible seam ${seam} against ${inner}`);
    assert.ok(materials[name].color.every((v) => v > 0 && v < 1), name);
  }
});

test("the README lists every mesh and material", () => {
  const text = readFileSync(new URL("../../src/parts/README.md", import.meta.url), "utf8");
  for (const info of partCatalog) assert.ok(text.includes(`| \`${info.mesh}\` | [${info.size.join(", ")}] | ${info.axis} | ${info.material} |`), info.mesh);
  for (const name of materialNames) assert.ok(text.includes(`| \`${name}\` |`), name);
});

test("parts of any size are built quickly and fit exactly", () => {
  for (const info of partCatalog) {
    for (const size of [[1000, 1000, 1000], [1000, 1, 1000], [1000, 0.01, 0.01], [0.01, 1000, 0.01]] as Vec3[]) {
      for (const options of [{}, ...Object.entries(OPTIONS[info.mesh] ?? {}).flatMap(([name, values]) => values.map((v) => ({ [name]: v })))]) {
        const m = partLibrary.build({ mesh: info.mesh, size, axis: info.axis, options });
        assert.ok(m.indices.length / 3 <= 20_000, `${info.mesh} ${size}: ${m.indices.length / 3} triangles`);
        assert.ok(m.positions.every(Number.isFinite), info.mesh);
        assert.deepEqual(m.size, size);
      }
    }
  }
});

test("woven panels have no holes, seen from the front", () => {
  const library = createPartLibrary({});
  for (const size of [[1.05, 0.4, 0.13], [0.45, 0.4, 0.13], [1.7, 0.4, 0.13], [1, 1, 0.12]] as const) {
    const { positions: p, indices } = library.build({ mesh: "wattle", size: [...size] });
    let open = 0;
    for (let i = 0; i < 1200; i++) {
      const [x, y] = [(((i % 40) + 0.5) / 40 - 0.5) * size[0], ((Math.floor(i / 40) + 0.5) / 30) * size[1]];
      let covered = false;
      for (let t = 0; t < indices.length && !covered; t += 3) {
        const c = [0, 1, 2].map((k) => [p[indices[t + k] * 3], p[indices[t + k] * 3 + 1]]);
        const side = c.map(([ax, ay], k) => (c[(k + 1) % 3][0] - ax) * (y - ay) - (c[(k + 1) % 3][1] - ay) * (x - ax));
        covered = side.every((v) => v >= 0) || side.every((v) => v <= 0);
      }
      if (!covered) open++;
    }
    assert.ok(open <= 12, `${size.join(" x ")}: ${open} of 1200 points are open`);
  }
});
