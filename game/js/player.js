// player.js — the survivor: movement, gathering, fighting, hunger and health.
// One clear job: everything about the player character and their body.

import { WORLD_W, WORLD_H, clamp, dist, inWater, nearestResource } from './world.js';

export const GATHER_REACH = 78;
export const SWING_REACH = 88;
export const SWING_ARC = 1.5; // radians either side of the aim direction

export function makePlayer() {
  return {
    x: 1200, y: 900,
    radius: 16,
    speed: 175,
    face: -Math.PI / 2,      // direction the survivor looks
    aimX: 1200, aimY: 820,   // mouse aim in world coordinates
    hp: 100, maxHp: 100,
    hunger: 100, maxHunger: 100,
    wood: 0, stone: 0, berry: 0, meat: 0,
    swing: 0,                // swing animation timer (0 = idle)
    swingCooldown: 0,
    hurtFlash: 0,
    gatherTarget: null,
    gatherProgress: 0,
    steps: 0,
    torchOn: false,
    kills: 0,
    gathered: 0,
  };
}

export function updatePlayer(p, input, world, buildings, dt, events) {
  // --- movement (WASD / arrows), slowed in water, blocked at world edge ---
  let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const len = Math.hypot(mx, my);
  if (len > 0) {
    mx /= len; my /= len;
    const slow = inWater(world, p.x, p.y) ? 0.55 : 1;
    p.x = clamp(p.x + mx * p.speed * slow * dt, 24, WORLD_W - 24);
    p.y = clamp(p.y + my * p.speed * slow * dt, 24, WORLD_H - 24);
    p.face = Math.atan2(my, mx);
    p.steps += dt * 9;
  }

  // Aim follows the mouse; the axe swing follows the aim.
  p.aimX = input.mouseWorldX;
  p.aimY = input.mouseWorldY;
  p.face = Math.atan2(p.aimY - p.y, p.aimX - p.x);
  if (p.swing > 0) p.swing -= dt;
  if (p.swingCooldown > 0) p.swingCooldown -= dt;
  if (p.hurtFlash > 0) p.hurtFlash -= dt;

  // --- hunger drains over time; an empty belly eats health instead ---
  // 0.5/s means a full belly lasts a little over three minutes: long enough
  // to gather and build, short enough that food always matters.
  p.hunger = Math.max(0, p.hunger - dt * 0.5);
  if (p.hunger <= 0) {
    p.hp = Math.max(0, p.hp - dt * 2.2);
    events.push({ type: 'starving' });
  }

  // --- standing by a lit campfire warms and slowly heals ---
  let nearFire = false;
  for (const b of buildings) {
    if (b.kind === 'campfire' && dist(p.x, p.y, b.x, b.y) < 150) nearFire = true;
    if (b.kind === 'shelter' && dist(p.x, p.y, b.x, b.y) < 130) nearFire = true;
  }
  if (nearFire && p.hp < p.maxHp && p.hunger > 0) {
    p.hp = Math.min(p.maxHp, p.hp + dt * 1.6);
  }

  // --- gathering: hold E near a tree, rock or berry bush ---
  const target = nearestResource(world, p.x, p.y, GATHER_REACH);
  p.gatherTarget = target;
  if (input.gather && target) {
    p.gatherProgress += dt;
    const need = target.kind === 'bush' ? 0.55 : 0.8;
    if (p.gatherProgress >= need) {
      p.gatherProgress = 0;
      target.hp -= 1;
      if (target.kind === 'tree') { p.wood += 1; events.push({ type: 'chop', x: target.x, y: target.y }); }
      if (target.kind === 'rock') { p.stone += 1; events.push({ type: 'mine', x: target.x, y: target.y }); }
      if (target.kind === 'bush') {
        const got = Math.min(2, target.berries);
        p.berry += got; target.berries -= got;
        events.push({ type: 'pick', x: target.x, y: target.y });
      }
      p.gathered += 1;
      if (target.hp <= 0) {
        events.push({ type: 'felled', kind: target.kind, x: target.x, y: target.y });
        if (target.kind === 'tree') p.wood += 2;
        if (target.kind === 'rock') p.stone += 2;
      }
    }
  } else {
    p.gatherProgress = 0;
  }
}

// Swing the axe: hits wolves and resources in an arc in front of the player.
// Returns the list of wolves hit so the caller can apply damage.
export function swingAxe(p, wolves, world) {
  if (p.swingCooldown > 0) return [];
  p.swing = 0.28;
  p.swingCooldown = 0.42;
  p.gatherProgress = 0; // a swing interrupts a slow gather, it never stacks with it
  const hit = [];
  for (const w of wolves) {
    if (w.hp <= 0) continue;
    const d = dist(p.x, p.y, w.x, w.y);
    if (d > SWING_REACH + w.radius) continue;
    let da = Math.atan2(w.y - p.y, w.x - p.x) - p.face;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    if (Math.abs(da) < SWING_ARC) hit.push(w);
  }
  // An axe swing also chips a resource standing in the arc.
  const target = nearestResource(world, p.x, p.y, SWING_REACH);
  if (target) {
    target.hp -= 1;
    if (target.kind === 'tree') p.wood += 1;
    if (target.kind === 'rock') p.stone += 1;
    if (target.kind === 'bush') { p.berry += 1; target.berries = Math.max(0, target.berries - 1); }
    p.gathered += 1;
    if (target.hp <= 0 && target.kind === 'tree') p.wood += 2;
    if (target.hp <= 0 && target.kind === 'rock') p.stone += 2;
  }
  return hit;
}

export function eatBerry(p) {
  if (p.berry <= 0 || p.hunger >= p.maxHunger) return false;
  p.berry -= 1;
  p.hunger = Math.min(p.maxHunger, p.hunger + 26);
  p.hp = Math.min(p.maxHp, p.hp + 2);
  return true;
}

export function eatMeat(p) {
  if (p.meat <= 0 || p.hunger >= p.maxHunger) return false;
  p.meat -= 1;
  p.hunger = Math.min(p.maxHunger, p.hunger + 42);
  return true;
}

export function hurtPlayer(p, amount) {
  p.hp = Math.max(0, p.hp - amount);
  p.hurtFlash = 0.35;
  return p.hp <= 0;
}

export function playerDead(p) { return p.hp <= 0; }
