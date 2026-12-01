// Region definitions. Each region is its own map; walking into an exit loads the next one.
// Coordinates are tiles (1 tile = 1 world unit). Heights: 1 unit per terrace step.
import { WATER_H } from './world.js';

export const ENV = {
  camp: { amb: [0.52, 0.48, 0.55], sun: [1.15, 0.92, 0.7], fog: [0.62, 0.55, 0.58] },
  ash: { amb: [0.46, 0.4, 0.42], sun: [1.1, 0.78, 0.55], fog: [0.55, 0.42, 0.38] },
  ruins: { amb: [0.4, 0.36, 0.42], sun: [0.95, 0.72, 0.6], fog: [0.36, 0.28, 0.3] },
  hill: { amb: [0.54, 0.5, 0.54], sun: [1.18, 0.9, 0.66], fog: [0.66, 0.56, 0.56] },
  sky: { amb: [0.5, 0.5, 0.58], sun: [1.12, 0.92, 0.76], fog: [0.6, 0.62, 0.72] },
};
const ellipse = (x, z, cx, cz, rx, rz) => Math.hypot((x + 0.5 - cx) / rx, (z + 0.5 - cz) / rz);

export const REGIONS = {
  // ------------------------------------------------------------------ EMBER CREEK
  village: {
    id: 'village', name: 'Ember Creek', W: 52, H: 44, seed: 11, marginTrees: ['pine', 'green', 'green', 'ash'], env: ENV.camp, music: 'village',
    build(t) {
      const { R, W, H } = t;
      for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) t.set(x, z, R() < 0.15 ? 'grass2' : 'grass', 0);
      t.fill(0, 4, W - 1, 6, 'water', WATER_H); t.fill(24, 4, 26, 6, 'logs', 0);
      t.exit(23, 0, 28, 0.7, 'ashwood', 'south'); t.entry('north', 25.5, 2.4);
      t.exit(W - 0.7, 19, W, 23.5, 'hornhill', 'west'); t.entry('east', W - 2.6, 21.2);
      t.entry('start', 25.5, 34);
      t.path([[25.5, 0], [25.5, 7], [25.5, 19]], 3, 'flagstone');
      t.path([[29, 22], [40, 21.3], [W, 21.2]], 3, 'dirt');
      t.clear(25.5, 22.5, 5, 4.4, (x, z) => (ellipse(x, z, 25.5, 22.5, 5, 4.4) < 0.55 ? 'dirt' : 'flagstone'), 0);
      for (const p of [[[22, 22], [13.5, 16.5]], [[29, 20], [37.5, 15.5]], [[22, 24], [13, 28.5]], [[29, 25], [33, 31]], [[24, 26], [21, 33.5]], [[25.5, 27], [25.5, 36]]]) t.path(p, 2, 'dirt');
      t.campfire(25.5, 22.6, true, 'village');
      t.lodge(13, 14, 2.0, 3.8); t.lodge(38.5, 13, 1.9, 3.6); t.lodge(12, 31, 1.9, 3.5); t.lodge(41, 31, 1.7, 3.2); t.lodge(19.5, 37, 1.7, 3.2);
      t.longhouse(29, 27, 34, 30, 1.3);
      t.D('bench', 31.4, 32.4); t.solidAt(31, 32); t.I('forge', 31.4, 32.8);
      t.D('dryingRack', 36.4, 33.0); t.solidAt(36, 32); t.solidAt(37, 32);
      t.D('spiritPole', 19.5, 12.4); t.solidAt(19, 12); t.L(19.5, 1.4, 13.2, [1, 0.75, 0.45], 3.0, 0.1);
      t.I('npc', 23.2, 20.2, { id: 'elder' });
      t.I('npc', 19.5, 14.6, { id: 'willow' });
      t.I('npc', 34.0, 33.6, { id: 'smith' });
      t.I('npc', 30.5, 17.0, { id: 'villager', wander: true });
      t.I('npc', 16.0, 25.5, { id: 'villager2', wander: true });
      t.I('sign', 27.4, 8.4, { text: 'North across the creek: the Ashwood — the Hollow camp lies west of the trail, Thunder Meadow east, and the Quill Den in the southwest. “Take only what is given. Use every part. Give thanks.”' });
      t.I('sign', W - 4.5, 19.2, { text: 'East road: Hornhill, the horned village of the hill folk. Beyond it the Sky Terraces climb to the Storm Aerie.' });
      for (const [x, z] of [[22, 8.6], [29, 8.6], [22, 18.4], [29, 18.4], [36, 19.3], [44, 19.3], [22, 26.8], [29, 26.0]]) t.torch(x, z, false);
      for (const [x, z, f] of [[16.6, 17.4, 0], [35.6, 16.4, 1], [15.4, 28.0, 0], [38.6, 28.2, 1], [26.6, 12.2, 0]]) { t.D('banner', x, z, { flip: !!f }); t.solidAt(x, z); }
      t.D('canoe', 13, 7.6); t.D('canoe', 38, 7.6, { flip: true }); t.D('woodpile', 28.2, 34.2); t.D('basket', 9.4, 16.4); t.D('dryingRack', 7.6, 22.6); t.solidAt(7, 22); t.solidAt(8, 22);
      for (const [x, z] of [[15.6, 12.4], [10.2, 17.0], [35.5, 11.0], [41.2, 15.4], [9.4, 29.0], [14.6, 33.6], [43.6, 29.6], [17.2, 38.6], [22.2, 38.6], [26.8, 30.8]]) t.pot(x, z);
      for (let k = 0; k < 18; k++) t.tall(3 + R() * 46, 9 + R() * 32);
      t.node('herb', 7.5, 26.5); t.node('herb', 46.5, 27.5); t.node('clay', 19.5, 7.5); t.node('clay', 33.5, 7.5);
      t.node('water', 16.5, 7.4); t.node('water', 36.5, 7.4); t.node('ash', 28.6, 21.4); t.node('herb', 45.5, 36.5);
      t.cache('v1', 6.5, 36.5, { herb: 2, quill: 4 });
      t.edgeTrees(2, ['pine', 'green', 'green']);
      t.forest(2, 8, W - 3, H - 3, 0.025, ['green', 'pine']);
      t.dress({ flowers: 0.06 });
    },
  },

  // ------------------------------------------------------------------ THE ASHWOOD
  ashwood: {
    id: 'ashwood', name: 'The Ashwood', W: 72, H: 64, seed: 22, wild: 'ashgrass', marginTrees: ['ash', 'ash', 'pine', 'dead'], env: ENV.ash, music: 'wild',
    build(t) {
      const { R, W, H, w } = t;
      for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) t.set(x, z, R() < 0.12 ? 'ashgrass2' : R() < 0.07 ? 'ash' : 'ashgrass', 0);
      // the old stone ledge to the north, reached by the stair (sealed by boulders)
      for (let z = 0; z <= 7; z++) for (let x = 0; x < W; x++) t.set(x, z, R() < 0.35 ? 'stone2' : 'stone', 2);
      for (let z = 0; z <= 7; z++) { t.blk(0, z, 2); t.blk(1, z, 2); t.blk(W - 1, z, 2); t.blk(W - 2, z, 2); }
      t.stairs(34, 37, 8, 2); t.stairs(34, 37, 9, 1);
      for (const x of [34, 35, 36, 37]) { const i = w.i(x, 10); w.boulder[i] = 1; w.solid[i] = 1; t.keep(x, 10); t.D('boulder', x + 0.5, 10.7, { s: 1.15 + (x % 2) * 0.12, flip: x % 2 === 0, tag: 'boulder' }); }
      t.I('boulder', 36, 11.0);
      for (const [x, z, h] of [[24, 3, 1.6], [48, 3, 1.6], [28, 5, 0.8], [44, 5, 0.8]]) t.blk(x, z, h);
      t.D('statue', 31.5, 6.6); t.solidAt(31, 6); t.D('statue', 40.5, 6.6, { flip: true }); t.solidAt(40, 6);
      t.exit(33, 0, 39, 0.7, 'cliffs', 'south'); t.entry('north', 36, 2.6);
      t.exit(33, H - 0.7, 39, H, 'village', 'north'); t.entry('south', 36, H - 2.6);
      // trails
      t.path([[36, H], [36, 56], [32, 50], [37, 42], [34, 34], [38, 25], [36, 16], [36, 10.5]], 3, 'dirt');
      t.path([[34, 31], [24, 30.5], [20, 30]], 3, 'dirt');
      t.path([[33, 50], [20, 51]], 2, 'dirt');
      t.path([[38, 25], [46, 25.5]], 2, 'dirt');
      t.path([[36, 56], [44, 54], [48, 50]], 2, 'dirt');
      // Hollow camp (west)
      t.clear(13.5, 30, 7.5, 6, (x, z) => (R() < 0.5 ? 'ash' : 'dirt'), 0);
      t.D('hut', 9.5, 25.8); t.solidAt(9, 25); t.solidAt(10, 25); t.D('hut', 18.5, 25.4, { flip: true }); t.solidAt(18, 25);
      for (const [x, z] of [[12, 34], [16.6, 33.4], [7.4, 31], [20.4, 27.4]]) t.D('bones', x, z);
      t.torch(21, 28.4); t.torch(21, 32.2); t.campfire(14, 32.6, false);
      t.I('cage', 13.5, 27.6); t.I('tome', 17.4, 29.4, { formula: 'hardball', kind: 'hide' });
      t.S('bonewalker', 10.5, 33); t.S('bonewalker', 17, 27.6); t.S('bonecaptain', 11.5, 29.6);
      t.label('Hollow Camp', 5, 23, 22, 37);
      // Quill Den (southwest)
      t.clear(12, 51, 7.5, 5.5, (x, z) => (R() < 0.45 ? 'dirt' : 'ashgrass'), 0);
      t.node('quill', 7.2, 55); t.node('quill', 16.6, 47.4); t.D('rock1', 5.0, 48.4); t.solidAt(4, 48); t.D('tree_dead0', 19.4, 46.4); t.solidAt(19, 46);
      t.S('quillking', 11, 51); t.I('chest', 6.2, 54.6, { id: 'den', loot: { herb: 2, water: 2, quill: 6 } });
      t.label('Quill Den', 4, 45, 20, 57);
      // Thunder Meadow (east)
      t.clear(56, 25, 10.5, 11, (x, z) => (R() < 0.25 ? 'grass2' : 'grass'), 0);
      t.S('thunderhide', 57, 25); t.I('chest', 63.4, 17.2, { id: 'meadow', loot: { emberMoss: 2, ash: 2, amber: 1 } });
      t.node('amber', 50.5, 17.5); t.node('herb', 62.5, 33.5); t.D('rock1', 49.6, 31.2); t.solidAt(49, 31);
      t.label('Thunder Meadow', 45, 13, 68, 37);
      // Ash Clearing (ambush)
      t.clear(36, 42, 6, 4.6, (x, z) => (R() < 0.4 ? 'ash' : 'ashgrass'), 0);
      t.ambush({ id: 'ashClearing', cx: 36, cz: 42, rx: 6, rz: 4.6, waves: [[['rat', 33, 40], ['rat', 39, 44], ['rat', 36, 39.5]], [['quillback', 33, 44], ['bonewalker', 39, 40], ['quillback', 37, 45]]], loot: { quill: 8, amber: 2, herb: 2 } });
      t.label('Ash Clearing', 30, 37.5, 42, 46.5);
      // a still pond
      t.clear(51, 48, 3.6, 2.6, 'water', WATER_H); t.node('water', 47, 47.5); t.node('water', 55.4, 49.2);
      t.label('Old Stair', 28, 0, 44, 13);
      // fire by the south trail
      t.campfire(40.5, 58.4, true, 'ashwood');
      // nodes
      t.node('ash', 30.5, 57.5); t.node('ash', 24.5, 39.5); t.node('emberMoss', 41.5, 32.5); t.node('emberMoss', 27.5, 20.5); t.node('emberMoss', 9.5, 41.5);
      t.node('clay', 44.5, 59.5); t.node('herb', 28.5, 46.5); t.node('herb', 24.5, 14.5); t.node('amber', 6.5, 38.5); t.node('quill', 42.5, 20.5); t.node('quill', 27.6, 33.6);
      // foes
      for (const [k, x, z] of [['rat', 30, 55], ['rat', 44, 46], ['rat', 28, 38], ['rat', 46, 36], ['quillback', 40, 29], ['quillback', 31, 19], ['quillback', 48, 53], ['quillback', 23, 45], ['rat', 41, 14]]) t.S(k, x, z);
      t.I('sign', 33.4, 13.4, { text: 'The old stair to the Cliff Houses of the Old Ones. Since the ash began to fall, boulders have sealed it. Only something with the strength of a stampede could move them.' });
      t.cache('aw1', 47.5, 44.5, { amber: 2, rime: 1 }); t.cache('aw2', 47.5, 20.5, { quill: 6, emberMoss: 2 }); t.cache('aw3', 7.5, 35.5, { herb: 3, boneDust: 2 });
      for (let k = 0; k < 40; k++) t.tall(3 + R() * (W - 6), 12 + R() * (H - 15));
      t.edgeTrees(2, ['ash', 'pine', 'ash']);
      t.forest(2, 11, W - 3, H - 3, 0.22, ['ash', 'ash', 'pine', 'dead']);
      t.dress({ tufts: 0.3 });
    },
  },

  // ------------------------------------------------------------------ CLIFF HOUSES OF THE OLD ONES
  cliffs: {
    id: 'cliffs', name: 'Cliff Houses of the Old Ones', W: 56, H: 50, seed: 33, wild: 'ashgrass', marginTrees: ['dead', 'pine', 'ash', 'dead'], env: ENV.ruins, music: 'ruins',
    build(t) {
      const { R, W, H, w } = t;
      for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) t.set(x, z, R() < 0.3 ? 'stone2' : 'stone', 0);
      for (let x = 0; x < W; x++) { t.blk(x, 0, 2.2); if (x < 25 || x > 30) { t.blk(x, H - 1, 2.2); } }
      for (let z = 0; z < H; z++) { t.blk(0, z, 2.2); t.blk(W - 1, z, 2.2); }
      t.exit(25, H - 0.7, 31, H, 'ashwood', 'north'); t.entry('south', 28, H - 2.6);
      // gate wall + Cinder Hollow arena
      for (let x = 1; x < W - 1; x++) if (x < 26 || x > 29) t.blk(x, 16, x < 12 || x > 43 ? 2.2 : 1.2);
      t.blk(25, 16, 2.2); t.blk(30, 16, 2.2);
      for (let x = 26; x <= 29; x++) w.gate[w.i(x, 16)] = 1;
      for (let z = 1; z <= 15; z++) for (let x = 1; x < W - 1; x++) if (x < 12 || x > 43) t.blk(x, z, 2.2);
      for (const [x, z] of [[13.5, 2.5], [42.5, 2.5], [13.5, 14.3], [42.5, 14.3]]) t.brazier(x, z);
      for (const [x, z, h] of [[17, 5, 2.4], [38, 5, 2.4], [17, 11, 1.6], [38, 11, 1.6]]) t.blk(x, z, h);
      t.S('cindermaw', 28, 7);
      w.arena = { boss: 'cindermaw', zMax: 14.6, flame: { x0: 26, x1: 30, z: 16.5 }, comp: { x: 28, z: 13.6 } };
      t.label('Cinder Hollow', 12, 0, 44, 16);
      t.D('banner', 24.4, 16.95); t.D('banner', 31.6, 16.95); t.torch(23.5, 17.6); t.torch(32.5, 17.6);
      // the alcove behind the fused wall (east)
      for (let z = 20; z <= 32; z++) t.blk(44, z, 2.0);
      for (let x = 44; x < W - 1; x++) { t.blk(x, 20, 2.0); t.blk(x, 32, 2.0); }
      for (let z = 25; z <= 27; z++) { t.blk(44, z, 2.0, 'crack'); w.crack[w.i(44, z)] = 1; }
      t.I('crack', 44.5, 26.5); t.I('chest', 50, 26.5, { id: 'alcove', loot: { amber: 3, rime: 2, water: 2 }, formula: 'sparkJolt' });
      t.label('The Alcove', 45, 21, 55, 31);
      // halls & courtyard
      const pillars = [[8, 22, 2.4], [8, 28, 1.6], [16, 22, 2.6], [16, 28, 1.2], [36, 22, 2.2], [36, 28, 2.6], [22, 25, 0.7], [30, 25, 0.9], [8, 38, 2.2], [16, 44, 1.4], [40, 38, 2.4], [34, 44, 1.6], [24, 34, 0.6], [32, 34, 0.8]];
      for (const [x, z, h] of pillars) t.blk(x, z, h);
      for (let x = 3; x <= 9; x++) t.blk(x, 31, x === 6 ? 0.5 : 1.0);
      for (let x = 38; x <= 42; x++) if (x !== 40) t.blk(x, 33, 0.8 + (x % 2) * 0.5);
      t.D('statue', 20.5, 46.6); t.solidAt(20, 46); t.D('statue', 35.5, 46.6, { flip: true }); t.solidAt(35, 46);
      t.brazier(26.5, 20.5); t.brazier(29.5, 20.5);
      t.campfire(22, 42.4, true, 'cliffs');
      t.I('tome', 5.5, 36.6, { formula: 'frostLance', kind: 'wall' });
      for (const [x, z] of [[4.5, 44.5], [12.5, 36.5], [26.5, 29.5], [40.5, 44.5], [4.5, 19.5], [48.5, 36.5], [21.5, 19.5]]) t.node('rime', x, z);
      t.node('herb', 6.5, 46.5); t.node('ash', 46.5, 44.5);
      for (const [x, z] of [[3.5, 40.5], [3.6, 41.6], [11.4, 46.4], [47.5, 39.4], [51.5, 42.5], [24.6, 31.4], [42.6, 18.6], [5.6, 25.6], [27.5, 37.4]]) t.pot(x, z);
      for (const [k, x, z] of [['wisp', 10, 24], ['wisp', 40, 36], ['wisp', 28, 26], ['wisp', 18, 34], ['bonewalker', 34, 40], ['bonewalker', 13, 40], ['bonewalker', 36, 24], ['wisp', 48, 44]]) t.S(k, x, z);
      t.cache('ch1', 5.5, 21.5, { rime: 2, amber: 1 }); t.cache('ch2', 50.5, 46.5, { quill: 6, boneDust: 2 });
      t.dress({ stoneTufts: 0.25 });
      for (let z = 1; z < H - 1; z++) for (let x = 1; x < W - 1; x++) if (R() < 0.015 && !w.block[w.i(x, z)]) t.D('bones', x + R(), z + R());
    },
  },

  // ------------------------------------------------------------------ HORNHILL
  hornhill: {
    id: 'hornhill', name: 'Hornhill', W: 60, H: 48, seed: 44, marginTrees: ['pine', 'green', 'green'], env: ENV.hill, music: 'village',
    build(t) {
      const { R, W, H } = t;
      for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) t.set(x, z, R() < 0.16 ? 'grass2' : 'grass', 0);
      t.fill(0, 3, W - 1, 5, 'water', WATER_H); t.fill(29, 3, 31, 5, 'logs', 0);
      t.exit(28, 0, 33, 0.7, 'terraces', 'south'); t.entry('north', 30.5, 2.6);
      t.exit(0, 22, 0.7, 26.5, 'village', 'east'); t.entry('west', 2.6, 24.2);
      t.path([[0, 24.2], [20, 24.6], [27, 27]], 3, 'dirt');
      t.path([[30.5, 0], [30.5, 6], [30.5, 23]], 3, 'dirt');
      t.clear(30.5, 28.2, 5.2, 4.6, (x, z) => (ellipse(x, z, 30.5, 28.2, 5.2, 4.6) < 0.55 ? 'dirt' : 'flagstone'), 0);
      for (const p of [[[27, 26], [18, 17.5]], [[34, 26], [43, 17]], [[27, 30], [18, 36]], [[34, 30], [43, 36]], [[30.5, 33], [30.5, 38]], [[35, 28.5], [38, 32]]]) t.path(p, 2, 'dirt');
      t.campfire(30.5, 28.6, true, 'hornhill');
      t.round(17, 15, 2.0); t.round(44, 14, 2.0); t.round(16, 38.5, 1.9); t.round(45, 38.5, 1.9); t.round(30.5, 41.5, 1.8);
      t.D('watchtower', 52.5, 25.6); t.solidAt(52, 25); t.solidAt(53, 25);
      t.D('stall', 38.5, 32.4); t.solidAt(37, 32); t.solidAt(38, 32); t.solidAt(39, 32);
      t.I('npc', 38.5, 33.6, { id: 'trader' });
      t.I('npc', 26.6, 26.0, { id: 'hunter' });
      t.I('npc', 33.6, 21.6, { id: 'kid', sprite: 'villager2', wander: true });
      t.I('sign', 28.4, 7.4, { text: 'North across the bridge: the Sky Terraces. Mind the hawks — arrows fly where knives cannot reach.' });
      t.I('sign', 6.4, 22.4, { text: 'Hornhill. Guests of the creek are welcome at our fire.' });
      for (const [x, z, f] of [[25.4, 23.6, 0], [35.6, 23.6, 1], [25.4, 33.0, 0], [35.6, 33.0, 1], [28.6, 7.6, 0], [32.4, 7.6, 1], [14.4, 18.6, 0], [46.6, 17.6, 1]]) { t.D('banner', x, z, { flip: !!f }); t.solidAt(x, z); }
      for (const [x, z] of [[26.8, 20.6], [34.2, 20.6], [22, 22.6], [10, 22.6], [26.8, 35.4], [34.2, 35.4]]) t.torch(x, z, false);
      t.D('dryingRack', 9.6, 32.6); t.solidAt(9, 32); t.solidAt(10, 32); t.D('woodpile', 49.6, 31.6); t.D('canoe', 20, 6.6); t.D('canoe', 42, 6.6, { flip: true });
      for (const [x, z] of [[19.5, 12.4], [14.2, 17.6], [41.6, 11.6], [47.2, 16.4], [13.4, 41.4], [48.4, 41.2], [28, 44.6], [33.4, 44.4], [41.6, 30.4], [36.6, 30.6]]) t.pot(x, z);
      for (let k = 0; k < 16; k++) t.tall(3 + R() * (W - 6), 8 + R() * (H - 11));
      t.node('herb', 8, 30); t.node('herb', 53, 40); t.node('clay', 22, 6.6); t.node('clay', 40, 6.6); t.node('water', 26, 6.5); t.node('water', 36, 6.5); t.node('amber', 55, 10);
      t.cache('hh1', 5.5, 43.5, { amber: 2, herb: 2 }); t.cache('hh2', 55.5, 44.5, { quill: 8 });
      t.edgeTrees(2, ['pine', 'green', 'green']);
      t.forest(2, 7, W - 3, H - 3, 0.03, ['green', 'pine']);
      t.dress({ flowers: 0.06 });
    },
  },

  // ------------------------------------------------------------------ THE SKY TERRACES & STORM AERIE
  terraces: {
    id: 'terraces', name: 'The Sky Terraces', W: 66, H: 66, seed: 55, marginTrees: ['pine', 'pine', 'green'], env: ENV.sky, music: 'wild',
    build(t) {
      const { R, W, H, w } = t;
      for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
        if (z >= 50) t.set(x, z, R() < 0.18 ? 'grass2' : 'grass', 0);
        else if (z >= 34) t.set(x, z, R() < 0.25 ? 'grass2' : 'grass', 1);
        else if (z >= 18) t.set(x, z, R() < 0.3 ? 'stone2' : 'grass', 2);
        else t.set(x, z, R() < 0.45 ? 'stone2' : 'stone', 3);
      }
      for (let z = 0; z < 50; z++) for (const x of [0, 1, W - 2, W - 1]) t.blk(x, z, z < 18 ? 2.6 : 2.2, 'cliff');
      for (let x = 0; x < W; x++) { t.blk(x, 0, 2.6, 'cliff'); t.blk(x, 1, 2.2 + (x % 3) * 0.3, 'cliff'); }
      t.exit(25, H - 0.7, 31, H, 'hornhill', 'north'); t.entry('south', 28, H - 2.6);
      t.stairs(22, 23, 50, 1); t.stairs(32, 33, 34, 2); t.stairs(26, 27, 18, 3);
      const lvAt = (z) => (z >= 50 ? 0 : z >= 34 ? 1 : z >= 18 ? 2 : 3);
      // the Skyfall river: wobbles a little on each terrace, then opens into a lily pool at the bottom
      for (let z = 2; z < H; z++) { const wob = z >= 50 ? 0 : Math.round(Math.sin(z * 0.45) * 0.6); for (const x of [47 + (z % 18 > 2 && z % 18 < 16 ? wob : 0), 48 + (z % 18 > 2 && z % 18 < 16 ? wob : 0)]) t.set(x, z, 'water', lvAt(z) - 0.3); for (const x of [47, 48]) if (z % 16 < 3 || z >= 50) t.set(x, z, 'water', lvAt(z) - 0.3); }
      for (let z = 52; z <= 62; z++) for (let x = 43; x <= 53; x++) { const d = Math.hypot((x + 0.5 - 48) / 5.4, (z + 0.5 - 57) / 5.2); if (d < 1) t.set(x, z, 'water', -0.3); }
      for (const [x, z] of [[45, 56], [50, 59]]) t.set(x, z, 'grass', 0); // two little islets
      // plank bridges, one per terrace
      const bridge = (x0, x1, z0, z1, lv) => { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) t.set(x, z, 'planks', lv); for (const [x, z] of [[x0, z0 - 0.15], [x1 + 1, z0 - 0.15], [x0, z1 + 1.1], [x1 + 1, z1 + 1.1]]) t.D('stakes', x, z, { s: 0.55 }); };
      bridge(43, 53, 57, 58, 0); bridge(46, 49, 42, 43, 1); bridge(46, 49, 26, 27, 2);
      t.path([[40, 57.5], [43, 57.5]], 2, 'dirt'); t.path([[54, 57.5], [57, 57.5]], 2, 'dirt');
      w.falls = [{ x0: 47, x1: 49, z: 18, y0: 1.7, y1: 2.7 }, { x0: 47, x1: 49, z: 34, y0: 0.7, y1: 1.7 }, { x0: 47, x1: 49, z: 50, y0: -0.3, y1: 0.7 }];
      for (const f of w.falls) for (let x = f.x0; x < f.x1; x++) w.emitters.push({ kind: 'mist', x: x + 0.5, y: f.y0 + 0.2, z: f.z + 0.3, s: 1 });
      t.path([[28, H], [28, 56], [22.5, 51]], 3, 'dirt'); t.path([[22.5, 49], [28, 42], [32.5, 35]], 3, 'dirt'); t.path([[32.5, 33], [28, 26], [26.5, 19]], 3, 'dirt');
      for (const [x, z, h] of [[12, 44, 0.8], [38, 40, 0.6], [44, 30, 0.9], [8, 30, 0.7], [38, 54, 0.5], [10, 8, 1.2], [18, 4, 1.6], [36, 4, 1.4], [42, 14, 0.8], [6, 58, 0.6], [58, 46, 0.8], [61, 30, 1.1], [55, 21, 0.7], [62, 62, 0.6], [57, 9, 1.3]]) t.blk(x, z, h, 'cliff');
      t.campfire(10, 26, true, 'terraces');
      // Storm Aerie (summit)
      t.S('stormEagle', 25, 8); t.I('chest', 42, 4.6, { id: 'aerie', loot: { amber: 3, rime: 2, quill: 10, herb: 2 } });
      t.D('rock1', 25, 5.4, { s: 1.4 }); t.solidAt(25, 5); for (const [x, z] of [[24, 7], [28, 6.6], [21, 6.2]]) t.D('bones', x, z);
      t.L(25, 4.2, 6.6, [0.5, 0.8, 1], 7, 0.2);
      for (const [x, z, f] of [[24.4, 18.6, 0], [29.6, 18.6, 1]]) { t.D('banner', x, z, { flip: !!f }); t.solidAt(x, z); }
      t.label('Storm Aerie', 0, 0, W, 17.9);
      // ambush on the middle terrace
      t.clear(13, 41, 6, 4.4, null);
      t.ambush({ id: 'skyTerrace', cx: 13, cz: 41, rx: 6, rz: 4.4, waves: [[['hawk', 10, 39], ['hawk', 16, 43]], [['stoneback', 11, 43], ['hawk', 15, 39], ['stoneback', 16, 41]]], loot: { feather: 3, amber: 2, quill: 6 } });
      t.label('Windy Shelf', 6, 36, 20, 46);
      for (const [x, z] of [[33.2, 52.4], [25.8, 37.4], [34.6, 31.6], [24.6, 20.6]]) t.torch(x, z);
      for (const [k, x, z] of [['stoneback', 14, 58], ['stoneback', 38, 56], ['quillback', 40, 61], ['hawk', 36, 44], ['stoneback', 26, 40], ['hawk', 14, 24], ['hawk', 40, 25], ['bonewalker', 30, 22], ['hawk', 20, 30]]) t.S(k, x, z);
      t.node('amber', 6, 46); t.node('amber', 42, 40); t.node('herb', 36, 59); t.node('herb', 18, 30); t.node('rime', 8, 10); t.node('rime', 44, 11); t.node('quill', 6, 54);
      t.node('emberMoss', 40, 21); t.node('ash', 20, 21); t.node('water', 41.6, 59.4); t.node('water', 45.6, 40);
      for (const [x, z] of [[8.6, 60.4], [42.6, 52.4], [6.4, 38.2], [40.4, 47.4], [36.4, 20.4], [4.6, 22.4]]) t.pot(x, z);
      for (let k = 0; k < 20; k++) t.tall(3 + R() * 40, 20 + R() * 44);
      t.cache('st1', 40.5, 45.5, { amber: 2, feather: 2 }); t.cache('st2', 6.5, 20.5, { rime: 2, quill: 6 });
      // ---- the far bank
      // Fisher's Rest (bottom): a canoe pulled up on the shore, a drying rack, and old Heron who watches the pool
      t.D('canoe', 56.5, 61.2, { s: 1.1 }); t.solidAt(56, 61); t.D('dryingRack', 59.5, 55.2); t.solidAt(59, 55); t.D('basket', 58.2, 55.6);
      t.I('npc', 57.5, 58.6, { id: 'fisher', sprite: 'villager2' });
      t.node('herb', 61.5, 52.6); t.node('water', 54.6, 54.4); t.pot(60.6, 60.2); t.pot(61.4, 60.8);
      t.label('Fisher’s Rest', 54, 50, W, H);
      // Mistfall (middle): a hollow behind the spray with a chest the river spirits keep
      t.I('chest', 58.5, 36.6, { id: 'mistfall', loot: { heartRoot: 1, amber: 2, rime: 2, quill: 8 } });
      for (const [x, z] of [[56.5, 37.4], [60.6, 37.2]]) t.D('rock1', x, z, { s: 1.2 });
      t.L(58.5, 1.8, 37, [0.6, 0.85, 1], 4.5, 0.2); w.emitters.push({ kind: 'mist', x: 52, y: 1.1, z: 35, s: 1 }, { kind: 'mist', x: 55, y: 1.1, z: 36, s: 1 });
      t.label('Mistfall', 50, 34, W, 49.9);
      // Hawk Roost (upper): a broken lookout among stone, good amber, and the hawks that nest there
      t.D('watchtower', 59.5, 22.6, { s: 0.85 }); t.solidAt(59, 22);
      t.node('amber', 54.5, 30.4); t.node('rime', 61.5, 19.4); t.pot(56.4, 31.6); t.pot(62, 27.4);
      t.label('Hawk Roost', 50, 18, W, 33.9);
      t.cache('st3', 61.5, 45.5, { quill: 10, berry: 2 });
      for (const [k, x, z] of [['stoneback', 59, 52], ['quillback', 55, 45], ['stoneback', 60, 41], ['hawk', 57, 28], ['hawk', 53, 22]]) t.S(k, x, z);
      for (let k = 0; k < 10; k++) t.tall(51 + R() * 11, 20 + R() * 44);
      t.dress({ tufts: 0.35, flowers: 0.05 });
    },
  },
};

