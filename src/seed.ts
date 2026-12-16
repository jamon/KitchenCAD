import { analyze, bounds } from "./belt.ts";
import { tile, type Layout } from "./layout.ts";

// FixedString32.GetHashCode reads the UTF-8 bytes in reverse order.
export function seedInt(seed: string) {
  if (!/^[a-z0-9]{1,8}$/.test(seed))
    throw Error("Use 1–8 lowercase letters or digits.");
  let hash = 5381;
  for (let i = seed.length - 1; i >= 0; i--)
    hash = (Math.imul(hash, 33) + seed.charCodeAt(i)) | 0;
  return hash;
}

// Xorshift128 model based on https://gist.github.com/macklinb/a00be6b616cbf20fa95e4227575fe50b
// Only the relative order of Random.value keys matters here.
function randomKey(seed: number) {
  const expand = (v: number) => (Math.imul(1812433253, v) + 1) | 0;
  let x = seed,
    y = expand(x),
    z = expand(y),
    w = expand(z);
  return () => {
    const t = x ^ (x << 11);
    x = y;
    y = z;
    z = w;
    w = w ^ (w >>> 19) ^ t ^ (t >>> 8);
    return w & 0x7fffff;
  };
}

// First-attempt model only. A dining fallback or another decoration attempt
// consumes extra draws. Restaurant links assume adjacent generation slots.
export function predictSeed(m: Layout, seed: string) {
  return preparePrediction(m)(seed);
}

export function preparePrediction(m: Layout) {
  const report = analyze(m),
    b = bounds(m);
  if (!b || report.issues.length || !report.sites.length)
    throw Error(report.issues.join(" ") || "No North Pole hut sites.");
  const rooms = (type: number) => m.rooms.filter(([, t]) => t === type);
  const dining = rooms(2);
  if (m.profile !== -791067106 || dining.length !== 1 || rooms(3).length !== 1)
    throw Error(
      "Expected Christmas Layout with one dining room and one kitchen.",
    );
  const width = b.right - b.left + 1,
    height = b.top - b.bottom + 1;
  const tables = m.tiles.filter((id) => id === dining[0][0]).length;
  // Two kitchen starting tiles. CountrysideDecorator tests two scatter types
  // along both borders; three rows omit the left-side test.
  const kitchen = 2,
    exterior = 2 * (2 * (width + 8) + 2 * (height + 4) - 3);
  const draws = tables + kitchen + exterior;
  const west = tile(m, b.left, Math.ceil((b.bottom + b.top) / 2));
  const groups = [true, false].map((left) =>
    report.sites
      .filter((s) => (tile(m, ...s.hatch.outside) === west) === left)
      .sort((a, b) => b.hatch.type - a.hatch.type),
  );
  return (seed: string) => {
    const next = randomKey(seedInt(seed));
    for (let i = 0; i < draws; i++) next();
    const order = groups.flatMap((group) =>
      group
        .map((s) => ({ hut: s.hut, key: next() }))
        .sort((a, b) => a.key - b.key)
        .map((s) => s.hut),
    );
    const links = Array.from({ length: order.length / 2 }, (_, i) => ({
      input: order[i * 2 + 1],
      output: order[i * 2],
    }));
    return { tables, kitchen, exterior, draws, order, links };
  };
}
