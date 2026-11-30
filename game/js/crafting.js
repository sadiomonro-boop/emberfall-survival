// crafting.js — turning gathered wood and stone into things that keep you alive.
// One clear job: recipes, costs, placement rules and what each building does.

import { dist, WORLD_W, WORLD_H } from './world.js';

export const RECIPES = [
  {
    key: '1', id: 'campfire', name: 'Campfire',
    cost: { wood: 5, stone: 3 },
    hint: 'Light + warmth. Wolves keep their distance. Heals you nearby.',
  },
  {
    key: '2', id: 'shelter', name: 'Lean-to Shelter',
    cost: { wood: 8, stone: 4 },
    hint: 'A roof over your head. Rest here to recover health faster.',
  },
  {
    key: '3', id: 'spikes', name: 'Wooden Spikes',
    cost: { wood: 4, stone: 0 },
    hint: 'Sharp stakes. Wolves that touch them take damage.',
  },
  {
    key: '4', id: 'torch', name: 'Torch',
    cost: { wood: 2, stone: 0 },
    hint: 'Carry light with you into the dark. Press 4 to light / douse it.',
  },
];

export function canAfford(player, recipe) {
  return player.wood >= recipe.cost.wood && player.stone >= recipe.cost.stone;
}

export function recipeByKey(key) {
  return RECIPES.find(r => r.key === key) || null;
}

export function payCost(player, recipe) {
  player.wood -= recipe.cost.wood;
  player.stone -= recipe.cost.stone;
}

// Try to place a building a short step in front of the player.
// Returns the building, or null with a reason when placement fails.
export function tryBuild(player, recipe, buildings, world) {
  if (!canAfford(player, recipe)) return { ok: false, reason: 'need more wood / stone' };
  if (recipe.id === 'torch') {
    player.torchOn = !player.torchOn;
    if (player.torchOn) payCost(player, recipe);
    return { ok: true, built: null, toggled: player.torchOn };
  }
  const bx = player.x + Math.cos(player.face) * 56;
  const by = player.y + Math.sin(player.face) * 56;
  if (bx < 40 || bx > WORLD_W - 40 || by < 40 || by > WORLD_H - 40) {
    return { ok: false, reason: 'too close to the edge of the world' };
  }
  for (const b of buildings) {
    if (dist(bx, by, b.x, b.y) < 70) return { ok: false, reason: 'too close to another building' };
  }
  payCost(player, recipe);
  const building = {
    kind: recipe.id, x: bx, y: by,
    hp: recipe.id === 'spikes' ? 40 : 100,
    lit: recipe.id === 'campfire',
    flicker: Math.random() * Math.PI * 2,
  };
  buildings.push(building);
  return { ok: true, built: building };
}

// Spikes bite back: wolves touching them take damage and are pushed away.
export function spikesDamage(wolves, buildings, dt) {
  const hits = [];
  for (const b of buildings) {
    if (b.kind !== 'spikes' || b.hp <= 0) continue;
    for (const w of wolves) {
      if (w.hp <= 0) continue;
      if (dist(w.x, w.y, b.x, b.y) < 46) {
        w.hp -= 14 * dt * 4;
        w.flash = 0.1;
        const a = Math.atan2(w.y - b.y, w.x - b.x);
        w.x += Math.cos(a) * 60 * dt;
        w.y += Math.sin(a) * 60 * dt;
        if (w.hp <= 0) hits.push(w);
      }
    }
  }
  return hits;
}

// Cook raw meat at a lit campfire: one press turns meat into a hearty meal.
export function cookNearFire(player, buildings) {
  for (const b of buildings) {
    if (b.kind === 'campfire' && dist(player.x, player.y, b.x, b.y) < 130) {
      if (player.meat <= 0) return { ok: false, reason: 'no raw meat to cook' };
      player.meat -= 1;
      player.hunger = Math.min(player.maxHunger, player.hunger + 55);
      player.hp = Math.min(player.maxHp, player.hp + 6);
      return { ok: true };
    }
  }
  return { ok: false, reason: 'stand by a campfire to cook' };
}
