# Quill and Bone — Art Direction

![Key art](icons/keyart.jpg)

The key art (`icons/keyart.jpg`, app icon) is the reference for every future design and build: sprites, environments, UI, store art.

## Mood
Golden-hour frontier adventure: warm sunset sky against cool mountain air, mist in the valleys, a spirit world glowing just behind the real one. Hopeful and bold, never grim. In-game this is HD-2D: crisp pixel characters in a lit diorama with bloom and tilt-shift.

## Palette
| Role | Colors |
|---|---|
| Signature red (cloak, bandana, banners) | `#b8302a` `#c8302a` `#8a2420` highlight `#d0483a` |
| Pattern white / bone | `#f0e8d8` `#ece4d4` `#efe4c8` |
| Leather & wood | `#8a6444` `#6a4a30` `#5a3e2a` `#5a4030` |
| Forest greens | `#5a8a3e` `#3a6e3e` `#2a5232` |
| Autumn foliage | `#c4612e` `#d9843a` `#e8b04a` |
| Spirit / storm blue (glow, powers) | `#9ae4ff` `#6ac8e8` `#3a9ac8` |
| Sunset sky | `#f0a040` → `#e8604a` → `#4a6ad8` |
| Accent turquoise (beadwork) | `#2a9a94` |

Rule of thumb: **red + bone-white** marks the people and their gear; **glowing blue** is spirit power; **warm orange light** is fire and sunset.

## Characters
- **Quill:** spiky brown hair with a red-tied ponytail; leather tunic, fur-trimmed collar and boots, bracers; a **red cloak with white geometric pattern**; a bone bow with a small charm; a quiver of red/white-fletched quill arrows. Dynamic, forward-leaning poses.
- **Bone:** grey wolf-dog with a white chest and muzzle, amber eyes, **red patterned bandana**.
- **People of Ember Creek:** leather, fringe, beadwork bands, red and white woven patterns. Braids and ponytails. No feather headdresses or other sacred regalia; this is an original fictional culture.

## Places
- **Villages:** thatched roundhouses with horn ornaments and carved finials, hide lodges, a wooden watchtower, stake fences, stone stairs climbing terraced hills, **red banners with a white diamond motif**.
- **Landscape:** tall pines, autumn trees, mossy boulders, waterfalls off snowy peaks, clouds in the valleys.
- **Spirit-beasts:** each has a signature glow. The **Storm Eagle** (next major spirit, a glowing blue eagle with spiral markings) circles the peaks.

## UI
Dark panels with thin gold borders, serif type, red accents for warnings, blue for Spirit. Icons are pixel art on dark rounded tiles.

## Implemented from this guide (v0.2.1)
- App icon and title emblem now use the key art.
- Quill: spiky hair and ponytail, red patterned cloak, fur trim, red/white quiver fletching.
- Bone: grey coat, white chest, patterned red bandana.
- Red diamond banners around Ember Creek.
- The first locked power teases **The Storm Eagle**.

## Implemented in v0.3
- Hornhill: thatched roundhouses with horn crowns, a red-and-white watchtower, a trade stall, diamond banners.
- The Sky Terraces: three grass terraces with a three-step cascading waterfall (procedural animated shader) and mist.
- The Storm Eagle: a glowing blue spirit-eagle with spiral markings, from the key art.
- Sunset sky gradient behind the diorama wherever no geometry is drawn.

## Implemented in v0.4
- Breakable clay pots (red-brown with a white-band glaze) and tall grass with sun-bleached tips.
- Champion foes wear a gold ground ring and a soft gold aura; their names show in gold.
- Ambush barriers are sharpened stake fences tinted ember-red; the ones in front of Quill turn see-through.
- Minimap colors follow the palette: moss green, ash grey, creek blue, warm tan paths, plum-black walls.
- New icons: Heart Root (red, root-tailed) and Snow Berries (violet cluster).

## Next up from the key art
- Snowy peaks and distant mountain layers as parallax backdrops.
- Hand-drawn sprite sheets in this style to replace the procedural placeholders.
- Store screenshots and a feature graphic built around this key art. `icons/icon-1024.png` is the App Store icon.
