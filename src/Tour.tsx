import { createSignal, For, onCleanup, onMount, Show } from "solid-js";
import { Button } from "@kobalte/core/button";
import { Dialog } from "@kobalte/core/dialog";
import "./tour.css";

const key = "kitchencad.tour.seen";
export function firstVisit() {
  try {
    return !localStorage.getItem(key);
  } catch {
    return false;
  }
}
export function rememberTour() {
  try {
    localStorage.setItem(key, "1");
  } catch {
    /* A blocked store cannot remember a visit. */
  }
}

type Step = { title: string; description: string; targets: Element[] };
function tourSteps() {
  const steps: Step[] = [];
  const add = (selector: string, title: string, description: string) => {
    const targets = Array.from(document.querySelectorAll(selector)).filter(
      (el) => el.getBoundingClientRect().width > 0,
    );
    if (targets.length) steps.push({ targets, title, description });
  };
  add(
    ".map-size",
    "Set the size of your kitchen",
    "Click Map size to change the width and height in tiles. Choose the setting and layout profile beside it.",
  );
  add(
    '[data-tour="select"]',
    "Move rooms and walls",
    "With Select active, drag inside a room to move it. Drag a wall or corner to resize it. Undo brings back the previous floor plan.",
  );
  const opening = document.querySelector("[data-opening]");
  if (opening)
    add(
      `[data-opening="${opening.getAttribute("data-opening")}"]`,
      "Doors and hatches",
      "Click a wall to add an opening. Drag an existing opening to another wall, or select it and press Delete to remove it.",
    );
  else
    add(
      '[data-tour="opening"]',
      "Doors and hatches",
      "Choose Add opening, pick a type, then click a wall. Drag an opening to move it or select it and press Delete.",
    );
  const port = document.querySelector("[data-tour-pair]");
  if (port)
    add(
      `[data-tour-pair="${port.getAttribute("data-tour-pair")}"]`,
      "Move a hut, keep its partner",
      "Matching numbers connect green IN to purple OUT. Drag a hut to a + to move it, or onto another hut to swap positions.",
    );
  else
    add(
      ".examples",
      "Try a Christmas kitchen",
      "Open North Pole · 9brbiuvu to see a conveyor and three numbered elf hut pairs. Examples open as separate layouts.",
    );
  if (port && document.querySelector(".seed-row"))
    add(
      ".seed-row, .seed-search",
      "Find a matching seed",
      "KitchenCAD looks for a seed that fits all your pairs. If a move needs a different seed, choose a match here. Your pair numbers stay put.",
    );
  else
    add(
      ".bar label:first-child",
      "Choose a setting",
      "North Pole generates conveyors and elf huts. For a Christmas banquet without automation, choose Elf Banquet.",
    );
  add(
    ".document-tools",
    "Keep versions of your work",
    "Edits autosave here. Click Save version or copy a game code to keep a snapshot. Click Draft or the version number to browse snapshots.",
  );
  add(
    'header .copy, [data-tour="share"]',
    "Share or play",
    "Share creates a link to your design. To play, use the button beside Share. For hut pairs, paste both the code and fixed seed into Kitchen Designer.",
  );
  return steps;
}

function WelcomeArt() {
  return (
    <svg class="tour-art" viewBox="0 0 400 132" aria-hidden="true">
      <defs>
        <pattern
          id="tour-grid"
          width="22"
          height="22"
          patternUnits="userSpaceOnUse"
        >
          <path d="M22 0H0V22" stroke="#173b41" opacity=".22" fill="none" />
        </pattern>
      </defs>
      <g transform="translate(90 22)">
        <rect width="220" height="88" rx="5" fill="#c5e3b8" />
        <path fill="#b9daf1" d="M44 0H176V88H110V44H44Z" />
        <path fill="#f4d5a9" d="M44 44H110V88H44Z" />
        <rect width="220" height="88" fill="url(#tour-grid)" />
        <path
          stroke="#19383e"
          stroke-width="2.5"
          fill="none"
          d="M44 0V88M176 0V88M44 44H110V88"
        />
        <path
          stroke="white"
          stroke-width="5"
          d="M48 44H62M70 44H84M92 44H106M176 26V40M176 48V62"
        />
        <path
          stroke="#12695b"
          stroke-width="18"
          stroke-linejoin="round"
          fill="none"
          d="M34 11H11V77H34"
        />
        <path
          class="tour-motion"
          stroke="white"
          stroke-dasharray="4 12"
          stroke-linecap="round"
          stroke-width="3"
          fill="none"
          d="M34 11H11V77H34"
        />
        <path
          stroke="#a6efd2"
          d="M-14 0V88M-18 0H-10M-18 88H-10M0 -10H220M0 -14V-6M220 -14V-6"
        />
        <g fill="#fff" stroke="#046b58" stroke-width="1.5">
          <circle cx="187" cy="33" r="4" />
          <circle cx="187" cy="55" r="4" />
        </g>
        <rect x="199" y="23" width="20" height="20" rx="5" fill="#066653" />
        <rect x="199" y="45" width="20" height="20" rx="5" fill="#533591" />
        <path
          d="M204 33H214M210 29L214 33L210 37M214 55H204M208 51L204 55L208 59"
          fill="none"
          stroke="white"
          stroke-width="2"
        />
        <path
          d="M132 55L159 70L147 72L153 84L147 87L141 75L133 83Z"
          fill="white"
          stroke="#19383e"
          stroke-width="2.5"
          stroke-linejoin="round"
        />
      </g>
    </svg>
  );
}

