# <img src="src/kitchencad.svg" width="36" height="36" align="absmiddle" alt=""> KitchenCAD

**[Launch KitchenCAD](https://jamon.github.io/KitchenCAD/)** · [Download the standalone HTML](https://github.com/jamon/KitchenCAD/releases/latest/download/KitchenCAD.html) · [Release notes](https://github.com/jamon/KitchenCAD/releases)

**An offline PlateUp! layout editor with support for North Pole and Christmas maps.** Draw rooms, drag walls and openings, and export a playable code for the [Kitchen Designer Workshop mod](https://steamcommunity.com/sharedfiles/filedetails/?id=2901012380). KitchenCAD imports v1 and v2 codes and exports v2.

![KitchenCAD showing a North Pole Christmas kitchen, a conveyor route and three numbered elf hut pairs](docs/images/north-pole.png)

## North Pole & Christmas maps

- **[North Pole](editor-design.md#design-a-north-pole-kitchen)** — preview the Christmas Layout conveyor route, arrange numbered elf hut pairs, and find a seed and hatch order that reproduce your connections without moving walls.
- **[Elf Banquet](elf-banquet.txt)** — design a seasonal Banquet Hall map. This setting uses banquet rules rather than North Pole conveyors and huts.

## Run KitchenCAD

[Open the editor in your browser](https://jamon.github.io/KitchenCAD/) or download `KitchenCAD.html` and open it locally. Neither option requires Node.js, PlateUp!, or the Workshop mod to design a layout. You need PlateUp! and Kitchen Designer to play it.

### Build from source

Install [Node.js 24](https://nodejs.org/) with npm. From the repository root, run:

```sh
npm ci
npm run build
```

Open the resulting standalone file, `dist/index.html`, in Firefox or another desktop browser.

## Try a layout

Choose **Tour** in the header for a walkthrough. Click **Map size** above the board to change the dimensions.

1. Choose **Examples → North Pole · 9brbiuvu** to open a kitchen with three hut pairs.
2. Drag a numbered hut onto another to swap positions. If the current seed no longer works, choose **Find seed** and select a match.
3. Click **Save version**. Click the version number to preview or restore earlier designs.
4. To play, open **Esc → Kitchen Designer** in your own PlateUp! Headquarters with seeded runs unlocked. Use the editor’s copy button, paste the game code, turn off random seed, enter the matching seed, and generate the kitchen.

## Save and share

**Share** creates a link to the current design, including its name, seed, and numbered pairs. Anyone with the link can preview it and save a separate copy. **Copy link** uses the hosted address even from the offline file. You can also send [share text](editor-design.md#share-a-layout) to paste into **Import**.

**Layouts** lists recent designs and lets you preview each one before opening it. Drafts and versions live in browser storage, not in the HTML file. Use [Backups & storage](editor-design.md#move-layouts-between-browsers) to move the full library between browsers or from the offline file to the hosted editor.

![KitchenCAD layout library with a preview of a 22 × 16 North Pole kitchen with 13 hut pairs](docs/images/layouts.png)

## Documentation

- [Editor guide](editor-design.md) — editing, autosave, version history, and sending a design to the game.
- [Layout format and North Pole behavior](elf-banquet-format.md) — how codes, belt routes, and hut assignments work, with tested examples.
- [Optional diagnostics companion](companion/README.md) — run predictions from the command line or compare them with actual in-game teleport targets.
- [Changelog](CHANGELOG.md) — changes and known limitations by release.

## Reporting a problem

Include your browser, the build shown under **Advanced**, and steps to reproduce the issue. **Copy diagnostics** copies the build, editor layout code, current seed, requested hut pairs, and the export code or reason it is unavailable. Review the contents before posting a public issue. The optional companion is not needed for an editor bug report.

## Development

Run `npm run dev` for the Vite development server. `npm run check` runs the tests, checks TypeScript, builds the editor, and checks the standalone HTML. See [Building and publishing](docs/publishing.md) for GitHub Pages and release setup. The editor uses SolidJS, TypeScript, Kobalte, and SVG. Source lives in [src](src/); [tests](tests/) use the example layout codes in the repository root.

## License and credits

This project is released under the [MIT License](LICENSE). It is not affiliated with PlateUp! or the [original Kitchen Designer mod](https://github.com/OndrejNepozitek/KitchenDesigner). The game, mod, and third-party dependencies are separate works and retain their own licenses.
