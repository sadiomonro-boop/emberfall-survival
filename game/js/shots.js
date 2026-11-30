// shots.js — deterministic staged scenes for honest screenshots.
// One clear job: turn a ?shot= preset into a ready-to-photograph game state.
// Every preset is a real render of the live game, never a still image.

export function readShotPreset() {
  try {
    const q = new URLSearchParams(window.location.search);
    return q.get('shot');
  } catch (e) {
    return null;
  }
}

// Apply a preset to a live game object. Returns true when a preset applied.
export function applyShotPreset(game, preset) {
  if (!preset) return false;
  const { player, world, buildings } = game;
  game.state = 'playing';
  game.shotMode = preset;
  game.frozen = true; // staged scenes hold still: no bites, no spawns, no drain
  // A generous starter kit so the cover shows a full inventory at a glance.
  // Each preset carries its own stock, matching the story of its scene.
  player.wood = 14;
  player.stone = 9;
  player.berry = 6;
  player.meat = 2;
  player.hp = 86;
  player.hunger = 78;
  player.x = 1200;
  player.y = 900;

  if (preset === 'day') {
    world.time = 0.16;           // bright morning
    world.day = 2;
    world.raining = false;
    addBuilding(buildings, 'campfire', 1130, 830);
    addBuilding(buildings, 'shelter', 1290, 1010);
    addBuilding(buildings, 'spikes', 1090, 970);
    game.wolves.push(makeStagedWolf(1330, 800, 2));
    game.wolves.push(makeStagedWolf(1050, 1080, 2));
    player.face = -0.6;
    return true;
  }

  if (preset === 'night') {
    world.time = 0.72;           // deep night
    world.day = 3;
    world.raining = false;
    addBuilding(buildings, 'campfire', 1150, 860);
    addBuilding(buildings, 'shelter', 1300, 1020);
    player.torchOn = true;
    game.wolves.push(makeStagedWolf(1360, 760, 3));
    game.wolves.push(makeStagedWolf(1010, 1000, 3));
    game.wolves.push(makeStagedWolf(1240, 690, 3));
    player.hp = 74;
    player.hunger = 61;
    // A long night burns through supplies.
    player.wood = 11;
    player.stone = 7;
    player.berry = 5;
    player.meat = 3;
    return true;
  }

  if (preset === 'craft') {
    world.time = 0.24;           // late morning, good light
    world.day = 1;
    world.raining = false;
    // Stand beside a living pine near the clearing, mid-chop, with a fire already built.
    // Prefer a pine (the hint names it); fall back to any living tree.
    let tree = null;
    let bestD = 1e9;
    for (const pass of [true, false]) {
      for (const t of world.trees) {
        if (t.hp <= 0) continue;
        if (pass && !t.pine) continue;
        const d = Math.hypot(t.x - 1150, t.y - 850);
        if (d < bestD) { bestD = d; tree = t; }
      }
      if (tree) break;
    }
    if (tree) {
      player.x = tree.x + 52;
      player.y = tree.y + 18;
      player.face = Math.atan2(tree.y - player.y, tree.x - player.x);
      player.gatherTarget = tree;
      player.gatherProgress = 0.45;
    }
    addBuilding(buildings, 'campfire', 1150, 1000);
    addBuilding(buildings, 'spikes', 1300, 880);
    // Early morning: barely anything gathered yet.
    player.wood = 3;
    player.stone = 2;
    player.berry = 1;
    player.meat = 0;
    return true;
  }

  if (preset === 'danger') {
    world.time = 0.68;           // night, wolves closing in
    world.day = 4;
    world.raining = true;
    player.hp = 34;
    player.hunger = 22;
    player.x = 1200;
    player.y = 900;
    player.swing = 0.2;
    addBuilding(buildings, 'campfire', 1120, 980);
    game.wolves.push(makeStagedWolf(1270, 840, 4));
    game.wolves.push(makeStagedWolf(1130, 820, 4));
    game.wolves.push(makeStagedWolf(1300, 960, 4));
    // Supplies spent keeping the fire alive through the attack.
    player.wood = 9;
    player.stone = 6;
    player.berry = 4;
    player.meat = 1;
    return true;
  }
  return false;
}

function addBuilding(buildings, kind, x, y) {
  buildings.push({ kind, x, y, hp: 100, lit: kind === 'campfire', flicker: Math.random() * 6 });
}

function makeStagedWolf(x, y, day) {
  return {
    kind: 'wolf', x, y, radius: 17,
    hp: 26 + day * 4, maxHp: 26 + day * 4,
    speed: 120, state: 'chase', attackCooldown: 0,
    howl: 0, flash: 0, wanderA: 0, wanderT: 1,
  };
}

export function shotLabel(preset) {
  return { day: 'Day — camp built, wolves at the treeline', night: 'Night — firelight holds the dark', craft: 'Gathering — chopping pine for the fire', danger: 'Danger — wolves close in at night' }[preset] || '';
}
