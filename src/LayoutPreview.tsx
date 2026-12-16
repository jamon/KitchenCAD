import { For, Show, createMemo, createUniqueId } from "solid-js";
import { analyze } from "./belt";
import { wallsOf, point } from "./geometry";
import { roomTypes, tile, type Layout } from "./layout";
import { unpack, type Design } from "./library";

// Keep each name on a contiguous strip of floor, even in L-shaped rooms.
function floors(m: Layout) {
  const rooms = new Map(
    m.rooms.map(([id, type]) => [
      id,
      {
        type,
        name: roomTypes[type] ?? "",
        path: "",
        low: m.h,
        high: 0,
        width: 0,
        x: 0,
        y: 0,
      },
    ]),
  );
  for (let y = 0; y < m.h; y++)
    for (let x = 0; x < m.w; ) {
      const start = x,
        id = tile(m, x++, y),
        room = rooms.get(id);
      while (x < m.w && tile(m, x, y) === id) x++;
      if (!room) continue;
      room.path += `M${start} ${y}h${x - start}v1H${start}Z`;
      room.low = Math.min(room.low, y);
      room.high = y + 1;
    }
  for (const room of rooms.values()) {
    const middle = (room.low + room.high) / 2;
    room.y = middle;
  }
  for (let y = 0; y < m.h; y++)
    for (let x = 0; x < m.w; ) {
      const start = x,
        id = tile(m, x++, y),
        room = rooms.get(id);
      while (x < m.w && tile(m, x, y) === id) x++;
      if (!room) continue;
      const middle = (room.low + room.high) / 2;
      if (
        x - start > room.width ||
        (x - start === room.width &&
          Math.abs(y + 0.5 - middle) < Math.abs(room.y - middle))
      ) {
        room.x = (start + x) / 2;
        room.y = y + 0.5;
        room.width = x - start;
      }
    }
  return [...rooms.values()];
}
export function LayoutPreview(props: { design: Design }) {
  const pattern = "floor-" + createUniqueId();
  const data = createMemo(() => {
    const { layout: m, pairs } = unpack(props.design),
      report = analyze(m);
    const walls = wallsOf(m)
      .map((w) => "M" + point(w, w.lo) + "L" + point(w, w.hi))
      .join("");
    const ports = new Map<string, { number: number; role: "IN" | "OUT" }>(
      pairs.flatMap(
        (p) =>
          [
            [p.input, { number: p.number, role: "IN" }],
            [p.output, { number: p.number, role: "OUT" }],
          ] as const,
      ),
    );
    return { m, rooms: floors(m), walls, ports, report };
  });
  return (
    <div class="layout-preview">
      <svg
        role="img"
        aria-label="Floor plan preview"
        viewBox={`-.65 -.65 ${data().m.w + 1.3} ${data().m.h + 1.3}`}
      >
        <defs>
          <pattern
            id={pattern}
            patternUnits="userSpaceOnUse"
            width="1"
            height="1"
          >
            <path
              d="M0 1V0H1"
              fill="none"
              stroke="#284b53"
              stroke-opacity=".22"
              stroke-width=".045"
            />
          </pattern>
        </defs>
        <g transform={`translate(0 ${data().m.h}) scale(1 -1)`}>
          <For each={data().rooms}>
            {(r) => (
              <>
                <path
                  d={r.path}
                  fill={
                    ["#eee", "#dddde9", "#f6d6a8", "#bdddf5", "#c5e3b8"][
                      r.type
                    ] ?? "#ded3de"
                  }
                  shape-rendering="crispEdges"
                />
                <path d={r.path} fill={`url(#${pattern})`} />
                <Show
                  when={
                    r.name &&
                    r.width > r.name.length * 0.46 + 1 &&
                    r.high - r.low >= 2 &&
                    r.type !== 4
                  }
                >
                  <text
                    transform={`translate(${r.x} ${r.y}) scale(1 -1)`}
                    dy=".33em"
                    style={{
                      "font-size": ".75px",
                      "font-weight": 650,
                      fill: r.type === 3 ? "#315b78" : "#704e31",
                      "paint-order": "stroke",
                      stroke: r.type === 3 ? "#bdddf5" : "#ffffff50",
                      "stroke-width": ".09px",
                    }}
                  >
                    {r.name}
                  </text>
                </Show>
              </>
            )}
          </For>
          <path
            d={data().walls}
            stroke="#2c4549"
            stroke-linecap="square"
            stroke-width=".09"
            fill="none"
          />
          <For each={data().m.edges}>
            {([x, y, u, v, k]) => (
              <rect
                transform={`translate(${(x + u + 1) / 2} ${(y + v + 1) / 2}) rotate(${x === u ? 90 : 0})`}
                x="-.115"
                y="-.38"
                width=".23"
                height=".76"
                rx=".045"
                fill={k === 2 ? "white" : k === 3 ? "#7648aa" : "#cb4e58"}
                stroke="#283f47"
                stroke-width=".055"
              />
            )}
          </For>
          <For each={data().report.steps}>
            {({ at: [x, y], direction: [dx, dy] }, i) => (
              <g
                transform={`translate(${x + 0.5} ${y + 0.5}) rotate(${(Math.atan2(dy, dx) * 180) / Math.PI})`}
              >
                <rect
                  x="-.44"
                  y="-.44"
                  width=".88"
                  height=".88"
                  rx=".14"
                  fill={i() ? "#12695b" : "#ad5019"}
                />
                <path
                  d="M-.12 -.2L.15 0L-.12 .2"
                  fill="none"
                  stroke="white"
                  stroke-width=".105"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </g>
            )}
          </For>
          <For each={data().report.sites}>
            {(site) => (
              <>
                <circle
                  cx={site.hatch.outside[0] + 0.5}
                  cy={site.hatch.outside[1] + 0.5}
                  r=".16"
                  fill="white"
                  stroke="#17624d"
                  stroke-width=".075"
                />
                <g
                  transform={`translate(${site.hut[0] + 0.5} ${site.hut[1] + 0.5}) scale(1 -1)`}
                >
                  <Show
                    when={data().ports.get(String(site.hut))}
                    fallback={
                      <path
                        d="M-.34 .35V-.09L0 -.37L.34 -.09V.35Z"
                        stroke="#17624d"
                        fill="white"
                        stroke-width=".07"
                      />
                    }
                  >
                    {(port) => (
                      <>
                        <title>
                          {port().role} · Pair {port().number}
                        </title>
                        <rect
                          x="-.48"
                          y="-.48"
                          width=".96"
                          height=".96"
                          rx=".2"
                          stroke="white"
                          stroke-width=".05"
                          fill={port().role === "IN" ? "#066653" : "#533591"}
                        />
                        <text
                          y=".205"
                          style={{
                            "font-size": port().number > 9 ? ".51px" : ".64px",
                            fill: "white",
                            "font-weight": 750,
                          }}
                        >
                          {port().number}
                        </text>
                      </>
                    )}
                  </Show>
                </g>
              </>
            )}
          </For>
        </g>
      </svg>
      <div class="preview-meta">
        <span>
          {data().m.w} × {data().m.h}
        </span>
        <Show when={props.design.seed && data().ports.size}>
          <span>
            Seed <b>{props.design.seed}</b>
          </span>
        </Show>
        <Show when={data().ports.size}>
          <span class="in-key">IN</span>
          <span class="out-key">OUT</span>
        </Show>
      </div>
    </div>
  );
}
