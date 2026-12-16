import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { decode, encode } from "../src/layout.ts";
import { analyze } from "../src/belt.ts";
import { singlePair, pairChoices, planPair } from "../src/pair.ts";
const sample = (name) =>
  decode(readFileSync(new URL(`../${name}.txt`, import.meta.url), "utf8"));
const m = sample("north-pole-conveyors");
test("single-pair plan survives export and preserves the belt, doors and rooms", () => {
  for (const map of [m, sample("north-pole-hut-stress-test")]) {
    const { left, right } = pairChoices(map);
    assert.equal(left[0].type, 2);
    assert.equal(right[0].type, 3);
    const plan = planPair(map, right[0], left[0]);
    assert.equal(plan.removed - plan.added, analyze(map).sites.length - 2);
    const next = decode(encode(plan.next)),
      r = analyze(next),
      pair = singlePair(next, r);
    assert.deepEqual(pair.input.hut, right[0].hut);
    assert.deepEqual(pair.output.hut, left[0].hut);
    assert.deepEqual(r.steps, analyze(map).steps);
    assert.deepEqual(next.tiles, map.tiles);
    assert.deepEqual(
      next.edges.filter((e) => e[4] !== 2),
      map.edges.filter((e) => e[4] !== 2),
    );
  }
});
test("multiple huts and two same-side huts do not imply a known match", () => {
  assert.equal(singlePair(m, analyze(m)), undefined);
  const leftOnly = { ...m, edges: m.edges.filter((e) => e[0] !== 18) };
  assert.equal(analyze(leftOnly).sites.length, 2);
  assert.equal(singlePair(leftOnly, analyze(leftOnly)), undefined);
  const { left } = pairChoices(m);
  assert.equal(planPair(m, left[0], left[1]), undefined);
});
