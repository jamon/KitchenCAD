# KitchenCAD editor guide

[Build and open the editor](README.md#build-and-run), then choose an example or paste a Kitchen Designer code into **Import**. Both open a new layout, leaving your previous draft in **Layouts**.

On your first visit, choose **Start tour** to follow the highlights around the editor. Use **Next** and **Back** or the arrow keys. **Skip tour** or Escape closes the tour. Click **Tour** in the header to replay it on your current layout. Shared links open their preview first.

## Edit the floor plan

| Task | How |
| --- | --- |
| Create a room | Choose a room type, click **+ New room**, and draw a rectangle on the board. |
| Move or resize | In **Select**, drag inside the room to move it. Drag a highlighted wall segment or corner to resize it. |
| Fill vacated tiles | Select the room and choose **Fill behind**. Deleting a room always fills its footprint, even when moves leave empty space. |
| Edit openings | Click a wall to add an opening. Drag an existing door or hatch to another wall segment. |
| Remove a selection | Press **Delete** or drag the selection to the sidebar trash. Use **Undo** to reverse a completed edit. |
| Change dimensions or IDs | Click **Map size** above the board. Set width and height in tiles or expand **Game IDs**, then click **Apply changes**. For decoded v2 fields, open **Advanced**. |

Use **Back** or press Escape to leave the current selection. **Fit** returns to the whole map.

## Save and compare layouts

Click the generated name to rename a layout. **Layouts → Recent** shows the five most recently used layouts. **All layouts** searches the full list. Select a layout to preview it, then open it or choose **Duplicate** to work on a separate copy.

The editor autosaves each completed edit, including undo and redo, to the working draft. The draft includes the floor plan, seed, and numbered hut pairs. Switching layouts starts a new undo stack.

- **Save version** (`Ctrl+S` or `Cmd+S`) creates a numbered snapshot. Copying the game code also creates a version. Copying only the seed does not.
- Click **Draft** or the version number to browse history. Select an entry to preview it without changing the board. **Expand** hides the list for a larger view.
- **Restore as draft** keeps the version history. If the current draft differs from the latest version, the editor saves it as **Before restore** first. To keep editing both designs independently, duplicate the older version instead.

Browser storage is local to the browser profile and can depend on the HTML file’s location. Clearing it removes the library. If saving fails, keep the tab open and choose **Save separate copy** or **Download draft**. To recover a downloaded draft, paste the JSON file’s contents into **Import**.

### Share a layout

Click **Share** in the header for the working draft, or select a layout or version and click **Share** beneath its preview. **Copy link** captures the layout name, floor plan, seed, and numbered pairs at that moment. It does not include other versions, later edits, or your library. Anyone with the link can read the design.

Opening a link shows a preview. **Add to my layouts** saves a separate draft; canceling leaves your current design open. You can also paste a link into **Import**.

**Copy link** uses the KitchenCAD GitHub Pages address even in the offline file. To use another deployment, open **Link settings** and change the hosted address. For offline sharing, use **Copy share text** and ask the recipient to paste it into **Import**. For designs too large for a link, use **Export layout**.

### Move layouts between browsers

**Export layout** downloads the selected draft and all its versions as JSON. For every saved layout, use **Layouts → Backups & storage → Export library**. This section also estimates the storage used by KitchenCAD in this browser.

Open **Layouts → Backups & storage → Import backup** in the destination browser or hosted editor. Choose either JSON file. The editor validates the designs and history, then adds separate copies. A name already in use gets a suffix such as `(2)`. The current design stays open. Use **All layouts** to find the imported copies.

**Delete** removes a layout and its versions after confirmation. Export it first if you might need it later. Deleting the open layout switches to another saved layout or creates a starter if it was the last one.

## Design a North Pole kitchen

Start with **Examples → North Pole · 9brbiuvu** for a [25 × 15 layout](north-pole-9brbiuvu-corrected.txt) with a fixed seed and three numbered pairs. To add automation to another layout:

1. Draw a garden along the west edge. A three-tile-wide strip spanning the middle row and touching both kitchen and dining is a useful starting point. An east garden is optional.
2. Choose **Use North Pole** if another setting is active. In **Belt settings**, choose **Connect belt automatically** or use **Belt start** and **Belt end** to select the highlighted wall segments. These controls create or reorder real hatches.
3. Choose **+ Add pair**, then click a free **+** for IN and another for OUT. Escape cancels placement.
4. In **Select**, drag a numbered port to a free site to move it or onto another port to swap positions. Moving a port keeps its number, role, and partner. Select a pair for **Swap ends** or **Remove pair**.

For a cross-garden link, put IN in the east and OUT in the west. The current model allows one such link when each garden has an odd number of huts. See [how the game assigns huts](elf-banquet-format.md#hut-assignments) for the assumptions behind this rule.

### Find a compatible seed

The board shows your intended connections. Changing the seed does not redesign them. If the current seed cannot reproduce every pair, you can keep editing, but the editor won’t export a mismatched layout.

**Find seed for all pairs** checks up to 5,000 random candidates offline and offers up to three matches. **Find another seed** is available even when the current seed works. **Find more seeds** excludes the current seed and the choices already displayed. Choose **Use** to apply a match.

## Send a layout to the game

Use the copy button in the header. For fixed hut pairs, **Send to game** compares the actual exported code and seed with the last setup you marked as applied. Paste each requested value into Kitchen Designer before copying the next. Disable random seed, then confirm what you applied. Copying alone does not update that comparison.

A new seed can require a different hatch order even if no walls moved. Follow the prompt for **code**, **seed**, or **both**. The editor reorders only the exported hatches, not your pair numbers.

When sharing a game code, send the seed separately. When importing a North Pole code, set the intended seed before import so the editor can infer the original connections. The code itself does not store the seed or pair labels.
