// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import { ScallionError, unwrap } from "./check.ts";
import { addCost, cost, emptyCost, pickPart } from "./query.ts";
import type { Cost, Hit, Ray } from "./query.ts";
import type { Kit, Layout, LayoutPart, Limits, Placement, Terrain } from "./types.ts";
import { prepareKit } from "./validate.ts";
import type { PreparedKit } from "./validate.ts";
import { createPlacement, generatePlacement, matchKit, validatePlacement } from "./wire.ts";

export type LayoutChange = {
  /** Parts whose instances were added, removed or moved. */
  parts: string[];
  meshes: boolean;
  colliders: boolean;
};

export type CollectionChanges = {
  added: { id: string; layout: Layout }[];
  changed: { id: string; layout: Layout; previous: Layout; change: LayoutChange }[];
  removed: { id: string; previous: Layout }[];
  /** Placements that could not be generated. They keep their previous state. */
  failed: { id: string; error: ScallionError }[];
};

export type CollectionOptions = {
  kits: Iterable<Kit | PreparedKit>;
  terrain?: Terrain;
  limits?: Partial<Limits>;
  /** Largest number of placements. Default 10000. */
  maxPlacements?: number;
};

function sameArray(a: ArrayLike<number>, b: ArrayLike<number>): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function samePart(a: LayoutPart, b: LayoutPart): boolean {
  return sameArray(a.positions, b.positions) && sameArray(a.rotations, b.rotations) && sameArray(a.scales, b.scales) && sameArray(a.tints, b.tints);
}

/** What differs between two layouts of the same kit. */
export function diffLayouts(before: Layout, after: Layout): LayoutChange {
  const names = new Set([...before.parts, ...after.parts].map((p) => p.part));
  const find = (l: Layout, name: string): LayoutPart | undefined => l.parts.find((p) => p.part === name);
  const parts = [...names].filter((name) => {
    const a = find(before, name);
    const b = find(after, name);
    return !a || !b || !samePart(a, b);
  });
  const meshes =
    before.meshes.length !== after.meshes.length ||
    before.meshes.some((m, i) => {
      const n = after.meshes[i];
      return m.material !== n.material || !sameArray(m.positions, n.positions) || !sameArray(m.colors, n.colors) || !sameArray(m.uvs, n.uvs) || !sameArray(m.indices, n.indices);
    });
  const flat = (l: Layout): number[] => l.colliders.flatMap((c) => [...c.center, ...c.half, ...c.rotation, c.walkable ? 1 : 0]);
  return { parts, meshes, colliders: !sameArray(flat(before), flat(after)) };
}

/**
 * Many placements at once. Add, change and remove them freely, then call update() to generate
 * what is needed and learn what changed since the last call.
 */
export class Collection {
  private readonly kits = new Map<string, PreparedKit>();
  private readonly placements = new Map<string, Placement>();
  private readonly layouts = new Map<string, Layout>();
  private readonly dirty = new Set<string>();
  private terrain: Terrain | undefined;
  private readonly limits: Partial<Limits> | undefined;
  private readonly maxPlacements: number;

  constructor(options: CollectionOptions) {
    for (const kit of options.kits) this.addKit(kit);
    this.terrain = options.terrain;
    this.limits = options.limits;
    this.maxPlacements = options.maxPlacements ?? 10000;
  }

  /** Add a kit or replace the one with the same id. */
  addKit(kit: Kit | PreparedKit): PreparedKit {
    const ready = prepareKit(kit);
    this.kits.set(ready.kit.id, ready);
    for (const [id, p] of this.placements) if (p.kit === ready.kit.id) this.dirty.add(id);
    return ready;
  }

  kit(id: string): PreparedKit | undefined {
    return this.kits.get(id);
  }

  get size(): number {
    return this.placements.size;
  }

  ids(): string[] {
    return [...this.placements.keys()];
  }

