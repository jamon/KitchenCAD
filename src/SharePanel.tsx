import { createMemo, createSignal, Show } from "solid-js";
import { Dialog } from "@kobalte/core/dialog";
import { Button } from "@kobalte/core/button";
import { LayoutPreview } from "./LayoutPreview";
import { shareFragment, shareUrl, type SharedLayout } from "./share";

export type ShareState =
  | { layout: SharedLayout; incoming: boolean }
  | { error: string };
export function SharePanel(props: {
  state: ShareState;
  close: () => void;
  accept: (layout: SharedLayout) => void;
}) {
  const state = props.state;
  const hosted =
    import.meta.env.VITE_PUBLIC_URL?.trim() ||
    "https://jamon.github.io/KitchenCAD/";
  const [base, setBase] = createSignal(hosted);
  const [status, say] = createSignal(""),
    [error, warn] = createSignal("");
  const [manual, setManual] = createSignal("");
  const fragment = createMemo(() => {
    if (!("layout" in state) || state.incoming) return { value: "" };
    try {
      return { value: shareFragment(state.layout) };
    } catch (e) {
      return { value: "", error: (e as Error).message };
    }
  });
  const link = createMemo(() => {
    if (!fragment().value) return fragment();
    try {
      return { value: shareUrl(base().trim() || hosted, fragment().value) };
    } catch (e) {
      return { value: "", error: (e as Error).message };
    }
  });
  async function copy(value: string) {
    setManual("");
    say("");
    try {
      await navigator.clipboard.writeText(value);
      say(value.startsWith("#") ? "Share text copied." : "Link copied.");
    } catch {
      setManual(value);
      say("Copy the selected text manually.");
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) props.close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay class="overlay" />
        <Dialog.Content class="dialog library sharing">
          <div class="library-heading">
            <Dialog.Title>
              {"error" in state || state.incoming
                ? "Shared layout"
                : "Share layout"}
            </Dialog.Title>
            <Dialog.CloseButton aria-label="Close">×</Dialog.CloseButton>
          </div>
          {"error" in state ? (
            <Dialog.Description role="alert">{state.error}</Dialog.Description>
          ) : (
            <>
              <div class="library-actions">
                <strong>{state.layout.name}</strong>
                <Show when={!state.incoming}>
                  <Button
                    class="primary"
                    disabled={!link().value}
                    onClick={() => copy(link().value)}
                  >
                    Copy link
                  </Button>
                </Show>
              </div>
              <div role="status">{status()}</div>
              <Show when={manual()} keyed>
                {(value) => (
                  <textarea
                    aria-label="Copy manually"
                    readOnly
                    value={value}
                    ref={(el) =>
                      queueMicrotask(() => {
                        el.focus();
                        el.select();
                      })
                    }
                    onFocus={(e) => e.currentTarget.select()}
                  />
                )}
              </Show>
              <LayoutPreview design={state.layout.design} />
              {state.incoming ? (
                <>
                  <Dialog.Description>
                    Save a separate copy to edit this layout. Your existing
                    layouts won’t change.
                  </Dialog.Description>
                  <div class="library-actions">
                    <Dialog.CloseButton>Cancel</Dialog.CloseButton>
                    <Button
                      class="primary"
                      onClick={() => {
                        try {
                          props.accept(state.layout);
                        } catch (e) {
                          warn((e as Error).message);
                        }
                      }}
                    >
                      Add to my layouts
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <Dialog.Description>
                    Anyone with the link can open this snapshot, including its
                    name, seed and hut pairs. Later edits and version history
                    stay private.
                  </Dialog.Description>
                  <Show when={link().error}>
                    <p role="alert">{link().error}</p>
                  </Show>
                  <div class="library-actions">
                    <details class="share-settings">
                      <summary>Link settings</summary>
                      <label>
                        Hosted KitchenCAD address
                        <input
                          type="url"
                          placeholder={hosted}
                          value={base()}
                          onInput={(e) => {
                            setBase(e.currentTarget.value);
                            say("");
                            setManual("");
                          }}
                        />
                      </label>
                      <Show when={link().value}>
                        <textarea
                          aria-label="Layout link"
                          readOnly
                          value={link().value}
                          onFocus={(e) => e.currentTarget.select()}
                        />
                      </Show>
                    </details>
                    <Button
                      disabled={!fragment().value}
                      onClick={() => copy(fragment().value)}
                    >
                      Copy share text
                    </Button>
                  </div>
                </>
              )}
            </>
          )}
          <Show when={error()}>
            <p role="alert">{error()}</p>
          </Show>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog>
  );
}
