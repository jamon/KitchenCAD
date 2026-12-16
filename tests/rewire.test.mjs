import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { decode, encode } from "../src/layout.ts";
import { preparePrediction, predictSeed } from "../src/seed.ts";
import { moveOpening } from "../src/geometry.ts";
import {
  initialPairs,
  followSites,
  keepBelt,
  preparePairs,
  swapPorts,
  removePair,
} from "../src/hutMove.ts";
import { rewire } from "../src/shuffle.ts";
import { addCrossing, gardenSides } from "../src/pair.ts";
import { analyze, freeSites, siteGardens } from "../src/belt.ts";

const load = (name) =>
  decode(
    readFileSync(
      new URL(`../north-pole-${name}.txt`, import.meta.url),
      "utf8",
    ).trim(),
  );
test("9brbiuvu: export the corrected hatch order for the saved example", () => {
  const original = load("9brbiuvu");
  const pairs = [
    { number: 1, input: "1,7", output: "1,6" },
    { number: 2, input: "23,8", output: "23,5" },
    { number: 3, input: "23,6", output: "23,7" },
  ];
  const exported = preparePairs(original, pairs)("9brbiuvu");
  assert.equal(encode(exported), encode(load("9brbiuvu-corrected")));
});

const links = (m, seed) =>
  predictSeed(m, seed).links.map((l) => [String(l.input), String(l.output)]);
test("a single connection request reproduces the measured output swap without captures", () => {
  const m = load("conveyors");
  const next = rewire(m, links(m, "elftest"), "20,8", "20,2");
  assert.equal(encode(next), encode(load("hatch-order-c")));
  assert.equal(encode(m), encode(load("conveyors")));
});
test("add one crossing without losing sites or moving the belt", () => {
  const m = load("conveyors"),
    p = addCrossing(m, "snowtest", ["20,8", "1,6"]);
  const { westCount, eastCount } = gardenSides(p.next);
  assert.deepEqual([westCount, eastCount], [3, 5]);
  assert.deepEqual(p.crossing, { input: [20, 8], output: [1, 6] });
  assert.deepEqual(analyze(p.next).steps, analyze(m).steps);
  assert.ok(m.edges.every((e) => p.next.edges.includes(e)));
  assert.equal(addCrossing(p.next, "snowtest"), undefined);
});
test("moving both ends across kitchen and dining preserves the directed pair before and after finding a seed", () => {
  let m = load("west-only"),
    pairs = initialPairs(m, "snowtest");
  function move(y, target) {
    const index = analyze(m).sites.find((s) => s.hut[1] === y).hatch.index;
    const next = keepBelt(m, moveOpening(m, index, 3, target + 0.5), index);
    pairs = followSites(m, next, pairs);
    m = next;
  }
  move(6, 3);
  move(3, 6);
  move(7, 3);
  assert.deepEqual(pairs, [{ number: 1, input: "1,3", output: "1,6" }]);
  const solve = preparePairs(m, pairs);
  assert.equal(solve("snowtest"), undefined);
  assert.deepEqual(links(solve("hut00001"), "hut00001"), [["1,3", "1,6"]]);
  assert.deepEqual(pairs, [{ number: 1, input: "1,3", output: "1,6" }]);
});
test("swap ports and delete a pair without renumbering the others", () => {
  const m = load("conveyors"),
    pairs = initialPairs(m, "snowtest");
  const swapped = swapPorts(pairs, "20,8", "20,4");
  assert.deepEqual(swapped[2], { number: 3, input: "20,8", output: "20,4" });
  assert.deepEqual(swapped.slice(0, 2), pairs.slice(0, 2));
  const rest = swapped.slice(1),
    next = removePair(m, swapped[0]);
  const code = preparePairs(next, rest)("snowtest");
  assert.deepEqual(
    links(code, "snowtest").sort(),
    rest.map((p) => [p.input, p.output]).sort(),
  );
  assert.deepEqual(
    rest.map((p) => p.number),
    [2, 3],
  );
});
test("west-only garden retains the observed belt and teleport", () => {
  const m = load("west-only");
  const report = analyze(m);
  assert.deepEqual(report.issues, []);
  assert.equal(report.steps.length, 11);
  assert.equal(siteGardens(m).size, 1);
  const free = freeSites(m, report);
  assert.ok(free.has("1,5"));
  assert.ok([...free.keys()].every((key) => key.startsWith("1,")));
  assert.equal(addCrossing(m, "snowtest"), undefined);
  assert.deepEqual(links(m, "snowtest"), [["1,7", "1,6"]]);
});
test("two east columns fit the hut and grabber; one column does not", () => {
  const m = load("cross-garden");
  assert.deepEqual(analyze(m).issues, []);
  assert.deepEqual(links(m, "snowtest"), [
    ["1,7", "1,5"],
    ["20,8", "1,6"],
    ["20,4", "20,6"],
  ]);
  assert.ok(
    analyze({ ...m, w: m.w - 1, tiles: m.tiles.slice(0, -m.h) }).issues.some(
      (i) => i.includes("two tiles"),
    ),
  );
});
test("dense map: every offered rewire preserves openings and delivers the requested direction", () => {
  const m = load("hut-stress-test"),
    before = links(m, "snowtest");
  const points = before.flat();
  let successes = 0;
  for (const a of points)
    for (const b of points) {
      const next = rewire(m, before, a, b);
      if (!next) continue;
      successes++;
      assert.deepEqual(
        next.edges.map(String).sort(),
        m.edges.map(String).sort(),
      );
      assert.ok(links(next, "snowtest").some(([x, y]) => x === a && y === b));
    }
  assert.ok(successes >= 14 * 13);
  assert.equal(rewire(m, before, "1,1", "20,2"), undefined);
});
test("repeated seed search uses the same order as a fresh prediction", () => {
  const m = load("hut-stress-test"),
    predict = preparePrediction(m);
  for (const s of ["hut00001", "hut00008", "snowtest"])
    assert.deepEqual(predict(s), predictSeed(m, s));
  assert.throws(() => predict(""), /lowercase/);
});
