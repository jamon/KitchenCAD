# Kitchen Workbench

An offline layout editor for the [PlateUp! Kitchen Designer mod](https://github.com/OndrejNepozitek/KitchenDesigner). Edit rooms, walls and openings, import v1 or v2 layouts, and export v2 game codes. For North Pole layouts, the editor previews conveyors and searches for seeds that reproduce your hut pairs.

## Build and run

Use Node.js 24 and npm. From the repository root:

```sh
npm ci
npm test
npm run build
```

Open `dist/index.html` in Firefox or another desktop browser. The build produces one standalone file. For development, run `npm run dev` and open the local URL Vite prints.

Start with **Examples → North Pole · 9brbiuvu**. The editor saves drafts in the current browser. To play a layout, copy the exported code into Kitchen Designer. For fixed hut pairs, also enter the matching seed and disable Random Seed.

## Project guide

- [Editor workflow and design notes](editor-design.md) — current controls, tested layouts and proposed features.
- [Layout format and game behavior](elf-banquet-format.md) — decoder references, IDs and routing rules.
- [Optional diagnostics companion](companion/README.md) — compare offline predictions with actual game runs. Building the companion requires local game assemblies; building the editor does not.

The SolidJS editor and layout logic live in `src/`. Tests in `tests/` use the layout codes in the repository root. The upstream mod is a separate project, not a build dependency.
