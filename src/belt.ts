import { NORTH, tile, type Layout, type Point, type Edge } from "./layout.ts";

export type Bounds = {
  left: number;
  right: number;
  bottom: number;
  top: number;
};
export type Step = { at: Point; direction: Point };
export type Hatch = {
  index: number;
  inside: Point;
  outside: Point;
  type: number;
};
const add = ([x, y]: Point, [dx, dy]: Point, n = 1): Point => [
  x + n * dx,
  y + n * dy,
];
const same = (a: Point, b: Point) => a[0] === b[0] && a[1] === b[1];
const turn = ([x, y]: Point): Point => [y === 0 ? 0 : -y, x];
const outward = (h: Hatch): Point => [
  h.outside[0] - h.inside[0],
  h.outside[1] - h.inside[1],
];

// Kitchen.Layouts.BuildConveyorPath.BuildExteriorPath. Both moves and turns
// consume iterations. The target turn takes priority over the bounds check.
export function route(start: Hatch, end: Hatch, b: Bounds) {
  let direction = outward(start),
    at = start.outside;
  const corner = add(end.inside, outward(end), 3);
  const steps: Step[] = [];
  for (let i = 0; i < 100; i++) {
    if (same(at, end.inside)) return { steps, complete: true };
    const next = add(at, direction),
      [x, y] = next;
    const pivot = same(next, corner);
    if (!pivot && (x < b.left || x > b.right || y < b.bottom || y > b.top)) {
      direction = turn(direction);
      continue;
    }
    steps.push({ at, direction });
    at = next;
    if (pivot) direction = turn(direction);
  }
  return { steps, complete: false };
}
export function bounds(m: Layout): Bounds | undefined {
  let left = m.w,
    right = -1,
    bottom = m.h,
    top = -1;
  m.tiles.forEach((id, i) => {
    if (!id) return;
    const x = Math.floor(i / m.h),
      y = i % m.h;
    left = Math.min(left, x);
    right = Math.max(right, x);
    bottom = Math.min(bottom, y);
    top = Math.max(top, y);
  });
  if (right >= 0) return { left, right, bottom, top };
}
// Edge sampling identifies what the game inspects. For authoring new sites,
// a kitchen touching the east edge is an interior room, not a second garden.
export function siteGardens(m: Layout) {
  const b = bounds(m);
  if (!b) return new Set<number>();
  const mid = Math.ceil((b.bottom + b.top) / 2);
  const types = new Map(m.rooms);
  return new Set(
    [tile(m, b.left, mid), tile(m, b.right, mid)].filter(
      (id) => types.get(id) === 4,
    ),
  );
}
// A site edit changes one wall feature, never a placed appliance. Offer only
// unambiguous free sites; unusual corners can still be edited as openings.
export function freeSites(m: Layout, report: ReturnType<typeof analyze>) {
  const b = bounds(m);
  const free = new Map<string, Edge>();
  if (
    !b ||
    !report.steps.length ||
    !report.starts.length ||
    !report.ends.length
  )
    return free;
  const sides = siteGardens(m);
  const occupied = new Set(report.steps.map((s) => String(s.at)));
  for (const { hut, hatch } of report.sites) {
    occupied.add(String(hut));
    occupied.add(String(hatch.outside));
  }
  const key = (a: Point, b: Point) => [a, b].sort().join(";");
  const walls = new Set(m.edges.map(([x, y, u, v]) => key([x, y], [u, v])));
  const types = new Map(m.rooms);
  const directions: Point[] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  m.tiles.forEach((id, i) => {
    if (!sides.has(id)) return;
    const hut: Point = [Math.floor(i / m.h), i % m.h];
    if (occupied.has(String(hut))) return;
    for (const d of directions) {
      const outside = add(hut, d),
        inside = add(hut, d, 2);
      if (tile(m, ...outside) !== id || occupied.has(String(outside))) continue;
      const inner = tile(m, ...inside),
        type = types.get(inner);
      if (
        sides.has(inner) ||
        (type !== 2 && type !== 3) ||
        walls.has(key(outside, inside))
      )
        continue;
      if (free.has(String(hut))) {
        free.delete(String(hut));
        break;
      }
      free.set(String(hut), [...outside, ...inside, 2]);
    }
  });
  return free;
}
export function analyze(m: Layout) {
  const issues: string[] = [],
    steps: Step[] = [],
    starts: Hatch[] = [],
    ends: Hatch[] = [];
  const sites: { hatch: Hatch; hut: Point }[] = [];
  const result = { issues, steps, starts, ends, sites };
  const b = bounds(m);
  if (!b) {
    issues.push("Paint a floor plan first.");
    return result;
  }
  const types = new Map(m.rooms);
  const seen = new Set<string>();
  const edges = m.edges.map(([x, y, u, v, kind], index) => {
    const a = tile(m, x, y),
      c = tile(m, u, v);
    const key = [
      [x, y],
      [u, v],
    ]
      .sort()
      .join(";");
    if (seen.has(key)) issues.push(`Opening ${index + 1} duplicates an edge.`);
    seen.add(key);
    const valid = Math.abs(x - u) + Math.abs(y - v) === 1 && a !== c;
    if (!valid) issues.push(`Opening ${index + 1} is not on a room boundary.`);
    if (kind === 3 && Boolean(a) === Boolean(c))
      issues.push(`Entrance ${index + 1} must face outside.`);
    return { a, c, x, y, u, v, index, kind, valid };
  });
  if (!m.edges.some((e) => e[4] === 3)) issues.push("No front door.");
  if (m.setting !== NORTH) return result;
  // CenterLayout floors the negative half-span. World y=0 is the upper middle row.
  const mid = Math.ceil((b.bottom + b.top) / 2);
  const west = tile(m, b.left, mid),
    east = tile(m, b.right, mid);
  if (!west || !east || west === east)
    issues.push(`Use distinct side rooms at row ${mid}.`);
  const eligible = (id: number) => {
    const list: Hatch[] = [];
    if (!id) return list;
    for (const { a, c, x, y, u, v, index, kind, valid } of edges) {
      if (!valid || kind !== 2 || (a !== id && c !== id)) continue;
      const type = types.get(a === id ? c : a);
      if (type !== 2 && type !== 3) continue;
      list.push({
        index,
        type,
        inside: a === id ? [u, v] : [x, y],
        outside: a === id ? [x, y] : [u, v],
      });
    }
    return list;
  };
  const left = eligible(west),
    right = eligible(east);
  starts.push(...left.filter((h) => h.type === 3));
  ends.push(...left.filter((h) => h.type === 2));
  if (!starts.length)
    issues.push("Add a hatch between the west room and kitchen.");
  if (!ends.length)
    issues.push("Add a hatch between the west room and dining.");
  if (!starts.length || !ends.length || !east || west === east) return result;
  const path = route(starts[0], ends[0], b);
  steps.push(...path.steps);
  if (!path.complete)
    issues.push(
      "Route did not reach dining within 100 moves and turns. Showing the partial path.",
    );
  const reserved = new Set(
    [starts[0], ends[0]].flatMap((h) => [String(h.inside), String(h.outside)]),
  );
  const occupied = new Set<string>();
  function mark(p: Point, id: number) {
    if (occupied.has(String(p))) issues.push(`Overlap at ${p}.`);
    if (tile(m, ...p) !== id)
      issues.push(
        `Equipment leaves the side room at ${p}. Leave two tiles behind each hut hatch and keep the belt in the west room.`,
      );
    occupied.add(String(p));
  }
  for (const s of steps) mark(s.at, west);
  for (const h of [...left, ...right]) {
    if (reserved.has(String(h.inside)) || reserved.has(String(h.outside)))
      continue;
    const hut = add(h.outside, outward(h));
    sites.push({ hatch: h, hut });
    const id = tile(m, ...h.outside);
    mark(h.outside, id);
    mark(hut, id);
  }
  if (sites.length % 2)
    issues.push("One hut is unpaired. Add or remove one more site.");
  return result;
}
