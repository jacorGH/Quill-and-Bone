# Quill and Bone: of Ash & Fang

An HD-2D (Octopath-style) action RPG for mobile web. This is the **tech demo / vertical slice**: it plays like Secret of Evermore / Secret of Mana, with alchemy, weapons forged from monster parts, animal and NPC companions, and boss powers you take and keep (Mega Man / Brave Fencer style).

It has no dependencies and no build step. It's plain ES modules with a custom WebGL2 renderer, and all art and audio are generated in code when the game boots.

## Play the slice
1. **Wick Hamlet.** Talk to Elder Bram by the fire. Sister Tallow at the shrine joins you (NPC healer and caster).
2. **The Ashwood.** Cross the bridge. Marrow Rats drop **Fang** and **Hide**; Bonewalkers drop **Bone**.
3. **Bandit camp (west).** Defeat the **Bone Captain** for the key, then free **Bone**, your wolf-dog. When you stand still, Bone digs up ingredients (a nod to Evermore). The camp's tome teaches **Hardball**.
4. **Hesk's Bone-Forge.** Forge the Bone Club or Fang Saber, and **imbue** weapons with Fire, Frost, Stone or Storm.
5. **Ember Ruins.** Ember Wisps are immune to fire and weak to frost. Learn **Frost Lance**, gather Rime Salt, and rest at the ruins campfire.
6. **Cinder Hollow.** Fight **Cindermaw, the Ashen Hound**. It has two phases: pounce, fire breath, ember rain, and it summons wisps.
7. Beating it gives you the power **Fang Rush**. Use it to shatter the bone-fused wall on the east side of the ruins and claim the **Spark Jolt** formula. That ends the slice.

## Controls
| Touch | Keyboard | Gamepad |
|---|---|---|
| Left thumb anywhere: floating joystick | WASD / arrows | Left stick / D-pad |
| **Strike** (also Talk/Use), or tap the right side of the screen | Space / J | A |
| Hold Strike when the gauge is full: charged spin | hold Space | hold A |
| **Dash** (i-frames) | K / Shift | B |
| Flask: cast quick formula | L / Q | X |
| ⚡ Power (once earned) | F / I | Y |
| ◈ Ring menu | E / Tab | Start |

The **power gauge** works like Secret of Mana's. Swinging before 100% does reduced damage.

## Systems in the slice
- **Alchemy:** formulas take two ingredients each and level up as you use them (Lv1–9).
  - Fireball = Ash + Ember Moss
  - Hardball = Clay + Bone Dust
  - Frost Lance = Rime Salt + Spring Water
  - Spark Jolt = Amber + Spring Water
  - Mend = Wild Herb + Spring Water
- **Monster-part crafting:** recipes in `js/data.js → RECIPES`. Weapons have damage types (slash / pierce / blunt), and each enemy has its own type and element multipliers, so a weak hit shows **WEAK!** and an immune one shows **IMMUNE**.
- **Imbuing:** permanently sear an element into a weapon at the forge.
- **Companions:** follow your trail, fight on their own, get downed and revive. Tallow heals.
- **Powers:** `POWERS` in `data.js`. Locked silhouettes tease future bosses.
- **Progression:** party level/XP, formula levels, and saving at campfires. Resting heals, regrows ingredient nodes and respawns enemies.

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
js/art.js       procedural pixel art (tiles, sprites, icons)  ← swap in real sprite sheets later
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
