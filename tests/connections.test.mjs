import test from "node:test";
import assert from "node:assert/strict";
import { analyze } from "../src/belt.ts";
import { connections, connect, northPole } from "../src/connections.ts";
import { encode, decode } from "../src/layout.ts";

// A hand-painted west garden, no east garden or pre-existing belt hatches.
const bare = northPole({
  w: 12,
  h: 10,
  rooms: [
    [1, 3],
    [2, 2],
    [3, 4],
  ],
  tiles: Array.from({ length: 120 }, (_, i) =>
    i < 30 ? 3 : i % 10 < 5 ? 2 : 1,
  ),
  edges: [
    [6, -1, 6, 0, 3],
    [6, 4, 6, 5, 1],
  ],
});
test("auto-connect adds two hatches to an unconnected hand-drawn garden", () => {
  const info = connections(bare);
  assert.equal(info.starts.length, 5);
  assert.equal(info.ends.length, 5);
  const after = decode(encode(info.proposal));
  assert.deepEqual(after.edges.slice(2), bare.edges);
  assert.deepEqual(after.tiles, bare.tiles);
  const r = analyze(after);
  assert.equal(r.steps.length, 14);
  assert.deepEqual(r.issues, []);
});
test("manual endpoints on bare walls preserve doors and can be changed by promoting an existing hatch", () => {
  const map = { ...bare, edges: [...bare.edges, [2, 7, 3, 7, 1]] };
  const info = connections(map);
  assert.equal(info.starts.length, 4);
  const a = connect(
    map,
    info.starts.find((h) => h.inside[1] === 8),
  );
  assert.equal(connections(a).proposal.edges.length, map.edges.length + 2);
  const b = connect(
    a,
    connections(a).ends.find((h) => h.inside[1] === 2),
  );
  const r = analyze(b);
  assert.equal(r.steps.length, 11);
  assert.deepEqual(b.edges.slice(2), map.edges);
  assert.equal(connect(b, r.starts[0]).edges.length, b.edges.length);
});
test("no automatic connection across an unrelated room or on another setting", () => {
  assert.equal(
    connections({ ...bare, setting: 206822591 }).proposal,
    undefined,
  );
  const wrong = {
    ...bare,
    tiles: bare.tiles.map((v, i) => (i < 30 && i % 10 < 5 ? 2 : v)),
  };
  const info = connections(wrong);
  assert.equal(info.proposal, undefined);
  assert.match(info.reason, /three-tile-wide|dining/);
});
