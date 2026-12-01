# Quill and Bone: of Ash & Fang

<img src="icons/keyart.jpg" width="240" alt="Quill and Bone key art">

**Art direction:** see [ART_DIRECTION.md](ART_DIRECTION.md). The key art is the reference for all design.

An HD-2D (Octopath-style) action RPG for mobile web, set in a tribal frontier world. Version **0.4** turns the slice into the start of the full game: a world of linked regions, battle music, combos, loot and secrets, champion foes, ambushes, a minimap and quest tracking. It plays like Secret of Evermore / Secret of Mana. You get porcupine-quill arrows, a bow carved from a great ox-spirit's bone, alchemy, weapons carved from what the hunt gives, animal and NPC companions, and powers taken from spirit-beasts (Mega Man style).

It has no dependencies and no build step. It's plain ES modules with a custom WebGL2 renderer, and all art and audio are generated in code when the game boots.

## The world
**Ember Creek** is a camp of painted hide lodges beside a creek, and the Ashwood, the Thunder Meadow and the Cliff Houses of the Old Ones lie beyond it. Ash has been falling for three nights. It has woken the restless dead (the Hollow) and driven the spirit-beasts wild. The camp's teaching runs through everything you do: *take what is given, use every part, give thanks.* Every weapon is carved from what the hunt gives, and every power is a beast's gift.

The people, places and spirits are an original fictional culture inspired by Indigenous North American settings, not any specific nation. I deliberately left out sacred regalia such as feather headdresses.

## The map (v0.4)
The world is now five linked regions. Walk off a marked road edge (gold dots on the minimap) and the screen fades into the next region; your party follows.

```
                Cliff Houses / Cinder Hollow          Storm Aerie
                         │                                 │
                    The Ashwood                     The Sky Terraces
                         │                                 │
                   Ember Creek ─────── east road ───── Hornhill
```

Each region has its own fire to rest at. Plants you've gathered stay gathered until you rest, and foes return whenever you re-enter a region (beaten spirit-beasts stay beaten).

## Play through
1. **Ember Creek.** Talk to Grandmother Juniper at the council fire. Willow, a healer, joins you at the spirit pole.
2. **The Ashwood.** **Quillbacks** (porcupines) shoot quills at you and drop **Quills**, your arrows. Fallen logs hold shed quills you can gather.
3. **Hollow camp (west).** Defeat the **Hollow Warden** for the bone key and free **Bone**, your wolf-dog. A painted hide there teaches **Hardball**.
4. **Quill Den (west).** Beat **The Great Quillback** (it rolls and fires quill volleys) and it gives you **Quill Burst**.
5. **Thunder Meadow (east).** **Old Thunderhide** is a great round ox-spirit. It charges, stomps, and gets dazed when it slams into a tree. Beating it gives you **Thunder Stomp**, plus the **Thunderhide Bone & Horn**.
6. **Flint's Carving Stump.** Carve the **Thunderhide Bow**. It shoots porcupine quills; hold the button for a piercing power shot. Imbue it to make fire, frost, stone or storm arrows.
7. **The old stair.** **Thunder Stomp** shatters the boulders sealing it.
8. **Cliff Houses → Cinder Hollow.** Fight **Cindermaw** and take **Fang Rush**, which breaks the fused wall that hides the **Spark Jolt** formula.
9. **Hornhill (east of Ember Creek).** It's a village of horned, thatched roundhouses with a watchtower.
   - **Tamarack the Hunter** wants 5 Hawk Feathers; the reward is a Bear-Claw Necklace (+20 max HP).
   - **Old Sorrel** trades hides, fangs, bones and shells for quills and medicine.
   - The village has its own fire to rest at.
10. **The Sky Terraces.** Three grassy steps climb beside a cascading waterfall.
    - **Crag Hawks** circle too high for melee, so shoot them or catch them when they dive.
    - **Stonebacks** are shelled tortoises that crack under blunt weapons and storm.
11. **Storm Aerie.** **The Storm Eagle** swoops, calls down lightning and fires feather volleys. After each swoop she has to land, and that's your melee window. She gives you **Storm Call** (lightning on every nearby foe), and her plume lets Flint carve the **Storm Bow**, which shoots three quills at once.
12. The slice ends when you have all four powers and have opened the alcove chest.

## Act II: The Quill-Eater (v0.7)
After the four spirit-beasts, the story continues. Grandmother Juniper explains that the beasts were fleeing the **Quill-Eater**, a spirit-devourer the Old Ones sealed under Cinder Hollow. Three seals lock its door, and each is held by a guardian:

