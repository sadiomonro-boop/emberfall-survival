// creatures.js — the night threat: grey wolves that hunt the survivor.
// One clear job: wolf spawning, chasing, attacking and dying.

import { WORLD_W, WORLD_H, dist, angleTo, inWater } from './world.js';

export function makeWolf(x, y, day) {
  return {
    kind: 'wolf',
    x, y,
    radius: 15,
    hp: 26 + day * 4,
    maxHp: 26 + day * 4,
    // Deliberately slower than the survivor (175): you can outrun a wolf,
    // but not while you are also chopping, fighting or wading.
    speed: 108 + Math.min(36, day * 5) + Math.random() * 10,
    state: 'stalk',      // stalk -> chase -> attack -> flee
    attackCooldown: 0,
    howl: 0,
    flash: 0,
    wanderA: Math.random() * Math.PI * 2,
    wanderT: 0,
  };
}

// How many wolves the night should hold, growing with each survived day.
export function wolvesForNight(day) {
  return Math.min(7, 2 + Math.floor(day / 1));
}

export function spawnWolf(world, player, day) {
  // Appear at the edge of the world, away from the campfire light.
  const side = Math.floor(Math.random() * 4);
  let x, y;
  if (side === 0) { x = 60 + Math.random() * (WORLD_W - 120); y = 60; }
  else if (side === 1) { x = 60 + Math.random() * (WORLD_W - 120); y = WORLD_H - 60; }
  else if (side === 2) { x = 60; y = 60 + Math.random() * (WORLD_H - 120); }
  else { x = WORLD_W - 60; y = 60 + Math.random() * (WORLD_H - 120); }
  // Wolves will not swim: nudge a pond spawn onto dry land.
  if (inWater(world, x, y)) { x = world.pond.x; y = world.pond.y - world.pond.ry - 40; }
  const w = makeWolf(x, y, day);
  w.howl = 1.2; // a howl on arrival warns the player
  return w;
}

export function updateWolves(wolves, player, buildings, world, dt, events) {
  const fireSpots = buildings.filter(b => b.kind === 'campfire');
  for (const w of wolves) {
    if (w.hp <= 0) continue;
    if (w.flash > 0) w.flash -= dt;
    if (w.howl > 0) w.howl -= dt;
    if (w.attackCooldown > 0) w.attackCooldown -= dt;

    const dPlayer = dist(w.x, w.y, player.x, player.y);
    // Wolves fear a lit campfire: they circle outside its glow.
    let nearFire = false;
    for (const f of fireSpots) {
      if (dist(w.x, w.y, f.x, f.y) < 170) nearFire = true;
    }

    if (w.state === 'flee' || (nearFire && dPlayer > 190)) {
      // Back away from the fire, then stalk again from a distance.
      const a = angleTo(player.x, player.y, w.x, w.y);
      w.x += Math.cos(a) * w.speed * 0.9 * dt;
      w.y += Math.sin(a) * w.speed * 0.9 * dt;
      if (dPlayer > 420) w.state = 'stalk';
      continue;
    }

    if (dPlayer < 340 || w.state === 'chase') {
      w.state = 'chase';
      const a = angleTo(w.x, w.y, player.x, player.y);
      // Slight weave so the chase does not look like a straight line.
      const weave = Math.sin(w.wanderT * 3) * 0.25;
      w.x += Math.cos(a + weave) * w.speed * dt;
      w.y += Math.sin(a + weave) * w.speed * dt;
      w.wanderT += dt;
      if (dPlayer < player.radius + w.radius + 6) {
        w.state = 'attack';
        if (w.attackCooldown <= 0) {
          w.attackCooldown = 1.1;
          events.push({ type: 'wolfBite', wolf: w, damage: 9 });
        }
      }
    } else {
      // Stalk: wander slowly until the survivor comes into scent range.
      w.wanderT -= dt;
      if (w.wanderT <= 0) {
        w.wanderA = Math.random() * Math.PI * 2;
        w.wanderT = 1.5 + Math.random() * 2;
      }
      w.x += Math.cos(w.wanderA) * w.speed * 0.3 * dt;
      w.y += Math.sin(w.wanderA) * w.speed * 0.3 * dt;
      w.x = Math.max(30, Math.min(WORLD_W - 30, w.x));
      w.y = Math.max(30, Math.min(WORLD_H - 30, w.y));
    }
  }
  // Remove the dead; the caller awards meat for them.
  return wolves.filter(w => w.hp > 0);
}

export function damageWolf(w, amount) {
  w.hp -= amount;
  w.flash = 0.18;
  if (w.hp <= 0) return true;
  // A hurt wolf backs off briefly instead of standing still to be hit.
  w.state = 'flee';
  return false;
}
