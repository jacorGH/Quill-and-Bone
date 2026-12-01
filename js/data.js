// Game data: ingredients, parts, formulas (alchemy), weapons, recipes, enemies, powers.
export const ELEMENTS = {
  none: { name: 'None', color: [1, 1, 1] },
  fire: { name: 'Fire', color: [1.0, 0.5, 0.15] },
  frost: { name: 'Frost', color: [0.5, 0.85, 1.0] },
  stone: { name: 'Stone', color: [0.8, 0.65, 0.45] },
  storm: { name: 'Storm', color: [0.55, 0.9, 1.0] },
};

export const ITEMS = {
  berry: { name: 'Snow Berries', kind: 'special', desc: 'Sweet and sharp. Heals the whole party a little.' },
  heartRoot: { name: 'Heart Root', kind: 'special', desc: 'A red root that beats like a drum. Raises Quill’s max HP by 5.' },
  // medicine-pouch ingredients (alchemy)
  ash: { name: 'Ash', kind: 'ingredient', desc: 'Fine grey ash. It remembers the fire.' },
  emberMoss: { name: 'Ember Moss', kind: 'ingredient', desc: 'Moss that smoulders without burning.' },
  clay: { name: 'Creek Clay', kind: 'ingredient', desc: 'Heavy red clay from the creek bank.' },
  boneDust: { name: 'Bone Dust', kind: 'ingredient', desc: 'Ground from the Hollow Walkers.' },
  rime: { name: 'Rime Salt', kind: 'ingredient', desc: 'Salt that frosts the fingers. Found in the cliff houses.' },
  water: { name: 'Spring Water', kind: 'ingredient', desc: 'Clear water from Ember Creek.' },
  herb: { name: 'Yarrow', kind: 'ingredient', desc: 'Bitter leaf. It closes wounds.' },
  amber: { name: 'Amber', kind: 'ingredient', desc: 'Tree-blood holding a spark of storm.' },
  // gifts of the hunt (crafting)
  quill: { name: 'Quill', kind: 'ammo', desc: 'A porcupine quill — straight, light, deadly. Your arrows.' },
  bone: { name: 'Bone', kind: 'part', desc: 'Sturdy bone. Good for a club.' },
  fang: { name: 'Fang', kind: 'part', desc: 'A sharp fang. Good for an edge.' },
  hide: { name: 'Hide', kind: 'part', desc: 'Tough hide for grips, sinew and string.' },
  oxBone: { name: 'Thunderhide Bone', kind: 'part', desc: 'A great curved rib, springy as green ash. A bow waits inside it.' },
  thunderHorn: { name: 'Thunder Horn', kind: 'part', desc: 'Horn that still hums with the storm.' },
  cinderHeart: { name: 'Cinder Heart', kind: 'part', desc: 'Still beating with ember-light.' },
  feather: { name: 'Hawk Feather', kind: 'part', desc: 'Barred brown and cream. Tamarack wants these.' },
  shell: { name: 'Stone Shell', kind: 'part', desc: 'A plate of a Stoneback\u2019s shell, heavy as a river rock.' },
  stormPlume: { name: 'Storm Plume', kind: 'part', desc: 'A blue feather that crackles when you touch it.' },
  // Act II
  reedFiber: { name: 'Reed Fiber', kind: 'part', desc: 'Tough fen reed, twisted into cord. Lashes a spearhead tight.' },
  snapperPlate: { name: 'Snapper Plate', kind: 'part', desc: 'A plate from Mossback’s shell, green with a hundred years of moss.' },
  kingsbone: { name: 'Kingsbone', kind: 'part', desc: 'The Barrow King’s thighbone, ringed with old gold. Heavy with grudges.' },
  frostFang: { name: 'Frostfang', kind: 'part', desc: 'A fang of Frostmane’s. Your breath fogs when you hold it.' },
  reedSeal: { name: 'Reed Seal', kind: 'key', desc: 'A green stone disc, warm as a living thing. One of the three seals of the Old Ones.' },
  boneSeal: { name: 'Bone Seal', kind: 'key', desc: 'A disc of carved bone ringed in violet. One of the three seals of the Old Ones.' },
  frostSeal: { name: 'Frost Seal', kind: 'key', desc: 'A disc of blue ice that never melts. One of the three seals of the Old Ones.' },
};