| Region | Reached from | Guardian | Reward |
|---|---|---|---|
| **Reedwater Fen** | south of Ember Creek | Mossback, the Old Snapper | Reed Seal, **Shell Guard** power, Snapper Plate |
| **The Barrow Hills** | west of the Ashwood | the Barrow King, whose tomb opens only when the three mound braziers are lit with fire | Bone Seal, Kingsbone |
| **Frostcrown Pass** | north of the Storm Aerie | Frostmane, the great white wolf | Frost Seal, **Frost Howl** power, Frostfangs |
| **The Ashen Maw** | the Old Ones' door in Cinder Hollow (needs all three seals) | **The Quill-Eater**, which fights with every beast's stolen moves | **Quill Storm** power, and the ending |

- **Harder lands:** each Act II region has a danger tier. Enemies there have up to about 2.4× the health, hit up to about 1.9× harder, and give more XP.
- **New creatures:** Bog Toads, Bogbacks, Fen Lights, Barrow Shades, Frost Wolves, Rime Hawks, Rime Wisps and Ash Hounds.
- **New weapons** to carve at Flint's stump: Heronbeak Spear, Kingsbone Maul (innate stone) and Frostfang Blade (innate frost).
- **More to find:** three new NPCs (Cattail, Old Moss and Larkspur), 3 more ambushes (5 total), 8 more buried caches (19 total), new chests with Heart Roots, and a camp in every region.
- **New ground:** snow, walkable ice, fen mud and marsh, basalt, cinders, and glowing lava (impassable).
- **New music:** fen, frost and Maw themes, plus a final-battle theme.
- **Fixes:**
  - Signposts now draw.
  - The banners at the Cinder Hollow gate no longer poke through the wall, and props stand flush against walls.
  - Every wall material gets a matching top.

## Build tools (v0.6)
Open **`tools/`** on your GitHub Pages site (for example `https://<you>.github.io/<repo>/tools/`). Both tools work by touch on iPhone and by mouse and keyboard on a computer.

- **Map Editor** (`tools/map.html`):
  - Paint ground, heights, cliffs, water and ramps.
  - Scatter trees and place any sprite as a prop.
  - Place gameplay pieces: NPCs with their own dialogue, chests with loot, signs, campfires (rest and save), gather nodes, enemies, breakable pots and grass, buried caches, lights and arrival points.
  - Drag boxes for exits to other regions, place names and ambushes.
  - **Region settings** changes the name, size, light and music. **New region** makes a whole new area. **Check** finds broken exits, missing arrival points and duplicate ids.
  - **3D** shows the region through the game's own renderer.
  - Two fingers pan and zoom. Keys: V select, G ground, H height, C cliff, W water, T trees, P place, A area, E erase, [ ] brush size, Ctrl/Cmd-Z undo.
- **Asset Studio** (`tools/assets.html`):
  - Open any sprite, tile or icon the game paints and repaint it, or make new ones.
  - Tools: pencil, eraser, fill, colour picker, move, mirror drawing, outline, flip, resize.
  - Palettes: the game palette plus the colours already in the sprite.
  - Animations: frames ending in a number (`quill_down_walk0…3`) form one animation. **Add frame**, reorder and set fps, with onion skin and a live in-game-size preview. The game plays any number of frames.
  - A new tile can become a paintable ground type in the Map Editor.

**How work gets into the game**
1. **Save** keeps your work in this browser. **Playtest** opens `index.html?dev=1` with it, on a separate save slot.
2. **Export** downloads (or copies) the file to commit: `data/world.json` from the Map Editor, `data/assets.json` from the Asset Studio. Put it in the repo at that path and push. Each export holds everything you've made, so it replaces the old file.

Under the hood: `js/content.js` loads both files at startup. Edited regions are stored "baked" (the format `World.serialize()` writes) and replace the code version in `regions.js`. Art overrides replace or add frames when the atlas is built (now 2048², with plenty of room).

## New in v0.5.1
- **Camera sway:** the camera drifts a few degrees as you move sideways, swings in when you enter a region or a spirit-beast fight, and swings out when it falls. You can turn it off in Options, under the feather.
- **Ready for a turning camera:** the camera now orbits with a yaw angle. Sprites face it, the stick moves relative to it, the cutaway works from any side, and characters pick the right front, back or side view. Setting `game.camBase = Math.PI / 2` already gives a working 90° view. It isn't exposed to players yet.
- **No system symbols:** every arrow, ✕, ◈, ⚡, ▶ and quest or options glyph in the HUD is now a painted icon: flint arrowheads, crossed bones, a fringed medicine bag for the menu, and a hand drum, rattle, sun, moon, ripple, feather, tome and lodge for Options. The floating grey arrow beside Quill is gone; the minimap and objective line guide you instead.
- **Easier to see in the trees:** the see-through circle around Quill is about 1.5× larger and fades smoothly at the edge.

