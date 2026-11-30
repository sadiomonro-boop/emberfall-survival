// main.js — the game itself: loop, input, states and the survival rules.
// One clear job: wire the modules together and run the game.

import { makeWorld, updateWorld, daylight, isNight, WORLD_W, WORLD_H, clamp } from './world.js';
import { makePlayer, updatePlayer, swingAxe, eatBerry, eatMeat, hurtPlayer, playerDead } from './player.js';
import { updateWolves, spawnWolf, wolvesForNight, damageWolf } from './creatures.js';
import { recipeByKey, tryBuild, spikesDamage, cookNearFire } from './crafting.js';
import { drawWorld } from './render.js';
import { makeHud, drawHud, pushMessage } from './hud.js';
import { makeSound, playChop, playMine, playPick, playEat, playBuild, playBite, playWolfDown, playHowl, playDawn, playClick, unlockAudio, toggleMute } from './sound.js';
import { readShotPreset, applyShotPreset } from './shots.js';

const VIEW_W = 1280;
const VIEW_H = 720;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const game = {
  state: 'title',        // title | playing | paused | over
  world: makeWorld(20261130),
  player: makePlayer(),
  wolves: [],
  buildings: [],
  hud: makeHud(),
  sound: makeSound(),
  elapsed: 0,
  spawnTimer: 0,
  nightSpawned: 0,
  shotMode: null,
  frozen: false,
  overReason: '',
};

const input = {
  up: false, down: false, left: false, right: false,
  gather: false, mouseWorldX: 1200, mouseWorldY: 820,
};

const cam = { x: 0, y: 0 };

// --- input ---------------------------------------------------------------
// Keys are matched by e.code (physical key), not e.key (typed character),
// so gathering works whether or not Caps Lock or a layout remaps letters.
const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  KeyE: 'gather',
};

window.addEventListener('keydown', (e) => {
  if (KEYMAP[e.code]) { input[KEYMAP[e.code]] = true; e.preventDefault(); }
  if (e.code === 'Space') { e.preventDefault(); doSwing(); }
  if (e.code === 'KeyQ') doEat();
  if (e.code === 'KeyC') doCook();
  if (e.code === 'KeyM') {
    const muted = toggleMute(game.sound);
    pushMessage(game.hud, muted ? 'Sound off' : 'Sound on');
  }
  if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
  if (e.code === 'Enter' || e.code === 'Space') {
    if (game.state === 'title') startGame();
    else if (game.state === 'over') restartGame();
  }
  const recipe = recipeByKey(e.key);
  if (recipe && game.state === 'playing') doBuild(recipe);
});
window.addEventListener('keyup', (e) => {
  if (KEYMAP[e.code]) input[KEYMAP[e.code]] = false;
});

canvas.addEventListener('mousemove', (e) => {
  const r = canvas.getBoundingClientRect();
  const sx = (e.clientX - r.left) * (VIEW_W / r.width);
  const sy = (e.clientY - r.top) * (VIEW_H / r.height);
  input.mouseWorldX = sx + cam.x;
  input.mouseWorldY = sy + cam.y;
});
canvas.addEventListener('mousedown', (e) => {
  if (game.state === 'title') { startGame(); return; }
  if (game.state === 'over') { restartGame(); return; }
  if (game.state !== 'playing') return;
  const r = canvas.getBoundingClientRect();
  const sx = (e.clientX - r.left) * (VIEW_W / r.width);
  const sy = (e.clientY - r.top) * (VIEW_H / r.height);
  input.mouseWorldX = sx + cam.x;
  input.mouseWorldY = sy + cam.y;
  doSwing();
});
document.getElementById('startBtn').addEventListener('click', () => startGame());
document.getElementById('restartBtn').addEventListener('click', () => restartGame());
document.getElementById('resumeBtn').addEventListener('click', () => togglePause());

