import { analyze, bounds } from "./belt.ts";
import { tile, type Layout } from "./layout.ts";
import { preparePrediction, predictSeed } from "./seed.ts";
import { slotSolver, type Link } from "./shuffle.ts";

// Numbers are editor identities, not positions in the game's shuffled list.
export type HutPair = { number: number; input: string; output: string };
export function initialPairs(m: Layout, seed: string): HutPair[] {
  try {
    return predictSeed(m, seed).links.map(({ input, output }, i) => ({
      number: i + 1,
      input: String(input),
      output: String(output),
    }));
  } catch {
    return [];
  }
}
export function matchesSites(m: Layout, pairs: HutPair[]) {
  const sites = analyze(m).sites;
  const points = new Set(pairs.flatMap((p) => [p.input, p.output]));
  return (
    sites.length === pairs.length * 2 &&
    points.size === sites.length &&
    sites.every((s) => points.has(String(s.hut))) &&
    new Set(pairs.map((p) => p.number)).size === pairs.length &&
    pairs.every((p) => Number.isSafeInteger(p.number) && p.number > 0)
  );
}
export function swapPorts(pairs: HutPair[], a: string, b: string) {
  const swap = (point: string) => (point === a ? b : point === b ? a : point);
  return pairs.map((p) => ({
    ...p,
    input: swap(p.input),
    output: swap(p.output),
  }));
}
// Keep the two reserved belt hatches ahead of every site even when a port
// changes room type. Opening drags and direct hut drags use the same rule.
export function keepBelt(base: Layout, moved: Layout, index: number) {
  if (base === moved || base.edges[index]?.[4] !== 2) return moved;
  const before = analyze(base);
  if (!before.sites.some((s) => s.hatch.index === index)) return moved;
  const reserved = [before.starts[0].index, before.ends[0].index];
  const edges = [
    ...reserved.map((i) => moved.edges[i]),
    ...moved.edges.filter((_, i) => !reserved.includes(i)),
  ];
  const next = { ...moved, edges };
  const after = analyze(next);
  if (
    after.sites.length !== before.sites.length ||
    !after.sites.some((s) => edges[s.hatch.index] === moved.edges[index]) ||
    (!before.issues.length && after.issues.length)
  )
    throw Error("Drop on a free hut site with space for the hut and grabber.");
  return next;
}
export function followSites(base: Layout, next: Layout, pairs: HutPair[]) {
  if (!pairs.length || base === next || matchesSites(next, pairs)) return pairs;
  const before = analyze(base).sites,
    after = analyze(next).sites;
  const locations = new Map(
    after.map((s) => [next.edges[s.hatch.index], String(s.hut)]),
  );
  const byPoint = new Map(before.map((s) => [String(s.hut), s.hatch.index]));
  const retained = new Set(after.map((s) => String(s.hut)));
  const added = after.filter((s) => !byPoint.has(String(s.hut)));
  function move(p: string) {
    const i = byPoint.get(p)!;
    if (retained.has(p)) return p;
    return (
      locations.get(base.edges[i]) ??
      (added.length === 1
        ? String(added[0].hut)
        : locations.get(next.edges[i])) ??
      p
    );
  }
  return pairs.map((p) => ({
    ...p,
    input: move(p.input),
    output: move(p.output),
  }));
}
export function removePair(m: Layout, pair: HutPair) {
  const indices = new Set(
    analyze(m)
      .sites.filter((s) => [pair.input, pair.output].includes(String(s.hut)))
      .map((s) => s.hatch.index),
  );
  return { ...m, edges: m.edges.filter((_, i) => !indices.has(i)) };
}

// Match all requested role/room combinations before reordering anything.
// Only the export copy receives the seed-specific hatch order.
export function preparePairs(m: Layout, pairs: HutPair[]) {
  const report = analyze(m),
    b = bounds(m);
  if (!b || !matchesSites(m, pairs))
    throw Error("Complete the hut pairs before exporting.");
  const predict = preparePrediction(m);
  const index = new Map(
    report.sites.map((s) => [String(s.hut), s.hatch.index]),
  );
  const west = tile(m, b.left, Math.ceil((b.bottom + b.top) / 2));
  const groups = new Map(
    report.sites.map((s) => [
      String(s.hut),
      `${tile(m, ...s.hatch.outside) === west ? "W" : "E"}:${s.hatch.type}`,
    ]),
  );
  const wanted: Link[] = pairs.map((p) => [p.input, p.output]);
  const crossings = wanted.filter(
    ([a, b]) => groups.get(a)![0] !== groups.get(b)![0],
  );
  if (crossings.length > 1)
    throw Error(
      "Only one pair can cross gardens. Move the other ports back to the same side.",
    );
  if (crossings.some(([a]) => groups.get(a)![0] === "W"))
    throw Error(
      "Cross-garden pairs need IN on the east and OUT on the west. Swap these ports.",
    );
  const signature = ([a, b]: Link) => `${groups.get(a)}>${groups.get(b)}`;
  const required = wanted.map(signature).sort().join(";");
  return (candidate: string) => {
    const actual: Link[] = predict(candidate).links.map((l) => [
      String(l.input),
      String(l.output),
    ]);
    if (actual.map(signature).sort().join(";") !== required) return;
    const slots = actual.map(
      ([a, b]) => [index.get(a)!, index.get(b)!] as const,
    );
    const next = slotSolver(m, slots).solve(wanted);
    const check = new Map(
      predictSeed(next, candidate).links.map((l) => [
        String(l.input),
        String(l.output),
      ]),
    );
    if (wanted.every(([a, b]) => check.get(a) === b)) return next;
  };
}
