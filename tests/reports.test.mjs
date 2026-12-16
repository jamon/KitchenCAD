import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { summarize } from "../companion/reports.mjs";
const code = readFileSync(
  new URL("../north-pole-conveyors.txt", import.meta.url),
  "utf8",
).trim();
const sites = [
  { x: -10, z: 2, role: "input" },
  { x: -10, z: 1, role: "output" },
  { x: 9, z: 3, role: "input" },
  { x: 9, z: 1, role: "output" },
];
const base = {
  schema: 1,
  session: "session1",
  gameModule: "game",
  stage: "generation",
  utc: "01",
  data: { seed: "abc", seedInt: 123, designerText: code, sites },
};
function restaurant(utc, a, b) {
  return {
    ...base,
    stage: "restaurant",
    utc,
    data: {
      seed: "abc",
      seedInt: 123,
      sites: sites.slice().reverse(),
      pairs: [
        { input: sites[0], output: sites[a] },
        { input: sites[2], output: sites[b] },
      ],
      errors: [],
      unmatched: [],
    },
  };
}
test("synthetic reports: match reordered roles, translate coordinates, distinguish changed targets", () => {
  const text = summarize([
    base,
    restaurant("02", 1, 3),
    restaurant("03", 1, 3),
    restaurant("04", 3, 1),
  ]).join("\n");
  assert.match(text, /IN \(1, 7\) → OUT \(20, 6\)/);
  assert.match(text, /same roles, same links/);
  assert.match(text, /same roles, DIFFERENT links/);
});
test("synthetic reports: never assign a design when the seed is absent or two codes match", () => {
  const r = restaurant("03", 1, 3);
  const other = {
    ...base,
    utc: "02",
    data: { ...base.data, designerText: "other" },
  };
  assert.match(
    summarize([base, other, r]).join("\n"),
    /no unique HQ match · game x,z/,
  );
  r.data.seedInt = null;
  assert.match(summarize([base, r]).join("\n"), /no unique HQ match/);
});
