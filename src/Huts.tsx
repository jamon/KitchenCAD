import { createMemo, createSignal, For, Show, onCleanup } from "solid-js";
import { Button } from "@kobalte/core/button";
import { seedInt } from "./seed";
import { preparePairs, type HutPair } from "./hutMove";
import type { Layout, Point } from "./layout";

export function createHuts(
  layout: () => Layout,
  pairs: () => HutPair[],
  seed: () => string,
  changeSeed: (s: string, continued?: boolean) => void,
  drop: (a: string, b: string) => void,
  remove: (p: HutPair) => void,
) {
  const [selected, setSelected] = createSignal(""),
    [running, busy] = createSignal(false),
    [status, say] = createSignal(""),
    [found, result] = createSignal<string[]>([]);
  let timer: number | undefined;
  function clear() {
    clearTimeout(timer);
    busy(false);
    say("");
    result([]);
    setSelected("");
    highlightPair(undefined);
  }
  onCleanup(() => clearTimeout(timer));
  const markers = createMemo(() => {
    const map = new Map<
      string,
      { number: number; role: string; other: string }
    >();
    for (const p of pairs()) {
      map.set(p.input, { number: p.number, role: "IN", other: p.output });
      map.set(p.output, { number: p.number, role: "OUT", other: p.input });
    }
    return map;
  });
  const [highlight, highlightPair] = createSignal<number>();
  const active = () =>
    pairs().find((p) => p.input === selected() || p.output === selected());
  const solution = createMemo(() => {
    if (!pairs().length) return { next: layout() };
    try {
      const solve = preparePairs(layout(), pairs());
      if (!/^[a-z0-9]{1,8}$/.test(seed()))
        return { solve, error: "Enter 1–8 lowercase letters or digits." };
      return { solve, next: solve(seed()) };
    } catch (e) {
      return { error: (e as Error).message };
    }
  });
  function stopSearch() {
    clearTimeout(timer);
    busy(false);
    say("Search stopped. Your current seed is unchanged.");
  }
  function search() {
    const solve = solution().solve;
    if (!solve) return;
    const seen = new Set(found().map(seedInt));
    if (/^[a-z0-9]{1,8}$/.test(seed())) seen.add(seedInt(seed()));
    const alphabet = "abcdefghijkmnpqrstuvwxyz23456789";
    const bytes = new Uint8Array(8);
    busy(true);
    result([]);
    say("");
    let count = 0;
    const chunk = () => {
      const until = performance.now() + 10;
      do {
        crypto.getRandomValues(bytes);
        const candidate = Array.from(bytes, (b) => alphabet[b & 31]).join("");
        const id = seedInt(candidate);
        if (seen.has(id)) continue;
        seen.add(id);
        count++;
        if (solve(candidate)) {
          result((list) => [...list, candidate]);
          if (found().length === 3) {
            busy(false);
            say("Choose a seed to use with this layout.");
            return;
          }
        }
      } while (count < 5000 && performance.now() < until);
      if (count === 5000) {
        busy(false);
        say(
          found().length
            ? "Checked 5,000 seeds."
            : "No match in 5,000 seeds. Try a fresh search.",
        );
        return;
      }
      say(`Checked ${count} of 5,000 seeds…`);
      timer = window.setTimeout(chunk, 0);
    };
    chunk();
  }
  function choose(point: string) {
    setSelected(selected() === point ? "" : point);
  }
  function Panel(props: { summary: string }) {
    let editing = false;
    return (
      <div class="hut-panel">
        <div class="seed-row">
          <label>
            Fixed seed
            <input
              value={seed()}
              spellcheck={false}
              autocomplete="off"
              onBlur={() => (editing = false)}
              onInput={(e) => {
                const s = e.currentTarget.value.toLowerCase().trim();
                e.currentTarget.value = s;
                if (s === seed()) return;
                changeSeed(s, editing);
                editing = true;
              }}
            />
          </label>
        </div>
        <Show when={pairs().length}>
          <Show
            when={!solution().next}
            fallback={<p class="setup-ready">{props.summary}</p>}
          >
            <div class="rewire">
              <strong>
                {solution().error ??
                  "This seed can’t match all pairs. Choose a new seed."}
              </strong>
            </div>
          </Show>
          <Show when={solution().solve}>
            <div class="seed-options">
              <For each={found()}>
                {(candidate) => (
                  <Button onClick={() => changeSeed(candidate)}>
                    Use {candidate}
                  </Button>
                )}
              </For>
            </div>
            <Button
              class="seed-search"
              onClick={() => (running() ? stopSearch() : search())}
            >
              {running()
                ? "Stop search"
                : found().length
                  ? "Find more seeds"
                  : solution().next
                    ? "Find another seed"
                    : "Find seed for all pairs"}
            </Button>
          </Show>
        </Show>
        <div role="status">{status()}</div>
        <Show when={pairs().length}>
          <Show when={active()}>
            {(p) => (
              <div class="rewire">
                <strong>Pair {p().number}</strong>
                <p>
                  IN ({p().input}) → OUT ({p().output})
                </p>
                <div class="row">
                  <Button onClick={() => drop(p().input, p().output)}>
                    Swap ends
                  </Button>
                  <Button onClick={() => remove(p())}>Remove pair</Button>
                </div>
              </div>
            )}
          </Show>
          <div class="pair-list" onMouseLeave={() => highlightPair(undefined)}>
            <div class="pair-head">
              <span>Pair</span>
              <span>Input</span>
              <span />
              <span>Output</span>
            </div>
            <For each={pairs()}>
              {(p) => (
                <button
                  class="tool pair-item"
                  onMouseEnter={() => highlightPair(p.number)}
                  onFocus={() => highlightPair(p.number)}
                  onBlur={() => highlightPair(undefined)}
                  aria-label={`Pair ${p.number}: input ${p.input}, output ${p.output}`}
                  aria-pressed={active()?.number === p.number}
                  onClick={() => choose(p.input)}
                >
                  <strong>{p.number}</strong>
                  <span>{p.input.replace(",", ", ")}</span>
                  <span aria-hidden="true">→</span>
                  <span>{p.output.replace(",", ", ")}</span>
                </button>
              )}
            </For>
          </div>
        </Show>
      </div>
    );
  }
  function Lines(props: {
    sx: (x: number) => number;
    sy: (y: number) => number;
    hover?: Point;
    drag?: string;
  }) {
    const focus = () =>
      markers().get(props.drag ?? String(props.hover))?.number ??
      highlight() ??
      active()?.number;
    function path(p: HutPair) {
      const at = (point: string) =>
        props.drag === point && props.hover
          ? props.hover
          : props.drag && point === String(props.hover)
            ? props.drag.split(",").map(Number)
            : point.split(",").map(Number);
      const [x, y] = at(p.input),
        [u, v] = at(p.output);
      const bend =
        (x < layout().w / 2 ? -1 : 1) * Math.min(55, 23 + Math.abs(y - v) * 5);
      return `M${props.sx(x)} ${props.sy(y)} C${props.sx(x) + bend} ${props.sy(y)} ${props.sx(u) + (x === u ? bend : -bend)} ${props.sy(v)} ${props.sx(u)} ${props.sy(v)}`;
    }
    return (
      <g pointer-events="none">
        <For each={pairs()}>
          {(p) => (
            <Show when={focus() === p.number || pairs().length <= 4}>
              <path
                d={path(p)}
                fill="none"
                stroke={focus() === p.number ? "#743bb6" : "#366b67"}
                stroke-width={focus() === p.number ? 3 : 2}
                stroke-dasharray={focus() === p.number ? "" : "4 2"}
              />
            </Show>
          )}
        </For>
      </g>
    );
  }
  return {
    clear,
    Panel,
    Lines,
    search,
    running,
    found,
    markers,
    choose,
    solution,
    active,
    links: pairs,
    from: () => active()?.input,
    to: () => active()?.output,
  };
}
