import { analyze, bounds } from "./belt.ts";
import { decode, encode, tile, type Layout, type Point } from "./layout.ts";

type Role = "input" | "output";
type Site = { x: number; z: number; role: Role };
type Capture = {
  schema: number;
  session: string;
  gameModule: string;
  stage: string;
  data: {
    seedInt: number;
    seed: string;
    designerText?: string;
    sites: Site[];
    pairs?: { input: Site; output: Site }[];
    unmatched?: Site[];
    errors?: string[];
  };
};
export type Link = [string, string];

// A captured role belongs to a position in the ordered feature list. Only
// exchange entries in the same garden and interior room type: AddSheds
// concatenates kitchen then dining, and sorts the two gardens separately.
function slots(m: Layout) {
  const r = analyze(m);
  if (r.issues.length || !r.sites.length)
    throw Error(r.issues.join(" ") || "No hut sites.");
  const byIndex = new Map<number, { at: string; group: string }>();
  for (const { hut, hatch } of r.sites) {
    const side = tile(m, ...hatch.outside);
    byIndex.set(hatch.index, {
      at: String(hut),
      group: `${side}:${hatch.type}`,
    });
  }
  if (byIndex.size !== r.sites.length) throw Error("Ambiguous hatch slots.");
  return byIndex;
}
// Fit one requested link into a compatible pair of slots. Prefer an existing
// endpoint so a rewire typically needs only one exchange. A two-way swap
// also covers reversing a link without moving any other pair.
export function rewire(m: Layout, links: Link[], from: string, to: string) {
  const positions = slots(m);
  const at = new Map([...positions].map(([i, s]) => [s.at, i]));
  const group = (p: string) => positions.get(at.get(p)!)?.group;
  if (from === to || !at.has(from) || !at.has(to)) return;
  const candidates = links.filter(
    ([a, b]) => group(a) === group(from) && group(b) === group(to),
  );
  const pair =
    candidates.find(([a, b]) => a === from && b === to) ??
    candidates.find(([a, b]) => a === from || b === to) ??
    candidates.find(([a, b]) => a === to && b === from) ??
    candidates[0];
  if (!pair) return;
  const positionsIndex = pair.map((p) => at.get(p)!);
  const edges = m.edges.slice();
  const occupied = new Map([...positions].map(([i, s]) => [i, s.at]));
  for (const [i, point] of [from, to].entries()) {
    const dest = positionsIndex[i],
      src = at.get(point)!,
      displaced = occupied.get(dest)!;
    [edges[src], edges[dest]] = [edges[dest], edges[src]];
    occupied.set(src, displaced);
    occupied.set(dest, point);
    at.set(displaced, src);
    at.set(point, dest);
  }
  return { ...m, edges };
}

export function calibrate(hq: Capture, run: Capture) {
  if (
    hq.schema !== 1 ||
    run.schema !== 1 ||
    hq.stage !== "generation" ||
    run.stage !== "restaurant" ||
    !hq.data.designerText ||
    !Number.isInteger(hq.data.seedInt) ||
    hq.data.seedInt !== run.data.seedInt ||
    !hq.session ||
    hq.session !== run.session ||
    !hq.gameModule ||
    hq.gameModule !== run.gameModule
  )
    throw Error(
      "Select a generation and restaurant capture from the same session, game build and seed.",
    );
  if (
    run.data.errors?.length !== 0 ||
    run.data.unmatched?.length !== 0 ||
    !run.data.pairs?.length
  )
    throw Error("A complete restaurant capture is required.");
  const base = decode(hq.data.designerText),
    byIndex = slots(base),
    b = bounds(base)!;
  const coords = (s: Site) =>
    `${s.x + Math.ceil((b.left + b.right) / 2)},${s.z + Math.ceil((b.bottom + b.top) / 2)}`;
  const byPoint = new Map([...byIndex].map(([i, s]) => [s.at, i]));
  function index(s: Site) {
    const i = byPoint.get(coords(s));
    if (i === undefined) throw Error(`Unexpected site at ${coords(s)}.`);
    return i;
  }
  const roles = new Map(hq.data.sites.map((s) => [index(s), s.role]));
  function complete(sites: Site[]) {
    return (
      sites.length === byIndex.size &&
      new Set(sites.map(index)).size === byIndex.size &&
      sites.every((s) => roles.get(index(s)) === s.role)
    );
  }
  if (
    !complete(hq.data.sites) ||
    !complete(run.data.sites) ||
    !complete(run.data.pairs.flatMap((p) => [p.input, p.output])) ||
    run.data.pairs.some(
      (p) => p.input.role !== "input" || p.output.role !== "output",
    )
  )
    throw Error(
      "Hut positions or roles disagree between layout, generation and restaurant.",
    );
  const pairs = run.data.pairs.map(
    (p) => [index(p.input), index(p.output)] as const,
  );
  const solver = slotSolver(base, pairs);
  return { base, seed: hq.data.seed, ...solver };
}

