import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { layoutStore, pack, unpack, sameDesign } from "../src/library.ts";
import { shareUrl, shareFragment, readShare } from "../src/share.ts";
import { decode } from "../src/layout.ts";
import { initialPairs } from "../src/hutMove.ts";

const code = readFileSync(
  new URL("../north-pole-conveyors.txt", import.meta.url),
  "utf8",
).trim();
const layout = decode(code),
  seed = "snowtest",
  pairs = initialPairs(layout, seed);
const starter = { layout, seed, pairs };
function storage() {
  const data = new Map();
  return {
    get length() {
      return data.size;
    },
    key: (i) => [...data.keys()][i],
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, v),
    removeItem: (k) => data.delete(k),
  };
}

test("the first library load carries over the original seed and numbered pairs once", () => {
  const s = storage(),
    key = "kitchen-workbench.v1",
    labels = pairs.map((p, i) => ({ ...p, number: i + 11 }));
  s.setItem(key, code);
  s.setItem(key + ".seed", "elftest");
  s.setItem(key + ".pairs", JSON.stringify({ code, pairs: labels }));
  const db = layoutStore(s),
    d = db.resume(starter);
  assert.deepEqual(unpack(d.design), {
    layout,
    seed: "elftest",
    pairs: labels,
  });
  db.activate(d.id);
  db.update(d, pack(starter), "My kitchen");
  assert.equal(layoutStore(s).resume(starter).name, "My kitchen");
  assert.equal(db.list().items.length, 1);
});

test("autosave, versions and the active layout survive switching and reloading independently", () => {
  const s = storage(),
    db = layoutStore(s),
    a = db.resume(starter),
    b = db.create(a.design);
  assert.notEqual(a.name, b.name);
  assert.notEqual(a.id, b.id);
  db.save(a, "Saved");
  const next = db.update(a, { ...a.design, seed: "elftest" });
  assert.equal(db.versions(a.id).length, 1);
  assert.equal(sameDesign(next.design, db.versions(a.id)[0].design), false);
  db.save(next, "Copied code", code);
  db.save(next, "Saved");
  db.activate(b.id);
  assert.equal(layoutStore(s).resume(starter).id, b.id);
  assert.equal(db.versions(b.id).length, 0);
  const [third, second, first] = db.versions(a.id);
  assert.equal(third.number, 3);
  assert.equal(second.gameCode, code);
  assert.equal(first.design.seed, seed);
  assert.deepEqual(db.read(a.id).design, second.design);
});

test("a stale edit cannot replace a newer draft, and a separate copy keeps the conflicting work", () => {
  const s = storage(),
    db = layoutStore(s),
    a = db.resume(starter),
    other = layoutStore(s);
  const changed = other.update(a, { ...a.design, seed: "elftest" });
  assert.throws(() => db.update(a, a.design), /another tab/);
  assert.throws(() => db.save(a, "Saved"), /another tab/);
  const copy = db.create(a.design);
  assert.equal(db.read(a.id).revision, changed.revision);
  assert.equal(db.read(copy.id).design.seed, seed);
});

test("failed draft and version writes leave the last stored work intact", () => {
  const s = storage(),
    db = layoutStore(s),
    a = db.resume(starter);
  db.save(a, "Saved");
  s.setItem = () => {
    throw Error("quota");
  };
  assert.throws(() => db.update(a, { ...a.design, seed: "new" }), /quota/);
  assert.throws(() => db.save(a, "Saved"), /quota/);
  assert.deepEqual(db.read(a.id), a);
  assert.equal(db.versions(a.id).length, 1);
});

test("layout and full backups preserve independent drafts, numbered history and copied codes", () => {
  const db = layoutStore(storage()),
    a = db.create(pack(starter), "Winter Café");
  db.activate(a.id);
  db.save(a, "Copied code", code);
  const b = db.update(a, { ...a.design, seed: "elftest" });
  db.save(b, "Saved");
  const c = db.create(a.design, "Maple");
  const one = db.exportBackup(b),
    all = db.exportBackup();
  const [copy] = db.importBackup(one);
  assert.notEqual(copy.id, b.id);
  assert.equal(copy.name, "Winter Café (2)");
  assert.deepEqual(copy.design, b.design);
  assert.deepEqual(db.versions(copy.id), db.versions(b.id));
  assert.equal(db.resume(starter).id, a.id);
  const other = layoutStore(storage());
  assert.equal(other.importBackup(all).length, 2);
  assert.deepEqual(
    other
      .list()
      .items.map((d) => d.name)
      .sort(),
    [c.name, a.name],
  );
  assert.equal(
    other.versions(other.list().items.find((d) => d.name === a.name).id)[1]
      .gameCode,
    code,
  );
});

test("bad history and quota failure do not leave partial imports", () => {
  const s = storage(),
    db = layoutStore(s),
    a = db.resume(starter);
  db.save(a, "Saved");
  db.create(a.design);
  const all = db.exportBackup(),
    bad = JSON.parse(all);
  bad.layouts.find((x) => x.versions.length).versions[0].design.pairs[0].input =
    "0,0";
  const before = db.bytes();
  assert.throws(() => db.importBackup(JSON.stringify(bad)), /Layout /);
  assert.equal(db.bytes(), before);
  const put = s.setItem;
  let writes = 0;
  s.setItem = (k, v) => {
    if (++writes === 3) throw Error("quota");
    put(k, v);
  };
  assert.throws(() => db.importBackup(all), /quota/);
  assert.equal(db.bytes(), before);
  assert.equal(db.list().items.length, 2);
});

test("delete checks the reviewed history and removes only that layout", () => {
  const s = storage(),
    db = layoutStore(s),
    a = db.resume(starter),
    b = db.create(a.design);
  db.activate(a.id);
  db.save(a, "Saved");
  db.save(b, "Saved");
  assert.throws(() => db.remove(a, 0), /changed/);
  db.remove(a, 1);
  assert.equal(db.read(a.id), undefined);
  assert.equal(db.versions(a.id).length, 0);
  assert.equal(db.resume(starter).id, b.id);
  assert.equal(db.versions(b.id).length, 1);
});

test("sharing carries the selected design, not the local library or host query", () => {
  const a = { name: "❄ Noël & 豆 #1", design: pack(starter) };
  const fragment = shareFragment(a),
    url = shareUrl("https://example.org/KitchenCAD/?old=1#old", fragment);
  assert.match(
    url,
    /^https:\/\/example.org\/KitchenCAD\/#layout=[a-zA-Z0-9_-]+$/,
  );
  assert.deepEqual(readShare(url), a);
  assert.deepEqual(readShare(fragment), a);
  assert.throws(() => shareUrl("file:///secret/my.html", fragment));
  assert.throws(() => readShare("#layout=abcd"));
  assert.throws(() =>
    readShare(
      shareFragment({
        ...a,
        design: {
          ...a.design,
          pairs: [{ number: 1, input: "1,1", output: "1,2" }],
        },
      }),
    ),
  );
});