## New in v0.5
- **Run:** tap **Run** to sprint at 1.6× speed. The ring around the button (and a small wheel beside Quill) is your stamina. Sprinting ends when you tap Run again, stop moving, strike or dash. Run dry and you're *Winded* until the wheel refills a third of the way. Keyboard **R**, gamepad **LB / L3**. Companions speed up to keep pace.
- **Open edges:** every region now carries on past its playable edge. Roads and rivers run out of sight, and wooded hills rise behind the tree line, so there's no empty sky at the borders. Exits show a road sign (▲ The Ashwood) as you approach.
- **No more sprite popping:** each upright sprite now takes the depth of its feet, so trees, people and props layer like a painted diorama instead of slicing into each other.
- **The Sky Terraces far bank:** the Skyfall river now winds, opens into a lily pool at the bottom and has a plank bridge on each terrace. Across it:
  - **Fisher's Rest:** Heron, a canoe, and a drying rack.
  - **Mistfall:** a chest hidden in the spray, with a Heart Root inside.
  - **Hawk Roost:** an old lookout with amber, rime and a new buried cache (11 total).
- **Livelier water:** foam laps at the banks and current streaks drift across the water. Lily pads float, reeds line the shores, ripples ring river rocks, the surface glints, and fish leap with a splash.
- **Easier alchemy:** in the Alchemy ring, tapping a formula (or **Set on flask**) puts it on your flask button and leaves the ring open. Casting from the ring is the separate, smaller **Cast now** button.

## New in v0.4
- **Battle music:** a war-drum skirmish theme kicks in when foes start hunting you and fades back to the area theme a few seconds after the fight. Spirit-beasts keep their own theme, and a victory theme plays after each one.
- **Combos & juice:** tap Strike again as a swing ends to chain a **3-hit combo**. Hits 2 and 3 keep half your gauge, and the third is a heavy **finisher** (×1.45 damage, big knockback, hit-stop, camera punch). A **HITS counter** tracks your chain; every 10 hits refills some Spirit. Phones that support it vibrate on finishers and when you're struck (Ring → Options → ≈).
- **Loot & secrets:** smash **pots** and cut **tall grass** (melee, arrows, Quill Burst and Thunder Stomp all work) for quills, ingredients and **Snow Berries**, which heal the party. **Bone** sniffs out **10 buried caches**: when he's in your party, he runs to the spot and digs. Rare **Heart Roots** add +5 max HP for good.
- **Champions & ambushes:** about 1 in 8 foes is a gold-ringed **Champion** (bigger, ×2.6 HP, ×1.4 damage, double spoils, 3× XP, and a 50% Heart Root chance). Two clearings are **ambush grounds** (Ash Clearing in the Ashwood, Windy Shelf on the Sky Terraces). Stakes ring the clearing, waves pour in, and clearing them pays out once per save.
- **Minimap & quests:** a round minimap (top right) shows the party, foes, champions, camps, exits and a ◆ objective marker. Tap it for the full region map. The **objective tracker** under it always says what to do next and which road leads there, and a chevron by Quill points the way when things are calm. The Ring has a new **Quests** ring: the main quest, the Great Quillback, Tamarack's feathers, Buried Caches (x/10), Ambush Grounds (x/2) and a Hunter's Tally (kills, champions, best combo).

## Controls
| Touch | Keyboard | Gamepad |
|---|---|---|
| Left thumb anywhere: floating joystick | WASD / arrows | Left stick / D-pad |
| **Strike / Shoot**, also Talk, Gather, Open, Rest... Tap again as a swing ends for a 3-hit combo | Space / J | A |
| **Tap anything near you** (plants, chests, people, the fire) to use it | — | — |
| Hold Strike when the gauge is full: spin attack, or a piercing shot with the bow | hold Space | hold A |
| **Dash**: passes through foes; dodge just as a hit lands for a **PERFECT** dodge (slow-mo, full gauge, +Spirit); press Strike during or right after a dash for a **Dash Strike** | K / Shift | B |
| Flask: cast quick formula | L / Q | X |
| ⚡ Readied beast power (costs Spirit) | F / I | Y |
| ◈ Ring menu, or a **two-finger drag** (both fingers down together, swipe the same way) | E / Tab | Start |

**Ring menu (Secret of Evermore style).** The ring spins around Quill and the selected item sits at the top. Spin it with ◀ ▶ or a sideways swipe, and switch rings with ▲ ▼ or an up/down swipe. Tap the top item to use it. Tap outside the ring or press ✕ to close it. The rings are Weapons, Alchemy, Powers, Pouch, Quests and Options. Options → ⏸ switches the ring between **Pause** (default, like Mana and Evermore) and **Live**.

