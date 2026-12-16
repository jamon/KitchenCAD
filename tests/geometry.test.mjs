import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { decode, encode, tile } from "../src/layout.ts";
import {
  background,
  corners,
  deleteRoom,
  moveOpening,
  moveRoom,
  resizeRoom,
  wallsOf,
  segments,
} from "../src/geometry.ts";
import { analyze } from "../src/belt.ts";
const m = decode(
  readFileSync(new URL("../north-pole-conveyors.txt", import.meta.url), "utf8"),
);
test("move dining off the exterior wall, fill behind it and keep the entrance outside", () => {
  const fill = background(m, 2);
  assert.equal(fill, 1);
  const next = decode(encode(moveRoom(m, 2, [0, 1], fill)));
  assert.equal(tile(next, 7, 0), 1);
  assert.equal(tile(next, 7, 5), 2);
  assert.deepEqual(next.edges[0], m.edges[0]);
  assert.deepEqual(next.edges[1], [7, 5, 7, 6, 1]);
  assert.equal(analyze(next).steps.length, 10);
  assert.deepEqual(analyze(next).issues, []);
  assert.throws(() => moveRoom(m, 2, [-1, 0], fill), /in the way/);
  assert.throws(() => moveRoom(m, 2, [0, -1], fill), /Outside/);
  assert.equal(tile(moveRoom(m, 2, [1, 0], 0), 3, 0), 0);
});
test("an auto background is created only when needed and never paints existing voids", () => {
  const one = {
    ...m,
    w: 4,
    h: 1,
    rooms: [[1, 2]],
    tiles: [1, 1, 0, 0],
    edges: [],
  };
  const moved = moveRoom(one, 1, [1, 0], background(one, 1));
  assert.deepEqual(moved.tiles, [2, 1, 1, 0]);
  assert.deepEqual(moved.rooms, [
    [1, 2],
    [2, 1],
  ]);
});
test("corner drag moves attached doors and straight-wall edit updates both rooms", () => {
  const walls = wallsOf(m, 2),
    c = corners(walls).find((c) => String(c.at) === "14,5");
  const next = resizeRoom(m, 2, walls, c.walls, [1, 1], 1);
  assert.equal(next.tiles.filter((v) => v === 2).length, 72);
  assert.deepEqual(next.edges[1], [7, 5, 7, 6, 1]);
  assert.deepEqual(next.edges[2], [14, 2, 15, 2, 1]);
  const side = walls.find((w) => w.axis === 0 && w.line === 14);
  const shrunk = resizeRoom(m, 2, walls, [side], [-1, 0], 1);
  assert.equal(tile(shrunk, 13, 1), 1);
  assert.equal(tile(shrunk, 12, 1), 2);
  assert.throws(() => resizeRoom(m, 2, walls, [side], [-11, 0], 1), /collapse/);
});
test("a T junction limits the swept strip to one neighbour, and a step can flatten", () => {
  const map = {
    ...m,
    w: 4,
    h: 4,
    tiles: [1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 3, 3, 2, 2, 3, 3],
    edges: [],
  };
  const walls = wallsOf(map, 1),
    spans = segments(map, walls).filter((w) => w.axis === 0 && w.line === 2);
  assert.equal(spans.length, 2);
  const l = resizeRoom(map, 1, walls, [spans[0]], [1, 0], 2);
  assert.deepEqual(l.tiles.slice(8, 12), [1, 1, 3, 3]);
  const next = wallsOf(l, 1),
    step = next.find((w) => w.axis === 0 && w.line === 2);
  assert.deepEqual(
    resizeRoom(l, 1, next, [step], [1, 0], 2).tiles.slice(8, 12),
    [1, 1, 1, 1],
  );
});
test("deletion fills even with the empty-space move option and when no other room remains", () => {
  const removed = deleteRoom(m, 2, 0);
  assert.ok(!removed.tiles.includes(0));
  const last = {
    ...m,
    tiles: m.tiles.map(() => 2),
    rooms: [[2, 2]],
    edges: [],
  };
  const next = deleteRoom(last, 2);
  assert.ok(
    next.tiles.every((id) => id === next.rooms[0][0] && id !== 0 && id !== 2),
  );
});
test("moving or deleting the first hatch recalculates garden placements", () => {
  const moved = moveOpening(m, 3, 3, 9.5);
  assert.equal(analyze(moved).steps.length, 12);
  assert.throws(() => moveOpening(m, 3, 3, 7.5), /already/);
  const removed = deleteRoom(m, 2, 1);
  assert.ok(!removed.tiles.includes(2));
  assert.equal(removed.edges.length, 7);
  assert.equal(analyze(removed).steps.length, 0);
});
