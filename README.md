# Quill and Bone: of Ash & Fang

<img src="icons/keyart.jpg" width="240" alt="Quill and Bone key art">

**Art direction:** see [ART_DIRECTION.md](ART_DIRECTION.md). The key art is the reference for all design.

An HD-2D (Octopath-style) action RPG for mobile web, set in a tribal frontier world. This is the **tech demo / vertical slice**: it plays like Secret of Evermore / Secret of Mana. You get porcupine-quill arrows, a bow carved from a great ox-spirit's bone, alchemy, weapons carved from what the hunt gives, animal and NPC companions, and powers taken from spirit-beasts (Mega Man style).

It has no dependencies and no build step. It's plain ES modules with a custom WebGL2 renderer, and all art and audio are generated in code when the game boots.

## The world
**Ember Creek** is a camp of painted hide lodges beside a creek, and the Ashwood, the Thunder Meadow and the Cliff Houses of the Old Ones lie beyond it. Ash has been falling for three nights. It has woken the restless dead (the Hollow) and driven the spirit-beasts wild. The camp's teaching runs through everything you do: *take what is given, use every part, give thanks.* Every weapon is carved from what the hunt gives, and every power is a beast's gift.

The people, places and spirits are an original fictional culture inspired by Indigenous North American settings, not any specific nation. I deliberately left out sacred regalia such as feather headdresses.

## Play the slice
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

## Controls
| Touch | Keyboard | Gamepad |
|---|---|---|
| Left thumb anywhere: floating joystick | WASD / arrows | Left stick / D-pad |
| **Strike / Shoot**, also Talk, Gather, Open, Rest... | Space / J | A |
| **Tap anything near you** (plants, chests, people, the fire) to use it | — | — |
| Hold Strike when the gauge is full: spin attack, or a piercing shot with the bow | hold Space | hold A |
| **Dash**: passes through foes; dodge just as a hit lands for a **PERFECT** dodge (slow-mo, full gauge, +Spirit); press Strike during or right after a dash for a **Dash Strike** | K / Shift | B |
| Flask: cast quick formula | L / Q | X |
| ⚡ Readied beast power (costs Spirit) | F / I | Y |
| ◈ Ring menu, or a **two-finger drag** (both fingers down together, swipe the same way) | E / Tab | Start |

**Ring menu (Secret of Evermore style).** The ring spins around Quill and the selected item sits at the top. Spin it with ◀ ▶ or a sideways swipe, and switch rings with ▲ ▼ or an up/down swipe. Tap the top item to use it. Tap outside the ring or press ✕ to close it. The rings are Weapons, Alchemy, Powers, Pouch and Options. Options → ⏸ switches the ring between **Pause** (default, like Mana and Evermore) and **Live**.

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
js/world.js     map generation, diorama mesh, collision, decor, spawns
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
- Party switching (control Bone or Tallow), plus companion behavior settings in the Ring.
- More powers (Brave Fencer "assimilate" from stunned elites) and power-gated areas.
- Data-driven maps exported from your pipeline tools in place of `World.generate()`.

© 2026 Jacob Cooper. All rights reserved. See `LICENSE`.