// how regions link (used for the objective arrow): region -> [ [exitTarget, x, z] ]
export function exitsOf(world) { return world.exits.map((e) => ({ to: e.to, x: (e.x0 + e.x1) / 2, z: (e.z0 + e.z1) / 2 })); }

// region graph (for the objective arrow): neighbours of each region
export const LINKS = { village: ['ashwood', 'hornhill'], ashwood: ['village', 'cliffs'], cliffs: ['ashwood'], hornhill: ['village', 'terraces'], terraces: ['hornhill'] };
export function nextHop(from, to) {
  if (from === to) return null;
  const prev = { [from]: null }, q = [from];
  while (q.length) { const r = q.shift(); for (const n of LINKS[r] || []) if (!(n in prev)) { prev[n] = r; q.push(n); } }
  if (!(to in prev)) return null;
  let cur = to; while (prev[cur] !== from) cur = prev[cur];
  return cur;
}

// ---- regions baked by the map editor (data/world.json, or a dev copy in this browser)
export function registerBaked(b) {
  const old = REGIONS[b.id] || {};
  REGIONS[b.id] = { id: b.id, name: b.name, W: b.W, H: b.H, seed: b.seed, env: b.env || old.env || ENV.camp, music: b.music || old.music || 'wild', wild: b.wild, marginTrees: b.marginTrees, baked: b };
  const to = [...new Set((b.exits || []).map((e) => e.to).filter((t) => t && t !== b.id))];
  LINKS[b.id] = to;
  for (const t of to) { LINKS[t] ||= []; if (!LINKS[t].includes(b.id)) LINKS[t].push(b.id); }
}
