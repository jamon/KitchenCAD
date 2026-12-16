# Can Kitchen Designer load Elf Banquet?

**The Elf Banquet test code loaded in-game, without conveyors or elf huts.** That matches the installed game data: the North Pole setting (`-851159532`) configures `ConveyorDecorator`; Elf Banquet configures `BanquetDecorator` and does not configure `ConveyorDecorator`. Elf Banquet is the Christmas variant of Banquet Hall, not the North Pole setting. The v2 code describes rooms and openings, not appliance placements, so combining Elf Banquet rules with North Pole automation would require a mod change.

## Test North Pole automation

[north-pole-conveyors.txt](north-pole-conveyors.txt) selects North Pole (`-851159532`) and its native Christmas Layout profile (`-791067106`). It recreates the 22 × 10 floor plan from the [mod author's North Pole example](https://plateuptools.com/kitchen-designer/north-pole), including separate three-tile-wide gardens for the game's conveyor and elf hut generator. The user confirmed this map generated with North Pole automation. This is a separate map from the Elf Banquet test and does not use Elf Banquet's Christmas Treats rules.

### Stress test: many elf huts

[north-pole-hut-stress-test.txt](north-pole-hut-stress-test.txt) extends the working North Pole layout to 22 × 16. There are 14 garden hatches on each side; the generator reserves two left-side hatches for the belt, leaving 26 candidate hut sites (up to 13 input/output pairs). The code and geometry were checked offline. In a disposable run, count the actual huts on each side, look for belt or hut overlap, and send an item through several inputs to see where it exits. Record the fixed seed if generation or pairing needs investigation.

### What the layout can control

The installed game's `Kitchen.ConveyorDecorator` selects the rooms at the left and right map edges. It reserves the first left-side kitchen hatch and first left-side dining hatch returned by the blueprint and routes a counterclockwise belt between them. The other eligible hatches into kitchen or dining are candidate elf hut sites: the game puts a grabber on the garden side and a hut one tile farther out. It randomizes the candidate order and alternates input and output placeholders. `ChristmasPlaceSheds` turns those placeholders into huts and links input/output pairs when the restaurant starts.

`LayoutBlueprint.GetFeaturesBetweenRoomAndType` filters the ordered feature list without sorting it. The editor can therefore promote a hatch to pick the start or end. After centering, the west room is the one at the leftmost occupied x and the upper middle y of the occupied bounding box. A garden elsewhere does not independently generate another belt.

`BuildConveyorPath.BuildExteriorPath` starts one tile out from the kitchen, facing outward. It moves straight until the next step would leave the occupied bounding rectangle, then turns counterclockwise in place. If the next step reaches the point three tiles outward from the dining endpoint, it moves to that point and turns counterclockwise before checking the bounds. It stops at the dining tile or after 100 iterations including turns. `ConveyorDecorator` uses the first path tile for a grabber and the rest for belts. This is implemented in `src/belt.ts`; matching game behavior for edited routes still needs an in-game comparison.

Moving hatches changes the belt endpoints and hut sites; adding or removing eligible hatches changes the candidate count. The v2 code does not let a designer draw the exact belt route, choose the input/output hut at each site, or select conveyor or grabber variants. The North Pole setting supplies the appliance types. Exact placements, directions, variants and pairings would need a mod change.

## Test Elf Banquet

1. From your own Headquarters, open **Esc → Kitchen Designer**. Paste the single line from [elf-banquet.txt](elf-banquet.txt) into the design field, then click **Generate kitchen layout**. The mod requires seeded runs to be unlocked.
2. Check that the map spawns. Start a disposable run and look for the **Christmas Treats** card and the setting's daily treat. A successful import alone does not check either behavior.
3. If the layout doesn't generate, try [banquet-hall-control.txt](banquet-hall-control.txt) with the same fixed seed. Only the setting ID differs. If both fail, check the shared geometry or the mod's generation path; if only Elf Banquet fails, the error is specific to the seasonal variant in this experiment. If import itself fails, record the exact error before changing the layout.

These are test layouts, not recreations of the stock Banquet map. The room and opening geometry is the 21 × 12 example from the [mod author's guide](https://plateuptools.com/kitchen-designer/how-to-use). It uses a single door and a row of hatches. The test does not establish whether the mod can reproduce stock double doors.

## Format and evidence

Source: [OndrejNepozitek/KitchenDesigner](https://github.com/OndrejNepozitek/KitchenDesigner), cloned into `KitchenDesigner/`. The local Workshop installation is item `2901012380`. The installed DLL's product metadata names commit `85d2382fc095163fd33f802f5be596bdbdf802d7`; the decoder and loader directory is unchanged between that commit and the checked-out `bdfaef4`.

The [v2 decoder](https://github.com/OndrejNepozitek/KitchenDesigner/blob/85d2382fc095163fd33f802f5be596bdbdf802d7/ONe.KitchenDesigner/KitchenDesigns/Decoders/V2Decoder.cs) reads `2` followed by standard Base64 encoding of UTF-8 text (trailing padding is optional):

```text
profileId:settingId:rooms:width,height:tileRuns:features
```

- `rooms`: `roomId,roomType` pairs separated by `;` (`2` = dining, `3` = kitchen).
- `tileRuns`: `roomId.count` entries separated by `,`; omitting `.count` means one tile. The y coordinate advances first; room ID `0` leaves a tile empty.
- `features`: `fromX,fromY,toX,toY,type` entries separated by `;` (`1` = door, `2` = hatch, `3` = front door).

The installed game's `PlateUp_Data/sharedassets1.assets` ties the English **Elf Banquet** label to `Christmas Banquet Setting` (`-1864626837`). Both that setting and **Banquet Hall** (`206822591`) reference **Banquet Layout** (`-921257357`). The Elf Banquet asset also references `Christmas Banquet Card - Buffets` as its starting unlock. The v2 decoder looks up explicit IDs in the game's data rather than restricting them to an editor menu. The [loader](https://github.com/OndrejNepozitek/KitchenDesigner/blob/85d2382fc095163fd33f802f5be596bdbdf802d7/ONe.KitchenDesigner/KitchenDesigns/KitchenDesignLoader.cs) gives the custom tiles and features, profile and setting to the game's `LayoutDecorator`, then stores the setting ID on the map item. The custom geometry is supplied directly; the game's stock Banquet floor plan is not generated from its layout graph.

Both test codes were decoded back to their expected IDs and layout data locally. No game files, mods or saves were changed. The Christmas Treats card, daily treat and behavior outside the seasonal calendar have not been tested.
