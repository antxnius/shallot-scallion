<!-- SPDX-License-Identifier: LicenseRef-MITNC-1.1 -->
<!-- Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE -->

# Building together over a network

A fence with a hundred parts is one message of about 100 bytes. Only the **placement** is sent:

```ts
{ kit, kitVersion, kitHash, shape, params, seed }
```

Every computer makes the parts from it, and gets the same ones.

1. The **client** shows a preview and sends the placement as a wish.
2. The **server** checks it, decides, gives it an id and stores it.
3. **All clients** receive it and generate the parts.

Never send parts or positions, and never let the client decide what it costs.

## Client: preview and wish

```ts
import { Collection, encodePlacement } from "@antxnius/scallion";
import { builtinKits } from "@antxnius/scallion/kits";

const collection = new Collection({ kits: builtinKits, terrain });

// While dragging: only local, nothing is sent.
collection.set("preview", placement);
show(collection.update());

// On release:
send({ type: "build", data: encodePlacement(placement) }); // Uint8Array
```

`toShareCode(placement)` gives the same as text, if your connection cannot carry bytes.

## Server: check and decide

```ts
import { ScallionError, Collection, cost, decodePlacement, generatePlacement, matchKit, prepareKit } from "@antxnius/scallion";
import { builtinKits } from "@antxnius/scallion/kits";

const kits = new Map(builtinKits.map((kit) => [kit.id, prepareKit(kit)])); // once
// Stricter than the defaults: what a single player may build in one go.
const limits = { maxPoints: 64, maxDimension: 60, maxInstances: 3000, maxVertices: 40000, maxSteps: 60000 };

function onBuild(player, data) {
  if (!player.mayBuildNow()) return refuse("too fast"); // limit the rate before doing any work

  const decoded = decodePlacement(data, limits); // never throws, treats the data as hostile
  if (!decoded.ok) return refuse(decoded.errors[0].message);
  const placement = decoded.value;

  const kit = kits.get(placement.kit);
  if (!kit || matchKit(kit, placement) !== "same") return refuse("other version of the game");

  let layout;
  try {
    layout = generatePlacement(kit, placement, { terrain, limits });
  } catch (e) {
    if (!(e instanceof ScallionError)) throw e;
    return refuse(e.message);
  }
  if (!layout.bounds) return refuse("nothing to build");
  if (layout.warnings.some((w) => w.code.startsWith("limit-"))) return refuse("too large");

  // The rules of your game. All of them use the server's own data.
  if (!inReach(player, layout.bounds)) return refuse("too far away");
  if (!isFree(layout.colliders)) return refuse("something is in the way");
  const price = cost(layout, kit).resources; // e.g. { wood: 14.5 }
  if (!player.pay(price)) return refuse("not enough material");

  const id = nextId();
  store(id, placement);
  broadcast({ type: "built", id, data });
}
```

Send the bytes that were checked, not a layout. Removing works the same way: the client sends the id, the
server decides, everybody calls `collection.remove(id)`.

## All clients: generate

```ts
function onBuilt({ id, data }) {
  const decoded = decodePlacement(data);
  if (!decoded.ok) return report(decoded.errors);
  collection.set(id, decoded.value); // throws if the kit differs
  show(collection.update());
}
```

A player who joins later gets the list of all `{ id, data }` and does the same. Save games hold this list
too. With hundreds of structures, call `update()` after every few of them to keep the picture moving.

## Roads

Roads join where they meet, so one new road can change its neighbours. The server works that out for all roads at
once and sends the placements that changed:

```ts
import { joinRoads } from "@antxnius/scallion/project";

const joined = joinRoads(roads, kits, terrain); // after every road that is added, changed or removed
joined.forEach((placement, i) => {
  if (JSON.stringify(placement.shape) !== JSON.stringify(roads[i].shape)) collection.set(ids[i], placement);
});
```

`roads` are all placements in an order that stays the same. Junctions they already have are ignored and worked out
again. `placeProject()` and `loadProject()` have joined the roads of a file already.

A message holds at most 16384 bytes, and junctions count: one road can carry about 50 of them, then `encodePlacement()`
and `toShareCode()` throw. Divide such a road into several, end to end. Or send the placement without `shape.joins`, which
is short, and let every computer call `joinRoads()` itself.

## What has to be equal everywhere

| | If not |
|---|---|
| Kits (id, version **and** content) | `kitHash` differs, `matchKit` and `Collection` refuse. |
| Terrain, to the last bit | Parts stand at different heights. **Nobody notices by itself.** |
| Limits, where they are reached | Different parts are missing. Refuse such structures, as above. |

Compute the terrain from integers or with `dmath` from this package. `Math.sin` and friends may give
slightly different results in different browsers.

To find differences during development, let clients send `layout.hash` now and then and compare it on the
server. Players can lie about it, so use it for finding faults and not as protection against cheating.

## With Shallot

The example in [shallot](shallot) is single player. In a multiplayer game the server owns the entities:

- The wish is an intent of the client. The share code (text) is the easiest form.
- The answer is one replicated entity per structure whose component holds the share code in a `text(...)`
  field. Creating or destroying this entity is the message to all clients.
- On clients a system watches these entities, fills the `Collection` and hands its changes to
  `ShallotStructures`. The part entities are local and must not be replicated.
- On the server only colliders are needed, if at all. The adapter always creates meshes, so build the
  bodies there from `layout.colliders`.

This section describes a design. It has not been tried out in a running Shallot multiplayer game.
