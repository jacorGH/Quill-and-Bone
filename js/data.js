// Game data: ingredients, parts, formulas (alchemy), weapons, recipes, enemies, powers.
export const ELEMENTS = {
  none: { name: 'None', color: [1, 1, 1] },
  fire: { name: 'Fire', color: [1.0, 0.5, 0.15] },
  frost: { name: 'Frost', color: [0.5, 0.85, 1.0] },
  stone: { name: 'Stone', color: [0.8, 0.65, 0.45] },
  storm: { name: 'Storm', color: [1.0, 0.95, 0.4] },
};

export const ITEMS = {
  // alchemy ingredients
  ash: { name: 'Ash', kind: 'ingredient', desc: 'Fine grey ash. Remembers the fire.' },
  emberMoss: { name: 'Ember Moss', kind: 'ingredient', desc: 'Moss that smoulders without burning.' },
  clay: { name: 'Clay', kind: 'ingredient', desc: 'Heavy riverbank clay.' },
  boneDust: { name: 'Bone Dust', kind: 'ingredient', desc: 'Ground from the restless dead.' },
  rime: { name: 'Rime Salt', kind: 'ingredient', desc: 'Salt that frosts the fingers.' },
  water: { name: 'Spring Water', kind: 'ingredient', desc: 'Clear water from the Wick.' },
  herb: { name: 'Wild Herb', kind: 'ingredient', desc: 'Bitter, but it knits flesh.' },
  amber: { name: 'Amber', kind: 'ingredient', desc: 'Tree-blood holding a spark.' },
  // monster parts (crafting)
  bone: { name: 'Bone', kind: 'part', desc: 'Sturdy bone. Good for a club.' },
  fang: { name: 'Fang', kind: 'part', desc: 'A sharp fang. Good for an edge.' },
  hide: { name: 'Hide', kind: 'part', desc: 'Tough hide for grips and wraps.' },
  cinderHeart: { name: 'Cinder Heart', kind: 'part', desc: 'Still beating with ember-light.' },
};

// Alchemy formulas (Secret of Evermore style: two ingredients, levels up with use)
export const FORMULAS = {
  fireball: { name: 'Fireball', elem: 'fire', cost: { ash: 1, emberMoss: 1 }, target: 'enemy', power: 14, desc: 'Homing fire. Burns.' },
  hardball: { name: 'Hardball', elem: 'stone', cost: { clay: 1, boneDust: 1 }, target: 'enemy', power: 18, desc: 'Lobbed stone. Stuns. Shatters the dead.' },
  frostLance: { name: 'Frost Lance', elem: 'frost', cost: { rime: 1, water: 1 }, target: 'enemy', power: 16, desc: 'Piercing ice. Chills.' },
  sparkJolt: { name: 'Spark Jolt', elem: 'storm', cost: { amber: 1, water: 1 }, target: 'enemy', power: 12, desc: 'Chains between foes.' },
  mend: { name: 'Mend', elem: 'none', cost: { herb: 1, water: 1 }, target: 'party', power: 30, desc: 'Heals the whole party.' },
};

export const WEAPONS = {
  ironQuill: { name: 'Iron Quill', type: 'pierce', dmg: 7, speed: 1.15, range: 1.5, arc: 1.4, desc: 'A scribe’s blade shaped like a quill.' },
  boneClub: { name: 'Bone Club', type: 'blunt', dmg: 10, speed: 0.8, range: 1.4, arc: 1.9, desc: 'Crushes bone. Slow.' },
  fangSaber: { name: 'Fang Saber', type: 'slash', dmg: 9, speed: 1.3, range: 1.6, arc: 2.0, desc: 'Quick, wide cuts.' },
  cinderPike: { name: 'Cinder Pike', type: 'pierce', dmg: 13, speed: 0.95, range: 2.2, arc: 1.0, innate: 'fire', desc: 'Long reach. Born of fire.' },
};

export const RECIPES = [
  { id: 'boneClub', cost: { bone: 4, hide: 1 } },
  { id: 'fangSaber', cost: { fang: 3, hide: 2 } },
  { id: 'cinderPike', cost: { cinderHeart: 1, bone: 3, fang: 2 } },
];

