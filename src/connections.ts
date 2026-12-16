import { analyze, bounds, route, type Hatch } from "./belt.ts";
import { wallKey } from "./geometry.ts";
import { NORTH, tile, type Layout, type Edge, type Point } from "./layout.ts";

export const christmasProfile = -791067106;
export function northPole(m: Layout): Layout {
  return { ...m, setting: NORTH, profile: christmasProfile };
}
export function hatchEdge(h: Hatch): Edge {
  return [...h.outside, ...h.inside, 2];
}
// A new opening and an existing one are promoted in exactly the same way.
// Preserve the orientation of existing edges and never replace a door.
export function connect(m: Layout, ...hatches: Hatch[]): Layout {
  const promoted = hatches.map((h) =>
    h.index < 0 ? hatchEdge(h) : m.edges[h.index],
  );
  const used = new Set(hatches.map((h) => h.index));
  return {
    ...m,
    edges: [...promoted, ...m.edges.filter((_, i) => !used.has(i))],
  };
}
export function connections(m: Layout, analysis = analyze(m)) {
  const b = bounds(m),
    types = new Map(m.rooms);
  const starts = [...analysis.starts],
    ends = [...analysis.ends];
  const mid = b ? Math.ceil((b.bottom + b.top) / 2) : 0;
  const west = b ? tile(m, b.left, mid) : 0;
  const result = {
    starts,
    ends,
    west,
    mid,
    left: b?.left ?? 0,
    proposal: undefined as Layout | undefined,
    reason: "",
  };
  if (!b || !west || m.setting !== NORTH) return result;
  const occupied = new Set(m.edges.map(wallKey));
  const directions: Point[] = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ];
  m.tiles.forEach((id, i) => {
    if (id !== west) return;
    const x = Math.floor(i / m.h),
      y = i % m.h;
    for (const [dx, dy] of directions) {
      const other = tile(m, x + dx, y + dy),
        type = types.get(other);
      if (other === west || (type !== 2 && type !== 3)) continue;
      const candidate: Hatch = {
        outside: [x, y],
        inside: [x + dx, y + dy],
        index: -1,
        type,
      };
      if (!occupied.has(wallKey(hatchEdge(candidate))))
        (type === 3 ? starts : ends).push(candidate);
    }
  });
  if (types.get(west) !== 4)
    result.reason = `Place the west garden at (${b.left}, ${mid}).`;
  else if (!starts.length || !ends.length)
    result.reason = `Garden ${west} needs a free wall or hatch against ${!starts.length ? "the kitchen" : "dining"}.`;
  else if (analysis.starts.length && analysis.ends.length) return result;
  else {
    // The standard C-shaped run exits west, turns at the left edge, and turns
    // back three tiles west of dining. Keep existing endpoints when possible.
    const westFacing = (h: Hatch) => h.inside[0] === h.outside[0] + 1;
    const start =
      analysis.starts[0] ??
      starts.filter(westFacing).sort((a, b) => b.inside[1] - a.inside[1])[0];
    const end =
      analysis.ends[0] ??
      ends
        .filter((h) => westFacing(h) && h.inside[0] === b.left + 3)
        .sort((a, b) => a.inside[1] - b.inside[1])[0];
    if (start && end) {
      const path = route(start, end, b);
      if (path.complete && path.steps.every((s) => tile(m, ...s.at) === west)) {
        const proposed = connect(m, start, end);
        const preview = analyze(proposed);
        if (
          preview.steps.length &&
          !preview.issues.some((i) => i.startsWith("Overlap at"))
        )
          result.proposal = proposed;
      }
    }
    if (!result.proposal)
      result.reason =
        "For automatic routing, use a three-tile-wide west garden with kitchen above dining. Or choose both endpoints manually.";
  }
  return result;
}