// --- actions ---------------------------------------------------------------
function doSwing() {
  if (game.state !== 'playing') return;
  // Aim the swing at the mouse right now, not at the previous frame's aim.
  game.player.face = Math.atan2(input.mouseWorldY - game.player.y, input.mouseWorldX - game.player.x);
  const hit = swingAxe(game.player, game.wolves, game.world);
  playChop(game.sound);
  for (const w of hit) {
    if (damageWolf(w, 14)) {
      game.player.meat += 1;
      game.player.kills += 1;
      pushMessage(game.hud, 'Wolf driven off — +1 raw meat');
      playWolfDown(game.sound);
    }
  }
  game.wolves = game.wolves.filter(w => w.hp > 0);
}

function doEat() {
  if (game.state !== 'playing') return;
  if (eatBerry(game.player)) {
    pushMessage(game.hud, 'Ate berries — hunger restored');
    playEat(game.sound);
  } else if (eatMeat(game.player)) {
    pushMessage(game.hud, 'Ate raw meat — better cooked at a fire');
    playEat(game.sound);
  } else {
    pushMessage(game.hud, 'Nothing to eat — pick berries from bushes');
  }
}

function doCook() {
  if (game.state !== 'playing') return;
  const r = cookNearFire(game.player, game.buildings);
  if (r.ok) {
    pushMessage(game.hud, 'Cooked meat at the campfire — a real meal');
    playEat(game.sound);
  } else {
    pushMessage(game.hud, r.reason);
  }
}

function doBuild(recipe) {
  const r = tryBuild(game.player, recipe, game.buildings, game.world);
  if (!r.ok) { pushMessage(game.hud, 'Cannot build: ' + r.reason); return; }
  if (r.built) {
    pushMessage(game.hud, 'Built a ' + recipe.name + ' — ' + recipe.hint);
    playBuild(game.sound);
  } else if (r.toggled !== undefined) {
    pushMessage(game.hud, game.player.torchOn ? 'Torch lit' : 'Torch doused');
  }
}

function startGame() {
  game.state = 'playing';
  unlockAudio(game.sound);
  playClick(game.sound);
  document.getElementById('titleScreen').classList.add('hidden');
  document.getElementById('overScreen').classList.add('hidden');
  pushMessage(game.hud, 'Day 1 — gather wood and stone before dark');
  pushMessage(game.hud, 'Wolves hunt at night. Build a campfire (key 1).');
}

function restartGame() {
  game.world = makeWorld(20261130 + game.world.day);
  game.player = makePlayer();
  game.wolves = [];
  game.buildings = [];
  game.hud = makeHud();
  game.nightSpawned = 0;
  game.spawnTimer = 0;
  game.frozen = false;
  game.state = 'playing';
  document.getElementById('overScreen').classList.add('hidden');
  document.getElementById('titleScreen').classList.add('hidden');
  pushMessage(game.hud, 'A new dawn — survive as many days as you can');
}

function togglePause() {
  if (game.state === 'playing') {
    game.state = 'paused';
    document.getElementById('pauseScreen').classList.remove('hidden');
  } else if (game.state === 'paused') {
    game.state = 'playing';
    document.getElementById('pauseScreen').classList.add('hidden');
  }
}

function endGame(reason) {
  game.state = 'over';
  game.overReason = reason;
  const el = document.getElementById('overStats');
  el.textContent = 'You survived ' + (game.world.day - 1) + ' day' + (game.world.day - 1 === 1 ? '' : 's') +
    ' · ' + game.player.gathered + ' gathered · ' + game.player.kills + ' wolves driven off · ' +
    game.buildings.length + ' built';
  document.getElementById('overScreen').classList.remove('hidden');
}

