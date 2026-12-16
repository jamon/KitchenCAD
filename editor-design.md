# Kitchen Designer editor — working version and proposed design

## Run the editor

Open [dist/index.html](dist/index.html) in a desktop browser. The build is a single offline file. From the project root with Node 24, run `npm ci`, `npm test`, and `npm run build` to reproduce it. `npm run dev` serves the development version. Drafts are stored in the current browser; copy a game code before switching browsers or file locations.

**North Pole:** choose Garden in the left sidebar, click **New room**, and draw a strip three tiles wide against the west edge, spanning the middle row and touching both kitchen and dining. If another setting is active, choose **Use North Pole**. Open **Belt settings** and click **Connect belt automatically** for a conventional C-shaped route, or choose **Belt start** and **Belt end** and click the gold wall segments. This adds real hatches, not editor-only markers. Choose **Add pair**, then click a free + for IN and another for OUT. Both hatches are added together. Escape cancels placement.

**Hut pairs:** The board represents the intended connections, not a fresh shuffle each time the seed changes. In Select, drag a numbered port to a + to move it, or drop it on another port to exchange positions. Dragging a hut hatch along the wall also moves its port. Selecting a pair gives you **Swap ends** and **Remove pair**. Other pairs keep their numbers. Undo, redo and the local draft include the numbered pairs and seed.

**Examples → North Pole · 9brbiuvu** restores the [25×15 design](north-pole-9brbiuvu-corrected.txt), fixed seed and original pair labels. Return to your previous draft through **Layouts**.

**Layouts** shows the five most recently used layouts. **All layouts** searches the full list. New layouts, imports, examples and duplicates get separate working copies. Click the generated name to rename it. The editor saves each completed edit, including undo and redo, in this browser’s local storage. Switching layouts starts a new undo stack.

**Save version** (Ctrl+S or Cmd+S) and copying the game code each create a numbered snapshot. Copying just the seed does not. Click **Draft** or the version number to preview the floor plan, seed and numbered huts. **Restore as draft** keeps the numbered history and saves any changes since the latest version as **Before restore**. **Duplicate** opens a separate layout instead. If a draft cannot be saved, download it before closing and paste the file contents into **Import** to recover it.

**Send to game:** Use the copy button in the header. Paste each value in Kitchen Designer before copying the next, turn off Random Seed, then confirm what you applied. The editor compares the exported code and seed separately with the last setup you marked applied, even across reloads. Copying alone does not change that baseline. Layout edits or a new seed can change the code even when no walls moved.

**Find seed for all pairs** (or **Find another seed** when the current one works) checks up to 5,000 random candidates offline and offers up to three matches. **Find more seeds** starts a fresh search excluding the current seed and the displayed choices. Choose **Use** to change the seed, then copy the game code again because the required hatch order can differ. Each attempt considers the full set of directed pairs and compatible hatch orders. If the current seed cannot reproduce every connection, the design remains editable and game-code export waits for a match. **Copy game code** reorders the exported hatches, not the editor’s pair numbers. Enter the fixed seed separately in Kitchen Designer with random seed disabled. Game codes contain neither the seed nor editor labels. Set the seed before importing a game code to initialize its pairs from the intended run.

For a cross-garden pair, put IN in the east and OUT in the west. The game processes west before east and alternates roles; restaurant startup pairs the nth input with the nth output in entity order. If that order follows generation, at most one link crosses. The [three-per-side test](north-pole-cross-garden.txt) uses a two-column east garden. The editor checks the route and hut footprint rather than imposing a uniform width.

The predictor models the first successful decoration attempt; dining fallback and retries can consume extra random values. It pairs consecutive output/input placements. With `snowtest`, all three links on the 22×10 example and all 13 links on the 22×16 stress test matched restaurant captures. On the 21×10 three-per-side map with `snowtest`, all six roles and all three restaurant targets matched, including (20,8) → (1,6). The east garden was only two tiles wide. The [west-only map](north-pole-west-only.txt) also worked with `snowtest`: the kitchen reached the east edge, the west belt occupied all 11 predicted positions and the restaurant linked (1,7) → (1,6). An east garden is optional. The CLI uses the same prediction code: `node --experimental-strip-types companion/predict.mjs north-pole-hut-stress-test.txt snowtest`.

**Select:** drag inside a room to move it. Use **Back** or press Escape to return to the main sidebar. **Map settings** contains dimensions and game IDs; **Advanced** opens the decoded fields. The selected background receives the vacated tiles. Deleting a room always fills its footprint, even when moves use empty space. Drag a highlighted wall span to move just the part between corners or junctions; click instead to add an opening. Drag openings to new wall segments. Delete or drop a selection on the sidebar trash to remove it. Undo reverses committed edits.

