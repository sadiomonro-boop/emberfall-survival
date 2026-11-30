// render.js — everything the eye sees: terrain, trees, firelight and night.
// One clear job: draw the world, its creatures and the light that falls on them.

import { WORLD_W, WORLD_H, daylight } from './world.js';

// A small off-screen canvas holds the night darkness so light can be cut out of it.
let darkCanvas = null;
let darkCtx = null;

function groundColor(light, base) {
  // Shift the palette with the light so dusk and night feel different.
  const d = 0.35 + light * 0.65;
  return 'rgb(' + Math.floor(base[0] * d) + ',' + Math.floor(base[1] * d) + ',' + Math.floor(base[2] * d) + ')';
}

export function drawWorld(ctx, game, W, H, cam) {
  const { world, player, wolves, buildings } = game;
  const light = daylight(world);
  const t = game.elapsed;

  ctx.save();
  ctx.translate(-cam.x, -cam.y);

  // --- ground ---
  ctx.fillStyle = groundColor(light.level, [96, 138, 72]);
  ctx.fillRect(cam.x - 20, cam.y - 20, W + 40, H + 40);
  for (const p of world.patches) {
    if (p.x < cam.x - 120 || p.x > cam.x + W + 120 || p.y < cam.y - 120 || p.y > cam.y + H + 120) continue;
    ctx.fillStyle = groundColor(light.level, p.tone < 0.5 ? [112, 152, 80] : [82, 122, 62]);
    ctx.globalAlpha = 0.42;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.r, p.r * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // --- pond ---
  ctx.fillStyle = groundColor(light.level, [52, 110, 150]);
  ctx.beginPath();
  ctx.ellipse(world.pond.x, world.pond.y, world.pond.rx, world.pond.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(200, 230, 255, 0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(world.pond.x, world.pond.y, world.pond.rx - 12, world.pond.ry - 9, 0, 0.3 + Math.sin(t * 0.7) * 0.1, Math.PI * 1.4);
  ctx.stroke();

  // --- flowers ---
  ctx.fillStyle = '#e8e06a';
  for (const f of world.flowers) {
    if (f.x < cam.x - 10 || f.x > cam.x + W + 10 || f.y < cam.y - 10 || f.y > cam.y + H + 10) continue;
    ctx.fillStyle = f.color;
    ctx.fillRect(f.x, f.y, 3, 3);
  }

  // --- rocks (drawn before trees so trees overlap them) ---
  for (const r of world.rocks) {
    if (r.hp <= 0) continue;
    if (r.x < cam.x - 60 || r.x > cam.x + W + 60 || r.y < cam.y - 60 || r.y > cam.y + H + 60) continue;
    ctx.fillStyle = groundColor(light.level, [r.grey, r.grey, r.grey + 8]);
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, 26 * r.size, 19 * r.size, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = groundColor(light.level, [r.grey + 26, r.grey + 26, r.grey + 30]);
    ctx.beginPath();
    ctx.ellipse(r.x - 5 * r.size, r.y - 6 * r.size, 14 * r.size, 9 * r.size, 0.4, 0, Math.PI * 2);
    ctx.fill();
    drawHpPips(ctx, r);
  }

  // --- berry bushes ---
  for (const b of world.bushes) {
    if (b.hp <= 0) continue;
    if (b.x < cam.x - 60 || b.x > cam.x + W + 60 || b.y < cam.y - 60 || b.y > cam.y + H + 60) continue;
    ctx.fillStyle = groundColor(light.level, [46, 104, 52]);
    ctx.beginPath();
    ctx.arc(b.x, b.y, 22, 0, Math.PI * 2);
    ctx.arc(b.x + 14, b.y + 6, 16, 0, Math.PI * 2);
    ctx.arc(b.x - 13, b.y + 7, 15, 0, Math.PI * 2);
    ctx.fill();
    if (b.berries > 0) {
      ctx.fillStyle = groundColor(light.level, [201, 79, 109]);
      for (let i = 0; i < b.berries; i++) {
        ctx.beginPath();
        ctx.arc(b.x - 10 + i * 10, b.y - 6 + (i % 2) * 10, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    drawHpPips(ctx, b);
  }

  // --- buildings: campfire, shelter, spikes ---
  for (const b of buildings) {
    if (b.kind === 'campfire') drawCampfire(ctx, b, light, t);
    else if (b.kind === 'shelter') drawShelter(ctx, b, light);
    else if (b.kind === 'spikes') drawSpikes(ctx, b, light);
  }

  // --- trees, with a gentle sway ---
  for (const tr of world.trees) {
    if (tr.hp <= 0) { drawStump(ctx, tr, light); continue; }
    if (tr.x < cam.x - 80 || tr.x > cam.x + W + 80 || tr.y < cam.y - 80 || tr.y > cam.y + H + 80) continue;
    const sway = Math.sin(t * 0.9 + tr.sway) * 2.5;
    ctx.fillStyle = groundColor(light.level, [94, 66, 40]);
    ctx.fillRect(tr.x - 4 * tr.size, tr.y - 4, 8 * tr.size, 16);
    if (tr.pine) {
      ctx.fillStyle = groundColor(light.level, [38, 92, 52]);
      for (let i = 0; i < 3; i++) {
        const w = (44 - i * 11) * tr.size;
        const y = tr.y - 8 - i * 20 * tr.size;
        ctx.beginPath();
        ctx.moveTo(tr.x + sway * (i + 1) * 0.4 - w / 2, y);
        ctx.lineTo(tr.x + sway * (i + 1) * 0.4, y - 26 * tr.size);
        ctx.lineTo(tr.x + sway * (i + 1) * 0.4 + w / 2, y);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      ctx.fillStyle = groundColor(light.level, [74, 128, 58]);
      ctx.beginPath();
      ctx.arc(tr.x + sway, tr.y - 30 * tr.size, 26 * tr.size, 0, Math.PI * 2);
      ctx.arc(tr.x + sway - 18 * tr.size, tr.y - 14 * tr.size, 18 * tr.size, 0, Math.PI * 2);
      ctx.arc(tr.x + sway + 18 * tr.size, tr.y - 14 * tr.size, 18 * tr.size, 0, Math.PI * 2);
      ctx.fill();
    }
    drawHpPips(ctx, tr);
  }

  // --- wolves ---
  for (const w of wolves) drawWolf(ctx, w, light, t);

  // --- the survivor ---
  drawPlayer(ctx, player, light, t, game);

  // --- gather progress ring over the target resource ---
  if (player.gatherTarget && player.gatherProgress > 0) {
    const g = player.gatherTarget;
    ctx.strokeStyle = '#ffe9b0';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(g.x, g.y - 34, 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (player.gatherProgress / 0.8));
    ctx.stroke();
  }

  // --- axe swing arc ---
  if (player.swing > 0) {
    const k = 1 - player.swing / 0.28;
    ctx.strokeStyle = 'rgba(255, 240, 200, ' + (0.9 - k * 0.7) + ')';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(player.x, player.y, 52 + k * 26, player.face - 1.2 + k * 1.4, player.face + 0.4 + k * 1.4);
    ctx.stroke();
  }

  ctx.restore();

  // --- night darkness + firelight, drawn over the world in screen space ---
  drawLighting(ctx, game, W, H, cam, light);

  // --- rain streaks and cloud shade ---
  if (world.raining) drawRain(ctx, W, H, t);
  drawCloudShade(ctx, game, W, H, cam);
}

function drawHpPips(ctx, r) {
  if (r.hp >= r.maxHp) return;
  ctx.fillStyle = 'rgba(255, 233, 176, 0.9)';
  for (let i = 0; i < r.hp; i++) ctx.fillRect(r.x - 12 + i * 9, r.y - 52, 7, 5);
}

function drawStump(ctx, tr, light) {
  ctx.fillStyle = groundColor(light.level, [110, 82, 52]);
  ctx.beginPath();
  ctx.ellipse(tr.x, tr.y + 4, 12 * tr.size, 7 * tr.size, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawCampfire(ctx, b, light, t) {
  // Stone ring
  ctx.fillStyle = groundColor(light.level, [140, 140, 140]);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(b.x + Math.cos(a) * 24, b.y + Math.sin(a) * 14, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Log teepee
  ctx.strokeStyle = groundColor(light.level, [94, 66, 40]);
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(b.x - 12, b.y + 8); ctx.lineTo(b.x + 4, b.y - 10);
  ctx.moveTo(b.x + 12, b.y + 8); ctx.lineTo(b.x - 4, b.y - 10);
  ctx.stroke();
  // Flame, flickering
  const f = 1 + Math.sin(t * 9 + b.flicker) * 0.18 + Math.sin(t * 23 + b.flicker * 2) * 0.08;
  ctx.fillStyle = '#ff9d2e';
  ctx.beginPath();
  ctx.ellipse(b.x, b.y - 14, 10 * f, 16 * f, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath();
  ctx.ellipse(b.x, b.y - 10, 5.5 * f, 9 * f, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawShelter(ctx, b, light) {
  ctx.fillStyle = groundColor(light.level, [120, 86, 52]);
  ctx.beginPath();
  ctx.moveTo(b.x - 44, b.y + 18);
  ctx.lineTo(b.x - 30, b.y - 30);
  ctx.lineTo(b.x + 40, b.y - 30);
  ctx.lineTo(b.x + 44, b.y + 18);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = groundColor(light.level, [74, 128, 58]);
  ctx.beginPath();
  ctx.moveTo(b.x - 46, b.y - 28);
  ctx.lineTo(b.x - 28, b.y - 44);
  ctx.lineTo(b.x + 42, b.y - 44);
  ctx.lineTo(b.x + 46, b.y - 28);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(b.x - 26, b.y - 8, 52, 26);
}

function drawSpikes(ctx, b, light) {
  ctx.strokeStyle = groundColor(light.level, [150, 116, 70]);
  ctx.lineWidth = 4;
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.moveTo(b.x + i * 16, b.y + 10);
    ctx.lineTo(b.x + i * 16 + 6, b.y - 22);
    ctx.stroke();
  }
}

function drawWolf(ctx, w, light, t) {
  const bob = Math.sin(t * 8 + w.x * 0.05) * 2;
  ctx.save();
  ctx.translate(w.x, w.y + bob * 0.4);
  // Wolves must stay readable at night: floor the body brightness so the
  // grey coat never sinks into the dark ground (never below ~rgb(90,95,105)).
  const d = 0.35 + light.level * 0.65;
  const body = w.flash > 0 ? '#d8d8d8' : 'rgb(' +
    Math.max(90, Math.floor(104 * d)) + ',' +
    Math.max(95, Math.floor(108 * d)) + ',' +
    Math.max(105, Math.floor(118 * d)) + ')';
  ctx.fillStyle = body;
  // Body and head, facing the player is implied by the ear tufts.
  // A dark outline keeps the silhouette legible against night ground.
  ctx.strokeStyle = 'rgba(12, 14, 18, 0.9)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(0, 0, 25, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(24, -5, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Ears
  ctx.beginPath();
  ctx.moveTo(17, -14); ctx.lineTo(20, -26); ctx.lineTo(26, -14);
  ctx.moveTo(28, -14); ctx.lineTo(33, -25); ctx.lineTo(37, -13);
  ctx.fill();
  // Tail
  ctx.strokeStyle = body;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(-23, -2);
  ctx.quadraticCurveTo(-36, -10 + bob, -34, 2);
  ctx.stroke();
  // Legs
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-12, 10); ctx.lineTo(-12, 19 + bob);
  ctx.moveTo(12, 10); ctx.lineTo(12, 19 - bob);
  ctx.stroke();
  // Eyes: larger and red at night so the threat reads at small scale.
  const nightEyes = light.level < 0.5;
  ctx.fillStyle = nightEyes ? '#ff5a3c' : '#2a2118';
  const eyeR = nightEyes ? 3.5 : 2.5;
  ctx.beginPath();
  ctx.arc(28, -7, eyeR, 0, Math.PI * 2);
  ctx.arc(33, -7, eyeR, 0, Math.PI * 2);
  ctx.fill();
  // Health bar when hurt
  if (w.hp < w.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(-18, -34, 36, 5);
    ctx.fillStyle = '#c0392b';
    ctx.fillRect(-18, -34, 36 * (w.hp / w.maxHp), 5);
  }
  ctx.restore();
}

function drawPlayer(ctx, p, light, t, game) {
  ctx.save();
  ctx.translate(p.x, p.y);
  const walking = Math.abs(Math.sin(p.steps));
  const bob = walking * 1.5;
  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(0, 12, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak (forest green, hooded survivor)
  ctx.fillStyle = p.hurtFlash > 0 ? '#c0392b' : groundColor(light.level, [58, 110, 68]);
  ctx.beginPath();
  ctx.moveTo(0, -16 + bob * 0.3);
  ctx.quadraticCurveTo(13, -6, 12, 10);
  ctx.lineTo(-12, 10);
  ctx.quadraticCurveTo(-13, -6, 0, -16 + bob * 0.3);
  ctx.fill();
  // Hood + face
  ctx.fillStyle = groundColor(light.level, [46, 90, 56]);
  ctx.beginPath();
  ctx.arc(0, -14 + bob * 0.3, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2c89b';
  ctx.beginPath();
  ctx.arc(Math.cos(p.face) * 3, -14 + bob * 0.3 + Math.sin(p.face) * 3, 6.5, 0, Math.PI * 2);
  ctx.fill();
  // Axe in hand, pointing where the player faces
  ctx.save();
  ctx.rotate(p.face);
  ctx.translate(10, 6);
  ctx.strokeStyle = groundColor(light.level, [120, 88, 54]);
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(16, 0);
  ctx.stroke();
  ctx.fillStyle = '#c8ccd2';
  ctx.beginPath();
  ctx.moveTo(16, -6); ctx.lineTo(24, 0); ctx.lineTo(16, 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // Torch glow handled by the lighting pass; small flame sprite here.
  if (p.torchOn) {
    ctx.fillStyle = '#ff9d2e';
    ctx.beginPath();
    ctx.arc(-14, -4, 5 + Math.sin(t * 11) * 1.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawLighting(ctx, game, W, H, cam, light) {
  const { world, player, buildings } = game;
  if (light.level > 0.92 && !world.raining) return; // full day: no darkness
  if (!darkCanvas) {
    darkCanvas = document.createElement('canvas');
    darkCtx = darkCanvas.getContext('2d');
  }
  if (darkCanvas.width !== W || darkCanvas.height !== H) {
    darkCanvas.width = W;
    darkCanvas.height = H;
  }
  const dctx = darkCtx;
  dctx.clearRect(0, 0, W, H);
  const darkness = (1 - light.level) * 0.82;
  dctx.fillStyle = 'rgba(8, 10, 34, ' + darkness.toFixed(3) + ')';
  dctx.fillRect(0, 0, W, H);
  // Cut holes of light: campfires, torch, player, dawn glow.
  dctx.globalCompositeOperation = 'destination-out';
  function hole(wx, wy, r, strength) {
    const sx = wx - cam.x, sy = wy - cam.y;
    const g = dctx.createRadialGradient(sx, sy, 8, sx, sy, r);
    g.addColorStop(0, 'rgba(0,0,0,' + strength + ')');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    dctx.fillStyle = g;
    dctx.beginPath();
    dctx.arc(sx, sy, r, 0, Math.PI * 2);
    dctx.fill();
  }
  for (const b of buildings) {
    if (b.kind === 'campfire') hole(b.x, b.y, 250 + Math.sin(game.elapsed * 7 + b.flicker) * 14, 0.95);
  }
  if (player.torchOn) hole(player.x, player.y, 150, 0.9);
  hole(player.x, player.y, 90, 0.55); // the survivor is always faintly visible
  dctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(darkCanvas, 0, 0);
}

function drawRain(ctx, W, H, t) {
  ctx.save();
  ctx.strokeStyle = 'rgba(180, 200, 235, 0.4)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < 70; i++) {
    const x = ((i * 173 + t * 420) % (W + 40)) - 20;
    const y = ((i * 97 + t * 620) % (H + 40)) - 20;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 6, y + 16);
  }
  ctx.stroke();
  ctx.restore();
}

function drawCloudShade(ctx, game, W, H, cam) {
  ctx.save();
  ctx.fillStyle = 'rgba(20, 30, 50, 0.10)';
  for (const c of game.world.clouds) {
    const sx = c.x - cam.x, sy = c.y - cam.y;
    if (sx < -c.r || sx > W + c.r || sy < -c.r || sy > H + c.r) continue;
    ctx.beginPath();
    ctx.ellipse(sx, sy, c.r, c.r * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
