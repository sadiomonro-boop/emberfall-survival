// hud.js — the heads-up display, drawn in the same hand-painted art as the world.
// One clear job: bars, inventory, clock, crafting hints and messages on screen.

import { daylight, clockText } from './world.js';
import { RECIPES, canAfford } from './crafting.js';

export function makeHud() {
  return { messages: [], messageT: 0 };
}

export function pushMessage(hud, text) {
  hud.messages.unshift(text);
  if (hud.messages.length > 4) hud.messages.pop();
  hud.messageT = 5;
}

// Rounded rectangle helper, used by every HUD panel.
export function panel(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, frac, fill, label, text) {
  ctx.fillStyle = 'rgba(20, 16, 10, 0.72)';
  panel(ctx, x - 2, y - 2, w + 4, h + 4, 7);
  ctx.fill();
  ctx.fillStyle = '#3a2f22';
  panel(ctx, x, y, w, h, 5);
  ctx.fill();
  ctx.fillStyle = fill;
  if (frac > 0.02) {
    panel(ctx, x, y, Math.max(8, w * frac), h, 5);
    ctx.fill();
  }
  ctx.fillStyle = '#fff8e8';
  ctx.font = 'bold 12px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.85)';
  ctx.shadowBlur = 3;
  ctx.fillText(label, x + 8, y + h / 2 + 0.5);
  if (text) {
    ctx.textAlign = 'right';
    ctx.fillText(text, x + w - 8, y + h / 2 + 0.5);
  }
  ctx.shadowBlur = 0;
}

