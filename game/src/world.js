// Tumbleworks world: the level state, the build actions, the goals and the
// score. It owns the physics instance, the particles and the win checks, but
// draws nothing and reads no input: main.js drives it, render.js paints it.

import { FIELD, MAX_PARTS, PART_DEFS } from './config.js';
import { createBody, createPhysics } from './physics.js';
import { LEVELS } from './levels.js';

export const MODE_BUILD = 'build';
export const MODE_RUN = 'run';

export function createWorld(random) {
  const physics = createPhysics();
  const state = {
    levelIndex: 0,
    level: LEVELS[0],
    mode: MODE_BUILD,
    running: false,
    won: false,
    winInfo: null,
    partsUsed: 0,
    runTime: 0,
    score: 0,
    levelScores: LEVELS.map(() => 0),
    levelStars: LEVELS.map(() => 0),
    message: '',
    messageTime: 0,
    shake: 0,
    rotation: 0,
    pendingLink: null, // { tool, body } for rope / bolt two-click tools
    particles: [],
    gravityScale: 1,
  };

  function say(message) {
    state.message = message;
    state.messageTime = 3;
  }

  function spawnParticles(x, y, count, colors, speed, life) {
    for (let i = 0; i < count; i++) {
      const a = random() * Math.PI * 2;
      const v = speed * (0.3 + random() * 0.7);
      state.particles.push({
        x, y,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.3,
        life: life * (0.5 + random() * 0.5), maxLife: life,
        color: colors[Math.floor(random() * colors.length)],
        size: 2 + random() * 4,
      });
    }
  }

  function addJointBetween(a, b, type, anchorAX, anchorAY, anchorBX, anchorBY) {
    // Anchors are the actual click points (world coords), converted to each
    // body's local frame — a bolt grips where the player clicked, so a bolt
    // at a plank's end over a cliff edge carries vertically instead of
    // pulling sideways from the body's centre.
    const toLocal = (body, x, y) => {
      const c = Math.cos(-body.angle), s = Math.sin(-body.angle);
      const dx = x - body.x, dy = y - body.y;
      return { x: dx * c - dy * s, y: dx * s + dy * c };
    };
    const la = (anchorAX !== undefined && anchorAY !== undefined)
      ? toLocal(a, anchorAX, anchorAY) : { x: 0, y: 0 };
    const lb = (anchorBX !== undefined && anchorBY !== undefined)
      ? toLocal(b, anchorBX, anchorBY) : { x: 0, y: 0 };
    const toWorld = (body, l) => {
      const c = Math.cos(body.angle), s = Math.sin(body.angle);
      return { x: body.x + l.x * c - l.y * s, y: body.y + l.x * s + l.y * c };
    };
    if (type === 'rope') {
      const wa = toWorld(a, la), wb = toWorld(b, lb);
      const rest = Math.hypot(wb.x - wa.x, wb.y - wa.y);
      physics.addJoint({ type: 'rope', a, b, ax: la.x, ay: la.y, bx: lb.x, by: lb.y, restLength: rest, k: 4000, damping: 100, maxForce: 30000 });
      return;
    }
    // Pin (axle): a single centre spring. It holds two bodies together but
    // applies its force at their centres, so it transmits no torque — a
    // wheel pinned to a cart spins freely instead of winding the cart over
    // (a weld would lock the wheel's spin and flip the whole assembly).
    if (type === 'pin') {
      const wa = toWorld(a, la), wb = toWorld(b, lb);
      const rest = Math.hypot(wb.x - wa.x, wb.y - wa.y);
      physics.addJoint({ type: 'pin', a, b, ax: la.x, ay: la.y, bx: lb.x, by: lb.y, restLength: rest, k: 6000, damping: 300, maxForce: 30000 });
      return;
    }
    // line, so the weld holds the angle AND resists shear: parallel springs
    // only hold rotation, and a horizontal weld then sags under a vertical
    // load (a bridge middle plank dropped 30+ px). Diagonal springs carry
    // a vertical load first-order, so a bolted bridge stays flat.
    const wa = toWorld(a, la), wb = toWorld(b, lb);
    const axw = wa.x, ayw = wa.y, bxw = wb.x, byw = wb.y;
    const dx = bxw - axw, dy = byw - ayw;
    const len = Math.hypot(dx, dy) || 1;
    const px = (-dy / len) * 16, py = (dx / len) * 16;
    for (const [sa, sb] of [[1, -1], [-1, 1]]) {
      const oax = toLocal(a, axw + px * sa, ayw + py * sa), obx = toLocal(b, bxw + px * sb, byw + py * sb);
      const rest = Math.hypot((bxw + px * sb) - (axw + px * sa), (byw + py * sb) - (ayw + py * sa));
      physics.addJoint({ type: 'weld', a, b, ax: oax.x, ay: oax.y, bx: obx.x, by: obx.y, restLength: rest, k: 6000, damping: 300, maxForce: 30000 });
    }
  }

  function loadLevel(index) {
    state.levelIndex = index;
    state.level = LEVELS[index];
    state.mode = MODE_BUILD;
    state.running = false;
    state.won = false;
    state.winInfo = null;
    state.partsUsed = 0;
    state.runTime = 0;
    state.rotation = 0;
    state.pendingLink = null;
    state.particles.length = 0;
    state.shake = 0;
    state.towerTotal = state.level.spawns.filter((s) => s.label === 'tower').length;
    physics.bodies.length = 0;
    physics.joints.length = 0;
    for (const s of state.level.statics) {
      physics.addBody(createBody({
        shape: s.shape, kind: 'static', static: true,
        x: s.x, y: s.y, w: s.w, h: s.h, r: s.r || 0,
        angle: s.angle || 0, color: s.color, mass: 0,
      }));
    }
    const spawned = [];
    for (const s of state.level.spawns) {
      const def = PART_DEFS[s.part];
      const body = createBody({
        shape: def.shape, kind: s.part, label: s.label || '',
        x: s.x, y: s.y, angle: s.angle || 0,
        w: def.w, h: def.h, r: def.r,
        mass: def.mass, rest: def.rest, fric: def.fric, color: def.color,
        thrust: s.part === 'rocket' ? 5200 : 0, fuel: s.part === 'rocket' ? 1.3 : 0,
      });
      physics.addBody(body);
      spawned.push(body);
    }
    for (const link of state.level.links) {
      if (link.type === 'rope' && link.b === -1) {
        // Rope from a fixed point in the air (the beam) to a spawned body.
        const anchor = createBody({ shape: 'circle', kind: 'anchor', static: true, x: link.ax, y: link.ay, r: 4, mass: 0, color: '#00000000' });
        physics.addBody(anchor);
        const target = spawned[link.a];
        const rest = Math.hypot(target.x - link.ax, target.y - link.ay);
        physics.addJoint({ type: 'rope', a: anchor, b: target, ax: 0, ay: 0, bx: 0, by: 0, restLength: rest, k: 4000, damping: 100, maxForce: 30000 });
      } else {
        addJointBetween(spawned[link.a], spawned[link.b], link.type);
      }
    }
    // Where the tower blocks start: a block counts as toppled when it has
    // moved well away or tipped over.
    state.towerStarts = spawned
      .filter((b) => b.label === 'tower')
      .map((b) => ({ body: b, x: b.x, y: b.y }));
    say(state.level.hint);
  }

  function pickAt(x, y, includeStatic = false) {
    // Pick the body whose shape the point is actually on (within 6 px of
    // its edge), not merely the nearest centre: a thin plank's bounding
    // circle reaches 75 px, so a click on the cliff 24 px below a plank
    // used to grab the plank instead of the cliff — a bolt to the ground
    // then welded the plank to itself and every following bolt went to
    // the wrong body.
    let best = null, bestD = Infinity;
    for (const b of physics.bodies) {
      if (b.static || b.kind === 'anchor') continue;
      let d;
      if (b.shape === 'circle') {
        d = Math.hypot(b.x - x, b.y - y) - b.r;
      } else {
        const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
        const dx = x - b.x, dy = y - b.y;
        const lx = dx * c - dy * s, ly = dx * s + dy * c;
        const ex = Math.max(Math.abs(lx) - b.w / 2, 0);
        const ey = Math.max(Math.abs(ly) - b.h / 2, 0);
        d = Math.hypot(ex, ey);
      }
      if (d < 6 && d < bestD) { best = b; bestD = d; }
    }
    if (best || !includeStatic) return best;
    // No loose part there: a bolt or rope may grip a static body instead
    // (a cliff edge, a wall), tested by the point being inside the box.
    for (const b of physics.bodies) {
      if (!b.static || b.kind === 'anchor') continue;
      if (b.shape !== 'box') continue;
      const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
      const dx = x - b.x, dy = y - b.y;
      const lx = dx * c - dy * s, ly = dx * s + dy * c;
      if (Math.abs(lx) <= b.w / 2 && Math.abs(ly) <= b.h / 2) return b;
    }
    return null;
  }

  function placePart(tool, x, y) {
    if (state.mode !== MODE_BUILD) return false;
    const def = PART_DEFS[tool];
    if (!def) return false;
    if (state.partsUsed >= MAX_PARTS) { say(`Part limit reached (${MAX_PARTS}). Erase something first.`); return false; }
    if (x < 30 || x > FIELD.width - 30 || y < 30 || y > FIELD.groundY + 6) return false;
    const body = createBody({
      shape: def.shape, kind: tool, label: tool === 'crate' ? 'cargo' : '',
      x, y, angle: tool === 'plank' || tool === 'rocket' ? state.rotation : 0,
      w: def.w, h: def.h, r: def.r,
      mass: def.mass, rest: def.rest, fric: def.fric, color: def.color,
      thrust: tool === 'rocket' ? 5200 : 0, fuel: tool === 'rocket' ? 1.3 : 0,
    });
    physics.addBody(body);
    state.partsUsed += 1;
    spawnParticles(x, y, 6, ['#ffffff', '#ffd60a'], 90, 0.4);
    return true;
  }

  function deleteAt(x, y) {
    const body = pickAt(x, y);
    if (!body) return false;
    physics.removeBody(body);
    if (state.partsUsed > 0) state.partsUsed -= 1;
    spawnParticles(body.x, body.y, 10, ['#e5534b', '#ffffff'], 140, 0.5);
    return true;
  }

  /** Second click of a rope / bolt: link the pending body to this one. */
  function linkClick(tool, x, y) {
    const body = pickAt(x, y, true);
    if (!body) { state.pendingLink = null; return false; }
    if (!state.pendingLink) {
      state.pendingLink = { tool, body, x, y };
      say(tool === 'rope' ? 'Rope: now click a second part.' : 'Bolt: now click a second part.');
      return true;
    }
    if (state.pendingLink.body === body) return false;
    if (state.pendingLink.tool !== tool) { state.pendingLink = { tool, body, x, y }; return true; }
    addJointBetween(state.pendingLink.body, body, tool, state.pendingLink.x, state.pendingLink.y, x, y);
    state.pendingLink = null;
    say(tool === 'rope' ? 'Tied with a rope.' : 'Bolted together.');
    return true;
  }

  function explode(x, y) {
    state.shake = 14;
    spawnParticles(x, y, 42, ['#ff9f1c', '#e5534b', '#ffd60a', '#6c757d'], 420, 0.9);
    for (const b of physics.bodies) {
      if (b.static) continue;
      const dx = b.x - x, dy = b.y - y;
      const dist = Math.hypot(dx, dy);
      if (dist < 260 && dist > 1) {
        const force = 900 * (1 - dist / 260);
        b.vx += (dx / dist) * force;
        b.vy += (dy / dist) * force - 180;
        b.av += (Math.random() - 0.5) * 6;
      }
    }
  }

  function checkGoal() {
    const goal = state.level.goal;
    if (!goal || state.won) return;
    if (goal.type === 'zone') {
      for (const b of physics.bodies) {
        if (b.static) continue;
        if (goal.anyBody || b.label === goal.label || b.kind === goal.label) {
          if (b.x > goal.x && b.x < goal.x + goal.w && b.y > goal.y && b.y < goal.y + goal.h) {
            winLevel(b);
            return;
          }
        }
      }
    } else if (goal.type === 'topple') {
      const starts = state.towerStarts || [];
      if (starts.length > 0 && starts.every((s) => {
        const b = s.body;
        const moved = Math.hypot(b.x - s.x, b.y - s.y);
        return moved > 50 || Math.abs(b.angle) > 0.5;
      })) {
        winLevel(starts[0].body);
      }
    }
  }

  function winLevel(body) {
    state.won = true;
    state.running = false;
    state.mode = MODE_BUILD;
    const par = state.level.par || 1;
    const stars = state.partsUsed <= par ? 3 : state.partsUsed <= par + 3 ? 2 : 1;
    const timeBonus = Math.max(0, 300 - Math.floor(state.runTime) * 5);
    const gained = 1000 + stars * 200 + timeBonus;
    if (gained > state.levelScores[state.levelIndex]) state.levelScores[state.levelIndex] = gained;
    if (stars > state.levelStars[state.levelIndex]) state.levelStars[state.levelIndex] = stars;
    state.score = state.levelScores.reduce((a, b) => a + b, 0);
    state.winInfo = { stars, gained, timeBonus, total: state.score };
    spawnParticles(body.x, body.y, 60, ['#ffd60a', '#2ec4b6', '#ffb703', '#ffffff'], 320, 1.4);
    say(`Level complete! ${stars} star${stars > 1 ? 's' : ''} — +${gained} points.`);
  }

  const bombPrevSpeed = new Map();

  function step(dt) {
    const events = [];
    if (state.messageTime > 0) state.messageTime -= dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 30);
    // Particles always drift, even while building.
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.life -= dt;
      if (p.life <= 0) { state.particles.splice(i, 1); continue; }
      p.vy += 500 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
    if (!state.running) return events;
    state.runTime += dt;
    const physEvents = [];
    const hardest = physics.step(dt, physEvents);
    for (const e of physEvents) {
      if (e.type === 'thrust') {
        const b = e.body;
        // Exhaust leaves from the rocket's tail, opposite its nose.
        const bx = b.x - Math.sin(b.angle) * 30, by = b.y + Math.cos(b.angle) * 30;
        state.particles.push({
          x: bx, y: by,
          vx: -Math.sin(b.angle) * 120 + (random() - 0.5) * 60,
          vy: Math.cos(b.angle) * 120 + (random() - 0.5) * 60,
          life: 0.35, maxLife: 0.35,
          color: random() > 0.5 ? '#ff9f1c' : '#ffd60a', size: 3 + random() * 3,
        });
      }
    }
    if (hardest > 260) events.push({ type: 'impact', hard: hardest });
    // Bombs blow up on a hard stop.
    for (const b of [...physics.bodies]) {
      if (b.kind !== 'bomb') continue;
      const speed = Math.hypot(b.vx, b.vy);
      const prev = bombPrevSpeed.get(b.id) ?? speed;
      if (prev - speed > 320 && speed < 200) {
        physics.removeBody(b);
        explode(b.x, b.y);
        events.push({ type: 'explode', x: b.x, y: b.y });
      }
      bombPrevSpeed.set(b.id, speed);
    }
    // Bodies that fall out of the yard are gone.
    for (const b of [...physics.bodies]) {
      if (!b.static && b.y > 940) physics.removeBody(b);
    }
    checkGoal();
    return events;
  }

  function toggleRun() {
    if (state.won) return;
    if (state.mode === MODE_BUILD) {
      state.mode = MODE_RUN;
      state.running = true;
      say('Running! Space pauses. R resets the level.');
    } else {
      state.mode = MODE_BUILD;
      state.running = false;
      // Freeze everything mid-air so the player can edit the build.
      for (const b of physics.bodies) { b.vx = 0; b.vy = 0; b.av = 0; }
    }
  }

  function resetLevel() {
    loadLevel(state.levelIndex);
  }

  function clearParts() {
    if (state.mode !== MODE_BUILD) return;
    loadLevel(state.levelIndex);
  }

  loadLevel(0);

  return {
    state, physics, levels: LEVELS,
    loadLevel, resetLevel, clearParts, toggleRun,
    placePart, deleteAt, linkClick, pickAt, explode, say,
    step,
    get bodies() { return physics.bodies; },
    get joints() { return physics.joints; },
  };
}