export const IMBUES = {
  fire: { cost: { ash: 2, emberMoss: 1 } },
  frost: { cost: { rime: 2, water: 1 } },
  stone: { cost: { clay: 2, boneDust: 1 } },
  storm: { cost: { amber: 2, water: 1 } },
};

// mult tables: weapon type + element; >1 weak, <1 resist, 0 immune
export const ENEMIES = {
  rat: {
    name: 'Marrow Rat', sprite: 'rat', dirs: 'side', hp: 22, dmg: 5, speed: 2.6, r: 0.35, xp: 4, w: 22, h: 14,
    ai: 'lunger', aggro: 6, kb: 1.2,
    types: { slash: 1.5, pierce: 1, blunt: 1 }, elems: { fire: 1.5, frost: 1, stone: 1, storm: 1 },
    drops: [['fang', 0.55], ['hide', 0.6], ['boneDust', 0.15]],
  },
  bonewalker: {
    name: 'Bonewalker', sprite: 'bonewalker', dirs: 'all', hp: 38, dmg: 8, speed: 1.5, r: 0.38, xp: 8, w: 20, h: 28,
    ai: 'brute', aggro: 7, kb: 0.7,
    types: { slash: 0.6, pierce: 0.5, blunt: 1.8 }, elems: { fire: 1, frost: 0.8, stone: 2, storm: 1 },
    drops: [['bone', 0.9], ['boneDust', 0.6]],
  },
  bonecaptain: {
    name: 'Bone Captain', sprite: 'bonecaptain', dirs: 'all', hp: 70, dmg: 11, speed: 1.6, r: 0.4, xp: 16, w: 20, h: 28, scale: 1.15,
    ai: 'brute', aggro: 8, kb: 0.4,
    types: { slash: 0.6, pierce: 0.5, blunt: 1.8 }, elems: { fire: 1, frost: 0.8, stone: 2, storm: 1.2 },
    drops: [['bone', 1], ['bone', 0.8], ['boneDust', 1]],
  },
  wisp: {
    name: 'Ember Wisp', sprite: 'wisp', dirs: 'none', hp: 26, dmg: 6, speed: 1.8, r: 0.32, xp: 7, w: 16, h: 20, fly: 0.6,
    ai: 'caster', aggro: 8, kb: 1.4, emissive: true, light: [1.0, 0.55, 0.2, 3.5],
    types: { slash: 0.5, pierce: 0.5, blunt: 0.5 }, elems: { fire: 0, frost: 2.2, stone: 0.8, storm: 1.3 },
    drops: [['ash', 0.8], ['emberMoss', 0.5]],
  },
  cindermaw: {
    name: 'Cindermaw, the Ashen Hound', sprite: 'cindermaw', dirs: 'side', hp: 420, dmg: 14, speed: 3.2, r: 1.1, xp: 100, w: 60, h: 42, boss: true,
    ai: 'boss', aggro: 30, kb: 0.05, light: [1.0, 0.45, 0.15, 6],
    types: { slash: 1, pierce: 0.85, blunt: 1 }, elems: { fire: 0, frost: 1.8, stone: 1, storm: 1.2 },
    drops: [['cinderHeart', 1], ['fang', 1], ['fang', 1], ['hide', 1]],
  },
};

// Mega Man / Brave Fencer style powers taken from bosses
export const POWERS = [
  { id: 'fangRush', name: 'Fang Rush', from: 'Cindermaw', desc: 'A blazing dash. Breaks bone-fused walls and burns what it passes.' },
  { id: 'lock1', name: '???', from: 'The Hollow Choir', locked: true, desc: 'Sleeps beneath the drowned chapel.' },
  { id: 'lock2', name: '???', from: 'Brine Matron', locked: true, desc: 'Waits where the tide forgets.' },
  { id: 'lock3', name: '???', from: 'The Quill-Eater', locked: true, desc: 'Hunts those who write the world.' },
];