export function drawHud(ctx, game, W, H) {
  const { player, world, hud, buildings } = game;
  const light = daylight(world);

  // --- top-left: health and hunger ---
  ctx.save();
  panel(ctx, 14, 12, 252, 66, 10);
  ctx.fillStyle = 'rgba(24, 20, 12, 0.66)';
  ctx.fill();
  bar(ctx, 24, 22, 232, 18,
    player.hp / player.maxHp,
    player.hp < 30 ? '#c0392b' : '#7fb069',
    'HEALTH', Math.ceil(player.hp) + '');
  const hungerColor = player.hunger < 25 ? '#d98e32' : '#e0a458';
  bar(ctx, 24, 48, 232, 18,
    player.hunger / player.maxHunger,
    hungerColor,
    'HUNGER', Math.ceil(player.hunger) + '');
  ctx.restore();

  // --- top-center: day, clock and phase ---
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  panel(ctx, W / 2 - 118, 12, 236, 52, 10);
  ctx.fillStyle = 'rgba(24, 20, 12, 0.66)';
  ctx.fill();
  ctx.fillStyle = '#ffe9b0';
  ctx.font = 'bold 19px Georgia, serif';
  ctx.fillText('DAY ' + world.day + '  ·  ' + clockText(world), W / 2, 30);
  ctx.fillStyle = light.phase === 'night' ? '#9fb8ff' : '#cfe8a8';
  ctx.font = '13px Georgia, serif';
  const phaseText = light.phase.toUpperCase() + (world.raining ? '  ·  RAIN' : '') +
    (game.wolves.length > 0 ? '  ·  ' + game.wolves.length + ' ' + (game.wolves.length > 1 ? 'WOLVES' : 'WOLF') + ' NEAR' : '');
  ctx.fillText(phaseText, W / 2, 51);
  ctx.restore();

  // --- top-right: inventory slots ---
  ctx.save();
  const slots = [
    { label: 'WOOD', n: player.wood, color: '#b07a3e' },
    { label: 'STONE', n: player.stone, color: '#9aa0a8' },
    { label: 'BERRY', n: player.berry, color: '#c94f6d' },
    { label: 'MEAT', n: player.meat, color: '#a8542e' },
  ];
  const slotW = 62;
  const x0 = W - 14 - slots.length * (slotW + 6);
  slots.forEach((s, i) => {
    const x = x0 + i * (slotW + 6);
    panel(ctx, x, 12, slotW, 52, 9);
    ctx.fillStyle = 'rgba(24, 20, 12, 0.66)';
    ctx.fill();
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(x + slotW / 2, 28, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff8e8';
    ctx.font = 'bold 15px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(s.n), x + slotW / 2, 47);
    ctx.font = '9px Georgia, serif';
    ctx.fillStyle = '#d8cbb2';
    ctx.fillText(s.label, x + slotW / 2, 60);
  });
  ctx.restore();

  // --- bottom: crafting bar with costs ---
  ctx.save();
  const bw = 620, bx = (W - bw) / 2, by = H - 56;
  panel(ctx, bx, by, bw, 46, 10);
  ctx.fillStyle = 'rgba(24, 20, 12, 0.66)';
  ctx.fill();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  RECIPES.forEach((r, i) => {
    const x = bx + 14 + i * 152;
    const ok = canAfford(player, r);
    ctx.fillStyle = ok ? '#ffe9b0' : '#8a7d68';
    ctx.font = 'bold 12px Georgia, serif';
    ctx.fillText('[' + r.key + '] ' + r.name, x, by + 14);
    ctx.fillStyle = ok ? '#cfe8a8' : '#8a7d68';
    ctx.font = '11px Georgia, serif';
    const cost = [];
    if (r.cost.wood) cost.push(r.cost.wood + ' wood');
    if (r.cost.stone) cost.push(r.cost.stone + ' stone');
    ctx.fillText(cost.join(' + ') || 'free', x, by + 32);
  });
  ctx.restore();

  // --- context hint line above the crafting bar ---
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = '13px Georgia, serif';
  ctx.fillStyle = '#fff3d6';
  ctx.shadowColor = 'rgba(0,0,0,0.8)';
  ctx.shadowBlur = 4;
  let hint = 'WASD move · Click / Space swing axe · E gather · Q eat berry · C cook at fire · P pause';
  let nearFire = false;
  for (const b of buildings) {
    if ((b.kind === 'campfire' || b.kind === 'shelter') &&
        Math.hypot(player.x - b.x, player.y - b.y) < 150) nearFire = true;
  }
  // A closing wolf outranks the fire's comfort: warn first.
  let wolfNear = false;
  for (const w of game.wolves) {
    if (Math.hypot(player.x - w.x, player.y - w.y) < 260) wolfNear = true;
  }
  if (wolfNear) {
    hint = 'Wolves are closing in — stay near your fire!';
  } else if (nearFire && player.hp < player.maxHp) {
    hint = 'Warm by the fire — your health is recovering';
  }
  if (player.gatherTarget) {
    const t = player.gatherTarget;
    const name = t.kind === 'tree' ? 'pine tree' : t.kind === 'rock' ? 'stone' : 'berry bush';
    hint = 'Hold E to ' + (t.kind === 'tree' ? 'chop' : t.kind === 'rock' ? 'mine' : 'pick') +
      ' the ' + name + '  —  ' + Math.max(0, t.hp) + ' left';
  }
  ctx.fillText(hint, W / 2, H - 66);
  ctx.restore();

  // --- floating messages, top-left under the bars ---
  if (hud.messageT > 0 && hud.messages.length) {
    ctx.save();
    ctx.textAlign = 'left';
    ctx.font = '13px Georgia, serif';
    hud.messages.forEach((m, i) => {
      ctx.globalAlpha = Math.max(0, Math.min(1, hud.messageT - i * 0.4));
      ctx.fillStyle = '#ffe9b0';
      ctx.shadowColor = 'rgba(0,0,0,0.9)';
      ctx.shadowBlur = 4;
      ctx.fillText(m, 22, 100 + i * 20);
    });
    ctx.restore();
  }

  // --- low health / hunger warnings ---
  if (player.hp < 30 || player.hunger <= 0) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = 'bold 16px Georgia, serif';
    ctx.fillStyle = player.hp < 30 ? '#ff6b5e' : '#ffb347';
    ctx.shadowColor = 'rgba(0,0,0,0.9)';
    ctx.shadowBlur = 6;
    const warn = player.hp < 30 ? 'YOU ARE HURT — find your campfire!' : 'STARVING — eat berries (Q) or cook meat (C)';
    ctx.fillText(warn, W / 2, 84);
    ctx.restore();
  }
}