  /** Add or replace a placement. Throws ScallionError if it is not valid or does not fit the kit. */
  set(id: string, placement: Placement): void {
    const clean = unwrap("invalid placement", validatePlacement(placement, this.limits));
    const kit = this.kits.get(clean.kit);
    if (!kit) throw new ScallionError("unknown kit", [{ path: "kit", message: `no kit "${clean.kit}" is loaded` }]);
    if (matchKit(kit, clean) !== "same") {
      throw new ScallionError("kit mismatch", [{ path: "kit", message: `placement uses ${clean.kitVersion} (${clean.kitHash}), loaded is ${kit.kit.version} (${kit.hash})` }]);
    }
    if (!this.placements.has(id) && this.placements.size >= this.maxPlacements) {
      throw new ScallionError("too many placements", [{ path: "", message: `at most ${this.maxPlacements}` }]);
    }
    this.placements.set(id, clean);
    this.dirty.add(id);
  }

  /** Change shape, params or seed of an existing placement. Given params replace single values. */
  change(id: string, change: Partial<Pick<Placement, "shape" | "params" | "seed">>): void {
    const old = this.placements.get(id);
    if (!old) throw new ScallionError("unknown placement", [{ path: "", message: `no placement "${id}"` }]);
    const kit = this.kits.get(old.kit)!;
    this.set(id, createPlacement(kit, change.shape ?? old.shape, { seed: change.seed ?? old.seed, params: { ...old.params, ...change.params }, limits: this.limits }));
  }

  remove(id: string): boolean {
    this.dirty.add(id);
    return this.placements.delete(id);
  }

  clear(): void {
    for (const id of this.ids()) this.remove(id);
  }

  get(id: string): Placement | undefined {
    return this.placements.get(id);
  }

  /** Layout as of the last update(). */
  layout(id: string): Layout | undefined {
    return this.layouts.get(id);
  }

  /** Replace the terrain. Everything is generated again, but only real changes are reported. */
  setTerrain(terrain: Terrain | undefined): void {
    this.terrain = terrain;
    for (const id of this.placements.keys()) this.dirty.add(id);
  }

  /** The terrain changed inside this rectangle [minX, minZ, maxX, maxZ]. */
  touch(minX: number, minZ: number, maxX: number, maxZ: number): void {
    for (const id of this.placements.keys()) {
      const b = this.layouts.get(id)?.bounds;
      if (!b || (b.min[0] <= maxX && b.max[0] >= minX && b.min[2] <= maxZ && b.max[2] >= minZ)) this.dirty.add(id);
    }
  }

  /** Generate what is out of date and report the differences since the last call. */
  update(): CollectionChanges {
    const out: CollectionChanges = { added: [], changed: [], removed: [], failed: [] };
    for (const id of this.dirty) {
      const placement = this.placements.get(id);
      const previous = this.layouts.get(id);
      if (!placement) {
        if (previous) out.removed.push({ id, previous });
        this.layouts.delete(id);
        continue;
      }
      let layout: Layout;
      try {
        layout = generatePlacement(this.kits.get(placement.kit)!, placement, { terrain: this.terrain, limits: this.limits });
      } catch (e) {
        if (!(e instanceof ScallionError)) throw e;
        out.failed.push({ id, error: e });
        continue;
      }
      // Also when nothing visible changed: the layout carries the current shape, params and seed.
      this.layouts.set(id, layout);
      if (previous?.hash === layout.hash) continue;
      if (!previous) out.added.push({ id, layout });
      else out.changed.push({ id, layout, previous, change: diffLayouts(previous, layout) });
    }
    this.dirty.clear();
    return out;
  }

  /** The nearest hit over all layouts. */
  pick(ray: Ray): (Hit & { id: string }) | null {
    let best: (Hit & { id: string }) | null = null;
    for (const [id, layout] of this.layouts) {
      const hit = pickPart(layout, best ? { ...ray, maxDistance: best.distance } : ray);
      if (hit) best = { ...hit, id };
    }
    return best;
  }

  /** Cost of everything as of the last update(). */
  cost(): Cost {
    const sum = emptyCost();
    for (const [id, layout] of this.layouts) addCost(sum, cost(layout, this.kits.get(this.placements.get(id)?.kit ?? layout.kit)));
    return sum;
  }
}
