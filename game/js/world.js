// world.js — terrain, resources, day/night cycle and weather for Emberfall.
// One clear job: own the state of the land the player survives on.

export const WORLD_W = 2400;
export const WORLD_H = 1800;
export const DAY_LENGTH_S = 150; // one full day/night cycle in seconds

// Small deterministic RNG so staged screenshot scenes are stable.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }
export function angleTo(ax, ay, bx, by) { return Math.atan2(by - ay, bx - ax); }

export function makeWorld(seed) {
  const rand = mulberry32(seed);
  const world = {
    seed,
    time: 0.08,          // fraction of the day cycle; 0 = dawn
    day: 1,
    raining: false,
    rainTimer: 26 + rand() * 30,
    clouds: [],
    trees: [],
    rocks: [],
    bushes: [],
    flowers: [],
    patches: [],
    pond: { x: 420, y: 1420, rx: 210, ry: 130 },
    clearings: [{ x: 1200, y: 900, r: 260 }],
  };

  // Drifting clouds: soft moving shade that also darkens the ground.
  for (let i = 0; i < 7; i++) {
    world.clouds.push({
      x: rand() * WORLD_W, y: rand() * WORLD_H,
      r: 130 + rand() * 160, speed: 6 + rand() * 10,
    });
  }

  // Grass tone patches so the ground is not one flat colour.
  for (let i = 0; i < 90; i++) {
    world.patches.push({
      x: rand() * WORLD_W, y: rand() * WORLD_H,
      r: 40 + rand() * 90, tone: rand(),
    });
  }
  for (let i = 0; i < 260; i++) {
    world.flowers.push({
      x: rand() * WORLD_W, y: rand() * WORLD_H,
      color: ['#e8e06a', '#d97ba8', '#ffffff', '#c9a2ff'][i % 4],
    });
  }

  function farFromClearing(x, y, margin) {
    for (const c of world.clearings) {
      if (dist(x, y, c.x, c.y) < c.r + margin) return false;
    }
    return true;
  }
  function inPond(x, y) {
    const dx = (x - world.pond.x) / world.pond.rx;
    const dy = (y - world.pond.y) / world.pond.ry;
    return dx * dx + dy * dy < 1.05;
  }

  // Trees: pine and oak mixed, each with hit points for chopping.
  let guard = 0;
  while (world.trees.length < 64 && guard++ < 900) {
    const x = 70 + rand() * (WORLD_W - 140);
    const y = 70 + rand() * (WORLD_H - 140);
    if (!farFromClearing(x, y, 60) || inPond(x, y)) continue;
    world.trees.push({
      kind: 'tree', x, y, hp: 3, maxHp: 3,
      pine: rand() < 0.55, size: 0.85 + rand() * 0.5,
      sway: rand() * Math.PI * 2,
    });
  }
  guard = 0;
  while (world.rocks.length < 30 && guard++ < 600) {
    const x = 70 + rand() * (WORLD_W - 140);
    const y = 70 + rand() * (WORLD_H - 140);
    if (!farFromClearing(x, y, 50) || inPond(x, y)) continue;
    world.rocks.push({
      kind: 'rock', x, y, hp: 3, maxHp: 3,
      size: 0.8 + rand() * 0.6, grey: 120 + Math.floor(rand() * 40),
    });
  }
  guard = 0;
  while (world.bushes.length < 22 && guard++ < 500) {
    const x = 70 + rand() * (WORLD_W - 140);
    const y = 70 + rand() * (WORLD_H - 140);
    if (!farFromClearing(x, y, 40) || inPond(x, y)) continue;
    world.bushes.push({
      kind: 'bush', x, y, hp: 2, maxHp: 2,
      berries: 2 + Math.floor(rand() * 2),
    });
  }
  return world;
}

// --- Day / night -----------------------------------------------------------

// Returns 0 (deep night) .. 1 (full day) plus a phase label.
export function daylight(world) {
  const t = world.time;
  if (t < 0.42) return { level: 1, phase: 'day' };
  if (t < 0.52) { // dusk
    const k = (t - 0.42) / 0.10;
    return { level: 1 - k * 0.75, phase: 'dusk' };
  }
  if (t < 0.92) return { level: 0.22, phase: 'night' };
  // dawn
  const k = (t - 0.92) / 0.08;
  return { level: 0.22 + k * 0.78, phase: 'dawn' };
}

export function clockText(world) {
  // Map the cycle fraction to a 24h clock: dawn starts at 06:00.
  const hours = (6 + world.time * 24) % 24;
  const h = Math.floor(hours);
  const m = Math.floor((hours - h) * 60);
  return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
}

export function updateWorld(world, dt, onNewDay) {
  world.time += dt / DAY_LENGTH_S;
  if (world.time >= 1) {
    world.time -= 1;
    world.day += 1;
    if (onNewDay) onNewDay(world.day);
  }
  // Rain comes and goes in slow spells.
  world.rainTimer -= dt;
  if (world.rainTimer <= 0) {
    world.raining = !world.raining;
    world.rainTimer = world.raining ? 18 + Math.random() * 20 : 30 + Math.random() * 45;
  }
  for (const c of world.clouds) {
    c.x += c.speed * dt;
    if (c.x - c.r > WORLD_W) c.x = -c.r;
  }
  // Bushes slowly regrow berries during the day.
  if (daylight(world).phase === 'day') {
    for (const b of world.bushes) {
      if (b.hp > 0 && b.berries < 3 && Math.random() < dt * 0.02) b.berries += 1;
    }
  }
}

// True while the sun is down — the hours when wolves hunt.
export function isNight(world) {
  const phase = daylight(world).phase;
  return phase === 'night' || phase === 'dusk';
}

// Nearest gatherable resource of any kind within reach, or null.
export function nearestResource(world, x, y, reach) {
  let best = null;
  let bestD = reach;
  const lists = [world.trees, world.rocks, world.bushes];
  for (const list of lists) {
    for (const r of list) {
      if (r.hp <= 0) continue;
      const d = dist(x, y, r.x, r.y);
      if (d < bestD) { bestD = d; best = r; }
    }
  }
  return best;
}

// Is the point inside the pond (blocks movement, slows the player)?
export function inWater(world, x, y) {
  const dx = (x - world.pond.x) / world.pond.rx;
  const dy = (y - world.pond.y) / world.pond.ry;
  return dx * dx + dy * dy < 1;
}
