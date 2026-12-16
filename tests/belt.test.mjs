import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { decode, encode, first, parse, payload } from "../src/layout.ts";
import { analyze, freeSites, route } from "../src/belt.ts";
const read = (name) =>
  decode(readFileSync(new URL(`../${name}.txt`, import.meta.url), "utf8"));
const north = read("north-pole-conveyors"),
  dense = read("north-pole-hut-stress-test");
test("all four real codes preserve room IDs, tile order, feature order and directions", () => {
  for (const m of [
    north,
    dense,
    read("elf-banquet"),
    read("banquet-hall-control"),
  ])
    assert.deepEqual(decode(encode(m)), m);
  assert.equal(analyze(read("elf-banquet")).steps.length, 0);
  assert.throws(() => parse(payload(north).replace("3.30", "3.999999999")));
});
test("the working 22 × 10 example turns at the west edge and three tiles out from dining", () => {
  const r = analyze(north);
  assert.deepEqual(r.issues, []);
  assert.equal(r.sites.length, 6);
  assert.deepEqual(
    r.steps.map((s) => s.at),
    [
      [2, 8],
      [1, 8],
      [0, 8],
      [0, 7],
      [0, 6],
      [0, 5],
      [0, 4],
      [0, 3],
      [0, 2],
      [1, 2],
      [2, 2],
    ],
  );
  assert.deepEqual(r.steps[2].direction, [0, -1]);
  assert.deepEqual(r.steps[8].direction, [1, 0]);
});
test("feature reordering alone selects both endpoints after a game code round trip", () => {
  const r = analyze(dense);
  assert.equal(r.sites.length, 26);
  assert.equal(r.steps.length, 15);
  const a = first(dense, r.starts.find((h) => h.inside[1] === 11).index);
  const b = first(a, analyze(a).ends.find((h) => h.inside[1] === 5).index);
  const next = decode(encode(b)),
    preview = analyze(next);
  assert.deepEqual(next.tiles, dense.tiles);
  assert.deepEqual([...next.edges].sort(), [...dense.edges].sort());
  assert.deepEqual(preview.steps[0].at, [2, 11]);
  assert.deepEqual(preview.steps.at(-1).at, [2, 5]);
  assert.equal(preview.sites.length, 26);
});
test("adding a site writes a real hatch, leaves the belt intact and flags an unpaired site", () => {
  const r = analyze(north),
    options = freeSites(north, r);
  assert.ok(options.size > 0);
  assert.ok(!options.has("1,8"));
  assert.ok(!options.has("1,2"));
  for (const [key, edge] of options) {
    const next = decode(encode({ ...north, edges: [...north.edges, edge] }));
    const after = analyze(next);
    assert.deepEqual(after.steps, r.steps);
    assert.equal(after.sites.length, 7);
    assert.ok(after.sites.some((s) => String(s.hut) === key));
    assert.match(after.issues.join(" "), /unpaired/);
  }
});
test("missing endpoint and the 100-iteration cap are distinct failures", () => {
  const m = {
    ...north,
    edges: north.edges.filter((e) => e[0] !== 2 || e[1] !== 2),
  };
  assert.match(analyze(m).issues.join(" "), /dining/);
  const r = route(
    { inside: [3, 199], outside: [2, 199] },
    { inside: [3, 0], outside: [2, 0] },
    { left: 0, right: 21, bottom: 0, top: 199 },
  );
  assert.equal(r.complete, false);
  assert.equal(r.steps.length, 99);
});
