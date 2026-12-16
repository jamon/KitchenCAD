export type Point = [number, number];
export type Edge = [number, number, number, number, number];
export interface Layout {
  profile: number;
  setting: number;
  rooms: Point[];
  w: number;
  h: number;
  tiles: number[];
  edges: Edge[];
}
export const NORTH = -851159532;
export const roomTypes = [
  "No room",
  "Unassigned",
  "Dining",
  "Kitchen",
  "Garden",
  "Front entrance",
  "Social space",
  "Bedroom",
  "Garage",
  "Office",
  "Workshop",
  "Contracts",
  "Trophies",
  "Locations",
  "Storage",
];
export const edgeTypes = [
  "Generic",
  "Door",
  "Hatch",
  "Front door",
  "Reversed door",
  "Employees only",
  "Light door",
  "Missing door",
  "Greenhouse door",
  "Garage door",
];
export function integer(s: string) {
  if (!/^[+-]?\d+$/.test(s.trim()) || +s < -2147483648 || +s > 2147483647)
    throw Error(`Expected a signed integer, got “${s.slice(0, 24)}”.`);
  return +s;
}
function tuple(s: string, size: number) {
  const fields = s.split(",").map(integer);
  if (fields.length !== size) throw Error(`Expected ${size} values in “${s}”.`);
  return fields;
}
export function parse(text: string, legacy = false): Layout {
  const parts = text.trim().split(":");
  if (parts.length === 7 && parts[6] === "") parts.pop();
  if (parts.length !== 6)
    throw Error(
      "Expected profile, setting, rooms, dimensions, tile runs and openings.",
    );
  let profile = integer(parts[0]),
    setting = integer(parts[1]);
  if (legacy) {
    profile = [0, 222370461, -80202533, -2045800810, 557943155, 154938708][
      profile
    ];
    setting = [0, 2002876295, 447437163, -1864906012][setting];
    if (!profile || setting === undefined)
      throw Error("Unknown v1 profile or setting index.");
  }
  const rooms = parts[2].split(";").map((s) => tuple(s, 2) as Point);
  const ids = new Set(rooms.map((r) => r[0]));
  if (!profile || ids.has(0) || ids.size !== rooms.length)
    throw Error("Use a nonzero profile and distinct, nonzero room IDs.");
  const [w, h] = tuple(parts[3], 2);
  if (w <= 0 || h <= 0 || w * h > 65536)
    throw Error("Use positive dimensions with at most 65,536 tiles.");
  const tiles: number[] = [];
  for (const run of parts[4].split(",").filter(Boolean)) {
    const fields = run.split(".").map(integer),
      [id, n = 1] = fields;
    if (fields.length > 2 || n < 1 || n > w * h - tiles.length)
      throw Error(`Invalid tile run: ${run}.`);
    if (id !== 0 && !ids.has(id)) throw Error(`Room ${id} is not defined.`);
    for (let i = 0; i < n; i++) tiles.push(id);
  }
  if (tiles.length !== w * h)
    throw Error(`Expected ${w * h} tiles, got ${tiles.length}.`);
  const edges = parts[5]
    .split(";")
    .filter(Boolean)
    .map((s) => tuple(s, 5) as Edge);
  return { profile, setting, rooms, w, h, tiles, edges };
}
export function decode(code: string) {
  code = code.trim();
  if (!/^[12]/.test(code))
    throw Error("Expected a Kitchen Designer v1 or v2 code.");
  let text: string;
  try {
    text = atob(code.slice(1));
  } catch {
    throw Error("Invalid Base64. Paste the complete design code.");
  }
  return parse(text, code[0] === "1");
}
export function payload(m: Layout) {
  const runs: string[] = [];
  for (let i = 0; i < m.tiles.length; ) {
    const start = i,
      id = m.tiles[i++];
    while (m.tiles[i] === id) i++;
    runs.push(i - start === 1 ? String(id) : `${id}.${i - start}`);
  }
  return [
    m.profile,
    m.setting,
    m.rooms.join(";"),
    [m.w, m.h],
    runs,
    m.edges.join(";"),
  ].join(":");
}
export const encode = (m: Layout) => "2" + btoa(payload(m)).replace(/=+$/, "");
export function tile(m: Layout, x: number, y: number) {
  return x >= 0 && y >= 0 && x < m.w && y < m.h ? m.tiles[x * m.h + y] : 0;
}
export function first(m: Layout, index: number) {
  const edges = m.edges.slice();
  if (index < 0 || index >= edges.length)
    throw Error("Choose an existing hatch.");
  edges.unshift(...edges.splice(index, 1));
  return { ...m, edges };
}
export function resize(m: Layout, w: number, h: number) {
  if (w * h > 65536 || w < 1 || h < 1)
    throw Error("Use positive dimensions with at most 65,536 tiles.");
  return {
    ...m,
    w,
    h,
    tiles: Array.from({ length: w * h }, (_, i) =>
      tile(m, Math.floor(i / h), i % h),
    ),
  };
}