**Context-sensitive use.** When foes are close, signs, plants, people and fires stop responding, so the button and taps attack instead. Empty plants and finished signs never respond. Resting always asks first, and you can't rest with foes nearby.

## Systems
- **Beast powers (Mega Man style):** each spirit-beast gives a power. Ready one on ⚡ from the Powers ring; it costs **Spirit** (the cyan bar), which refills over time and when foes fall.
- **Bow & quills:** quills are ammo, so hunt Quillbacks, gather them from logs, or let Bone dig some up.
- **Alchemy:** formulas take two ingredients each and level up as you use them (Lv1–9).
  - Fireball = Ash + Ember Moss
  - Hardball = Creek Clay + Bone Dust
  - Frost Lance = Rime Salt + Spring Water
  - Spark Jolt = Amber + Spring Water
  - Mend = Yarrow + Spring Water
- **Carving & imbuing:** Bone Club, Fang Hatchet, Thunderhide Bow and Cinder Lance. Imbuing adds Fire, Frost, Stone or Storm. Weak hits show **WEAK!** and immune foes show **IMMUNE**.
- **Companions:** Bone bites and finds ingredients; Willow heals and throws spirit-fire.
- **See-through scenery:** trees and props between the camera and Quill dither away, the way Octopath handles it.

## Renderer (HD-2D)
`js/renderer.js` uses WebGL2 with no libraries:
- Tile diorama mesh with pixel textures, vertex AO and cliff faces, plus timber houses and ruins.
- Upright pixel-sprite billboards that lean back toward the camera.
- Sun shadow map (texel-snapped, PCF), so sprites cast real shadows.
- 16 dynamic point lights (torches, spells, wisps, the boss).
- Distance fog, a per-zone lighting mood, and water shimmer.
- Post stack: bloom, tilt-shift depth of field, vignette, grade and grain.
- Dynamic resolution, plus a Graphics option in Ring → Options (High / Med / Low).

## Project layout
```
index.html, css/style.css
js/main.js      boot + loop + title
js/game.js      state, combat, alchemy, crafting, story, save/load, camera, lights
js/renderer.js  HD-2D WebGL2 renderer + sprite batches
js/world.js     region builder toolkit, diorama mesh, collision, decor
js/regions.js   the five regions (layout, exits, camps, caches, ambushes) + region graph
js/content.js   loads data/world.json + data/assets.json (and dev work from the tools)
js/tools/       Map Editor, Asset Studio and shared helpers
tools/          the tool pages (index, map, assets)
data/           world.json (edited/new regions), assets.json (edited/new art)
js/entities.js  Hero, Companion, NPC, Enemy, Boss, Projectile, Pickup
js/art.js       procedural pixel art (tiles, lodges, sprites, icons)  ← swap in real sprite sheets later
js/fx.js        particles, telegraphs, transient lights
js/ui.js        HUD, dialog, ring menu, forge, cinematics, damage numbers
js/data.js      ALL tunables: items, formulas, weapons, recipes, enemies, powers
js/audio.js     synthesized SFX + generative music
sw.js, manifest.webmanifest, icons/   PWA / offline
```

## Deploy to GitHub Pages
Push the folder to a repo, then go to **Settings → Pages → Deploy from branch → main / (root)**. The `.nojekyll` file is already included.
When you push changes, bump `VERSION` in `sw.js` so installed copies refresh.

## Path to the App Store / Play Store
Wrap the same files with **Capacitor**:
```
npm i @capacitor/core @capacitor/cli @capacitor/ios @capacitor/android
npx cap init "Quill and Bone" com.jacobcooper.quillandbone --web-dir .
npx cap add ios && npx cap add android
npx cap copy && npx cap open ios
```
Because there are no network dependencies, the build runs fully offline. Before submitting:
- Add haptics with `@capacitor/haptics`.
- Lock orientation if you want landscape only.
- Swap `localStorage` for `@capacitor/preferences`.

## Next steps (suggested)
- Swap the procedural art in `art.js` for hand-drawn sprite sheets. Frame names are stable: `name_dir_anim#`.
- More regions on the same toolkit: copy a region in `js/regions.js`, give it an `exit()` on each side, and link it in `LINKS`.
- Party switching (control Bone or Willow), plus companion behavior settings in the Ring.
- More powers (Brave Fencer "assimilate" from stunned elites) and power-gated areas.
- Data-driven maps exported from your pipeline tools in place of `World.generate()`.

© 2026 Jacob Cooper. All rights reserved. See `LICENSE`.
