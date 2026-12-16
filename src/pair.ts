import { analyze, bounds, freeSites } from "./belt.ts";
import { tile, type Edge, type Layout, type Point } from "./layout.ts";
import { wallKey } from "./geometry.ts";
import { predictSeed } from "./seed.ts";
import { rewire, type Link } from "./shuffle.ts";

// Alternating slots cross the side boundary only when the west count is odd.
export function gardenSides(m: Layout) {
  const b = bounds(m);
  const west = b && tile(m, b.left, Math.ceil((b.bottom + b.top) / 2));
  const sides = new Map(
    analyze(m).sites.map((s) => [
      String(s.hut),
      tile(m, ...s.hatch.outside) === west ? "west" : "east",
    ]),
  );
  const westCount = [...sides.values()].filter((s) => s === "west").length;
  return { sides, westCount, eastCount: sides.size - westCount };
}

// Add exactly one free hatch on each side without removing any existing sites.
// Choose the new crossing from the resulting shuffle, or target two existing huts.
export function addCrossing(m: Layout, seed: string, wanted?: Link) {
  const report = analyze(m),
    b = bounds(m);
  if (
    !b ||
    report.issues.length ||
    !report.steps.length ||
    gardenSides(m).westCount % 2
  )
    return;
  const west = tile(m, b.left, Math.ceil((b.bottom + b.top) / 2));
  const free = [...freeSites(m, report).values()];
  // One candidate per side and interior type suffices: slot compatibility
  // depends on type, not on which row supplies the extra hatch.
  const candidate = (left: boolean) => {
    const types = new Map(m.rooms),
      edges = new Map<number, Edge>();
    for (const edge of free) {
      const [x, y, u, v] = edge;
      if ((tile(m, x, y) === west) === left)
        edges.set(types.get(tile(m, u, v))!, edge);
    }
    return [...edges.values()];
  };
  const left = candidate(true),
    right = candidate(false);
  for (const l of left)
    for (const r of right) {
      const expanded = { ...m, edges: [...m.edges, l, r] };
      const after = analyze(expanded);
      if (after.issues.length || after.sites.length !== report.sites.length + 2)
        continue;
      const links: Link[] = predictSeed(expanded, seed).links.map((p) => [
        String(p.input),
        String(p.output),
      ]);
      const next = wanted ? rewire(expanded, links, ...wanted) : expanded;
      if (!next) continue;
      const { sides } = gardenSides(next);
      const crossing = predictSeed(next, seed).links.find(
        (p) =>
          sides.get(String(p.input)) === "east" &&
          sides.get(String(p.output)) === "west",
      );
      if (
        crossing &&
        (!wanted ||
          (String(crossing.input) === wanted[0] &&
            String(crossing.output) === wanted[1]))
      )
        return { next, crossing, added: [l, r] };
    }
}

type Report = ReturnType<typeof analyze>;
export type Choice = {
  hut: Point;
  edge: Edge;
  type: number;
  existing: boolean;
};

// AddSheds runs west first, with the output flag initially true. The shuffle
// cannot change roles if each side contributes exactly one placeholder.
export function singlePair(m: Layout, r: Report) {
  if (r.sites.length !== 2 || r.issues.length || !r.steps.length) return;
  const b = bounds(m)!;
  const y = Math.ceil((b.bottom + b.top) / 2);
  const [output, input] = r.sites;
  if (
    tile(m, ...output.hatch.outside) !== tile(m, b.left, y) ||
    tile(m, ...input.hatch.outside) !== tile(m, b.right, y)
  )
    return;
  return { input, output };
}

export function pairChoices(m: Layout) {
  const original = analyze(m);
  const removed = new Set(original.sites.map((s) => s.hatch.index));
  const base = { ...m, edges: m.edges.filter((_, i) => !removed.has(i)) };
  const clean = analyze(base);
  const b = bounds(base);
  const left: Choice[] = [],
    right: Choice[] = [];
  if (!b || !clean.steps.length || clean.issues.length || clean.sites.length)
    return { left, right };
  const west = tile(m, b.left, Math.ceil((b.bottom + b.top) / 2));
  const types = new Map(m.rooms);
  const existing = new Set(
    original.sites.map((s) => wallKey(m.edges[s.hatch.index])),
  );
  for (const [key, edge] of freeSites(base, clean)) {
    const [x, y, u, v] = edge;
    const list = tile(m, x, y) === west ? left : right;
    list.push({
      hut: key.split(",").map(Number) as Point,
      edge,
      type: types.get(tile(m, u, v))!,
      existing: existing.has(wallKey(edge)),
    });
  }
  // Prefer a kitchen input and dining output, reusing openings where possible.
  for (const list of [left, right]) {
    const preferred = list === left ? 2 : 3;
    const score = (s: Choice) =>
      Number(s.type === preferred) * 2 + Number(s.existing);
    list.sort((a, b) => score(b) - score(a) || b.hut[1] - a.hut[1]);
  }
  return { left, right };
}
export function planPair(m: Layout, input: Choice, output: Choice) {
  const before = analyze(m);
  const old = new Set(before.sites.map((s) => s.hatch.index));
  const wanted = new Map([input, output].map((s) => [wallKey(s.edge), s.edge]));
  const edges = m.edges.filter(
    (edge, i) => !old.has(i) || wanted.delete(wallKey(edge)),
  );
  const next = { ...m, edges: [...edges, ...wanted.values()] };
  const after = analyze(next),
    pair = singlePair(next, after);
  if (
    !pair ||
    String(input.hut) !== String(pair.input.hut) ||
    String(output.hut) !== String(pair.output.hut) ||
    JSON.stringify(before.steps) !== JSON.stringify(after.steps)
  )
    return;
  return { next, removed: m.edges.length - edges.length, added: wanted.size };
}