// Alchemy formulas (Secret of Evermore style: two ingredients, levels up with use)
export const FORMULAS = {
  fireball: { name: 'Fireball', elem: 'fire', cost: { ash: 1, emberMoss: 1 }, target: 'enemy', power: 14, desc: 'Homing fire. Burns.' },
  hardball: { name: 'Hardball', elem: 'stone', cost: { clay: 1, boneDust: 1 }, target: 'enemy', power: 18, desc: 'Lobbed stone. Stuns. Shatters the Hollow.' },
  frostLance: { name: 'Frost Lance', elem: 'frost', cost: { rime: 1, water: 1 }, target: 'enemy', power: 16, desc: 'Piercing ice. Chills.' },
  sparkJolt: { name: 'Spark Jolt', elem: 'storm', cost: { amber: 1, water: 1 }, target: 'enemy', power: 12, desc: 'Chains between foes.' },
  mend: { name: 'Mend', elem: 'none', cost: { herb: 1, water: 1 }, target: 'party', power: 30, desc: 'Heals the whole party.' },
};

export const WEAPONS = {
  quillKnife: { name: 'Quill Knife', type: 'pierce', dmg: 7, speed: 1.15, range: 1.5, arc: 1.4, desc: 'A bone-handled knife shaped like a great quill.' },
  boneClub: { name: 'Bone Club', type: 'blunt', dmg: 10, speed: 0.8, range: 1.4, arc: 1.9, desc: 'Crushes the Hollow. Slow.' },
  fangHatchet: { name: 'Fang Hatchet', type: 'slash', dmg: 9, speed: 1.3, range: 1.6, arc: 2.0, desc: 'Quick, wide cuts.' },
  boneBow: { name: 'Thunderhide Bow', type: 'pierce', dmg: 9, speed: 1.05, range: 11, arc: 0, ranged: true, desc: 'Strung with sinew, shoots porcupine quills. Charge for a piercing shot.' },
  shellMaul: { name: 'Shell Maul', type: 'blunt', dmg: 13, speed: 0.72, range: 1.6, arc: 2.2, desc: 'Stoneback shell on a bone haft. Cracks anything armored.' },
  stormBow: { name: 'Storm Bow', type: 'pierce', dmg: 10, speed: 1.1, range: 12, arc: 0, ranged: true, spread: 3, innate: 'storm', desc: 'Fletched with the Storm Eagle\u2019s plume. Looses three quills at once, crackling with lightning.' },
  heronSpear: { name: 'Heronbeak Spear', type: 'pierce', dmg: 15, speed: 1.0, range: 2.5, arc: 0.9, desc: 'A long fen spear tipped with snapper plate. Strikes from beyond a lunge.' },
  kingsboneMaul: { name: 'Kingsbone Maul', type: 'blunt', dmg: 21, speed: 0.68, range: 1.8, arc: 2.4, innate: 'stone', desc: 'The Barrow King’s own bone. Every blow lands like a falling stone.' },
  frostfangBlade: { name: 'Frostfang Blade', type: 'slash', dmg: 16, speed: 1.3, range: 1.8, arc: 2.2, innate: 'frost', desc: 'A curved blade of Frostmane’s fang. Chills whatever it cuts.' },
  cinderLance: { name: 'Cinder Lance', type: 'pierce', dmg: 13, speed: 0.95, range: 2.2, arc: 1.0, innate: 'fire', desc: 'Long reach. Born of fire.' },
};

