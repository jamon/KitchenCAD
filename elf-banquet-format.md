# Layout codes and North Pole automation

Kitchen Designer codes describe rooms and openings. PlateUp! generates the appliances. **North Pole** uses `ConveyorDecorator` to place conveyors and elf huts. **Elf Banquet** is a seasonal variant of Banquet Hall: it uses `BanquetDecorator` and loaded without conveyors or huts in the test run. Changing the layout code alone cannot combine those two decorators.

For editing instructions, see the [editor guide](editor-design.md). These notes describe the behavior observed with PlateUp! `1.6.0-D709` and Kitchen Designer `1.2.6`.

## Code format

The [mod’s v2 decoder](https://github.com/OndrejNepozitek/KitchenDesigner/blob/85d2382fc095163fd33f802f5be596bdbdf802d7/ONe.KitchenDesigner/KitchenDesigns/Decoders/V2Decoder.cs) reads the prefix `2` followed by standard Base64-encoded UTF-8 text. Trailing Base64 padding is optional. The decoded text has six colon-separated fields:

```text
profileId:settingId:rooms:width,height:tileRuns:features
```

| Field | Meaning |
| --- | --- |
| `profileId`, `settingId` | Signed game data IDs. The profile and setting are separate choices. |
| `rooms` | Semicolon-separated `roomId,roomType` pairs. Types include dining (`2`), kitchen (`3`), and garden (`4`). |
| `width,height` | Grid dimensions in tiles. |
| `tileRuns` | Comma-separated `roomId.count` entries. Omitting the count means one tile. The y coordinate advances first. Room ID `0` leaves a tile empty. |
| `features` | Ordered `fromX,fromY,toX,toY,type` entries separated by semicolons. Types include door (`1`), hatch (`2`), and front door (`3`). |

KitchenCAD’s [codec](src/layout.ts) also reads v1 codes, which use indices instead of explicit IDs. It exports v2. The [mod’s loader](https://github.com/OndrejNepozitek/KitchenDesigner/blob/85d2382fc095163fd33f802f5be596bdbdf802d7/ONe.KitchenDesigner/KitchenDesigns/KitchenDesignLoader.cs) passes the custom tiles, features, profile, and setting to the game’s layout decorator. Choosing a stock profile does not recreate its stock floor plan.

### Settings and profiles

| Setting | Setting ID | Profile | Profile ID | Example code |
| --- | ---: | --- | ---: | --- |
| North Pole | `-851159532` | Christmas Layout | `-791067106` | [Conveyors](north-pole-conveyors.txt) |
| Elf Banquet | `-1864626837` | Banquet Layout | `-921257357` | [Elf Banquet](elf-banquet.txt) |
| Banquet Hall | `206822591` | Banquet Layout | `-921257357` | [Control](banquet-hall-control.txt) |

The game’s `PlateUp_Data/sharedassets1.assets` associates Elf Banquet with `Christmas Banquet Setting` and the `Christmas Banquet Card - Buffets` starting unlock. The two Banquet codes differ only in setting ID. Loading Elf Banquet did not establish whether the Christmas Treats card, daily treat, or out-of-season behavior works.

## Conveyor route

The game samples the left and right edges of the occupied bounds at the upper middle row. It reserves the first west-side kitchen hatch and the first west-side dining hatch in feature order. `LayoutBlueprint.GetFeaturesBetweenRoomAndType` preserves that order, so promoting a hatch changes the endpoint without moving the wall.

`BuildConveyorPath.BuildExteriorPath` starts one tile outside the kitchen, facing outward. It turns counterclockwise in place when the next step would leave the occupied bounds. A special turn takes precedence: when the next step is three tiles outward from the dining endpoint, the path moves there and turns counterclockwise. It stops at the dining tile or after 100 iterations, including turns. The first path tile gets a grabber and subsequent tiles get belts.

The [route preview](src/belt.ts) follows these rules. The [endpoint controls](src/connections.ts) edit hatches, not appliance records. The code cannot specify arbitrary belt paths or appliance variants.

## Hut assignments

Other eligible kitchen and dining hatches produce grabbers just outside the wall and huts one tile farther out. `ConveyorDecorator.AddSheds` considers kitchen hatches before dining hatches in each garden, sorts by random keys within each garden, and processes west before east. It alternates OUT and IN across both gardens.

At restaurant startup, `ChristmasPlaceSheds` pairs the first input with the first output, the second input with the second output, and so on. The [predictor](src/seed.ts) assumes the game enumerates those entities in generation order. Under that assumption, even counts on both sides give no crossing; odd counts on both sides give one east-IN → west-OUT link.

The [pair solver](src/hutMove.ts) searches for a seed and an ordering of compatible hatches that reproduce all requested links. The exported code carries the hatch order, but not the seed. The predictor models the first decoration attempt with Christmas Layout, one kitchen, and one dining room. Decoration fallbacks or retries may consume different random values.

### In-game comparisons

These examples used `snowtest`. Links were checked against actual restaurant teleport targets, not just the placeholder roles visible at Headquarters.

| Layout | Observed result |
| --- | --- |
| [22 × 10 baseline](north-pole-conveyors.txt) | All six roles and three links matched. |
| [22 × 16 stress test](north-pole-hut-stress-test.txt) | All 26 roles and 13 links matched, including links between dining and kitchen. |
| [21 × 10 cross-garden](north-pole-cross-garden.txt) | Three huts per side and a two-column east garden. All three links matched, including `(20,8) → (1,6)`. |
| [19 × 10 west only](north-pole-west-only.txt) | All 11 belt positions and the link `(1,7) → (1,6)` matched without an east garden. |

For the separate `elftest` hatch-order experiments and instructions for comparing a prediction with a capture, see [Hut Diagnostics](companion/README.md).

## References

- The baseline uses the [mod author’s North Pole example](https://plateuptools.com/kitchen-designer/north-pole). The Banquet controls use the 21 × 12 geometry from the [Kitchen Designer guide](https://plateuptools.com/kitchen-designer/how-to-use).
- The seed predictor references [macklinb’s Unity random number generator notes](https://gist.github.com/macklinb/a00be6b616cbf20fa95e4227575fe50b).
