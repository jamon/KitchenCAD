import { createMemo, createSignal, For, Show, onCleanup } from "solid-js";
import { render } from "solid-js/web";
import { Button } from "@kobalte/core/button";
import { Dialog } from "@kobalte/core/dialog";
import { background } from "./geometry";
import {
  initialPairs,
  matchesSites,
  swapPorts,
  followSites,
  keepBelt,
  removePair,
  type HutPair,
} from "./hutMove";
import { createSelection } from "./selection";
import { connections, connect, northPole, hatchEdge } from "./connections";
import { wallKey } from "./geometry";
import { analyze, freeSites, type Hatch } from "./belt";
import { createLibrary } from "./LibraryPanel";
import { unpack, type Snapshot } from "./library";
import { createGameSetup } from "./GameSetup";
import { createHuts } from "./Huts";

import { singlePair } from "./pair";
import {
  decode,
  encode,
  payload,
  parse,
  integer,
  tile,
  resize,
  first,
  NORTH,
  roomTypes,
  edgeTypes,
  type Layout,
  type Point,
  type Edge,
} from "./layout";
import north from "../north-pole-conveyors.txt?raw";
import customNorth from "../north-pole-9brbiuvu-corrected.txt?raw";
import westOnly from "../north-pole-west-only.txt?raw";
import cross from "../north-pole-cross-garden.txt?raw";
import dense from "../north-pole-hut-stress-test.txt?raw";
import elf from "../elf-banquet.txt?raw";
import banquet from "../banquet-hall-control.txt?raw";
import logo from "./kitchencad.svg?inline";
import "./style.css";

const examples: Record<
  string,
  { code: string; seed?: string; pairs?: HutPair[] }
