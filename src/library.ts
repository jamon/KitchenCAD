import { decode, encode, type Layout } from "./layout.ts";
import { initialPairs, matchesSites, type HutPair } from "./hutMove.ts";

export type Snapshot = { layout: Layout; seed: string; pairs: HutPair[] };
export type Design = { code: string; seed: string; pairs: HutPair[] };
export type Draft = {
  id: string;
  name: string;
  revision: string;
  updated: number;
  opened: number;
  design: Design;
};
export type Version = {
  number: number;
  time: number;
  reason: "Saved" | "Copied code" | "Before restore";
  design: Design;
  gameCode?: string;
};
const root = "kitchen-workbench.library.1.",
  active = root + "active",
  prefix = root + "draft.",
  legacy = "kitchen-workbench.v1";
const versionKey = (id: string, n: number) => `${root}version.${id}.${n}`;
export const pack = ({ layout, seed, pairs }: Snapshot): Design => ({
  code: encode(layout),
  seed,
  pairs,
});
export function unpack(d: Design): Snapshot {
  const layout = decode(d.code);
  if (
    typeof d.seed !== "string" ||
    !Array.isArray(d.pairs) ||
    (d.pairs.length && !matchesSites(layout, d.pairs))
  )
    throw Error("Invalid seed or pair data in this layout.");
  return { layout, seed: d.seed, pairs: d.pairs };
}
export function sameDesign(a: Design, b?: Design) {
  return (
    !!b &&
    a.code === b.code &&
    a.seed === b.seed &&
    JSON.stringify(a.pairs) === JSON.stringify(b.pairs)
  );
}
export function makeDraft(design: Design, name: string): Draft {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    name,
    revision: crypto.randomUUID(),
    updated: now,
    opened: now,
    design,
  };
}
export function generatedName(existing: string[]) {
  const words = [
    "Maple",
    "Copper",
    "Juniper",
    "Pepper",
    "Clover",
    "Olive",
    "Honey",
    "Walnut",
    "Rosemary",
    "Lemon",
    "Ginger",
    "Cinnamon",
    "Poppy",
    "Sage",
    "Basil",
    "Willow",
  ];
  const places = [
    "Kitchen",
    "Café",
    "Diner",
    "Bistro",
    "Grill",
    "Pantry",
    "Table",
    "Bakery",
  ];
  const pick = (a: string[]) => a[Math.floor(Math.random() * a.length)];
  const base = `${pick(words)} ${pick(places)}`,
    used = new Set(existing);
  let name = base;
  for (let n = 2; used.has(name); n++) name = `${base} ${n}`;
  return name;
}

type BackupLayout = Pick<Draft, "name" | "updated" | "design"> & {
  versions: Version[];
};
const format = "kitchencad-library-1";

export function checkedDesign(d: Design) {
  if (
    !d ||
    typeof d.code !== "string" ||
    typeof d.seed !== "string" ||
    !Array.isArray(d.pairs) ||
    d.pairs.some(
      (p) => !p || typeof p.input !== "string" || typeof p.output !== "string",
    )
  )
    throw Error("Invalid layout data.");
  unpack(d);
  return {
    code: d.code,
    seed: d.seed,
    pairs: d.pairs.map(({ number, input, output }) => ({
      number,
      input,
      output,
    })),
  };
}
function timestamp(value: number) {
  if (!Number.isSafeInteger(value) || value < 0 || value > 8640000000000000)
    throw Error("Invalid date.");
  return value;
}
function checkedLayout(item: BackupLayout): BackupLayout {
  if (
    !item ||
    typeof item.name !== "string" ||
    !item.name.trim() ||
    !Array.isArray(item.versions)
  )
    throw Error("Missing layout name or version list.");
  const versions = item.versions.map((v, i) => {
    if (
      !v ||
      v.number !== i + 1 ||
      !["Saved", "Copied code", "Before restore"].includes(v.reason)
    )
      throw Error("Invalid history at version " + (i + 1) + ".");
    if (v.gameCode !== undefined) {
      if (typeof v.gameCode !== "string") throw Error("Invalid game code.");
      decode(v.gameCode);
    }
    return {
      number: v.number,
      reason: v.reason,
      time: timestamp(v.time),
      design: checkedDesign(v.design),
      gameCode: v.gameCode,
    };
  });
  return {
    name: item.name.trim(),
    updated: timestamp(item.updated),
    design: checkedDesign(item.design),
    versions,
  };
}
function parseBackup(text: string): BackupLayout[] {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw Error("Could not read JSON. Choose a KitchenCAD backup file.");
  }
  if (data?.format === "kitchen-draft-1")
    return [checkedLayout({ ...data, updated: Date.now(), versions: [] })];
  if (
    data?.format !== format ||
    !Array.isArray(data.layouts) ||
    !data.layouts.length
  )
    throw Error("Expected a KitchenCAD backup with at least one layout.");
  return data.layouts.map((item: BackupLayout, i: number) => {
    try {
      return checkedLayout(item);
    } catch (e) {
      throw Error(
        "Layout " +
          (i + 1) +
          ": " +
          (e instanceof Error ? e.message : String(e)),
      );
    }
  });
}

