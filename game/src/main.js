// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps, and the renderer paints what is there. The game moves
// between four screens: title, level select, play and level complete.
// ?seed=N fixes the random stream. ?shot=start|build|play|win (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.

import { BEST_KEY, FIELD, STEP, STARS_KEY, TOOLS } from './config.js';
import { createRandom } from './random.js';
import { createWorld, MODE_BUILD } from './world.js';
import { LEVELS } from './levels.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_LEVELS, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';
import { createSound } from './sound.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const sound = createSound();

function readBest() {
  try { return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0; }
  catch { return 0; }
}
function saveBest(value) {
  try { window.localStorage.setItem(BEST_KEY, String(value)); } catch { /* private windows */ }
}
function readStars() {
  try { return JSON.parse(window.localStorage.getItem(STARS_KEY) ?? '[]'); }
  catch { return []; }
}
function saveStars() {
  try { window.localStorage.setItem(STARS_KEY, JSON.stringify(world.state.levelStars)); } catch { /* best effort */ }
}

const savedStars = readStars();
if (Array.isArray(savedStars)) {
  savedStars.forEach((s, i) => { if (typeof s === 'number' && world.state.levelStars[i] !== undefined) world.state.levelStars[i] = s; });
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, {
      tool: scene.tool || 'plank', ghost: scene.ghost || null, dragBody: null,
      best: scene.best, time: 1.2,
    });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (px, py, cw, ch) => renderer.toField(px, py, cw, ch));
  let screen = SCREEN_TITLE;
  let best = readBest();
  let tool = 'plank';
  let dragBody = null;
  let dragOffX = 0, dragOffY = 0;
  let accumulator = 0;
  let last = performance.now();
  let time = 0;
  let winAnnounced = false;

  // Debug handle for automated playtests (not part of the game UI).
  window.__tumble = {
    world, get screen() { return screen; },
    get tool() { return tool; },
    loadLevel(i) { world.loadLevel(i); screen = SCREEN_PLAY; },
  };

  function announce(message) { status.textContent = message; }

  function openLevel(i) {
    world.loadLevel(i);
    screen = SCREEN_PLAY;
    winAnnounced = false;
    announce(`${world.state.level.name}. ${world.state.level.hint}`);
  }

  function nextLevel() {
    openLevel((world.state.levelIndex + 1) % LEVELS.length);
  }

  function inRect(x, y, r) { return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; }

  function handleFieldClick(x, y, right) {
    if (world.state.mode !== MODE_BUILD) return;
    if (right) {
      if (world.deleteAt(x, y)) sound.erase();
      return;
    }
    if (tool === 'erase') {
      if (world.deleteAt(x, y)) sound.erase();
      return;
    }
    if (tool === 'bolt' || tool === 'rope') {
      if (world.linkClick(tool, x, y)) sound.click();
      return;
    }
    if (tool === 'select') {
      const body = world.pickAt(x, y);
      if (body) { dragBody = body; dragOffX = body.x - x; dragOffY = body.y - y; }
      return;
    }
    if (world.placePart(tool, x, y)) sound.place();
  }

  function handleClicks() {
    const { clicked, rightClicked } = input.takeClicks();
    const m = input.mouse;
    if (!clicked && !rightClicked) return;
    sound.unlock();
    const x = m.x, y = m.y;
    if (screen === SCREEN_TITLE) {
      if (clicked) screen = SCREEN_LEVELS;
      return;
    }
    if (screen === SCREEN_LEVELS) {
      if (clicked) {
        for (const c of renderer.hit.cards) {
          if (inRect(x, y, c)) { sound.click(); openLevel(c.index); return; }
        }
      }
      return;
    }
    if (screen === SCREEN_WIN) {
      if (clicked) {
        for (const b of renderer.hit.winButtons) {
          if (inRect(x, y, b)) {
            sound.click();
            if (b.id === 'next') nextLevel();
            else if (b.id === 'replay') openLevel(world.state.levelIndex);
            else if (b.id === 'levels') screen = SCREEN_LEVELS;
            return;
          }
        }
      }
      return;
    }
    // SCREEN_PLAY: HUD buttons first, then the toolbar, then the field.
    for (const b of renderer.hit.hud) {
      if (inRect(x, y, b)) {
        sound.click();
        if (b.id === 'run') world.toggleRun();
        else if (b.id === 'reset') { world.resetLevel(); announce('Level reset.'); }
        else if (b.id === 'levels') { if (world.state.mode !== MODE_BUILD) world.toggleRun(); screen = SCREEN_LEVELS; }
        else if (b.id === 'mute') { const muted = sound.toggleMute(); announce(muted ? 'Sound off.' : 'Sound on.'); }
        return;
      }
    }
    for (const t of renderer.hit.toolbar) {
      if (inRect(x, y, t)) {
        tool = t.id;
        world.state.pendingLink = null;
        sound.click();
        return;
      }
    }
    // Clicks that missed every toolbar button fall through to the field,
    // even below the toolbar's top edge: the ground (y 640-720) lives
    // partly under the toolbar, and a bolt to a cliff must be clickable
    // there (y 656-660 used to be a dead strip). placePart still rejects
    // y past the ground, so nothing can be built under the toolbar.
    if (y < FIELD.height) handleFieldClick(x, y, rightClicked);
  }

  function handleKeys() {
    const pressed = input.takePressed();
    for (const code of pressed) {
      if (code === 'Escape') {
        if (screen === SCREEN_PLAY) { if (world.state.mode !== MODE_BUILD) world.toggleRun(); screen = SCREEN_LEVELS; }
        else if (screen === SCREEN_LEVELS) screen = SCREEN_TITLE;
        else if (screen === SCREEN_WIN) screen = SCREEN_LEVELS;
        continue;
      }
      if (screen !== SCREEN_PLAY && screen !== SCREEN_WIN) continue;
      if (screen === SCREEN_WIN) {
        if (code === 'KeyN') nextLevel();
        else if (code === 'KeyR') openLevel(world.state.levelIndex);
        continue;
      }
      const toolHit = TOOLS.find((t) => `Digit${t.key}` === code || (t.key === 'X' && code === 'KeyX'));
      if (toolHit) { tool = toolHit.id; world.state.pendingLink = null; sound.click(); continue; }
      if (code === 'KeyR') {
        if (world.state.mode === MODE_BUILD) {
          // Full circle in 7.5° steps: negative angles are reachable, so a
          // rocket can tilt either way and the win windows of L2/L5 sit on
          // the R grid instead of between its steps.
          world.state.rotation += Math.PI / 24;
          if (world.state.rotation >= Math.PI) world.state.rotation -= 2 * Math.PI;
        } else world.resetLevel();
        continue;
      }
      if (code === 'KeyQ' && world.state.mode === MODE_BUILD) {
        world.state.rotation -= Math.PI / 24;
        if (world.state.rotation < -Math.PI) world.state.rotation += 2 * Math.PI;
        continue;
      }
      if (code === 'KeyC' && world.state.mode === MODE_BUILD) { world.clearParts(); announce('Cleared.'); continue; }
      if (code === 'KeyN') { nextLevel(); continue; }
      if (code === 'KeyM') { sound.toggleMute(); continue; }
    }
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM) {
      sound.unlock();
      if (screen === SCREEN_TITLE) screen = SCREEN_LEVELS;
      else if (screen === SCREEN_LEVELS) openLevel(world.state.levelIndex);
      else if (screen === SCREEN_WIN) nextLevel();
      else if (screen === SCREEN_PLAY) world.toggleRun();
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) world.toggleRun();
    }
  }

  function ghost() {
    if (world.state.mode !== MODE_BUILD || screen !== SCREEN_PLAY) return null;
    const m = input.mouse;
    const valid = m.y < FIELD.height - 64 && m.y > 50 && m.x > 20 && m.x < FIELD.width - 20;
    return { x: m.x, y: m.y, angle: world.state.rotation, valid };
  }

  function frame(now) {
    requestAnimationFrame(frame);
    time += Math.min((now - last) / 1000, MAX_FRAME);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    accumulator += dt;
    handleKeys();
    handleClicks();
    // Dragging with the Move tool, build mode only.
    if (dragBody) {
      if (input.mouse.down && world.state.mode === MODE_BUILD) {
        dragBody.x = input.mouse.x + dragOffX;
        dragBody.y = input.mouse.y + dragOffY;
        dragBody.vx = 0; dragBody.vy = 0; dragBody.av = 0;
      } else dragBody = null;
    }
    while (accumulator >= STEP) {
      const events = world.step(STEP);
      for (const e of events) {
        if (e.type === 'impact') sound.impact(e.hard);
        else if (e.type === 'explode') sound.explode();
      }
      accumulator -= STEP;
    }
    if (world.state.won && screen === SCREEN_PLAY) {
      screen = SCREEN_WIN;
      if (!winAnnounced) {
        winAnnounced = true;
        sound.win();
        saveStars();
        if (world.state.score > best) { best = world.state.score; saveBest(best); }
        announce(`Level complete! ${world.state.winInfo.stars} stars, +${world.state.winInfo.gained} points.`);
      }
    }
    renderer.draw(world, screen, {
      tool, ghost: ghost(), dragBody,
      best, time,
    });
  }

  announce('Tumbleworks. Press Space or click to play.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
