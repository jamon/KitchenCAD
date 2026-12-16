import { createSignal, Show } from "solid-js";
import { Button } from "@kobalte/core/button";
import { Dialog } from "@kobalte/core/dialog";

export type Setup = { code: string; seed: string };
const key = "kitchen-workbench.v1.applied";
function readApplied(): Setup | undefined {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "null");
    if (typeof value?.code === "string" && typeof value.seed === "string")
      return value;
  } catch {
    /* Without a saved confirmation, ask for both values. */
  }
}

// Compare the actual v2 output. A seed change may reorder hatches without
// changing a single visible tile. Copying is not confirmation of a paste.
export function createGameSetup(
  current: () => Setup | undefined,
  note: (text: string) => void,
  captureCopy: () => (code: string) => boolean,
) {
  const [applied, setApplied] = createSignal(readApplied());
  const [opened, show] = createSignal<Setup>();
  const changed = (field: keyof Setup) =>
    current()?.[field] !== applied()?.[field];
  function label() {
    if (!current()) return "Game setup";
    if (changed("code"))
      return changed("seed") ? "Copy code + seed" : "Copy new code";
    return changed("seed") ? "Copy new seed" : "Game setup";
  }
  function summary() {
    if (!applied()) return "Use the game code and fixed seed together.";
    if (changed("code"))
      return changed("seed")
        ? "Both values changed. Replace the game code and seed."
        : "Only the code changed. Keep the same seed.";
    return changed("seed")
      ? "Only the seed changed. Keep the same game code."
      : "Both values match your last confirmed setup.";
  }
  function Panel() {
    return (
      <Show when={opened()} keyed>
        {(setup) => {
          const copiedCode = captureCopy();
          const [copied, setCopied] = createSignal<Partial<Setup>>({});
          const [manual, setManual] = createSignal<keyof Setup>();
          const [message, say] = createSignal("");
          const [pending, busy] = createSignal(false);
          const needs = (field: keyof Setup) =>
            applied()?.[field] !== setup[field];
          async function copy(field: keyof Setup) {
            busy(true);
            setManual();
            say("");
            try {
              await navigator.clipboard.writeText(setup[field]);
              setCopied((old) => ({ ...old, [field]: setup[field] }));
              say(
                field === "code" && !copiedCode(setup.code)
                  ? "Code copied, but the version could not be saved."
                  : field === "code"
                    ? "Code copied. Paste it into Kitchen Designer before copying the seed."
                    : "Seed copied. Paste it into the fixed seed field.",
              );
            } catch {
              setManual(field);
              say("Clipboard unavailable. Copy the selected text manually.");
            } finally {
              busy(false);
            }
          }
          function item(field: keyof Setup, title: string, button: string) {
            const primary = () =>
              !copied()[field] &&
              needs(field) &&
              (field === "code" || !needs("code") || copied().code);
            return (
              <div class="transfer-item">
                <div>
                  <strong>{title}</strong>
                  <div class="transfer-state">
                    {copied()[field]
                      ? "Copied"
                      : !needs(field)
                        ? "Unchanged"
                        : applied()
                          ? "Changed"
                          : "Not applied yet"}
                  </div>
                </div>
                <Button
                  class={primary() ? "primary" : ""}
                  disabled={pending()}
                  onClick={() => copy(field)}
                >
                  {button}
                </Button>
                <Show when={manual() === field}>
                  <textarea
                    aria-label={title}
                    readOnly
                    onCopy={(e) => {
                      const el = e.currentTarget;
                      if (
                        field === "code" &&
                        el.selectionStart === 0 &&
                        el.selectionEnd === el.value.length
                      )
                        copiedCode(setup.code);
                    }}
                    value={setup[field]}
                    onFocus={(e) => e.currentTarget.select()}
                    ref={(el) =>
                      queueMicrotask(() => {
                        el.focus();
                        el.select();
                      })
                    }
                  />
                </Show>
              </div>
            );
          }
          return (
            <Dialog
              open
              onOpenChange={(v) => {
                if (!v) show();
              }}
            >
              <Dialog.Portal>
                <Dialog.Overlay class="overlay" />
                <Dialog.Content class="dialog transfer">
                  <Dialog.Title>Send to game</Dialog.Title>
                  <Dialog.Description>{summary()}</Dialog.Description>
                  <p>
                    In Kitchen Designer, turn off Random Seed. Paste each value
                    before copying the next.
                  </p>
                  {item("code", "1. Game code", "Copy game code")}
                  {item("seed", `2. Fixed seed: ${setup.seed}`, "Copy seed")}
                  <div class="transfer-message" role="status">
                    {message()}
                  </div>
                  <div class="row">
                    <Dialog.CloseButton>Close</Dialog.CloseButton>
                    <Show when={needs("code") || needs("seed")}>
                      <Button
                        disabled={pending()}
                        onClick={() => {
                          setApplied(setup);
                          show();
                          try {
                            localStorage.setItem(key, JSON.stringify(setup));
                            note("Game setup marked as applied.");
                          } catch {
                            note(
                              "Setup marked as applied for this session. Browser storage is unavailable.",
                            );
                          }
                        }}
                      >
                        {needs("code") && needs("seed")
                          ? "I’ve applied both"
                          : needs("code")
                            ? "I’ve applied the code"
                            : "I’ve applied the seed"}
                      </Button>
                    </Show>
                  </div>
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog>
          );
        }}
      </Show>
    );
  }
  return { Panel, open: () => show(current()), opened, label, summary };
}