export function slotSolver(base:Layout, pairs: readonly (readonly [number,number])[]) {
  const byIndex=slots(base);
  const byPoint=new Map([...byIndex].map(([i,s])=>[s.at,i]));
  function predict(next: Layout): Link[] {
    const positions = slots(next);
    // Restoring just these slots must recover the entire original document.
    const edges = next.edges.slice();
    for (const [i, slot] of byIndex) {
      const target = positions.get(i),
        original = target && byPoint.get(target.at);
      if (
        !target ||
        slot.group !== target.group ||
        original === undefined ||
        String(next.edges[i]) !== String(base.edges[original])
      )
        throw Error(
          "Only hut hatches within one side and room type may exchange slots.",
        );
      edges[i] = base.edges[i];
    }
    if (encode({ ...next, edges }) !== encode(base))
      throw Error("Layout differs beyond the calibrated hatch order.");
    return pairs.map(([input, output]) => [
      positions.get(input)!.at,
      positions.get(output)!.at,
    ]);
  }
  // Each observed link is a pair of slots. Match desired links to slots with
  // the same ordered group signature. Prefer preserving endpoints, then fill
  // remaining equivalent slots. No seed enumeration or factorial search.
  function solve(wanted: Link[]) {
    const coordinates = wanted.flat();
    if (
      wanted.length !== pairs.length ||
      new Set(coordinates).size !== byIndex.size ||
      coordinates.some((p) => !byPoint.has(p))
    )
      throw Error("Specify every hut exactly once as an input or output.");
    const group = (i: number) => byIndex.get(i)!.group;
    const signature = (a: number, b: number) => `${group(a)}>${group(b)}`;
    const available = new Map<string, Set<number>>();
    const owner = new Map<number, number>();
    pairs.forEach(([a, b], i) => {
      const key = signature(a, b);
      if (!available.has(key)) available.set(key, new Set());
      available.get(key)!.add(i);
      owner.set(a, i);
      owner.set(b, i);
    });
    const edges = base.edges.slice();
    const requests = wanted.map(
      ([a, b]) => [byPoint.get(a)!, byPoint.get(b)!] as const,
    );
    const assign = (r: readonly [number, number], preserve: boolean) => {
      const [a, b] = r,
        candidates = available.get(signature(a, b));
      if (!candidates?.size)
        throw Error(
          `No matching input/output slots for ${byIndex.get(a)!.at} → ${byIndex.get(b)!.at}. Garden and room-type boundaries constrain pairing.`,
        );
      const keep = [owner.get(a)!, owner.get(b)!].find(
        (i) => candidates.has(i) && (pairs[i][0] === a || pairs[i][1] === b),
      );
      if (keep === undefined && preserve) return false;
      const i = keep ?? candidates.values().next().value!;
      candidates.delete(i);
      const [input, output] = pairs[i];
      edges[input] = base.edges[a];
      edges[output] = base.edges[b];
      return true;
    };
    const pending = requests.filter((r) => !assign(r, true));
    for (const r of pending) assign(r, false);
    const next = { ...base, edges };
    const canonical = (links: Link[]) =>
      links
        .map((l) => l.join(">"))
        .sort()
        .join(";");
    if (canonical(predict(next)) !== canonical(wanted))
      throw Error("Requested links did not survive the order check.");
    return next;
  }
  return { predict, solve, links: predict(base) };
}