// The working copy is one replaceable record. Edits never rewrite version
// history, and a successful version write is independent of later edits.
export function layoutStore(storage: Storage) {
  function read(id: string) {
    const raw = storage.getItem(prefix + id);
    if (raw === null) return;
    const d = JSON.parse(raw) as Draft;
    if (d.id !== id || !d.revision || typeof d.name !== "string")
      throw Error("Unreadable layout record.");
    unpack(d.design);
    return d;
  }
  function list() {
    const items: Draft[] = [],
      errors: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key?.startsWith(prefix)) continue;
      try {
        const d = read(key.slice(prefix.length));
        if (d) items.push(d);
      } catch {
        errors.push(key);
      }
    }
    items.sort(
      (a, b) => Math.max(b.updated, b.opened) - Math.max(a.updated, a.opened),
    );
    return { items, errors };
  }
  function create(design: Design, name?: string) {
    const d = makeDraft(
      design,
      name ?? generatedName(list().items.map((d) => d.name)),
    );
    storage.setItem(prefix + d.id, JSON.stringify(d));
    return d;
  }
  function update(d: Draft, design: Design, name = d.name, opening = false) {
    const current = storage.getItem(prefix + d.id);
    if (!current || JSON.parse(current).revision !== d.revision)
      throw Error(
        "This layout changed in another tab. Save a separate copy to keep your edits.",
      );
    const next = {
      ...d,
      name,
      design,
      revision: opening ? d.revision : crypto.randomUUID(),
      ...(opening ? { opened: Date.now() } : { updated: Date.now() }),
    };
    storage.setItem(prefix + d.id, JSON.stringify(next));
    return next;
  }
  function resume(fallback: Snapshot) {
    const id = storage.getItem(active);
    const previous = (id && read(id)) || list().items[0];
    if (previous) return previous;
    const code = storage.getItem(legacy);
    if (!code) return create(pack(fallback));
    const layout = decode(code),
      seed = storage.getItem(legacy + ".seed") ?? fallback.seed;
    const labels = JSON.parse(storage.getItem(legacy + ".pairs") ?? "null");
    const pairs =
      labels?.code === encode(layout) &&
      Array.isArray(labels.pairs) &&
      matchesSites(layout, labels.pairs)
        ? labels.pairs
        : initialPairs(layout, seed);
    return create(pack({ layout, seed, pairs }));
  }
  function versions(id: string) {
    const result: Version[] = [];
    for (let i = 1; ; i++) {
      const raw = storage.getItem(versionKey(id, i));
      if (raw === null) break;
      const v = JSON.parse(raw) as Version;
      if (v.number !== i) throw Error(`Could not read version ${i}.`);
      result.push(v);
    }
    return result.reverse();
  }
  function save(
    d: Draft,
    reason: Version["reason"],
    gameCode?: string,
    knownCount = 0,
  ) {
    const current = storage.getItem(prefix + d.id);
    if (!current || JSON.parse(current).revision !== d.revision)
      throw Error("Layout changed in another tab. Save a separate copy first.");
    let number = knownCount + 1;
    while (storage.getItem(versionKey(d.id, number)) !== null) number++;
    const version: Version = {
      number,
      time: Date.now(),
      reason,
      design: d.design,
      gameCode,
    };
    storage.setItem(versionKey(d.id, number), JSON.stringify(version));
    return version;
  }
  function exportBackup(selected?: Draft) {
    const { items, errors } = selected
      ? { items: [selected], errors: [] }
      : list();
    if (errors.length)
      throw Error("Could not export unreadable layouts: " + errors.join(", "));
    if (!items.length) throw Error("No layouts to export.");
    const layouts = items.map((d) => {
      if (read(d.id)?.revision !== d.revision)
        throw Error("Layout changed. Reopen Layouts before exporting.");
      return checkedLayout({ ...d, versions: versions(d.id).reverse() });
    });
    return JSON.stringify({ format, layouts }, null, 2);
  }
  function importBackup(text: string) {
    // Validate the entire file before writing. Never trust imported storage IDs.
    const layouts = parseBackup(text);
    const used = new Set(list().items.map((d) => d.name.toLowerCase()));
    const added: Draft[] = [],
      written: string[] = [];
    function insert(key: string, value: unknown) {
      if (storage.getItem(key) !== null)
        throw Error("Layout ID already exists.");
      storage.setItem(key, JSON.stringify(value));
      written.push(key);
    }
    try {
      for (const item of layouts) {
        let name = item.name;
        for (let i = 2; used.has(name.toLowerCase()); i++)
          name = item.name + " (" + i + ")";
        used.add(name.toLowerCase());
        const d = {
          ...makeDraft(item.design, name),
          updated: item.updated,
          opened: 0,
        };
        for (const v of item.versions) insert(versionKey(d.id, v.number), v);
        insert(prefix + d.id, d);
        added.push(d);
      }
    } catch (e) {
      for (const key of written.reverse()) storage.removeItem(key);
      throw e;
    }
    return added;
  }
  function remove(d: Draft, count: number) {
    if (read(d.id)?.revision !== d.revision || versions(d.id).length !== count)
      throw Error("Layout or history changed. Reopen Layouts before deleting.");
    storage.removeItem(prefix + d.id);
    for (let n = 1; n <= count; n++) storage.removeItem(versionKey(d.id, n));
    if (storage.getItem(active) === d.id) storage.removeItem(active);
  }
  function bytes() {
    let total = 0;
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (
        key?.startsWith(root) ||
        key === legacy ||
        key?.startsWith(legacy + ".")
      )
        total += 2 * (key.length + (storage.getItem(key)?.length ?? 0));
    }
    return total;
  }
  return {
    exportBackup,
    importBackup,
    remove,
    bytes,
    read,
    list,
    create,
    update,
    resume,
    versions,
    save,
    activate: (id: string) => storage.setItem(active, id),
  };
}
