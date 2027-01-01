// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Kit } from "../core/types.ts";
import { prepareKit } from "../core/validate.ts";
import type { PreparedKit } from "../core/validate.ts";

export type AnyKit = Kit | PreparedKit;

const prepared = new WeakMap<object, PreparedKit>();

/** Validated kits are cached by object, as generation needs them many times a second. */
export function ready(kit: AnyKit): PreparedKit {
  let p = prepared.get(kit);
  if (!p) {
    p = prepareKit(kit);
    prepared.set(kit, p);
  }
  return p;
}

/** Kits by id. The given ones win over the own ones of a project, which cannot replace them. */
export function kitTable(given: Iterable<AnyKit>, own: readonly Kit[] = []): Map<string, AnyKit> {
  const out = new Map<string, AnyKit>();
  for (const kit of given) out.set("root" in kit ? kit.id : kit.kit.id, kit);
  for (const kit of own) if (!out.has(kit.id)) out.set(kit.id, kit);
  return out;
}