export function Tour(props: { close: () => void }) {
  const steps = tourSteps();
  const [index, setIndex] = createSignal(-1);
  const step = () => steps[index()];
  let card!: HTMLDivElement,
    spot!: HTMLDivElement,
    frame = 0;
  const positions = [
    document.scrollingElement!,
    ...document.querySelectorAll(".left,.right,.scroll"),
  ].map((el) => ({ el, x: el.scrollLeft, y: el.scrollTop }));
  function layout() {
    const current = step(),
      w = window.innerWidth,
      h = window.innerHeight;
    const cw = card.offsetWidth,
      ch = card.offsetHeight;
    let x = (w - cw) / 2,
      y = (h - ch) / 2;
    spot.hidden = !current;
    if (current) {
      const rects = current.targets.map((el) => el.getBoundingClientRect());
      const l = Math.max(4, Math.min(...rects.map((r) => r.left)) - 7),
        r = Math.min(w - 4, Math.max(...rects.map((r) => r.right)) + 7);
      const t = Math.max(4, Math.min(...rects.map((r) => r.top)) - 7),
        b = Math.min(h - 4, Math.max(...rects.map((r) => r.bottom)) + 7);
      Object.assign(spot.style, {
        left: l + "px",
        top: t + "px",
        width: Math.max(0, r - l) + "px",
        height: Math.max(0, b - t) + "px",
      });
      const gap = 16;
      x = (l + r - cw) / 2;
      y = (t + b - ch) / 2;
      if (b + gap + ch <= h - 10) y = b + gap;
      else if (t - gap - ch >= 10) y = t - gap - ch;
      else if (r + gap + cw <= w - 10) x = r + gap;
      else if (l - gap - cw >= 10) x = l - gap - cw;
      else y = t > h - b ? t - gap - ch : b + gap;
    }
    card.style.left = Math.max(10, Math.min(x, w - cw - 10)) + "px";
    card.style.top = Math.max(10, Math.min(y, h - ch - 10)) + "px";
  }
  function schedule() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(layout);
  }
  function go(n: number) {
    if (n >= steps.length) {
      props.close();
      return;
    }
    setIndex(Math.max(-1, n));
    step()?.targets[0].scrollIntoView({
      block: window.innerWidth <= 760 ? "center" : "nearest",
      inline: "nearest",
      behavior: "instant",
    });
    layout();
    schedule();
  }
  onMount(() => {
    layout();
    const observer = new ResizeObserver(schedule);
    observer.observe(card);
    function resize() {
      step()?.targets[0].scrollIntoView({
        block: "nearest",
        inline: "nearest",
        behavior: "instant",
      });
      schedule();
    }
    window.addEventListener("resize", resize);
    window.addEventListener("scroll", schedule, true);
    onCleanup(() => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", schedule, true);
      for (const { el, x, y } of positions)
        el.scrollTo({ left: x, top: y, behavior: "instant" });
    });
  });
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) props.close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay
          class="tour-shade"
          classList={{ "tour-welcome": !step() }}
        >
          <div class="tour-spot" ref={spot} />
        </Dialog.Overlay>
        <Dialog.Content
          ref={card}
          class="tour-card"
          classList={{ "tour-intro": !step() }}
          onKeyDown={(e: KeyboardEvent) => {
            if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
              e.preventDefault();
              go(index() + (e.key === "ArrowRight" ? 1 : -1));
            }
          }}
        >
          <Show when={!step()}>
            <WelcomeArt />
          </Show>
          <div class="tour-body">
            <Show when={step()}>
              <div class="tour-progress">
                <For each={steps}>
                  {(_, i) => <i classList={{ filled: i() <= index() }} />}
                </For>
                <span>
                  {index() + 1} / {steps.length}
                </span>
              </div>
            </Show>
            <div aria-live="polite" aria-atomic="true">
              <Dialog.Title>
                {step()?.title ?? "Welcome to KitchenCAD"}
              </Dialog.Title>
              <Dialog.Description>
                {step()?.description ??
                  "Design a PlateUp! kitchen, connect elf huts, and get a code to play it. Take a quick tour of the editor, or come back anytime with Tour."}
              </Dialog.Description>
            </div>
            <div class="tour-controls">
              <Button class="primary" onClick={() => go(index() + 1)}>
                {!step()
                  ? "Start tour →"
                  : index() === steps.length - 1
                    ? "Finish"
                    : "Next →"}
              </Button>
              <Button class="tour-skip" onClick={props.close}>
                Skip tour
              </Button>
              <Show when={step()}>
                <Button onClick={() => go(index() - 1)}>Back</Button>
              </Show>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog>
  );
}
