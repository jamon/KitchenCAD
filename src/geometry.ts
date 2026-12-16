import { tile, type Point, type Layout, type Edge } from "./layout.ts";

// A wall is a maximal straight run on a room's grid-line perimeter. `sign`
// is the direction from the selected room to its neighbour on the normal axis.
export type Wall = {
  axis: 0 | 1;
  line: number;
  lo: number;
  hi: number;
  sign: number;
};
export type Handle = { at: Point; walls: Wall[] };
export function point(w: Wall, t: number, line = w.line): Point {
  return w.axis === 0 ? [line, t] : [t, line];
}
export function wallsOf(m: Layout, id?: number) {
  const bins = new Map<string, Wall[]>();
  // Column-major tiles visit tangential coordinates in ascending order on both axes.
  m.tiles.forEach((v, i) => {
    if (!v || (id !== undefined && v !== id)) return;
    const x = Math.floor(i / m.h),
      y = i % m.h;
    for (const axis of [0, 1] as const)
      for (const sign of [-1, 1]) {
        const other = tile(
          m,
          x + (axis === 0 ? sign : 0),
          y + (axis === 1 ? sign : 0),
        );
        if (other === v || (id === undefined && other && sign < 0)) continue;
        const line = (axis === 0 ? x : y) + (sign > 0 ? 1 : 0),
          t = axis === 0 ? y : x;
        const key = `${v}:${axis}:${line}:${sign}`;
        let runs = bins.get(key);
        if (!runs) {
          runs = [];
          bins.set(key, runs);
        }
        const last = runs.at(-1);
        if (last?.hi === t) last.hi++;
        else runs.push({ axis, line, lo: t, hi: t + 1, sign });
      }
  });
  return [...bins.values()].flat();
}
// Perimeter corners belong to the shape; T-junctions divide only the drag targets.
export function segments(m: Layout, walls: Wall[]) {
  const out: Wall[] = [];
  for (const w of walls) {
    const other = (t: number) =>
      tile(m, ...point(w, t, w.line + (w.sign < 0 ? -1 : 0)));
    let lo = w.lo;
    for (let t = lo + 1; t < w.hi; t++)
      if (other(t) !== other(t - 1)) {
        out.push({ ...w, lo, hi: t });
        lo = t;
      }
    out.push({ ...w, lo });
  }
  return out;
}
export function corners(walls: Wall[]) {
  const byPoint = new Map<string, Handle>();
  for (const w of walls)
    for (const t of [w.lo, w.hi]) {
      const at = point(w, t),
        key = String(at);
      if (!byPoint.has(key)) byPoint.set(key, { at, walls: [] });
      byPoint.get(key)!.walls.push(w);
    }
  return [...byPoint.values()].filter(
    (h) => h.walls.length === 2 && h.walls[0].axis !== h.walls[1].axis,
  );
}
export function wallKey([x, y, u, v]: Edge) {
  return [
    [x, y],
    [u, v],
  ]
    .sort()
    .join(";");
}
function boundary(m: Layout, [x, y, u, v, k]: Edge) {
  const a = tile(m, x, y),
    b = tile(m, u, v);
  return (
    Math.abs(x - u) + Math.abs(y - v) === 1 && a !== b && (k !== 3 || !a || !b)
  );
}
export function moveOpening(m: Layout, index: number, fx: number, fy: number) {
  const old = m.edges[index],
    [x, y, u, v, k] = old;
  const ix = Math.round(fx),
    iy = Math.round(fy),
    tx = Math.floor(fx),
    ty = Math.floor(fy);
  const choices: Edge[] = [
    [ix - 1, ty, ix, ty, k],
    [tx, iy - 1, tx, iy, k],
  ];
  if (Math.abs(fy - iy) < Math.abs(fx - ix)) choices.reverse();
  const edge = choices.find(
    (e) =>
      boundary(m, e) &&
      Math.abs((e[0] + e[2] + 1) / 2 - fx) <= 0.51 &&
      Math.abs((e[1] + e[3] + 1) / 2 - fy) <= 0.51,
  );
  if (!edge)
    throw Error(
      k === 3
        ? "Place the entrance on an exterior wall."
        : "Drop on a wall between different rooms or the exterior.",
    );
  if (wallKey(edge) === wallKey(old)) return m;
  if (m.edges.some((e) => wallKey(e) === wallKey(edge)))
    throw Error("That wall segment already has an opening.");
  const [a, b, c, d] = edge,
    before = tile(m, x, y),
    after = tile(m, u, v);
  const reverse =
    tile(m, c, d) === before ||
    (tile(m, a, b) !== before &&
      (tile(m, a, b) === after ||
        (tile(m, c, d) !== after && (x > u || y > v))));
  const edges = m.edges.slice();
  edges[index] = reverse ? [c, d, a, b, k] : edge;
  return { ...m, edges };
}
export function background(m: Layout, id: number, choice?: number) {
  if (
    choice === 0 ||
    (choice !== undefined &&
      choice !== id &&
      m.rooms.some((r) => r[0] === choice))
  )
    return choice;
  const sizes = new Map<number, number>();
  for (const v of m.tiles) sizes.set(v, (sizes.get(v) ?? 0) + 1);
  const candidates = m.rooms.filter(
    ([n, t]) => n !== id && (t === 2 || t === 3),
  );
  candidates.sort(([a], [b]) => (sizes.get(b) ?? 0) - (sizes.get(a) ?? 0));
  if (candidates.length) return candidates[0][0];
  const used = new Set(m.rooms.map(([n]) => n));
  let n = 1;
  while (used.has(n)) n++;
  return n;
}
function fillDefinition(m: Layout, tiles: number[], fill: number): Point[] {
  if (!fill || m.rooms.some(([n]) => n === fill) || !tiles.includes(fill))
    return m.rooms;
  return [...m.rooms, [fill, 1]];
}
export function moveRoom(
  m: Layout,
  id: number,
  [dx, dy]: Point,
  fill: number,
): Layout {
  if (!dx && !dy) return m;
  const tiles = m.tiles.map((v) => (v === id ? fill : v));
  const destination = fill || background(m, id);
  for (let i = 0; i < m.tiles.length; i++) {
    if (m.tiles[i] !== id) continue;
    const x = Math.floor(i / m.h) + dx,
      y = (i % m.h) + dy;
    if (x < 0 || x >= m.w || y < 0 || y >= m.h)
      throw Error("Outside the grid. Increase map dimensions first.");
    const target = tile(m, x, y);
    if (target && target !== id && target !== destination)
      throw Error(
        `Room ${target} is in the way. Choose it as the background to move over it.`,
      );
    tiles[x * m.h + y] = id;
  }
  if (m.tiles.includes(destination) && !tiles.includes(destination))
    throw Error("That move would erase the entire background room.");
  const next = { ...m, tiles, rooms: fillDefinition(m, tiles, fill) };
  const seen = new Set<string>();
  next.edges = m.edges.map((e, i) => {
    const [x, y, u, v, k] = e;
    const attached = tile(m, x, y) === id || tile(m, u, v) === id;
    let edge: Edge = attached ? [x + dx, y + dy, u + dx, v + dy, k] : e;
    // Keep the restaurant entrance on its exterior wall when its room moves inland.
    if (k === 3 && !boundary(next, edge) && boundary(next, e)) edge = e;
    const key = wallKey(edge);
    if (seen.has(key) || (boundary(m, e) && !boundary(next, edge)))
      throw Error(
        `Move opening #${i + 1} first. Its wall would disappear or be occupied.`,
      );
    seen.add(key);
    return edge;
  });
  return next;
}
export function deleteRoom(m: Layout, id: number, fill = 0): Layout {
  // Empty space is a move/erase option, not a valid recipient for a deletion.
  fill = background(m, id, fill || undefined);
  const tiles = m.tiles.map((t) => (t === id ? fill : t));
  const rooms = fillDefinition(m, tiles, fill).filter((r) => r[0] !== id);
  return {
    ...m,
    rooms: rooms.length ? rooms : m.rooms,
    tiles,
    edges: m.edges.filter(
      ([x, y, u, v]) => tile(m, x, y) !== id && tile(m, u, v) !== id,
    ),
  };
}
export function resizeRoom(
  m: Layout,
  id: number,
  walls: Wall[],
  moving: Wall[],
  delta: Point,
  fill = 0,
): Layout {
  const shift = (w: Wall) => (moving.includes(w) ? delta[w.axis] : 0);
  if (moving.every((w) => !shift(w))) return m;
  const endShift = new Map<string, number>();
  for (const w of moving) {
    const line = w.line + shift(w);
    if (line < 0 || line > (w.axis === 0 ? m.w : m.h))
      throw Error("Outside the grid. Increase map dimensions first.");
    for (const t of [w.lo, w.hi])
      endShift.set(`${point(w, t)}:${w.axis}`, shift(w));
  }
  const tiles = m.tiles.slice();
  if (moving.length === 1) {
    // A straight drag sweeps just the highlighted strip. No bounding-box transform:
    // neighbouring steps can disappear or join a longer edge without moving it.
    const w = moving[0],
      distance = shift(w),
      dir = Math.sign(distance);
    for (let t = w.lo; t < w.hi; t++) {
      const outside = tile(m, ...point(w, t, w.line + (w.sign < 0 ? -1 : 0)));
      const expand = dir === w.sign;
      for (let d = 0; d < Math.abs(distance); d++) {
        const [x, y] = point(w, t, w.line + (dir < 0 ? -1 : 0) + dir * d);
        if (tile(m, x, y) !== (expand ? outside : id))
          throw Error("This edge has reached another wall.");
        tiles[x * m.h + y] = expand ? id : outside || fill;
      }
    }
  } else {
    // Move the perimeter vertices, then fill each row between alternating vertical
    // crossings. This also handles L-shaped rooms, holes and separate islands.
    const crossings: number[][] = Array.from({ length: m.h }, () => []);
    const changed = walls.map((w) => {
      const offset = (t: number) =>
        endShift.get(`${point(w, t)}:${1 - w.axis}`) ?? 0;
      const next = {
        ...w,
        line: w.line + shift(w),
        lo: w.lo + offset(w.lo),
        hi: w.hi + offset(w.hi),
      };
      if (next.lo >= next.hi) throw Error("That move would collapse a wall.");
      if (next.axis === 0)
        for (let y = next.lo; y < next.hi; y++) crossings[y].push(next.line);
      return next;
    });
    m.tiles.forEach((v, i) => {
      if (v !== id) return;
      const p: Point = [Math.floor(i / m.h), i % m.h];
      // Retracting walls give tiles to the adjacent room, or back to empty space.
      for (const w of moving) {
        const t = p[1 - w.axis],
          line = p[w.axis];
        if (
          shift(w) * w.sign >= 0 ||
          line < Math.min(w.line, w.line + shift(w)) ||
          line >= Math.max(w.line, w.line + shift(w))
        )
          continue;
        const along = Math.max(w.lo, Math.min(w.hi - 1, t));
        tiles[i] =
          tile(m, ...point(w, along, w.line + (w.sign < 0 ? -1 : 0))) || fill;
        if (t >= w.lo && t < w.hi) break;
      }
    });
    for (const [y, row] of crossings.entries()) {
      row.sort((a, b) => a - b);
      if (row.length % 2) throw Error("This wall cannot move independently.");
      for (let k = 0; k < row.length; k += 2)
        for (let x = row[k]; x < row[k + 1]; x++) tiles[x * m.h + y] = id;
    }
    const actual = wallsOf({ ...m, tiles }, id);
    const signature = (w: Wall) =>
      [w.axis, w.line, w.lo, w.hi, w.sign].join(":");
    const perimeter = new Set(actual.map(signature));
    if (
      actual.length !== walls.length ||
      changed.some((w) => !perimeter.has(signature(w)))
    )
      throw Error("That move would cross another wall.");
  }
  const next = { ...m, tiles, rooms: fillDefinition(m, tiles, fill) };
  const remaining = new Set(tiles);
  if (!remaining.has(id)) throw Error("That move would collapse the room.");
  if (m.tiles.some((v) => v !== 0 && !remaining.has(v)))
    throw Error("That move would erase another room.");
  const seen = new Set<string>();
  next.edges = m.edges.map((e, i) => {
    const [x, y, u, v, k] = e;
    const w = moving.find((w) => {
      const t = w.axis === 0 ? y : x;
      return (
        t >= w.lo &&
        t < w.hi &&
        (w.axis === 0
          ? y === v && Math.max(x, u) === w.line
          : x === u && Math.max(y, v) === w.line)
      );
    });
    const dx = w?.axis === 0 ? shift(w) : 0,
      dy = w?.axis === 1 ? shift(w) : 0;
    let edge: Edge = [x + dx, y + dy, u + dx, v + dy, k];
    if (k === 3 && !boundary(next, edge) && boundary(next, e)) edge = e;
    const key = wallKey(edge);
    if (seen.has(key) || (boundary(m, e) && !boundary(next, edge)))
      throw Error(
        `Move opening #${i + 1} first. It would lose its wall or overlap another opening.`,
      );
    seen.add(key);
    return edge;
  });
  return next;
}
