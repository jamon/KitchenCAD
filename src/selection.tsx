import { createMemo, createSignal, For, Show, onCleanup } from "solid-js";
import { analyze } from "./belt";
import { keepBelt } from "./hutMove";
import { tile, type Edge, type Layout, type Point } from "./layout";
import {
  background,
  corners,
  deleteRoom,
  moveOpening,
  moveRoom,
  point,
  resizeRoom,
  wallsOf,
  segments,
  type Wall,
} from "./geometry";

type Drag = {
  pointer: number;
  origin: Point;
  start: Point;
  room: number;
  opening: number;
  walls: Wall[];
  moving: Wall[];
  moved: boolean;
  last: string;
};
export function createSelection(
  source: () => Layout,
  commit: (m: Layout) => void,
  opening: () => number,
  select: (i: number) => void,
  note: (s: string) => void,
) {
  const [id, setId] = createSignal(0),
    [preview, setPreview] = createSignal<Layout>(),
    [overTrash, setOverTrash] = createSignal(false),
    [dragging, setDragging] = createSignal(false),
    [invalid, setInvalid] = createSignal(false);
  let drag: Drag | undefined,
    trash: HTMLButtonElement | undefined,
    board: SVGSVGElement;
  // Finish a drag even when the pointer ends over a sidebar or outside the SVG.
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", end);
  window.addEventListener("pointercancel", cancel);
  window.addEventListener("blur", cancel);
  onCleanup(() => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", end);
    window.removeEventListener("pointercancel", cancel);
    window.removeEventListener("blur", cancel);
  });
  const [choice, setChoice] = createSignal<number>();
  const fill = createMemo(() => background(source(), id(), choice()));
  const view = () => preview() ?? source();
  const [wall, setWall] = createSignal<Edge>();
  const [guide, setGuide] = createSignal<Wall>();
  const outline = createMemo(() => (id() ? wallsOf(view(), id()) : []));
  const spans = createMemo(() =>
    segments(view(), id() ? outline() : wallsOf(view())),
  );
  function room(n: number) {
    setWall();
    select(-1);
    if (n === choice()) setChoice();
    setId(n);
    note("");
  }
  function edge(n: number) {
    setWall();
    setId(0);
    select(n);
    note("");
  }
  function cancel() {
    drag = undefined;
    setGuide();
    setPreview();
    setOverTrash(false);
    setDragging(false);
    setInvalid(false);
  }
  function clear() {
    cancel();
    setWall();
    setId(0);
    select(-1);
  }
  function remove() {
    const m = source();
    if (opening() >= 0)
      commit({ ...m, edges: m.edges.filter((_, i) => i !== opening()) });
    else if (id()) commit(deleteRoom(m, id(), fill()));
  }
  type BoardEvent = PointerEvent & { currentTarget: SVGSVGElement };
  function location(e: PointerEvent): Point {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      board.getScreenCTM()!.inverse(),
    );
    return [p.x / 32, source().h - p.y / 32];
  }
  function begin(e: BoardEvent) {
    if (e.button !== 0 || drag || !e.isPrimary) return;
    board = e.currentTarget;
    const m = source(),
      [x, y] = location(e),
      hit = e.target as SVGElement;
    const handle = hit.closest<SVGElement>(
      "[data-corner],[data-wall],[data-opening]",
    )?.dataset;
    let moving: Wall[] = [];
    if (handle?.opening !== undefined) edge(+handle.opening);
    else if (handle?.corner !== undefined)
      moving = corners(outline())[+handle.corner].walls;
    else if (handle?.wall !== undefined) {
      const w = spans()[+handle.wall];
      moving = [w];
      const t = Math.max(
        w.lo,
        Math.min(w.hi - 1, Math.floor(w.axis === 0 ? y : x)),
      );
      room(tile(m, ...point(w, t, w.line + (w.sign > 0 ? -1 : 0))));
    } else {
      const tx = Math.floor(x),
        ty = Math.floor(y),
        ix = Math.round(x),
        iy = Math.round(y);
      // Allow dragging a wall on the first press, even before choosing a room.
      const axis = Math.abs(x - ix) < Math.abs(y - iy) ? 0 : 1;
      const line = axis === 0 ? ix : iy,
        t = axis === 0 ? ty : tx;
      const here = tile(m, tx, ty),
        near = Math.abs((axis === 0 ? x : y) - line) < 0.16;
      const neighbor =
        axis === 0
          ? tile(m, tx === ix ? ix - 1 : ix, ty)
          : tile(m, tx, ty === iy ? iy - 1 : iy);
      room(here || (near ? neighbor : 0));
      if (id() && near && here !== neighbor)
        moving = spans().filter(
          (w) => w.axis === axis && w.line === line && t >= w.lo && t < w.hi,
        );
    }
    if (moving.length === 1) {
      const w = moving[0],
        t = Math.max(
          w.lo,
          Math.min(w.hi - 1, Math.floor(w.axis === 0 ? y : x)),
        );
      setWall([...point(w, t, w.line - 1), ...point(w, t), 2]);
    } else setWall();
    if (!id() && opening() < 0) return;
    e.currentTarget.focus({ preventScroll: true });
    if (e.buttons) board.setPointerCapture(e.pointerId);
    drag = {
      pointer: e.pointerId,
      origin: [e.clientX, e.clientY],
      start: [x, y],
      room: id(),
      opening: opening(),
      walls: outline(),
      moving,
      moved: false,
      last: "",
    };
  }
  function move(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.pointer) return;
    if (
      !drag.moved &&
      Math.hypot(e.clientX - drag.origin[0], e.clientY - drag.origin[1]) < 4
    )
      return;
    drag.moved = true;
    setDragging(true);
    const box = trash?.getBoundingClientRect();
    const bin =
      !!box &&
      e.clientX >= box.left &&
      e.clientX <= box.right &&
      e.clientY >= box.top &&
      e.clientY <= box.bottom;
    const [x, y] = location(e),
      delta: Point = [
        Math.round(x - drag.start[0]),
        Math.round(y - drag.start[1]),
      ];
    const key = bin ? "bin" : drag.opening >= 0 ? `${x},${y}` : String(delta);
    if (drag.last === key) return;
    drag.last = key;
    setOverTrash(bin);
    setInvalid(false);
    if (bin) {
      setGuide();
      setPreview();
      note("Release to delete · Esc to cancel");
      return;
    }
    if (drag.moving.length === 1) setGuide(drag.moving[0]);
    try {
      const m = source();
      if (drag.opening >= 0) {
        const moved = moveOpening(m, drag.opening, x, y);
        setPreview(keepBelt(m, moved, drag.opening));
      } else if (drag.moving.length)
        setPreview(
          resizeRoom(m, drag.room, drag.walls, drag.moving, delta, fill()),
        );
      else setPreview(moveRoom(m, drag.room, delta, fill()));
      note("Release to apply · Esc to cancel");
    } catch (err) {
      setInvalid(true);
      setPreview();
      note((err as Error).message);
    }
  }
  function end(e: PointerEvent) {
    if (!drag || drag.pointer !== e.pointerId) return;
    move(e);
    const { room: target, opening: index, moved } = drag,
      next = preview(),
      bin = overTrash(),
      failed = invalid();
    cancel();
    if (bin) {
      remove();
      return;
    }
    if (!moved || failed) return;
    if (next && next !== source()) {
      // Reordering can move the edited hatch to another feature index.
      const oldEdges = new Set(source().edges);
      const movedIndex =
        index >= 0 ? next.edges.findIndex((e) => !oldEdges.has(e)) : -1;
      commit(next);
      if (source() !== next) return;
      if (
        index >= 0 &&
        analyze(next).sites.some((site) => site.hatch.index === movedIndex)
      )
        clear();
      else if (index >= 0) edge(movedIndex < 0 ? index : movedIndex);
      else room(target);
    } else note("");
  }
  function Handles() {
    return (
      <>
        <For each={spans()}>
          {(w, i) => {
            const a = point(w, w.lo),
              b = point(w, w.hi);
            return (
              <g
                class="span"
                data-wall={i()}
                style={{ cursor: w.axis === 0 ? "ew-resize" : "ns-resize" }}
              >
                <line
                  x1={a[0] * 32}
                  x2={b[0] * 32}
                  y1={(view().h - a[1]) * 32}
                  y2={(view().h - b[1]) * 32}
                  stroke="transparent"
                  stroke-width="14"
                />
                <line
                  x1={a[0] * 32}
                  x2={b[0] * 32}
                  y1={(view().h - a[1]) * 32}
                  y2={(view().h - b[1]) * 32}
                  stroke={id() ? "#155eb6" : "transparent"}
                  stroke-width="3"
                />
              </g>
            );
          }}
        </For>
        <Show when={guide()} keyed>
          {(w) => {
            const a = point(w, w.lo),
              b = point(w, w.hi);
            return (
              <line
                x1={a[0] * 32}
                y1={(view().h - a[1]) * 32}
                x2={b[0] * 32}
                y2={(view().h - b[1]) * 32}
                stroke={invalid() ? "#b21a17" : "#9b5105"}
                stroke-width="3"
                stroke-dasharray="6 4"
                pointer-events="none"
              />
            );
          }}
        </Show>
        <Show when={!dragging() && wall()}>
          {(e) => (
            <line
              x1={32 * Math.max(e()[0], e()[2])}
              y1={32 * (view().h - Math.max(e()[1], e()[3]))}
              x2={32 * (Math.max(e()[0], e()[2]) + (e()[0] === e()[2] ? 1 : 0))}
              y2={
                32 *
                (view().h -
                  Math.max(e()[1], e()[3]) -
                  (e()[1] === e()[3] ? 1 : 0))
              }
              stroke="#d97515"
              stroke-width="6"
              pointer-events="none"
            />
          )}
        </Show>
        <For each={corners(outline())}>
          {(h, i) => (
            <rect
              data-corner={i()}
              x={h.at[0] * 32 - 6}
              y={(view().h - h.at[1]) * 32 - 6}
              width="12"
              height="12"
              rx="2"
              fill="white"
              stroke="#155eb6"
              stroke-width="2.2"
              style={{
                cursor:
                  h.walls[0].sign === h.walls[1].sign
                    ? "nesw-resize"
                    : "nwse-resize",
              }}
            />
          )}
        </For>
      </>
    );
  }
  return {
    id,
    view,
    room,
    edge,
    wall,
    choice,
    setChoice,
    fill,
    cancel,
    clear,
    remove,
    begin,
    Handles,
    overTrash,
    dragging,
    invalid,
    setTrash: (el: HTMLButtonElement) => {
      trash = el;
    },
  };
}
