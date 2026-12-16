import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { decode } from "../src/layout.ts";
import { predictSeed, seedInt } from "../src/seed.ts";

const layout = (name) =>
  decode(
    readFileSync(
      new URL(`../north-pole-${name}.txt`, import.meta.url),
      "utf8",
    ).trim(),
  );
test("seed hashes match captured game integers", () => {
  assert.equal(seedInt("elftest"), -121017284);
  assert.equal(seedInt("46rx4bxq"), -1030161096);
});
test("snowtest: reproduce 13 restaurant targets with mixed kitchen and dining hatches", () => {
  const p = predictSeed(layout("hut-stress-test"), "snowtest");
  assert.equal(p.draws, 284);
  const west = [[8, 10], [5, 6], [1, 14], [4, 2], [7, 11], [12, 9]];
  const east = [[7, 12], [1, 3], [8, 10], [2, 11], [14, 5], [4, 13], [6, 9]];
  const links = (x, rows) => rows.map(([a, b]) => ({ input: [x, a], output: [x, b] }));
  assert.deepEqual(p.links, [...links(1, west), ...links(20, east)]);
});
for (const [name, seed, rows] of [
  ["conveyors", "elftest", [6, 7, 6, 8, 2, 4]],
  ["conveyors", "46rx4bxq", [7, 6, 4, 2, 8, 6]],
  ["hatch-order-b", "elftest", [6, 7, 4, 8, 2, 6]],
  ["hatch-order-c", "elftest", [6, 7, 2, 8, 6, 4]],
  ["conveyors", "snowtest", [7, 6, 2, 6, 8, 4]],
])
  test(`${name} ${seed}: reproduce observed hut positions without a capture`, () => {
    const p = predictSeed(layout(name), seed);
    assert.equal(p.draws, 227);
    assert.deepEqual(
      p.order,
      rows.map((y, i) => [i < 2 ? 1 : 20, y]),
    );
  });
