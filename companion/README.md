# Hut Diagnostics

This optional Windows companion for [KitchenCAD](../README.md) observes two stages, without setting the seed or modifying the layout. In Headquarters, the original Kitchen Designer mod's `CreateMapItem` exposes the successful layout's appliance buffer. During restaurant startup, `ChristmasPlaceSheds` replaces the hut placeholders. The companion reads the actual `CConveyTeleport.Target` on each created input rather than guessing links from entity order. It does not start restaurants or search seeds.

## Predict links without installing the companion

From the repository root with Node.js 24, run:

```sh
node --experimental-strip-types companion/predict.mjs north-pole-conveyors.txt snowtest
```

This runs the editor’s predictor without PlateUp! or any captured reports. To compare the prediction with actual teleport targets, follow the steps below using the same layout and seed.

## Install and capture a run

Install [Harmony](https://steamcommunity.com/sharedfiles/filedetails/?id=2898033283) and [Kitchen Designer](https://steamcommunity.com/sharedfiles/filedetails/?id=2901012380) from the Steam Workshop. Close PlateUp! and set `$steamApps` to the Steam library containing the game and Workshop files. Run these commands in PowerShell from the repository root:

```powershell
$steamApps = 'C:\Program Files (x86)\Steam\steamapps'
.\companion\build.ps1 -SteamApps $steamApps -Install
```

This builds against the installed game and Workshop Harmony (item `2898033283`) using the Windows .NET Framework compiler. It copies only `HutDiagnostics.dll` into `common\PlateUp\PlateUp\Mods\HutDiagnostics\Content\` under `$steamApps`. The script refuses installation while PlateUp is running. It does not change the Workshop copies. To uninstall, close the game and remove that local DLL. Reports are kept separately.

1. Start PlateUp normally with Harmony and the original Kitchen Designer enabled. Check `Player.log` for both `[HutDiagnostics] Restaurant hooks ready` and `[HutDiagnostics] Kitchen Designer hook ready`.
2. As host, in Headquarters use [the six-site North Pole code](../north-pole-conveyors.txt). Disable **Use random seed** and enter a nonempty fixed seed, for example `snowtest` for the prediction above or `elftest` for the experiment below. Generate the design. Look for a `generation` report before starting the restaurant.
3. Start a disposable restaurant from that map. Once preparation begins, look for a `restaurant` report. No item feeding is needed. A resumed save may already have its huts and won't necessarily run the replacement system again.
4. Run `node --experimental-strip-types companion/reports.mjs` from the project root (Node 24). The optional first argument is a different report folder. Repeat steps 2–3 using **exactly the same code, seed, dish and mod configuration**. Compare roles and links separately. Then change just the seed. The multi-site map is deliberate: one site per side cannot reveal how the shuffle changes pairings.

## Observed hatch-order experiment (PlateUp 1.6.0-D709)

Two runs of [A](../north-pole-conveyors.txt) with fixed seed `elftest` produced identical placement records and teleport links. [B](../north-pole-hatch-order-b.txt) swapped only the order of the right kitchen hatches at rows 6 and 4. The captured code matched B. Four of 170 placement records changed: the two hut placeholders and their grabbers exchanged rows. The actual links in editor coordinates were:

| Input → output | A (both runs) | B |
|---|---|---|
| Left | (1,7) → (1,6) | (1,7) → (1,6) |
| Right | (20,8) → (20,6) | (20,8) → (20,4) |
| Right | (20,4) → (20,2) | (20,6) → (20,2) |

This confirms that hatch order can influence roles and matches for this seed and layout. It does not demonstrate arbitrary cross-garden matching or that a permutation works across seeds.

## Predict and rearrange links from a measured run

`companion/shuffle.mjs` is an offline experiment, not a seed simulator. Choose the generation file for the map you actually started and the corresponding restaurant file. Use a known pair of files: reports have no shared map ID, so two different orders with the same roles can look identical in the restaurant report. The tool checks session, game module, numeric seed, coordinates, roles and complete links. It never changes the game or the capture files.

```powershell
$folder = "$env:USERPROFILE/AppData/LocalLow/It's Happening/PlateUp/HutDiagnostics"
$hq = (Get-ChildItem -LiteralPath $folder -Filter '20261216-065735-*-generation-*.json').FullName
$run = (Get-ChildItem -LiteralPath $folder -Filter '20261216-065830-*-restaurant-*.json').FullName
node --experimental-strip-types companion/shuffle.mjs $hq $run predict north-pole-hatch-order-b.txt
node --experimental-strip-types companion/shuffle.mjs $hq $run solve '1,7>1,6' '20,8>20,2' '20,4>20,6'
```

Replace the example timestamps for another experiment. Supply all requested links in editor coordinates, `inputX,inputY>outputX,outputY`. The code goes to stdout, the seed and predicted connections to stderr. Keep the seed fixed in Kitchen Designer.

`src/shuffle.ts` records which **feature-list slots** produced each measured input → output link. `ConveyorDecorator.AddSheds` processes each garden independently, concatenating kitchen hatches then dining hatches before sorting by random values. Reordering within a garden and room type exchanges which physical site occupies each slot. The solver maps each requested link to an observed pair of compatible slots, preserving belt hatches and all other geometry. This assumes that the same slots still get the same roles and final links after reordering. It does not assume that pairs must be adjacent in the placement list.

Using only the first A capture pair for calibration reproduced B's exact code from its desired links and predicted all of B's observed connections. [C](../north-pole-hatch-order-c.txt) tests a different hypothesis: exchange only the right outputs, preserving every site's role. Predicted `elftest` links: (1,7) → (1,6), (20,8) → (20,2), (20,4) → (20,6). The 07:09:00 UTC generation contained the exact C code. The 07:09:18 restaurant capture matched all three predicted targets and preserved all six roles from A. The report reader correctly marked the automatic association ambiguous because A and C have identical role sets. For this experiment, the generation and restaurant files were selected explicitly in sequence and the actual links compared with the prediction from A. New seeds or geometry require fresh calibration; room and setting decoration and generation retries can consume random draws before the shuffle.

## Evidence and diagnosis

`%USERPROFILE%\AppData\LocalLow\It's Happening\PlateUp\` contains `Player.log` and the `HutDiagnostics\` report folder. Each capture writes one timestamped JSON file with its stage, session, game build identity and capture ID. Files stay until manually removed. The reader skips unfinished `.tmp` files. To see hook and file errors, run:

```powershell
Select-String -SimpleMatch '[HutDiagnostics]' -LiteralPath "$env:USERPROFILE\AppData\LocalLow\It's Happening\PlateUp\Player.log"
```

- `generation`: actual seed text and integer, North Pole setting, current Kitchen Designer text, all appliance IDs/positions, and recognized input/output placeholders in placement order. The text is the UI field; loading through another mod can leave it empty or stale. If placements exist but no sites appear on the six-site example, check the placeholder IDs against the installed build.
- `restaurant`: placeholder query order, observed input → output links, unmatched sites, capture errors and the run seed if exactly one set `SFixedSeed` is available. A missing or unreadable target is not treated as a match. The `appliance` field is the placeholder ID at generation and the destination shed appliance ID at restaurant startup.
- Positions in JSON use centered game `x,z` coordinates. The reader looks for a unique prior HQ design in the same process and game module with the same numeric seed and role/position set. This is a candidate association, not a persistent map ID. If the seed or match is missing, it prints native coordinates rather than attaching the last design. With a matching decodable code it also translates positions into editor coordinates. Complete observations with the same design, numeric seed and game module are compared against the first such observation. Preserve raw reports for incomplete or ambiguous runs.

## Development checks

`./companion/build.ps1 -SteamApps $steamApps` builds without installing. `powershell.exe -NoProfile -File ./companion/check-hooks.ps1 -SteamApps $steamApps` checks the compiled hook argument types against the installed assemblies in a separate Windows PowerShell process. `npm test` includes synthetic report-reader checks. None of these runs Unity or establishes live hook execution. The first real report from each stage is still required.
