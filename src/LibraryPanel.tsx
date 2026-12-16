import { createMemo, createSignal, For, onCleanup, Show } from "solid-js";
import { Button } from "@kobalte/core/button";
import { Dialog } from "@kobalte/core/dialog";
import { SharePanel, type ShareState } from "./SharePanel";
import { sharePrefix, readShare, type SharedLayout } from "./share";
import { LayoutPreview } from "./LayoutPreview";
import {
  type Design,
  type Draft,
  type Snapshot,
  type Version,
  layoutStore,
  makeDraft,
  pack,
  sameDesign,
  unpack,
} from "./library";
import "./library.css";

const date = (ms: number) =>
  new Date(ms).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
export function createLibrary(
  fallback: Snapshot,
  load: (s: Snapshot) => void,
  notify: (msg: string) => void,
) {
  const [error, warn] = createSignal(""),
    [modal, setModal] = createSignal<"" | "layouts" | "history">("");
  const [sharing, setSharing] = createSignal<ShareState>();
  function share(entry: Draft | Version = draft()) {
    setModal("");
    setSharing({
      layout: {
        name: "name" in entry ? entry.name : draft().name,
        design: entry.design,
      },
      incoming: false,
    });
  }
  function incoming(text: string) {
    setModal("");
    try {
      setSharing({ layout: readShare(text), incoming: true });
    } catch (e) {
      setSharing({ error: (e as Error).message });
    }
  }
  function visit() {
    if (location.hash.startsWith(sharePrefix)) incoming(location.hash);
  }
  function closeShare() {
    setSharing(undefined);
    if (location.hash.startsWith(sharePrefix))
      window.history.replaceState(
        window.history.state,
        "",
        location.href.split("#")[0],
      );
  }
  function accept(shared: SharedLayout) {
    const names = new Set(store.list().items.map((d) => d.name.toLowerCase()));
    let name = shared.name;
    for (let i = 2; names.has(name.toLowerCase()); i++)
      name = shared.name + " (" + i + ")";
    create(unpack(shared.design), name);
    closeShare();
  }
  window.addEventListener("hashchange", visit);
  onCleanup(() => window.removeEventListener("hashchange", visit));
  visit();
  const [draft, setDraft] = createSignal(
    makeDraft(pack(fallback), "New kitchen"),
  );
  const [history, setHistory] = createSignal<Version[]>([]);
  const [pending, setPending] = createSignal(false);
  let store: ReturnType<typeof layoutStore>;
  function failed(e: unknown) {
    warn(e instanceof Error ? e.message : String(e));
  }
  function activate(d: Draft) {
    const versions = store.versions(d.id);
    setDraft(d);
    setHistory(versions);
    setPending(false);
    warn("");
    try {
      store.activate(d.id);
    } catch (e) {
      warn("Cannot remember the open layout. " + String(e));
    }
  }
  try {
    store = layoutStore(window.localStorage);
    activate(store.resume(fallback));
  } catch (e) {
    failed(e);
    setPending(true);
  }
  const initial = unpack(draft().design);
  function persist(s: Snapshot, name = draft().name) {
    const design = pack(s);
    try {
      const d = store.update(draft(), design, name);
      setDraft(d);
      warn("");
      setPending(false);
      return true;
    } catch (e) {
      setDraft({ ...draft(), design, name });
      setPending(true);
      failed(e);
      return false;
    }
  }
  function beforeUnload(e: BeforeUnloadEvent) {
    if (pending()) {
      e.preventDefault();
      e.returnValue = true;
    }
  }
  window.addEventListener("beforeunload", beforeUnload);
  onCleanup(() => window.removeEventListener("beforeunload", beforeUnload));
  function checkpoint(
    reason: Version["reason"] = "Saved",
    gameCode?: string,
    target = draft(),
  ) {
    try {
      if (pending() && target.id === draft().id) {
        if (!persist(unpack(draft().design))) return false;
        target = draft();
      }
      const v = store.save(
        target,
        reason,
        gameCode,
        target.id === draft().id ? history().length : 0,
      );
      if (draft().id === target.id) {
        setHistory(
          v.number === history().length + 1
            ? [v, ...history()]
            : store.versions(target.id),
        );
        warn("");
        notify(`Saved v${v.number} · ${target.name}`);
      }
      return true;
    } catch (e) {
      failed(e);
      return false;
    }
  }
  function openDraft(d: Draft) {
    if (pending())
      throw Error(
        "Save a separate copy of the current draft before switching layouts.",
      );
    const s = unpack(d.design);
    activate(d);
    load(s);
    setModal("");
  }
  function create(s: Snapshot, name?: string) {
    if (pending())
      throw Error("Save a separate copy of the current draft first.");
    openDraft(store.create(pack(s), name));
  }
  function attempt(fn: () => void) {
    try {
      fn();
    } catch (e) {
      failed(e);
    }
  }
  function recover() {
    attempt(() => {
      const copy = store.create(draft().design, draft().name + " (recovered)");
      activate(copy);
      setModal("");
    });
  }
  const dirty = () => !sameDesign(draft().design, history()[0]?.design);
  function restore(version: Version) {
    const next = unpack(version.design);
    if (dirty() && !checkpoint("Before restore")) return;
    const restored = store.update(draft(), version.design);
    setDraft(restored);
    warn("");
    setPending(false);
    load(next);
    setModal("");
    notify(`Restored v${version.number} as the working draft.`);
  }
  function downloadFile(name: string, text: string) {
    const link = document.createElement("a");
    const url = URL.createObjectURL(
      new Blob([text], { type: "application/json" }),
    );
    link.href = url;
    link.download = name.replace(/[\\/:*?"<>|]/g, "-") + ".json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  function download() {
    downloadFile(
      draft().name,
      JSON.stringify({
        format: "kitchen-draft-1",
        name: draft().name,
        design: draft().design,
      }),
    );
  }
  function Warning() {
    return (
      <Show when={error()}>
        <div class="save-warning" role="alert">
          {pending() ? "Draft not saved. " : "Storage error. "}
          {error()}{" "}
          <Show when={pending()}>
            <Button onClick={recover}>Save separate copy</Button>{" "}
            <Button onClick={download}>Download draft</Button>
          </Show>
        </div>
      </Show>
    );
  }
  function Toolbar() {
    const [editing, edit] = createSignal(false);
    return (
      <div class="document-tools">
        <Button onClick={() => setModal("layouts")}>Layouts</Button>
        <Show
          when={editing()}
          fallback={
            <Button
              class="doc-name"
              title="Rename layout"
              onClick={() => edit(true)}
            >
              {draft().name}
            </Button>
          }
        >
          <input
            aria-label="Layout name"
            maxlength="64"
            value={draft().name}
            ref={(el) =>
              queueMicrotask(() => {
                el.focus();
                el.select();
              })
            }
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") {
                e.currentTarget.value = draft().name;
                e.currentTarget.blur();
              }
            }}
            onBlur={(e) => {
              const name = e.currentTarget.value.trim();
              if (name && name !== draft().name)
                persist(unpack(draft().design), name);
              edit(false);
            }}
          />
        </Show>
        <Button
          class="version-link"
          aria-label="Version history"
          onClick={() => setModal("history")}
        >
          {history().length
            ? `v${history().length}${dirty() ? " · Draft" : ""}`
            : "Draft"}{" "}
          ▾
        </Button>
        <span class="saved-state" role="status">
          {pending() ? "Not saved" : dirty() ? "Autosaved" : "Saved"}
        </span>
        <Button title="Save version (Ctrl+S)" onClick={() => checkpoint()}>
          Save version
        </Button>
      </div>
    );
  }
  function Browser() {
    const versions = modal() === "history";
    const [expanded, expand] = createSignal(false);
    const [all, setAll] = createSignal(false),
      [query, search] = createSignal("");
    const [items, setItems] = createSignal<Draft[]>([]),
      [usage, setUsage] = createSignal(0),
      [status, say] = createSignal(""),
      [problem, report] = createSignal(""),
      [busy, setBusy] = createSignal(false);
    let fileInput!: HTMLInputElement;
    function refresh() {
      try {
        const list = store.list();
        setItems(list.items);
        setUsage(store.bytes());
        if (list.errors.length)
          warn(`Could not read: ${list.errors.join(", ")}`);
      } catch (e) {
        failed(e);
      }
    }
    if (!versions) refresh();
    const visible = createMemo(() =>
      all()
        ? items().filter((d) =>
            d.name.toLowerCase().includes(query().trim().toLowerCase()),
          )
        : items().slice(0, 5),
    );
    const [selected, pick] = createSignal<Draft | Version>();
    const chosen = () => {
      const s = selected();
      return versions
        ? (s ?? draft())
        : s && "id" in s && visible().includes(s)
          ? s
          : visible()[0];
    };
    function showProblem(e: unknown) {
      report(e instanceof Error ? e.message : String(e));
    }
    function backup(entry?: Draft) {
      report("");
      say("");
      try {
        if (pending() && (!entry || entry.id === draft().id))
          throw Error("Save the unsaved draft separately before backing up.");
        downloadFile(
          entry?.name ??
            "KitchenCAD-library-" + new Date().toISOString().slice(0, 10),
          store.exportBackup(entry),
        );
      } catch (e) {
        showProblem(e);
      }
    }
    let closed = false;
    onCleanup(() => {
      closed = true;
    });
    async function importFile(file: File) {
      report("");
      say("");
      setBusy(true);
      try {
        if (file.size > 64 * 1024 * 1024)
          throw Error("Choose a backup smaller than 64 MB.");
        const raw = await file.text();
        if (closed) return;
        const added = store.importBackup(raw);
        setAll(true);
        search("");
        refresh();
        pick(items().find((d) => d.id === added[0].id));
        say(
          added.length === 1
            ? "Imported “" + added[0].name + "”."
            : "Imported " +
                added.length +
                " layouts. Existing layouts were kept.",
        );
      } catch (e) {
        showProblem(e);
      } finally {
        setBusy(false);
      }
    }
    function remove(entry: Draft) {
      report("");
      say("");
      try {
        const count = store.versions(entry.id).length;
        const current = entry.id === draft().id;
        if (current && pending())
          throw Error("Save the unsaved draft before deleting this layout.");
        if (
          !window.confirm(
            "Delete “" +
              entry.name +
              "” and " +
              count +
              " saved version" +
              (count === 1 ? "" : "s") +
              " from this browser? This cannot be undone.",
          )
        )
          return;
        const other = current
          ? store.list().items.find((d) => d.id !== entry.id)
          : undefined;
        const next = current
          ? (other ?? store.create(pack(fallback)))
          : undefined;
        if (next) store.versions(next.id);
        store.remove(entry, count);
        if (next) {
          activate(next);
          load(unpack(next.design));
        }
        refresh();
        pick(undefined);
        search("");
        say("Deleted “" + entry.name + "”.");
      } catch (e) {
        showProblem(e);
      }
    }
    return (
      <Dialog
        open
        onOpenChange={(v) => {
          if (!v) setModal("");
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay class="overlay" />
          <Dialog.Content
            class="dialog library"
            classList={{ expanded: expanded() }}
          >
            <div class="library-heading">
              <Dialog.Title>{versions ? draft().name : "Layouts"}</Dialog.Title>
              <Dialog.CloseButton aria-label="Close">×</Dialog.CloseButton>
            </div>
            <Dialog.Description>
              {versions
                ? "Version history · Preview a version before restoring it."
                : "Saved in this browser, including drafts."}
            </Dialog.Description>
            <Warning />
            <Show when={!versions && !expanded()}>
              <div class="library-actions">
                <Button aria-pressed={!all()} onClick={() => setAll(false)}>
                  Recent
                </Button>
                <Button aria-pressed={all()} onClick={() => setAll(true)}>
                  All layouts
                </Button>
                <Button
                  class="primary"
                  onClick={() => attempt(() => create(fallback))}
                >
                  + New layout
                </Button>
              </div>
              <Show when={all()}>
                <input
                  type="search"
                  aria-label="Search layouts"
                  placeholder="Search layouts"
                  value={query()}
                  onInput={(e) => search(e.currentTarget.value)}
                />
              </Show>
            </Show>
            <Show when={problem()}>
              <div class="backup-error" role="alert">
                {problem()}
              </div>
            </Show>
            <Show when={status()}>
              <div class="backup-status" role="status">
                {status()}
              </div>
            </Show>
            <div class="library-body">
              <div class="library-list">
                <Show
                  when={versions}
                  fallback={
                    <For
                      each={visible()}
                      fallback={<p>No matching layouts.</p>}
                    >
                      {(d) => (
                        <button
                          aria-pressed={chosen() === d}
                          onClick={() => pick(d)}
                        >
                          <strong>{d.name}</strong>
                          <small>
                            {d.id === draft().id ? "Current · " : ""}
                            {date(d.updated)}
                          </small>
                        </button>
                      )}
                    </For>
                  }
                >
                  <button
                    aria-pressed={chosen() === draft()}
                    onClick={() => pick(undefined)}
                  >
                    <strong>Working draft</strong>
                    <small>{date(draft().updated)}</small>
                  </button>
                  <For
                    each={history()}
                    fallback={
                      <p>
                        Save a version or copy the game code to start your
                        history.
                      </p>
                    }
                  >
                    {(v) => (
                      <button
                        aria-pressed={chosen() === v}
                        onClick={() => pick(v)}
                      >
                        <strong>
                          v{v.number} · {v.reason}
                        </strong>
                        <small>{date(v.time)}</small>
                      </button>
                    )}
                  </For>
                </Show>
              </div>
              <Show when={chosen()} keyed>
                {(entry) => (
                  <div class="library-detail">
                    <div class="preview-heading">
                      <strong>
                        {"name" in entry
                          ? versions
                            ? "Working draft"
                            : entry.name
                          : `v${entry.number} · ${entry.reason}`}
                      </strong>
                      <Button onClick={() => expand(!expanded())}>
                        {expanded() ? "Show list" : "Expand"}
                      </Button>
                    </div>
                    <LayoutPreview design={entry.design} />
                    <div class="library-actions">
                      <Button
                        onClick={() =>
                          attempt(() => create(unpack(entry.design)))
                        }
                      >
                        Duplicate
                      </Button>
                      <Show when={!versions && "id" in entry && !expanded()}>
                        <Button
                          onClick={() => {
                            if ("id" in entry) backup(entry);
                          }}
                        >
                          Export layout
                        </Button>
                        <Button
                          class="delete-layout"
                          disabled={busy()}
                          onClick={() => {
                            if ("id" in entry) remove(entry);
                          }}
                        >
                          Delete
                        </Button>
                      </Show>
                      <Button onClick={() => share(entry)}>Share</Button>
                      {"number" in entry ? (
                        <Button
                          class="primary"
                          onClick={() => attempt(() => restore(entry))}
                        >
                          Restore as draft
                        </Button>
                      ) : (
                        <Button
                          class="primary"
                          onClick={() =>
                            attempt(() => {
                              if (entry.id === draft().id) {
                                setModal("");
                                return;
                              }
                              openDraft(
                                store.update(
                                  entry,
                                  entry.design,
                                  entry.name,
                                  true,
                                ),
                              );
                            })
                          }
                        >
                          {entry.id === draft().id
                            ? "Continue editing"
                            : "Open layout"}
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </Show>
            </div>
            <Show when={!versions && !expanded()}>
              <details class="library-backups">
                <summary>Backups &amp; storage</summary>
                <div class="library-actions">
                  <Button onClick={() => backup()}>Export library</Button>
                  <Button
                    disabled={busy()}
                    onClick={() => {
                      fileInput.value = "";
                      fileInput.click();
                    }}
                  >
                    {busy() ? "Importing…" : "Import backup"}
                  </Button>
                  <input
                    hidden
                    ref={fileInput}
                    type="file"
                    accept=".json,application/json"
                    aria-label="KitchenCAD backup file"
                    onChange={(e) => {
                      const file = e.currentTarget.files?.[0];
                      if (file) void importFile(file);
                    }}
                  />
                  <span>
                    KitchenCAD uses about{" "}
                    {usage() >= 1048576
                      ? (usage() / 1048576).toFixed(1) + " MiB"
                      : Math.ceil(usage() / 1024) + " KiB"}{" "}
                    in this browser.
                  </span>
                </div>
                <p>
                  Backups include drafts and version history. Import adds copies
                  without replacing existing layouts.
                </p>
              </details>
            </Show>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog>
    );
  }
  function Panel() {
    return (
      <>
        <Show when={modal()}>
          <Browser />
        </Show>
        <Show when={sharing()} keyed>
          {(state) => (
            <SharePanel state={state} close={closeShare} accept={accept} />
          )}
        </Show>
      </>
    );
  }
  return {
    initial,
    pending,
    Toolbar,
    Panel,
    Warning,
    modal: () => modal() || sharing(),
    share,
    incoming,
    draft,
    persist,
    checkpoint,
    create,
    attempt,
  };
}