The implementation uses `src/layout.ts` for codes, `src/geometry.ts` and `src/selection.tsx` for editing, `src/belt.ts` for game-derived previews, and `src/connections.ts` for selecting or creating endpoints. The following proposal includes capabilities not implemented yet, such as saved variants, access overlays, repeated hatch patterns and appliance sketches.

## Proposed design

A local-first web editor for the original [Kitchen Designer Workshop mod](https://steamcommunity.com/sharedfiles/filedetails/?id=2901012380). Start with a code, a template or a blank grid. Draw rooms, place openings, inspect what the game will generate, then copy a code back to PlateUp. No account, server or mod change required for this workflow.

![North Pole hatch pattern preview](editor-preview.svg)

The mockup shows a proposed change, not a live simulation. On the [22 × 16 test map](north-pole-hut-stress-test.txt), replacing 14 east hatches with seven leaves 19 candidate sites across both gardens. The editor offers to preview an extra hatch. The player can still choose the odd count deliberately.

## The editing loop

1. **Open a design.** Paste a v1 or v2 code, drop a text file, resume a draft or pick a template. Preview the map, setting and profile before opening it as a new document. Bad input stays editable with the problem highlighted; it never replaces the current map. Start the gallery with [North Pole](north-pole-conveyors.txt), [dense hut experiment](north-pole-hut-stress-test.txt), [Elf Banquet](elf-banquet.txt) and [Banquet Hall](banquet-hall-control.txt). Distinguish in-game results from untested templates.
2. **Draw the floor plan.** Paint tiles into a selected room using a brush, rectangle, line or connected fill. Drag a shared wall to resize both rooms. A new room gets a distinct ID even if it has the same type as its neighbor. Walls follow room boundaries. Erasing creates voids, not a new room. Split and merge are explicit. Show dimensions while drawing and accept exact numbers.
3. **Work on edges.** Hover to highlight the exact wall segment. Click for a door, hatch or entrance; drag along a wall for a run. Repeat every N tiles with start offset, end margins, direction and add/replace mode. Protect existing doors unless explicitly included. Show additions, removals and conflicts on the board. Apply as a single undoable edit or cancel. Keep the modifier controls in the inspector, not a dialog over the map.
4. **Reuse geometry.** Select a rectangle, whole room, contiguous wall or multiple objects. Move, copy, mirror, rotate and repeat a selection including its openings. Preview clipping, entrance orientation, room merges and overwritten tiles. Pasted copies get fresh room IDs by default; offer joining an existing room. Handle collisions before committing, not by silently deleting openings. Resize the map with an anchor, insert/delete rows or columns, or trim unused space.
5. **Check the result.** Overlay room connectivity, customer routes from the entrance, staff routes, or setting-specific placements. Selecting an issue focuses the offending edge or tile. Show a suggested change as a preview. Keep unusual but representable maps exportable. Report malformed data separately from game-generation risks.
6. **Try it in-game.** One click copies the v2 code for the committed map. During a preview, require Apply or Cancel first. If clipboard access fails, show selected text and a file download. Offer a separate project file for names, notes, variants and test results. The Kitchen Designer seed is entered separately in-game; copy it separately. Save a tested revision with seed and observed result, then duplicate it to try another layout. Compare revisions by highlighting changed tiles, edges, setting and feature order, not by diffing Base64.

## Coverage of the original mod

| Area | Editor behavior |
|---|---|
| Settings and profiles | Search by name or signed game ID. Offer the native profile for a setting, but keep both editable independently. Include random setting (`0`), seasonal settings, and manual IDs for modded content. Changing the setting previews the effect without redrawing the map. |
| Rooms | Expose kitchen, dining, garden and unassigned first. Advanced mode supports all installed `RoomType` values, including nonrestaurant types. Preserve unknown numeric values; they are not proof the game supports a restaurant using them. Keep room ID zero reserved for void tiles. |
| Openings | Door, hatch, front door, reversed door, employees-only door, light door, missing door, greenhouse door, garage door and generic. Show orientation and allow reversing endpoints. Retain the ordered feature list and offer a way to change which eligible hatch comes first. Don't invent a double-door code. |
| Import/export | Accept standard Base64 with or without padding and surrounding whitespace. Import v1 with its index tables; warn that v1 random selects from a different pool than v2 random. Keep original text for unchanged export. For edits, export v2 with an explicit choice if random behavior would change. Never silently drop unknown fields or reinterpret a newer format. |
| Planning layer | Optional appliance footprints, arrows and notes help plan service and test aisle clearance. Keep them visibly separate from game geometry. Save only in project files and annotated images, never in the game code. |

### North Pole as the first specialist tool

Use the real edge-room and hatch rules described in [format findings](elf-banquet-format.md). Highlight likely belt endpoints, sketch the estimated route and outline eligible grabber and hut positions. Show conflicts with other placements, insufficient garden depth, shared side-room IDs, missing kitchen/dining connections and odd site counts. Allow selecting a preferred endpoint by changing feature order, then verify in-game whether that ordering survives the game's lookup. Keep predicted pairs distinct from captured restaurant results. Let the player record observed pairs on a particular revision and seed. Mark observations as belonging to the old revision after an edit.

**Decisive experiment:** from the working North Pole map, generate two codes with identical geometry but swapped left kitchen hatch order. Use one fixed seed, compare the actual endpoints and repeat. The dense run recorded 26 huts and 13 links; this does not establish maximum density. Elf Banquet uses a different generator; switching to it removes the North Pole overlay, not the gardens.

## Interaction and recovery

- Keep the canvas central. Space-drag pans, wheel zooms at the cursor, Fit restores the whole map. Tool keys are shown in the rail. Arrows move the keyboard cursor; Shift+arrows extend a range, Tab cycles edge choices in edge mode, Enter applies, Escape cancels. Support two-click ranges and numeric entry instead of requiring a drag. Label room types and use shapes as well as color for overlays.
- On narrow screens, keep the board full width with a bottom tool strip and a collapsible inspector. Don't hide the selected edge under the inspector. Offer explicit pan and zoom buttons. Expose the selected tile, neighboring rooms and relevant actions through native controls for keyboard and screen-reader users.
- Autosave committed edits locally. Preserve explicit snapshots and allow project download. If saving fails, keep the draft open and offer download. If another tab saved a newer revision, offer to reopen it or save a separate copy. An import or failed validation must not erase the current draft or undo stack.
- Reject damaged codes before expanding tile runs: validate integer ranges, dimensions, run totals, referenced room IDs and section shapes. Start with a 65,536-tile editor limit, not a claimed game limit. Explain over-limit imports and retain the raw input. Warn about disconnected rooms, blocked entrances, unsupported profiles or inadequate placement space without claiming to simulate the game's decorators.

## Implementation boundaries and first delivery

Use SolidJS, Vite and TypeScript with **Kobalte** (`@kobalte/core`) as the UI toolkit. Style its unstyled components with shared CSS to match the mockup. Use Kobalte comboboxes for setting and profile search, number fields for dimensions and spacing, and its menus and dialogs for commands and import. Keep the SVG board, tile and edge selection, and drawing shortcuts specific to the editor. Suspend board shortcuts while a dialog, menu or form field has focus. Keep the editor separate from the upstream C# checkout. A plain TypeScript layout model owns dimensions, tile room IDs, room definitions, ordered and oriented edges, profile and setting. The codec translates between it and the mod text. Tools generate proposed edits against that same model; drawing, validation, previews and undo all use the proposed or committed result. The project document wraps the layout with editor-only metadata. No separate backend or duplicated game generator.

| Existing reference under `KitchenDesigner/ONe.KitchenDesigner/` | Contract to match, not modify |
|---|---|
| `KitchenDesigns/KitchenDesignDecoder.cs:16–43`, `Decoders/DecoderUtils.cs` under `KitchenDesigns/` | Version prefix, Base64, UTF-8 and errors. |
| `KitchenDesigns/Decoders/V1Decoder.cs:15–147`, `V2Decoder.cs:19–151` | v1 index mapping, v2 signed IDs, room list, y-first run expansion, edge order and front-door normalization. |
| `KitchenDesigns/KitchenDesignLoader.cs:66–100,193–237,268–336` | Seed input, game decoration, recentering and map creation remain game responsibilities. |
| `KitchenDesignerWindow.cs:115–198` | Import acceptance and actual generation are separate outcomes. |

**First working slice:** import the two North Pole codes, edit a run of hatches with live site previews, undo/redo it, copy v2 and regenerate in-game. Verify that undo restores feature order, import/export preserves all four sample layouts semantically, a malformed paste leaves the draft intact, and the dense map changes from 26 to 19 candidate sites in the mockup scenario. Check the same edit with keyboard only. Then expand room construction, selection transforms, all advanced types, saved variants, route analysis and the optional planning layer. Keep exact appliance placement or custom hut behavior out of this editor's game export unless a separate mod adds that capability.