> = {
  "North Pole": { code: north },
  "North Pole · 9brbiuvu": {
    code: customNorth,
    seed: "9brbiuvu",
    // The design's labels differ from the game's placement order.
    pairs: [
      { number: 1, input: "1,7", output: "1,6" },
      { number: 2, input: "23,8", output: "23,5" },
      { number: 3, input: "23,6", output: "23,7" },
    ],
  },
  "North Pole · 13 pairs": { code: dense },
  "Cross-garden": { code: cross },
  "West garden only": { code: westOnly },
  "Elf Banquet": { code: elf },
  "Banquet Hall": { code: banquet },
};
const settings: Record<string, number> = {
  "North Pole": NORTH,
  "Elf Banquet": -1864626837,
  "Banquet Hall": 206822591,
  City: 2002876295,
  Country: 447437163,
  Alpine: -1864906012,
  Autumn: -405456638,
  Turbo: 1736695492,
  "Witch Hut": 424841351,
  Romantic: 1766067755,
  Random: 0,
};
const profiles: Record<string, number> = {
  "Christmas Layout": -791067106,
  "Banquet Layout": -921257357,
  Basic: 222370461,
  Diner: -80202533,
  Medium: -2045800810,
  Extended: 557943155,
  Huge: 154938708,
};
const colors = ["#d7dada", "#dddde9", "#f4d5a9", "#b9daf1", "#c5e3b8"];
const tools = [
  "Inspect",
  "Room rectangle",
  "Erase tiles",
  "Opening",
  "Remove opening",
  "Belt start",
  "Belt end",
  "Hut site",
] as const;
type Tool = (typeof tools)[number];
function App() {
  const starter = decode(north);
  const library = createLibrary(
    {
      layout: starter,
      seed: "snowtest",
      pairs: initialPairs(starter, "snowtest"),
    },
    loadDocument,
    (msg) => note(msg),
  );
  const {
    layout: initial,
    seed: initialSeed,
    pairs: restored,
  } = library.initial;
  const [seed, setSeed] = createSignal(initialSeed);
  const [pairs, setPairs] = createSignal(restored);
  const [firstPort, setFirstPort] = createSignal<string>();
  const snapshot = () => ({ layout: model(), seed: seed(), pairs: pairs() });
  const [model, setModel] = createSignal(initial),
    [past, setPast] = createSignal<Snapshot[]>([]),
    [future, setFuture] = createSignal<Snapshot[]>([]);
  const [tool, setTool] = createSignal<Tool>("Inspect"),
    [room, setRoom] = createSignal(initial.rooms[0][0]),
    [kind, setKind] = createSignal(2);
  const [selected, select] = createSignal(-1),
    [anchor, setAnchor] = createSignal<Point>(),
    [hover, setHover] = createSignal<Point>(),
    [zoom, setZoom] = createSignal(1);
  const [message, note] = createSignal(""),
    [modal, setModal] = createSignal(""),
    [draft, setDraft] = createSignal(""),
    [error, setError] = createSignal("");
  const selection = createSelection(model, commit, selected, select, note);
  const view = selection.view;
  const report = createMemo(() => analyze(view()));
  const pair = createMemo(() => singlePair(view(), report()));
  const polar = () => model().setting === NORTH;
  const links = createMemo(() => connections(view(), report()));
  const gardens = createMemo(() =>
    view()
      .rooms.filter((r) => r[1] === 4)
      .map((r) => r[0]),
  );
  const displayedPairs = createMemo(() =>
    followSites(model(), view(), pairs()),
  );
  const [hutDrag, setHutDrag] = createSignal<string>();
  const options = createMemo(() =>
    tool() === "Hut site" || !!hutDrag()
      ? freeSites(model(), report())
      : new Map<string, Edge>(),
  );
  function portPosition(point: Point) {
    const origin = hutDrag(),
      target = hover();
    if (!origin || !target) return point;
    if (String(point) === origin) return target;
    if (String(point) === String(target))
      return origin.split(",").map(Number) as Point;
    return point;
  }
  const equipmentTool = (t: Tool) => t.startsWith("Belt") || t === "Hut site";
  let inspector!: HTMLDivElement;
  const huts = createHuts(
    view,
    displayedPairs,
    seed,
    (s, continued) => {
      const fixed = pairs().length ? pairs() : initialPairs(model(), s);
      if (continued) current(model(), s, fixed);
      else commit(model(), s, fixed);
    },
    dropPort,
    (p) =>
      commit(
        removePair(model(), p),
        seed(),
        pairs().filter((q) => q.number !== p.number),
      ),
  );
  function dropPort(a: string, b: string) {
    const m = model(),
      edge = options().get(b);
    selection.clear();
    note("");
    if (inspector) inspector.scrollTop = 0;
    if (a === b) {
      huts.choose(a);
      return;
    }
    if (edge) {
      const index = analyze(m).sites.find((s) => String(s.hut) === a)!.hatch
        .index;
      const edges = m.edges.slice();
      edges[index] = edge;
      const next = keepBelt(m, { ...m, edges }, index);
      commit(next, seed(), swapPorts(pairs(), a, b));
    } else if (huts.markers().has(b))
      commit(m, seed(), swapPorts(pairs(), a, b));
    huts.choose(b);
  }
  function loadDocument(s: Snapshot) {
    selection.setChoice();
    choose("Inspect");
    setPast([]);
    setFuture([]);
    setZoom(1);
    setRoom(s.layout.rooms[0][0]);
    current(s.layout, s.seed, s.pairs, false);
    if (inspector) inspector.scrollTop = 0;
  }
  function current(
    next: Layout,
    nextSeed: string,
    nextPairs: HutPair[],
    autosave = true,
  ) {
    setFirstPort();
    setPairs(nextPairs);
    huts.clear();
    setSeed(nextSeed);
    selection.clear();
    setModel(next);
    setAnchor();
    note("");
    if (!next.rooms.some((r) => r[0] === room())) setRoom(next.rooms[0][0]);
    if (!polar() && equipmentTool(tool())) setTool("Inspect");
    if (autosave) library.persist(snapshot());
  }
  function commit(next: Layout, nextSeed = seed(), explicit?: HutPair[]) {
    const nextPairs =
      explicit ??
      (pairs().length
        ? followSites(model(), next, pairs())
        : initialPairs(next, nextSeed));
    if (
      !explicit &&
      (pairs().length ||
        (!analyze(model()).sites.length &&
          analyze(next).sites.length % 2 === 1)) &&
      next.setting === NORTH &&
      !matchesSites(next, nextPairs)
    ) {
      note(
        pairs().length
          ? "This would split a hut pair. Move or remove the pair first."
          : "Use Add pair to place both hut ports together.",
      );
      return;
    }
    setPast([...past().slice(-79), snapshot()]);
    setFuture([]);
    current(next, nextSeed, next.setting === NORTH ? nextPairs : []);
  }
  function undo() {
    if (!past().length) return;
    setFuture([...future(), snapshot()]);
    const s = past().at(-1)!;
    current(s.layout, s.seed, s.pairs);
    setPast(past().slice(0, -1));
  }
  function redo() {
    if (!future().length) return;
    setPast([...past(), snapshot()]);
    const s = future().at(-1)!;
    current(s.layout, s.seed, s.pairs);
    setFuture(future().slice(0, -1));
  }
  function choose(t: Tool) {
    huts.clear();
    setHutDrag();
    setFirstPort();
    setTool(t);
    drawing = undefined;
    setAnchor();
    note("");
    if (t !== "Inspect") selection.clear();
  }
  function open(title: string, text = "") {
    setError("");
    setDraft(text);
    setModal(title);
  }
  const build = "KitchenCAD " + import.meta.env.KITCHENCAD_BUILD;
  const readOnlyDialog = () =>
    ["Game code", "Diagnostics", "Licenses"].includes(modal());
  async function copyDiagnostics() {
    const prepared = huts.solution();
    const code = encode(model());
    const output =
      prepared.next && !(polar() && report().sites.length && !pairs().length)
        ? encode(prepared.next)
        : undefined;
    const text = JSON.stringify(
      {
        build,
        layoutCode: code,
        seed: seed(),
        requestedPairs: pairs(),
        gameCode: output ?? null,
        exportIssue: output
          ? undefined
          : (prepared.error ?? "Unresolved hut sites"),
      },
      null,
      2,
    );
    try {
      await navigator.clipboard.writeText(text);
      note("Diagnostics copied: build, layout, seed and hut pairs.");
    } catch {
      open("Diagnostics", text);
    }
  }
  const paired = () => polar() && pairs().length > 0;
  const setup = createGameSetup(
    createMemo(() => {
      const next = huts.solution().next;
      return paired() && next
        ? { code: encode(next), seed: seed() }
        : undefined;
    }),
    note,
    () => {
      const target = library.draft();
      return (code: string) => library.checkpoint("Copied code", code, target);
    },
  );
  const needSeed = () =>
    paired() && !huts.solution().next && !!huts.solution().solve;
  const transferLabel = () =>
    paired()
      ? huts.solution().next
        ? setup.label()
        : needSeed()
          ? huts.running()
            ? "Searching…"
            : huts.found().length
              ? "Choose seed"
              : "Find seed"
          : "Check pairs"
      : "Copy game code";
  async function copy() {
    const prepared = huts.solution();
    if (
      !prepared.next ||
      (polar() && report().sites.length && !pairs().length)
    ) {
      if (tool() !== "Inspect") choose("Inspect");
      selection.clear();
      inspector.scrollTop = 0;
      if (needSeed()) {
        if (!huts.running() && !huts.found().length) huts.search();
        note(huts.found().length ? "Choose a seed in Hut pairs." : "");
      } else note(prepared.error ?? "Resolve the hut layout before copying.");
      return;
    }
    if (paired()) {
      setup.open();
      return;
    }
    const code = encode(prepared.next),
      target = library.draft();
    try {
      await navigator.clipboard.writeText(code);
      const saved = library.checkpoint("Copied code", code, target);
      note(
        saved
          ? "Game code copied and version saved."
          : "Game code copied. Version not saved.",
      );
    } catch {
      open("Game code", code);
    }
  }
  function attempt(fn: () => void) {
    try {
      fn();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (modal()) setError(msg);
      else note(msg);
    }
  }
  function submit() {
    attempt(() => {
      const text = draft().trim();
      if (readOnlyDialog()) {
        setModal("");
        return;
      }
      if (
        modal() === "Import code" &&
        /^(?:https?:\/\/[^#]+)?#layout=/.test(text)
      ) {
        setModal("");
        library.incoming(text);
        return;
      }
      if (modal() === "Import code" && text.startsWith("{")) {
        const backup = JSON.parse(text);
        if (
          backup.format !== "kitchen-draft-1" ||
          typeof backup.name !== "string"
        )
          throw Error("Expected a downloaded kitchen draft.");
        library.create(unpack(backup.design), backup.name);
        setModal("");
        return;
      }
      const m = modal() === "Import code" ? decode(text) : parse(text);
      selection.setChoice();
      if (modal() === "Import code")
        library.create({
          layout: m,
          seed: seed(),
          pairs: initialPairs(m, seed()),
        });
      else commit(m, seed(), initialPairs(m, seed()));
      choose("Inspect");
      setModal("");
      if (text.startsWith("1") && !text.includes(":") && m.setting === 0)
        note("v1 random imported. v2 random uses the unlocked setting pool.");
    });
  }
  const [newType, setNewType] = createSignal(3);
  function addRoom(type: number) {
    const ids = new Set(model().rooms.map((r) => r[0]));
    let id = 1;
    while (ids.has(id)) id++;
    commit({ ...model(), rooms: [...model().rooms, [id, type]] });
    setRoom(id);
    choose("Room rectangle");
  }
  function changeType(type: number) {
    const id = selection.id();
    commit({
      ...model(),
      rooms: model().rooms.map((r) => (r[0] === id ? [id, type] : r)),
    });
    selection.room(id);
  }
  function wallOpening(type: number) {
    const wall = selection.wall();
    if (!wall) return;
    const [x, y, u, v] = wall;
    if (
      model().edges.some(
        ([a, b, c, d]) =>
          (a === x && b === y && c === u && d === v) ||
          (a === u && b === v && c === x && d === y),
      )
    ) {
      note("That segment already has an opening.");
      return;
    }
    const index = model().edges.length;
    commit({ ...model(), edges: [...model().edges, [x, y, u, v, type]] });
    selection.edge(index);
  }
  const active = () => model().edges[selected()];
  function updateEdge(index: number, e?: Edge) {
    const edges = model().edges.slice();
    if (e) edges[index] = e;
    else edges.splice(index, 1);
    commit({ ...model(), edges });
    if (e) select(index);
  }
  function pick(h: Hatch) {
    const next = connect(model(), h);
    commit(next);
    const r = analyze(next);
    if (!r.starts.length) choose("Belt start");
    else if (!r.ends.length) choose("Belt end");
    else {
      choose("Inspect");
      selection.edge(0);
    }
  }
  function endpoint(which: "start" | "end") {
    const list = () => (which === "start" ? links().starts : links().ends);
    return (
      <label>
        {which === "start" ? "Start · Kitchen" : "End · Dining"}
        <select
          disabled={!list().length}
          onChange={(e) => {
            if (e.currentTarget.value !== "")
              pick(list()[+e.currentTarget.value]);
          }}
        >
          <Show when={!list().length || list()[0].index < 0}>
            <option value="" selected>
              {list().length ? "Choose a wall segment" : "No shared wall"}
            </option>
          </Show>
          <For each={list()}>
            {(h, i) => (
              <option value={i()} selected={i() === 0 && h.index >= 0}>
                {h.index < 0 ? "+ Hatch " : ""}({h.inside.join(", ")}) ↔ (
                {h.outside.join(", ")})
              </option>
            )}
          </For>
        </select>
      </label>
    );
  }
  function idField(
    field: "profile" | "setting",
    options: Record<string, number>,
  ) {
    return (
      <label>
        {field === "profile" ? "Layout profile" : "Setting"}
        <select
          onChange={(e) => {
            if (e.currentTarget.value !== "")
              commit({ ...model(), [field]: +e.currentTarget.value });
          }}
        >
          <For each={Object.entries(options)}>
            {([name, id]) => (
              <option value={id} selected={model()[field] === id}>
                {name}
              </option>
            )}
          </For>
          <Show when={!Object.values(options).includes(model()[field])}>
            <option selected value="">
              Custom · {model()[field]}
            </option>
          </Show>
        </select>
      </label>
    );
  }
  function onKey(e: KeyboardEvent) {
    if (modal() || setup.opened() || library.modal()) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      if (!e.repeat) library.checkpoint();
      return;
    }
    if (e.key === "Escape") {
      choose("Inspect");
      selection.clear();
    }
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLTextAreaElement
    )
      return;
    if (
      e.target instanceof HTMLSelectElement ||
      (e.target instanceof HTMLElement && e.target.isContentEditable)
    )
      return;
    if (
      e.key === "Delete" &&
      !e.repeat &&
      !selection.wall() &&
      !selection.dragging() &&
      (selection.id() || selected() >= 0)
    ) {
      e.preventDefault();
      selection.remove();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      e.shiftKey ? redo() : undo();
    }
  }
  window.addEventListener("keydown", onKey);
  onCleanup(() => window.removeEventListener("keydown", onKey));
  let drawing: Point | undefined;
  function hutAt(e: PointerEvent & { currentTarget: SVGSVGElement }) {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      e.currentTarget.getScreenCTM()!.inverse(),
    );
    const key = Math.floor(p.x / 32) + "," + Math.floor(model().h - p.y / 32);
    return huts.markers().has(key) || options().has(key) ? key : undefined;
  }
  function startDrawing(e: PointerEvent & { currentTarget: SVGSVGElement }) {
    if (tool() === "Inspect") {
      const hut = hutAt(e);
      if (e.button === 0 && e.isPrimary && hut) {
        setHover(hut.split(",").map(Number) as Point);
        setHutDrag(hut);
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
      huts.clear();
      selection.begin(e);
      return;
    }
    if (
      (tool() !== "Room rectangle" && tool() !== "Erase tiles") ||
      anchor() ||
      e.button !== 0 ||
      !e.isPrimary
    )
      return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      e.currentTarget.getScreenCTM()!.inverse(),
    );
    const x = Math.floor(p.x / 32),
      y = Math.floor(model().h - p.y / 32);
    if (x < 0 || x >= model().w || y < 0 || y >= model().h) return;
    drawing = [x, y];
    setHover(drawing);
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function clickBoard(e: MouseEvent & { currentTarget: SVGSVGElement }) {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      e.currentTarget.getScreenCTM()!.inverse(),
    );
    const m = model(),
      fx = p.x / 32,
      fy = m.h - p.y / 32;
    const x = Math.floor(fx),
      y = Math.floor(fy);
    if (tool() === "Hut site") {
      const key = `${x},${y}`,
        edge = options().get(key),
        first = firstPort();
      if (!edge) {
        note("Choose a free + for the new pair.");
        return;
      }
      if (!first) {
        setFirstPort(key);
        note("");
        return;
      }
      if (key === first) {
        setFirstPort();
        return;
      }
      const next = { ...m, edges: [...m.edges, options().get(first)!, edge] };
      const number = Math.max(0, ...pairs().map((p) => p.number)) + 1;
      const wanted = [...pairs(), { number, input: first, output: key }];
      if (!matchesSites(next, wanted) || analyze(next).issues.length) {
        note("These sites overlap or block the belt. Choose another output.");
        return;
      }
      commit(next, seed(), wanted);
      choose("Inspect");
      huts.choose(first);
      return;
    }
    if (tool() === "Room rectangle" || tool() === "Erase tiles") {
      if (x < 0 || y < 0 || x >= m.w || y >= m.h) return;
      const a = anchor() ?? drawing;
      drawing = undefined;
      if (!a) {
        setAnchor([x, y]);
        return;
      }
      const tiles = m.tiles.slice();
      for (let i = Math.min(a[0], x); i <= Math.max(a[0], x); i++)
        for (let j = Math.min(a[1], y); j <= Math.max(a[1], y); j++)
          tiles[i * m.h + j] = tool() === "Erase tiles" ? 0 : room();
      commit({ ...m, tiles });
      return;
    }
    const ix = Math.round(fx),
      iy = Math.round(fy);
    const edge: Edge =
      Math.abs(fx - ix) < Math.abs(fy - iy)
        ? [ix - 1, y, ix, y, kind()]
        : [x, iy - 1, x, iy, kind()];
    const [a, b, c, d] = edge;
    const idx = m.edges.findIndex(
      ([u, v, w, z]) =>
        (u === a && v === b && w === c && z === d) ||
        (u === c && v === d && w === a && z === b),
    );
    if (tool() === "Opening") {
      if (tile(m, a, b) === tile(m, c, d)) {
        note("Choose an edge between two different rooms or the exterior.");
        return;
      }
      if (idx >= 0) updateEdge(idx, edge);
      else {
        commit({ ...m, edges: [...m.edges, edge] });
        select(m.edges.length);
      }
    } else if (tool() === "Remove opening") {
      if (idx >= 0) updateEdge(idx);
    } else if (tool().startsWith("Belt")) {
      const h = candidates().find(
        (h) => wallKey(hatchEdge(h)) === wallKey(edge),
      );
      if (h) pick(h);
      else note("Choose a highlighted wall segment or hatch on the west room.");
    } else {
      select(idx);
      note(idx < 0 ? `Tile ${x}, ${y} · Room ${tile(m, x, y)}` : "");
    }
  }
  const sx = (x: number) => 32 * x + 16,
    sy = (y: number) => 32 * (model().h - y) - 16;
  const candidates = () =>
    tool() === "Belt start"
      ? links().starts
      : tool() === "Belt end"
        ? links().ends
        : [];
  const tiles = createMemo(() => {
    const m = view(),
      types = new Map(m.rooms);
    return m.tiles.map((id, i) => ({
      x: Math.floor(i / m.h),
      y: i % m.h,
      id,
      type: types.get(id) ?? 1,
    }));
  });
  const hint = () =>
    tool() === "Hut site"
      ? firstPort()
        ? "Choose + for OUT. Esc cancels."
        : "Choose + for IN, then + for OUT."
      : anchor()
        ? "Choose the opposite corner · Esc cancels"
        : tool().startsWith("Belt")
          ? "Choose a gold wall segment to add a hatch or promote an existing one."
          : tool() === "Inspect"
            ? selection.wall()
              ? "Drag the highlighted wall to resize, or choose an opening on the right."
              : selection.id()
                ? `Room ${selection.id()} · Drag inside to move, or drag a blue wall or corner to resize.`
                : selected() >= 0
                  ? "Drag to another wall · Delete removes this opening."
                  : huts.links().length
                    ? "Drag a hut to + to move it, or onto another hut to swap."
                    : "Select a room, drag a wall to resize, or click a wall to add an opening."
            : tool() === "Room rectangle" || tool() === "Erase tiles"
              ? "Drag a rectangle or click twice to set its corners."
              : "Click a wall segment.";
  return (
    <>
      <header>
        <strong class="brand">
          <img src={logo} width="36" height="36" alt="" />
          <span>
            Kitchen<span>CAD</span>
          </span>
        </strong>
        <library.Toolbar />
        <div class="spacer" />
        <Button disabled={!past().length} onClick={undo}>
          ↶ Undo
        </Button>
        <Button disabled={!future().length} onClick={redo}>
          ↷ Redo
        </Button>
        <Button onClick={() => open("Import code")}>Import</Button>
        <Button onClick={() => library.share()}>Share</Button>
        <Button
          class="copy"
          disabled={selection.dragging() || !!hutDrag()}
          onClick={copy}
        >
          {transferLabel()}
        </Button>
      </header>
      <library.Warning />
      <main>
        <aside class="left">
          <h3>Tools</h3>
          <For each={tools}>
            {(t) => (
              <Show when={!equipmentTool(t)}>
                <Button
                  class="tool"
                  aria-pressed={tool() === t}
                  onClick={() => {
                    choose(t);
                    selection.clear();
                    inspector.scrollTop = 0;
                  }}
                >
                  {t === "Inspect"
                    ? "Select"
                    : t === "Room rectangle"
                      ? "Draw room"
                      : t === "Opening"
                        ? "Add opening"
                        : t}
                </Button>
              </Show>
            )}
          </For>
          <Show when={tool() === "Opening"}>
            <label>
              Opening type
              <select
                value={kind()}
                onChange={(e) => setKind(+e.currentTarget.value)}
              >
                <For each={edgeTypes}>
                  {(name, i) => (
                    <option value={i()} selected={i() === kind()}>
                      {name}
                    </option>
                  )}
                </For>
              </select>
            </label>
          </Show>
          <h3>Rooms</h3>
          <For each={model().rooms}>
            {([id, type]) => (
              <Button
                class="tool room"
                aria-pressed={
                  selection.id() === id ||
                  (room() === id && tool() === "Room rectangle")
                }
                onClick={() => {
                  setRoom(id);
                  if (tool() !== "Room rectangle") {
                    choose("Inspect");
                    selection.room(id);
                  }
                }}
              >
                <i style={{ background: colors[type] ?? "#ded3de" }} />
                {roomTypes[type] ?? `Type ${type}`} · {id}
              </Button>
            )}
          </For>
          <div class="new-room">
            <select
              aria-label="New room type"
              onChange={(e) => setNewType(+e.currentTarget.value)}
            >
              <For each={roomTypes}>
                {(name, i) => (
                  <option selected={newType() === i()} value={i()}>
                    {name}
                  </option>
                )}
              </For>
            </select>
            <Button onClick={() => addRoom(newType())}>+ New room</Button>
          </div>
          <label class="examples">
            Examples
            <select
              onChange={(e) => {
                const preset = examples[e.currentTarget.value];
                e.currentTarget.value = "";
                if (!preset) return;
                selection.setChoice();
                const example = decode(preset.code),
                  fixed = preset.seed ?? seed();
                library.attempt(() =>
                  library.create({
                    layout: example,
                    seed: fixed,
                    pairs: preset.pairs ?? initialPairs(example, fixed),
                  }),
                );
              }}
            >
              <option value="">Load example…</option>
              <optgroup label="North Pole · Christmas Layout">
                <For
                  each={Object.keys(examples).filter(
                    (name) => name !== "Elf Banquet" && name !== "Banquet Hall",
                  )}
                >
                  {(name) => <option value={name}>{name}</option>}
                </For>
              </optgroup>
              <optgroup label="Banquet maps">
                <option value="Elf Banquet">Elf Banquet · Christmas</option>
                <option value="Banquet Hall">Banquet Hall</option>
              </optgroup>
            </select>
          </label>
          <Button
            ref={selection.setTrash}
            class="trash"
            classList={{
              over: selection.overTrash(),
              dragging: selection.dragging(),
            }}
            disabled={!selection.id() && selected() < 0}
            onClick={selection.remove}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              aria-hidden="true"
            >
              <path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7" />
            </svg>
            {selection.overTrash()
              ? "Drop to delete"
              : selection.id()
                ? "Delete room " + selection.id()
                : selected() >= 0
                  ? "Delete opening"
                  : "Trash"}
          </Button>
        </aside>
        <section class="workspace">
          <div class="bar">
            {idField("setting", settings)}
            {idField("profile", profiles)}
            <div class="spacer" />
            <Button
              aria-label="Zoom out"
              onClick={() => setZoom(Math.max(0.5, zoom() - 0.25))}
            >
              −
            </Button>
            <Button onClick={() => setZoom(1)} title="Fit the whole layout">
              Fit
            </Button>
            <Button aria-label="Zoom in" onClick={() => setZoom(zoom() + 0.25)}>
              +
            </Button>
          </div>
          <div class="scroll">
            <div
              class="paper"
              style={{ width: `${zoom() * 100}%`, height: `${zoom() * 100}%` }}
            >
              <svg
                role="img"
                aria-label="Kitchen floor plan, origin at bottom left"
                viewBox={`-35 -24 ${model().w * 32 + 56} ${model().h * 32 + 62}`}
                tabindex="0"
                class="board"
                classList={{
                  selecting: tool() === "Inspect",
                  invalid: selection.invalid(),
                  dragging: selection.dragging() || !!hutDrag(),
                }}
                onPointerDown={startDrawing}
                onPointerCancel={() => {
                  setHutDrag();
                  drawing = undefined;
                  setAnchor();
                }}
                onPointerUp={(e) => {
                  if (hutDrag()) {
                    const a = hutDrag()!,
                      b = hutAt(e);
                    if (b) attempt(() => dropPort(a, b));
                    else note("Drop on a + to move or another port to swap.");
                    setHutDrag();
                    return;
                  }
                  if (!drawing) return;
                  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
                    e.currentTarget.getScreenCTM()!.inverse(),
                  );
                  const x = Math.floor(p.x / 32),
                    y = Math.floor(model().h - p.y / 32);
                  if (x < 0 || x >= model().w || y < 0 || y >= model().h)
                    setAnchor();
                  else if (x !== drawing[0] || y !== drawing[1])
                    setAnchor(drawing);
                  else setAnchor();
                  drawing = undefined;
                }}
                onClick={(e) => {
                  if (tool() !== "Inspect") clickBoard(e);
                }}
                onMouseLeave={() => setHover()}
                onPointerMove={(e) => {
                  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
                    e.currentTarget.getScreenCTM()!.inverse(),
                  );
                  if (
                    drawing &&
                    (drawing[0] !== Math.floor(p.x / 32) ||
                      drawing[1] !== Math.floor(model().h - p.y / 32))
                  )
                    setAnchor(drawing);
                  setHover([
                    Math.floor(p.x / 32),
                    Math.floor(model().h - p.y / 32),
                  ]);
                }}
              >
                <For each={tiles()}>
                  {(p) => (
                    <g>
                      <rect
                        x={sx(p.x) - 16}
                        y={sy(p.y) - 16}
                        width="32"
                        height="32"
                        fill={p.id ? (colors[p.type] ?? "#ded3de") : "white"}
                        classList={{
                          chosen: p.id !== 0 && selection.id() === p.id,
                        }}
                        stroke="#35566140"
                        stroke-width=".8"
                      />
                      <Show when={p.id}>
                        <path
                          transform={`translate(${sx(p.x) - 16} ${sy(p.y) - 16})`}
                          d={[
                            [0, 1, "M0 0H32"],
                            [0, -1, "M0 32H32"],
                            [-1, 0, "M0 0V32"],
                            [1, 0, "M32 0V32"],
                          ]
                            .filter(
                              ([dx, dy]) =>
                                tile(
                                  view(),
                                  p.x + Number(dx),
                                  p.y + Number(dy),
                                ) !== p.id,
                            )
                            .map((s) => s[2])
                            .join(" ")}
                          stroke="#263b40"
                          stroke-width="2.4"
                        />
                      </Show>
                      <Show when={p.y === model().h - 1}>
                        <text x={sx(p.x)} y="-8">
                          {p.x}
                        </text>
                      </Show>
                      <Show when={p.x === 0}>
                        <text x="-16" y={sy(p.y) + 4}>
                          {p.y}
                        </text>
                      </Show>
                    </g>
                  )}
                </For>
                <Show when={polar()}>
                  <For each={Array.from(options().keys())}>
                    {(key) => {
                      const [x, y] = key.split(",").map(Number);
                      return (
                        <g transform={`translate(${sx(x)} ${sy(y)})`}>
                          <circle
                            r="10"
                            fill={key === firstPort() ? "#ffbd30" : "#fff"}
                            stroke="#247755"
                          />
                          <path
                            d="M-5 0H5M0 -5V5"
                            stroke="#126242"
                            stroke-width="2"
                          />
                        </g>
                      );
                    }}
                  </For>
                  <huts.Lines
                    sx={sx}
                    sy={sy}
                    hover={hover()}
                    drag={hutDrag()}
                  />
                  <For each={report().sites}>
                    {(s) => (
                      <g>
                        <g
                          transform={`translate(${sx(portPosition(s.hut)[0])} ${sy(portPosition(s.hut)[1])})`}
                          data-hut={String(s.hut)}
                        >
                          <Show
                            when={huts.markers().get(String(s.hut))}
                            fallback={
                              <>
                                <path
                                  d="M-10 10V-3L0 -11L10 -3V10Z"
                                  fill="#f9fff4"
                                  stroke="#17624d"
                                  stroke-dasharray="4 2"
                                  stroke-width="1.8"
                                />
                                <Show when={pair()}>
                                  {(p) => (
                                    <text class="hut-role" y="5">
                                      {p().input === s ? "IN" : "OUT"}
                                    </text>
                                  )}
                                </Show>
                              </>
                            }
                          >
                            {(marker) => (
                              <>
                                <title>{`${marker().role} ${s.hut} · Pair ${marker().number} · Partner ${marker().other}`}</title>
                                <rect
                                  x="-14"
                                  y="-14"
                                  width="28"
                                  height="28"
                                  rx="7"
                                  fill={
                                    marker().role === "IN"
                                      ? "#066653"
                                      : "#533591"
                                  }
                                  stroke={
                                    huts.from() === String(s.hut) ||
                                    huts.to() === String(s.hut)
                                      ? "#ffbd30"
                                      : "#fff"
                                  }
                                  stroke-width={
                                    huts.from() === String(s.hut) ||
                                    huts.to() === String(s.hut)
                                      ? 3
                                      : 1.2
                                  }
                                />
                                <text class="pair-number" y="-1">
                                  {marker().number}
                                </text>
                                <text class="pair-role" y="10">
                                  {marker().role}
                                </text>
                              </>
                            )}
                          </Show>
                        </g>
                        <circle
                          cx={sx(s.hatch.outside[0])}
                          cy={sy(s.hatch.outside[1])}
                          r="5"
                          fill="white"
                          stroke="#17624d"
                          stroke-width="2"
                        />
                      </g>
                    )}
                  </For>
                  <For each={report().steps}>
                    {({ at: [x, y], direction: [dx, dy] }, i) => (
                      <g
                        transform={`translate(${sx(x)} ${sy(y)}) rotate(${(Math.atan2(-dy, dx) * 180) / Math.PI})`}
                      >
                        <rect
                          x="-14"
                          y="-14"
                          width="28"
                          height="28"
                          rx="5"
                          fill={i() === 0 ? "#ad5019" : "#12695b"}
                        />
                        <path
                          d="M-5 -7L4 0L-5 7"
                          stroke="white"
                          stroke-width="3"
                          fill="none"
                        />
                      </g>
                    )}
                  </For>
                </Show>
                <Show when={tool() === "Inspect"}>
                  <selection.Handles />
                </Show>
                <For each={candidates().filter((h) => h.index < 0)}>
                  {(h) => (
                    <g
                      transform={`translate(${(sx(h.inside[0]) + sx(h.outside[0])) / 2} ${(sy(h.inside[1]) + sy(h.outside[1])) / 2})`}
                    >
                      <circle r="9" fill="#ffca40" stroke="#91450b" />
                      <path
                        d="M-5 0H5M0 -5V5"
                        stroke="#573513"
                        stroke-width="2"
                      />
                    </g>
                  )}
                </For>
                <For each={view().edges}>
                  {([x, y, u, v, k], i) => (
                    <g
                      data-opening={i()}
                      transform={`translate(${(sx(x) + sx(u)) / 2} ${(sy(y) + sy(v)) / 2}) rotate(${x === u ? 90 : 0})`}
                    >
                      <rect
                        x="-8"
                        y="-12"
                        width="16"
                        height="24"
                        fill="transparent"
                      />
                      <Show
                        when={
                          selected() === i() ||
                          candidates().some((h) => h.index === i())
                        }
                      >
                        <rect
                          x="-9"
                          y="-15"
                          width="18"
                          height="30"
                          rx="4"
                          fill="#ffbf36"
                          stroke="#9d4e0e"
                        />
                      </Show>
                      <rect
                        x="-3.5"
                        y="-11"
                        width="7"
                        height="22"
                        rx="1"
                        fill={
                          k === 2 ? "white" : k === 3 ? "#7648aa" : "#cb4e58"
                        }
                        stroke="#283f47"
                        stroke-width="1.4"
                      />
                    </g>
                  )}
                </For>
                <Show when={anchor() && hover()}>
                  <rect
                    x={32 * Math.min(anchor()![0], hover()![0])}
                    y={
                      32 * (model().h - 1 - Math.max(anchor()![1], hover()![1]))
                    }
                    width={32 * (Math.abs(anchor()![0] - hover()![0]) + 1)}
                    height={32 * (Math.abs(anchor()![1] - hover()![1]) + 1)}
                    fill="#2869d738"
                    stroke="#174ec0"
                    stroke-width="2"
                  />
                </Show>
              </svg>
            </div>
          </div>
          <div class="legend">
            <span>▱ Hatch</span>
            <span class="door">▬ Door</span>
            <span class="entry">▬ Entrance</span>
            <Show when={polar()}>
              <Show
                when={huts.links().length}
                fallback={<span>⌂ Hut site</span>}
              >
                <span class="in-key">IN</span>
                <span class="out-key">OUT</span>
              </Show>
              <span>○ Grabber</span>
              <span class="start">❯ Start</span>
            </Show>
          </div>
          <footer aria-live="polite">
            {hutDrag()
              ? "Drop on + to move or another port to swap places."
              : message() || hint()}
            <span>
              {model().w} × {model().h}
            </span>
          </footer>
        </section>
        <aside class="right" ref={inspector}>
          <Show when={selection.wall() || selection.id() || selected() >= 0}>
            <Button
              class="back"
              onClick={() => {
                selection.clear();
                choose("Inspect");
                inspector.scrollTop = 0;
              }}
            >
              ← Back to {polar() ? "hut pairs" : "map"}
            </Button>
          </Show>
          <Show when={selection.wall()}>
            {(edge) => (
              <div class="wall-actions">
                <h2>Add opening</h2>
                <div class="row">
                  <Button onClick={() => wallOpening(2)}>Hatch</Button>
                  <Button onClick={() => wallOpening(1)}>Door</Button>
                  <Show
                    when={
                      !tile(model(), edge()[0], edge()[1]) ||
                      !tile(model(), edge()[2], edge()[3])
                    }
                  >
                    <Button onClick={() => wallOpening(3)}>Entrance</Button>
                  </Show>
                </div>
                <select
                  aria-label="Other opening"
                  onChange={(e) => {
                    if (e.currentTarget.value !== "")
                      wallOpening(+e.currentTarget.value);
                  }}
                >
                  <option value="">More openings…</option>
                  <For each={edgeTypes}>
                    {(name, i) => (
                      <Show when={i() === 0 || i() > 3}>
                        <option value={i()}>{name}</option>
                      </Show>
                    )}
                  </For>
                </select>
              </div>
            )}
          </Show>
          <Show when={selection.id()}>
            <div class="room-info">
              <h2>
                {
                  roomTypes[
                    model().rooms.find((r) => r[0] === selection.id())?.[1] ?? 1
                  ]
                }{" "}
                · {selection.id()}
              </h2>
              <label>
                Room type
                <select onChange={(e) => changeType(+e.currentTarget.value)}>
                  <For each={roomTypes}>
                    {(name, i) => (
                      <option
                        selected={
                          i() ===
                          model().rooms.find(
                            (r) => r[0] === selection.id(),
                          )?.[1]
                        }
                        value={i()}
                      >
                        {name}
                      </option>
                    )}
                  </For>
                </select>
              </label>
              <Button
                onClick={() => {
                  setRoom(selection.id());
                  choose("Room rectangle");
                }}
              >
                Draw more tiles
              </Button>
              <label>
                Fill behind
                <select
                  value={selection.choice() ?? ""}
                  onChange={(e) =>
                    selection.setChoice(
                      e.currentTarget.value === ""
                        ? undefined
                        : +e.currentTarget.value,
                    )
                  }
                >
                  <option value="" selected={selection.choice() === undefined}>
                    Auto ·{" "}
                    {
                      roomTypes[
                        model().rooms.find(
                          (r) => r[0] === background(model(), selection.id()),
                        )?.[1] ?? 1
                      ]
                    }{" "}
                    {background(model(), selection.id())}
                  </option>
                  <For
                    each={model().rooms.filter(([id]) => id !== selection.id())}
                  >
                    {([id, type]) => (
                      <option value={id} selected={selection.choice() === id}>
                        {roomTypes[type] ?? type} · {id}
                      </option>
                    )}
                  </For>
                  <option value="0" selected={selection.choice() === 0}>
                    Empty space
                  </option>
                </select>
              </label>
              <p>
                Delete fills with room{" "}
                {background(
                  model(),
                  selection.id(),
                  selection.choice() || undefined,
                )}{" "}
                and removes attached openings.
              </p>
            </div>
          </Show>
          <Show when={!polar() && gardens().length > 0}>
            <div class="connection">
              <h2>Garden belts</h2>
              <p>
                Only North Pole generates holiday conveyors and huts. Switch
                setting and layout profile to use them.
              </p>
              <Button
                onClick={() => {
                  commit(northPole(model()));
                  choose("Inspect");
                }}
              >
                Use North Pole
              </Button>
            </div>
          </Show>
          <Show
            when={
              polar() && selected() < 0 && !selection.id() && !selection.wall()
            }
          >
            <div class="section-title">
              <h2>{tool() === "Hut site" ? "Add hut pair" : "Hut pairs"}</h2>
              <Show when={tool() !== "Hut site" && report().steps.length}>
                <Button onClick={() => choose("Hut site")}>+ Add pair</Button>
              </Show>
            </div>
            <Show
              when={tool() === "Hut site"}
              fallback={<huts.Panel summary={setup.summary()} />}
            >
              <div class="site-edit">
                <p>
                  {firstPort()
                    ? `IN (${firstPort()}) selected. Choose + for OUT.`
                    : "Choose a + for IN, then a + for OUT."}
                </p>
                <Show when={options().size < 2}>
                  <p>Leave two free hut sites beside the garden wall.</p>
                </Show>
                <Button onClick={() => choose("Inspect")}>Cancel</Button>
              </div>
            </Show>
            <details open={!report().steps.length || tool().startsWith("Belt")}>
              <summary>Belt settings</summary>
              <div class="connection">
                <div class="row">
                  <For each={["Belt start", "Belt end"] as const}>
                    {(t) => (
                      <Button
                        aria-pressed={tool() === t}
                        onClick={() => choose(tool() === t ? "Inspect" : t)}
                      >
                        {t}
                      </Button>
                    )}
                  </For>
                </div>
                <Show when={links().reason}>
                  <p>{links().reason}</p>
                </Show>
                <Show when={links().proposal}>
                  {(proposal) => (
                    <Button
                      class="primary"
                      onClick={() => {
                        const next = proposal();
                        commit(next);
                        choose("Inspect");
                      }}
                    >
                      Connect belt automatically
                    </Button>
                  )}
                </Show>
              </div>
              {endpoint("start")}
              {endpoint("end")}
            </details>
          </Show>
          <Show when={report().issues.length}>
            <div class="issues">
              <strong>Check layout</strong>
              <For each={[...new Set(report().issues)].slice(0, 8)}>
                {(issue) => <p>{issue}</p>}
              </For>
            </div>
          </Show>
          <details class="settings" open={selected() >= 0}>
            <summary>Openings</summary>
            <select
              aria-label="Select opening"
              onChange={(e) => {
                choose("Inspect");
                selection.edge(+e.currentTarget.value);
              }}
            >
              <option value="-1" selected={selected() === -1}>
                Choose an opening
              </option>
              <For each={model().edges}>
                {(edge, i) => (
                  <option selected={selected() === i()} value={i()}>
                    #{i() + 1} · {edgeTypes[edge[4]] ?? edge[4]} ·{" "}
                    {edge.slice(0, 4).join(", ")}
                  </option>
                )}
              </For>
            </select>
            <Show when={active()} keyed>
              {(e) => (
                <>
                  <label>
                    Type
                    <select
                      onChange={(ev) =>
                        updateEdge(selected(), [
                          e[0],
                          e[1],
                          e[2],
                          e[3],
                          +ev.currentTarget.value,
                        ])
                      }
                    >
                      <Show when={!edgeTypes[e[4]]}>
                        <option selected>{e[4]}</option>
                      </Show>
                      <For each={edgeTypes}>
                        {(name, i) => (
                          <option value={i()} selected={e[4] === i()}>
                            {name}
                          </option>
                        )}
                      </For>
                    </select>
                  </label>
                  <details>
                    <summary>Game code order</summary>
                    <label>
                      Position in game code
                      <input
                        type="number"
                        min="1"
                        max={model().edges.length}
                        value={selected() + 1}
                        onChange={(ev) => {
                          const pos = ev.currentTarget.valueAsNumber - 1;
                          if (
                            !Number.isInteger(pos) ||
                            pos < 0 ||
                            pos >= model().edges.length
                          ) {
                            ev.currentTarget.value = String(selected() + 1);
                            return;
                          }
                          const edges = model().edges.slice();
                          edges.splice(pos, 0, ...edges.splice(selected(), 1));
                          commit({ ...model(), edges });
                          select(pos);
                        }}
                      />
                    </label>
                    <div class="row">
                      <Button
                        onClick={() =>
                          updateEdge(selected(), [e[2], e[3], e[0], e[1], e[4]])
                        }
                      >
                        Reverse
                      </Button>
                      <Button
                        onClick={() => {
                          commit(first(model(), selected()));
                          select(0);
                        }}
                      >
                        First
                      </Button>
                    </div>
                  </details>
                </>
              )}
            </Show>
          </details>
          <details
            class="settings"
            open={!polar() && selected() < 0 && !selection.id()}
          >
            <summary>Map settings</summary>
            <Show when={model()} keyed>
              {(m) => (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const data = new FormData(e.currentTarget);
                    attempt(() => {
                      const value = (k: string) => integer(String(data.get(k)));
                      const profile = value("profile");
                      if (!profile)
                        throw Error("Use a nonzero layout profile.");
                      commit({
                        ...resize(m, value("w"), value("h")),
                        profile,
                        setting: value("setting"),
                      });
                    });
                  }}
                >
                  <div class="row">
                    <label>
                      Width
                      <input name="w" value={m.w} />
                    </label>
                    <label>
                      Height
                      <input name="h" value={m.h} />
                    </label>
                  </div>
                  <details>
                    <summary>Game IDs</summary>
                    <label>
                      Setting ID
                      <input name="setting" value={m.setting} />
                    </label>
                    <label>
                      Profile ID
                      <input name="profile" value={m.profile} />
                    </label>
                  </details>
                  <Button type="submit">Apply map changes</Button>
                </form>
              )}
            </Show>
          </details>
          <details class="settings">
            <summary>Advanced</summary>
            <Button
              class="advanced"
              onClick={() => open("Edit v2 fields", payload(model()))}
            >
              Edit decoded fields
            </Button>
            <p>{build}</p>
            <div class="row">
              <Button class="advanced" onClick={copyDiagnostics}>
                Copy diagnostics
              </Button>
              <Show when={document.getElementById("licenses")}>
                {(el) => (
                  <Button
                    class="advanced"
                    onClick={() => open("Licenses", el().textContent ?? "")}
                  >
                    Licenses
                  </Button>
                )}
              </Show>
            </div>
          </details>
        </aside>
      </main>

      <library.Panel />
      <setup.Panel />
      <Dialog
        open={!!modal()}
        onOpenChange={(v) => {
          if (!v) setModal("");
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay class="overlay" />
          <Dialog.Content class="dialog">
            <Dialog.Title>{modal()}</Dialog.Title>
            <Dialog.Description>
              {modal() === "Diagnostics"
                ? "Copy the build, layout codes, seed and requested hut pairs for a bug report."
                : modal() === "Licenses"
                  ? "KitchenCAD and bundled dependencies"
                  : modal() === "Edit v2 fields"
                    ? "Profile : setting : rooms : width,height : tile runs : ordered openings. Edit signed IDs, room types, feature coordinates or order."
                    : modal() === "Game code"
                      ? "Copy this text into Kitchen Designer."
                      : "Paste a KitchenCAD link, share text, downloaded draft JSON, or Kitchen Designer v1 or v2 code."}
            </Dialog.Description>
            <textarea
              aria-label={modal()}
              readOnly={readOnlyDialog()}
              onCopy={(e) => {
                const el = e.currentTarget;
                if (
                  modal() === "Game code" &&
                  el.selectionStart === 0 &&
                  el.selectionEnd === el.value.length
                )
                  library.checkpoint("Copied code", el.value);
              }}
              value={draft()}
              onInput={(e) => setDraft(e.currentTarget.value)}
              onFocus={(e) => e.currentTarget.select()}
            />
            <Show when={error()}>
              <p role="alert">{error()}</p>
            </Show>
            <div class="row">
              <Dialog.CloseButton>Cancel</Dialog.CloseButton>
              <Button class="primary" onClick={submit}>
                {readOnlyDialog() ? "Done" : "Apply"}
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog>
    </>
  );
}
render(App, document.getElementById("app")!);