export const RECIPES = [
  { id: 'boneClub', cost: { bone: 4, hide: 1 } },
  { id: 'fangHatchet', cost: { fang: 3, hide: 2 } },
  { id: 'boneBow', cost: { oxBone: 1, thunderHorn: 1, hide: 2 }, bonus: { quill: 12 } },
  { id: 'shellMaul', cost: { shell: 3, bone: 2, hide: 1 } },
  { id: 'stormBow', cost: { stormPlume: 1, feather: 3, amber: 2 }, bonus: { quill: 12 } },
  { id: 'cinderLance', cost: { cinderHeart: 1, bone: 3, fang: 2 } },
  { id: 'heronSpear', cost: { snapperPlate: 1, reedFiber: 4, bone: 2 } },
  { id: 'kingsboneMaul', cost: { kingsbone: 1, boneDust: 4, hide: 3 } },
  { id: 'frostfangBlade', cost: { frostFang: 2, rime: 3, hide: 2 } },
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
  quillback: {
    name: 'Quillback', sprite: 'quillback', dirs: 'side', hp: 30, dmg: 6, speed: 1.6, r: 0.4, xp: 6, w: 28, h: 20,
    ai: 'quiller', aggro: 6.5, kb: 0.9,
    types: { slash: 0.7, pierce: 0.8, blunt: 1.5 }, elems: { fire: 1.4, frost: 1, stone: 1.2, storm: 1 },
    drops: [['quill', 1], ['quill', 1], ['quill', 0.7], ['hide', 0.5]],
  },
  bonewalker: {
    name: 'Hollow Walker', sprite: 'bonewalker', dirs: 'all', hp: 38, dmg: 8, speed: 1.5, r: 0.38, xp: 8, w: 20, h: 32,
    ai: 'brute', aggro: 7, kb: 0.7,
    types: { slash: 0.6, pierce: 0.5, blunt: 1.8 }, elems: { fire: 1, frost: 0.8, stone: 2, storm: 1 },
    drops: [['bone', 0.9], ['boneDust', 0.6]],
  },
  bonecaptain: {
    name: 'Hollow Warden', sprite: 'bonecaptain', dirs: 'all', hp: 70, dmg: 11, speed: 1.6, r: 0.4, xp: 16, w: 20, h: 32, scale: 1.15,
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
  hawk: {
    name: 'Crag Hawk', sprite: 'hawk', dirs: 'side', hp: 24, dmg: 7, speed: 3.2, r: 0.35, xp: 8, w: 30, h: 22, fly: 1.7,
    ai: 'diver', aggro: 8, kb: 1.2,
    types: { slash: 1, pierce: 1.5, blunt: 1 }, elems: { fire: 1.2, frost: 1, stone: 1.3, storm: 1.4 },
    drops: [['feather', 0.9], ['feather', 0.4]],
  },
  stoneback: {
    name: 'Stoneback', sprite: 'stoneback', dirs: 'side', hp: 48, dmg: 9, speed: 1.2, r: 0.45, xp: 10, w: 28, h: 18,
    ai: 'brute', aggro: 6, kb: 0.3,
    types: { slash: 0.4, pierce: 0.5, blunt: 1.8 }, elems: { fire: 0.8, frost: 1.2, stone: 0.5, storm: 1.7 },
    drops: [['shell', 0.8], ['clay', 0.5]],
  },
  // ---- Act II creatures
  toad: {
    name: 'Bog Toad', sprite: 'toad', dirs: 'side', hp: 40, dmg: 9, speed: 2.2, r: 0.4, xp: 9, w: 24, h: 16,
    ai: 'lunger', aggro: 6.5, kb: 0.9,
    types: { slash: 1.3, pierce: 1.2, blunt: 0.8 }, elems: { fire: 1.5, frost: 1.4, stone: 0.8, storm: 1 },
    drops: [['hide', 0.6], ['reedFiber', 0.5], ['water', 0.3]],
  },
  bogback: {
    name: 'Bogback', sprite: 'bogback', dirs: 'side', hp: 60, dmg: 10, speed: 1.3, r: 0.48, xp: 12, w: 30, h: 20,
    ai: 'brute', aggro: 6, kb: 0.3,
    types: { slash: 0.4, pierce: 0.6, blunt: 1.8 }, elems: { fire: 1.2, frost: 0.8, stone: 0.6, storm: 1.8 },
    drops: [['shell', 0.7], ['reedFiber', 0.5]],
  },
  fenwisp: {
    name: 'Fen Light', sprite: 'fenwisp', dirs: 'none', hp: 30, dmg: 8, speed: 2.0, r: 0.32, xp: 10, w: 16, h: 20, fly: 0.7,
    ai: 'caster', shot: 'bogshot', aggro: 8.5, kb: 1.3, emissive: true, light: [0.4, 1.0, 0.55, 3.5], glow: [0.4, 1, 0.55],
    types: { slash: 0.5, pierce: 0.5, blunt: 0.5 }, elems: { fire: 1.6, frost: 1.2, stone: 0.8, storm: 0.4 },
    drops: [['herb', 0.6], ['water', 0.5]],
  },
  shade: {
    name: 'Barrow Shade', sprite: 'shade', dirs: 'none', hp: 36, dmg: 10, speed: 2.1, r: 0.32, xp: 12, w: 16, h: 20, fly: 0.8,
    ai: 'caster', shot: 'shadeshot', aggro: 9, kb: 1.2, emissive: true, light: [0.6, 0.45, 1.0, 3.5], glow: [0.6, 0.45, 1],
    types: { slash: 0.4, pierce: 0.3, blunt: 0.6 }, elems: { fire: 2.0, frost: 0.8, stone: 1, storm: 1.2 },
    drops: [['boneDust', 0.6], ['ash', 0.4]],
  },
  frostwolf: {
    name: 'Frost Wolf', sprite: 'frostwolf', dirs: 'all', hp: 46, dmg: 11, speed: 3.1, r: 0.4, xp: 13, w: 30, h: 22,
    ai: 'lunger', aggro: 8, kb: 1.0,
    types: { slash: 1.3, pierce: 1.1, blunt: 1 }, elems: { fire: 1.8, frost: 0.2, stone: 1, storm: 1.1 },
    drops: [['hide', 0.8], ['fang', 0.7]],
  },
  rimehawk: {
    name: 'Rime Hawk', sprite: 'rimehawk', dirs: 'side', hp: 34, dmg: 10, speed: 3.6, r: 0.35, xp: 12, w: 30, h: 22, fly: 1.8,
    ai: 'diver', aggro: 8.5, kb: 1.2,
    types: { slash: 1, pierce: 1.6, blunt: 1 }, elems: { fire: 1.6, frost: 0.3, stone: 1.3, storm: 1.4 },
    drops: [['feather', 0.9], ['rime', 0.4]],
  },
  frostwisp: {
    name: 'Rime Wisp', sprite: 'frostwisp', dirs: 'none', hp: 34, dmg: 10, speed: 1.9, r: 0.32, xp: 12, w: 16, h: 20, fly: 0.7,
    ai: 'caster', shot: 'frostshot', aggro: 8.5, kb: 1.3, emissive: true, light: [0.55, 0.85, 1.0, 3.5], glow: [0.55, 0.85, 1],
    types: { slash: 0.5, pierce: 0.5, blunt: 0.5 }, elems: { fire: 2.2, frost: 0, stone: 0.8, storm: 1.3 },
    drops: [['rime', 0.8], ['water', 0.4]],
  },
  ashhound: {
    name: 'Ash Hound', sprite: 'ashhound', dirs: 'side', hp: 70, dmg: 14, speed: 3.0, r: 0.6, xp: 18, w: 60, h: 42, scale: 0.6,
    ai: 'lunger', aggro: 8.5, kb: 0.6, light: [1, 0.4, 0.12, 2.5],
    types: { slash: 1, pierce: 0.9, blunt: 1.1 }, elems: { fire: 0, frost: 1.8, stone: 1.1, storm: 1.2 },
    drops: [['fang', 0.8], ['ash', 0.8], ['emberMoss', 0.4]],
  },
  // ---- Act II guardians: each holds one of the three seals
  mossback: {
    name: 'Mossback, the Old Snapper', sprite: 'mossback', dirs: 'side', hp: 720, dmg: 17, speed: 1.9, r: 1.3, xp: 160, w: 60, h: 40, boss: true,
    ai: 'boss', aggro: 9, kb: 0.05, power: 'shellGuard', seal: 'reedSeal', scale: 1.2,
    types: { slash: 0.6, pierce: 0.9, blunt: 1.5 }, elems: { fire: 1.2, frost: 0.9, stone: 0.7, storm: 1.6 },
    drops: [['snapperPlate', 1], ['shell', 1], ['shell', 1], ['reedFiber', 1]],
  },
  barrowKing: {
    name: 'The Barrow King', sprite: 'barrowKing', dirs: 'all', hp: 860, dmg: 19, speed: 1.9, r: 0.8, xp: 200, w: 40, h: 64, boss: true,
    ai: 'boss', aggro: 30, kb: 0.05, seal: 'boneSeal', light: [0.65, 0.5, 1.0, 5],
    types: { slash: 0.6, pierce: 0.5, blunt: 1.7 }, elems: { fire: 1.6, frost: 0.8, stone: 1.8, storm: 1.1 },
    drops: [['kingsbone', 1], ['boneDust', 1], ['boneDust', 1], ['bone', 1]],
  },
  frostmane: {
    name: 'Frostmane', sprite: 'frostmane', dirs: 'side', hp: 900, dmg: 20, speed: 3.6, r: 1.1, xp: 230, w: 60, h: 44, boss: true,
    ai: 'boss', aggro: 9, kb: 0.05, power: 'frostHowl', seal: 'frostSeal', light: [0.55, 0.85, 1.0, 5],
    types: { slash: 1.1, pierce: 1, blunt: 1 }, elems: { fire: 1.7, frost: 0, stone: 1.1, storm: 1.2 },
    drops: [['frostFang', 1], ['frostFang', 1], ['hide', 1], ['rime', 1]],
  },
  quillEater: {
    name: 'The Quill-Eater', sprite: 'quillEater', dirs: 'side', hp: 1600, dmg: 23, speed: 2.6, r: 1.5, xp: 500, w: 84, h: 60, boss: true,
    ai: 'boss', aggro: 30, kb: 0.02, power: 'quillStorm', light: [1, 0.35, 0.25, 6],
    types: { slash: 1, pierce: 1, blunt: 1 }, elems: { fire: 0.8, frost: 1.2, stone: 1, storm: 1.3 },
    drops: [['heartRoot', 1], ['heartRoot', 1]],
  },
  // ---- spirit-beasts (bosses): each gives up a power when it falls
  quillking: {
    name: 'The Great Quillback', sprite: 'quillking', dirs: 'side', hp: 190, dmg: 10, speed: 2.2, r: 0.8, xp: 40, w: 56, h: 40, boss: true,
    ai: 'boss', aggro: 7, kb: 0.15, power: 'quillBurst',
    types: { slash: 0.6, pierce: 0.6, blunt: 1.6 }, elems: { fire: 1.5, frost: 1, stone: 1.3, storm: 1 },
    drops: [['quill', 1], ['quill', 1], ['quill', 1], ['quill', 1], ['quill', 1], ['quill', 1], ['hide', 1], ['hide', 1]],
  },
  thunderhide: {
    name: 'Old Thunderhide', sprite: 'thunderhide', dirs: 'side', hp: 330, dmg: 13, speed: 2.4, r: 1.2, xp: 70, w: 72, h: 52, boss: true,
    ai: 'boss', aggro: 8, kb: 0.05, power: 'thunderStomp', light: [0.6, 0.9, 1.0, 4.5],
    types: { slash: 0.8, pierce: 1.25, blunt: 0.8 }, elems: { fire: 1.4, frost: 1, stone: 0.7, storm: 0.3 },
    drops: [['oxBone', 1], ['thunderHorn', 1], ['hide', 1], ['hide', 1]],
  },
  stormEagle: {
    name: 'The Storm Eagle', sprite: 'stormEagle', dirs: 'side', hp: 400, dmg: 13, speed: 4.2, r: 1.0, xp: 120, w: 76, h: 56, boss: true, fly: 2.4,
    ai: 'boss', aggro: 9, kb: 0.05, power: 'stormCall', light: [0.5, 0.85, 1.0, 6], emissive: true,
    types: { slash: 1, pierce: 1.25, blunt: 1 }, elems: { fire: 1.3, frost: 1, stone: 1.5, storm: 0 },
    drops: [['stormPlume', 1], ['feather', 1], ['feather', 1], ['feather', 1]],
  },
  cindermaw: {
    name: 'Cindermaw, the Ashen Hound', sprite: 'cindermaw', dirs: 'side', hp: 420, dmg: 14, speed: 3.2, r: 1.1, xp: 100, w: 60, h: 42, boss: true,
    ai: 'boss', aggro: 30, kb: 0.05, power: 'fangRush', light: [1.0, 0.45, 0.15, 6],
    types: { slash: 1, pierce: 0.85, blunt: 1 }, elems: { fire: 0, frost: 1.8, stone: 1, storm: 1.2 },
    drops: [['cinderHeart', 1], ['fang', 1], ['fang', 1], ['hide', 1]],
  },
};

// Mega Man style powers, each taken from a fallen spirit-beast. Uses Spirit (SP).
export const POWERS = [
  { id: 'quillBurst', name: 'Quill Burst', from: 'The Great Quillback', sp: 30, desc: 'Bristle and loose a ring of quills in every direction.' },
  { id: 'thunderStomp', name: 'Thunder Stomp', from: 'Old Thunderhide', sp: 40, desc: 'A stomp that shakes the earth: stuns foes and shatters boulders.' },
  { id: 'fangRush', name: 'Fang Rush', from: 'Cindermaw', sp: 25, desc: 'A blazing dash. Breaks bone-fused walls and burns what it passes.' },
  { id: 'stormCall', name: 'Storm Call', from: 'The Storm Eagle', sp: 50, desc: 'Call the sky down: lightning strikes every foe around you and stuns them.' },
  { id: 'shellGuard', name: 'Shell Guard', from: 'Mossback', sp: 35, desc: 'Pull a mossy shell around you: for 6 seconds you take a quarter of the damage, can’t be knocked down, and arrows glance off.' },
  { id: 'frostHowl', name: 'Frost Howl', from: 'Frostmane', sp: 40, desc: 'A howl of winter: freezes and wounds everything near you. Small foes are frozen solid for a moment.' },
  { id: 'quillStorm', name: 'Quill Storm', from: 'The Quill-Eater', sp: 60, desc: 'Every quill it stole, given back: a spiralling storm of quills that tears through everything around you.' },
];

// context labels for the main button when standing next to something
export const LABELS = { brazier: 'Look', sealdoor: 'Look', node: 'Gather', chest: 'Open', npc: 'Talk', campfire: 'Rest', sign: 'Read', tome: 'Read', forge: 'Carve', cage: 'Free', crack: 'Look', boulder: 'Look', trade: 'Trade' };

// Old Sorrel's trades at Hornhill
export const TRADES = [
  { give: { hide: 2 }, get: { quill: 6 } },
  { give: { fang: 2 }, get: { amber: 1 } },
  { give: { bone: 2 }, get: { rime: 1 } },
  { give: { shell: 1 }, get: { water: 2, herb: 1 } },
  { give: { boneDust: 2 }, get: { emberMoss: 1, ash: 1 } },
];