// --- events from the simulation -------------------------------------------
function handleEvents(events) {
  for (const ev of events) {
    if (ev.type === 'chop') playChop(game.sound);
    else if (ev.type === 'mine') playMine(game.sound);
    else if (ev.type === 'pick') playPick(game.sound);
    else if (ev.type === 'felled') {
      if (ev.kind === 'tree') pushMessage(game.hud, 'Pine felled — +2 wood');
      if (ev.kind === 'rock') pushMessage(game.hud, 'Rock broken — +2 stone');
      if (ev.kind === 'bush') pushMessage(game.hud, 'Bush picked clean');
    } else if (ev.type === 'starving') {
      // Throttle: the message list already caps at 4.
      if (game.hud.messages[0] !== 'You are starving!') pushMessage(game.hud, 'You are starving!');
    } else if (ev.type === 'wolfBite') {
      playBite(game.sound);
      const dead = hurtPlayer(game.player, ev.damage);
      pushMessage(game.hud, 'A wolf bites you! (-' + ev.damage + ' health)');
      if (dead) endGame('torn apart by wolves');
    }
  }
}

// --- the loop ---------------------------------------------------------------
let lastT = performance.now();

function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  game.elapsed += dt;

  if (game.state === 'playing' && !game.frozen) {
    const events = [];
    const prevPhase = daylight(game.world).phase;
    updateWorld(game.world, dt, (day) => {
      pushMessage(game.hud, 'Dawn of day ' + day + ' — you survived the night');
      playDawn(game.sound);
      game.nightSpawned = 0;
    });
    updatePlayer(game.player, input, game.world, game.buildings, dt, events);
    game.wolves = updateWolves(game.wolves, game.player, game.buildings, game.world, dt, events);
    const spiked = spikesDamage(game.wolves, game.buildings, dt);
    for (const w of spiked) {
      game.player.meat += 1;
      game.player.kills += 1;
      pushMessage(game.hud, 'A wolf died on your spikes — +1 raw meat');
      playWolfDown(game.sound);
    }
    game.wolves = game.wolves.filter(w => w.hp > 0);

    // Night spawning: wolves arrive in waves while it is dark.
    const phase = daylight(game.world).phase;
    if (isNight(game.world)) {
      game.spawnTimer -= dt;
      const want = wolvesForNight(game.world.day);
      if (game.nightSpawned < want && game.spawnTimer <= 0) {
        const w = spawnWolf(game.world, game.player, game.world.day);
        game.wolves.push(w);
        game.nightSpawned += 1;
        game.spawnTimer = 9;
        if (game.nightSpawned === 1) {
          pushMessage(game.hud, 'Howls in the dark — wolves are coming');
          playHowl(game.sound);
        }
      }
    }
    if (prevPhase !== 'night' && phase === 'night' && game.nightSpawned === 0) {
      pushMessage(game.hud, 'Night falls — stay near your fire');
    }

    handleEvents(events);
    if (playerDead(game.player) && game.state === 'playing') {
      endGame(game.player.hunger <= 0 ? 'starved in the wild' : 'torn apart by wolves');
    }

    if (game.hud.messageT > 0) game.hud.messageT -= dt;
  }

  // Camera follows the survivor, clamped to the world.
  cam.x = clamp(game.player.x - VIEW_W / 2, 0, WORLD_W - VIEW_W);
  cam.y = clamp(game.player.y - VIEW_H / 2, 0, WORLD_H - VIEW_H);

  drawWorld(ctx, game, VIEW_W, VIEW_H, cam);
  if (game.state === 'playing' || game.state === 'paused') {
    drawHud(ctx, game, VIEW_W, VIEW_H);
  }
  requestAnimationFrame(frame);
}

// --- boot -------------------------------------------------------------------
// Debug handle for play-testing: lets a test driver read live game state.
// It changes nothing about the game itself.
window.__emberfall = game;

const preset = readShotPreset();
if (preset) {
  applyShotPreset(game, preset);
  document.getElementById('titleScreen').classList.add('hidden');
  pushMessage(game.hud, 'Emberfall — survive the long night');
} else {
  // Title screen shows the world behind it: a slow camera drift.
  game.world.time = 0.14;
}
requestAnimationFrame(frame);
