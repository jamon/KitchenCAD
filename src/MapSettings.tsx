import { createSignal, Show } from "solid-js";
import { Dialog } from "@kobalte/core/dialog";
import { Button } from "@kobalte/core/button";
import { integer, resize, type Layout } from "./layout";

export function MapSettings(props: {
  layout: Layout;
  close: () => void;
  apply: (m: Layout) => void;
}) {
  const m = props.layout;
  const [width, setWidth] = createSignal(String(m.w)),
    [height, setHeight] = createSignal(String(m.h)),
    [error, warn] = createSignal("");
  function submit(e: SubmitEvent & { currentTarget: HTMLFormElement }) {
    e.preventDefault();
    try {
      const fields = new FormData(e.currentTarget),
        profile = integer(String(fields.get("profile"))),
        setting = integer(String(fields.get("setting")));
      if (!profile) throw Error("Use a nonzero layout profile.");
      const w = integer(width()),
        h = integer(height());
      if (
        w !== m.w ||
        h !== m.h ||
        profile !== m.profile ||
        setting !== m.setting
      )
        props.apply({ ...resize(m, w, h), profile, setting });
      props.close();
    } catch (e) {
      warn(e instanceof Error ? e.message : String(e));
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
        <Dialog.Content class="dialog map-dialog">
          <Dialog.Title>Map settings</Dialog.Title>
          <Dialog.Description>Map size in tiles</Dialog.Description>
          <form onSubmit={submit}>
            <div class="row">
              <label>
                Width
                <input
                  type="number"
                  min="1"
                  max="65536"
                  required
                  value={width()}
                  onInput={(e) => setWidth(e.currentTarget.value)}
                />
              </label>
              <label>
                Height
                <input
                  type="number"
                  min="1"
                  max="65536"
                  required
                  value={height()}
                  onInput={(e) => setHeight(e.currentTarget.value)}
                />
              </label>
            </div>
            <Show
              when={
                +width() > 0 &&
                +height() > 0 &&
                (+width() < m.w || +height() < m.h)
              }
            >
              <p class="trim-warning">
                Shrinking trims tiles from the{" "}
                {+width() < m.w
                  ? +height() < m.h
                    ? "top and right edges"
                    : "right edge"
                  : "top edge"}
                .
              </p>
            </Show>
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
            <Show when={error()}>
              <p role="alert">{error()}</p>
            </Show>
            <div class="row">
              <Dialog.CloseButton type="button">Cancel</Dialog.CloseButton>
              <Button class="primary" type="submit">
                Apply changes
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog>
  );
}
