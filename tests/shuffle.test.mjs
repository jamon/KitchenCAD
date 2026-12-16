import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { calibrate } from "../src/shuffle.ts";
import { decode, encode } from "../src/layout.ts";
const code = (name) =>
  readFileSync(
    new URL(`../north-pole-${name}.txt`, import.meta.url),
    "utf8",
  ).trim();
// Reduced from the first elftest captures. World origin corresponds to editor (11,5).
const sites = [
  [-10, 1],
  [-10, 2],
  [9, 1],
  [9, 3],
  [9, -3],
  [9, -1],
].map(([x, z], i) => ({ x, z, role: i % 2 ? "input" : "output" }));
const meta = { schema: 1, session: "A", gameModule: "1.6.0-D709" };
const data = { seed: "elftest", seedInt: -121017284, sites };
const hq = {
  ...meta,
  stage: "generation",
  data: { ...data, designerText: code("conveyors") },
};
const run = {
  ...meta,
  stage: "restaurant",
  data: {
    ...data,
    errors: [],
    unmatched: [],
    pairs: [1, 3, 5].map((i) => ({ input: sites[i], output: sites[i - 1] })),
  },
};
test("A-only calibration predicts measured B links and reproduces its exact code", () => {
  const c = calibrate(hq, run);
  const wanted = [
    ["1,7", "1,6"],
    ["20,8", "20,4"],
    ["20,6", "20,2"],
  ];
  assert.deepEqual(c.predict(decode(code("hatch-order-b"))), wanted);
  assert.equal(encode(c.solve(wanted)), code("hatch-order-b"));
});
test("output-only swap retains roles; cross-side requests and geometry changes are rejected", () => {
  const c = calibrate(hq, run);
  assert.equal(
    encode(
      c.solve([
        ["1,7", "1,6"],
        ["20,8", "20,2"],
        ["20,4", "20,6"],
      ]),
    ),
    code("hatch-order-c"),
  );
  assert.throws(
    () =>
      c.solve([
        ["1,7", "20,6"],
        ["20,8", "1,6"],
        ["20,4", "20,2"],
      ]),
    /boundaries/,
  );
  assert.throws(() => c.predict({ ...c.base, profile: 1 }), /differs/);
  assert.throws(
    () => calibrate(hq, { ...run, data: { ...run.data, seedInt: 0 } }),
    /same session/,
  );
  assert.throws(
    () =>
      calibrate(hq, {
        ...run,
        data: { ...run.data, pairs: run.data.pairs.slice(1) },
      }),
    /disagree/,
  );
});
