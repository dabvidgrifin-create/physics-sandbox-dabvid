// Tumbleworks physics: a small velocity-impulse rigid-body engine, no library.
// Bodies are circles or oriented boxes. Each fixed step runs two substeps;
// each substep integrates gravity, thrust and joint springs, then resolves
// every contact twice (impulse with restitution and friction, plus a
// positional correction). Joints are springs between anchor points: a rope
// only pulls when stretched, a weld is two stiff point springs (so it also
// holds the angle), a spring part is a soft pushy joint. Nothing here knows
// about levels, screens or drawing.

import { GRAVITY } from './config.js';

let nextId = 1;

export function createBody(def) {
  const body = {
    id: nextId++,
    shape: def.shape, // 'circle' | 'box'
    kind: def.kind || 'part',
    x: def.x, y: def.y,
    vx: 0, vy: 0,
    angle: def.angle || 0, av: 0,
    r: def.r || 0, w: def.w || 0, h: def.h || 0,
    mass: def.static ? 0 : (def.mass || 1),
    rest: def.rest ?? 0.2,
    fric: def.fric ?? 0.5,
    static: !!def.static,
    color: def.color || '#888888',
    label: def.label || '',
    thrust: def.thrust || 0,
    fuel: def.fuel ?? 0,
    exploded: false,
    sleeping: false,
  };
  body.invMass = body.static || body.mass === 0 ? 0 : 1 / body.mass;
  // Moment of inertia: disc for circles, rectangle for boxes.
  body.invInertia = body.static ? 0
    : body.shape === 'circle' ? 2 / (body.mass * body.r * body.r)
    : 12 / (body.mass * (body.w * body.w + body.h * body.h));
  return body;
}

/** The four corners of a box body, in world space. */
export function boxCorners(b) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  const hw = b.w / 2, hh = b.h / 2;
  const pts = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
  return pts.map(([px, py]) => ({ x: b.x + px * c - py * s, y: b.y + px * s + py * c }));
}

function cross(ax, ay, bx, by) { return ax * by - ay * bx; }

function applyImpulse(b, ix, iy, px, py) {
  if (b.invMass === 0) return;
  b.vx += ix * b.invMass;
  b.vy += iy * b.invMass;
  const rx = px - b.x, ry = py - b.y;
  b.av += cross(rx, ry, ix, iy) * b.invInertia;
}

function pointVelocity(b, px, py) {
  const rx = px - b.x, ry = py - b.y;
  return { x: b.vx - b.av * ry, y: b.vy + b.av * rx };
}

/** One contact: push the bodies apart and kill the approaching velocity.
 * The impulses use the effective mass at the contact point — translation
 * plus the rotation the impulse causes around each centre. Without the
 * rotational part a friction impulse is three times too strong for a ball
 * (it overshoots the spin, the next pass corrects back, and the ping-pong
 * eats all the rolling speed in a single landing). */
function resolveContact(a, b, nx, ny, pen, px, py) {
  const va = pointVelocity(a, px, py);
  const vb = pointVelocity(b, px, py);
  const rvx = vb.x - va.x, rvy = vb.y - va.y;
  const vn = rvx * nx + rvy * ny;
  const totalInv = a.invMass + b.invMass;
  if (totalInv === 0) return 0;
  // Positional correction (split by inverse mass, with a small slop).
  const slop = 0.5, percent = 0.35;
  const corr = Math.max(pen - slop, 0) * percent / totalInv;
  a.x -= nx * corr * a.invMass; a.y -= ny * corr * a.invMass;
  b.x += nx * corr * b.invMass; b.y += ny * corr * b.invMass;
  if (vn >= 0) return 0;
  const rax = px - a.x, ray = py - a.y, rbx = px - b.x, rby = py - b.y;
  const tx = -ny, ty = nx;
  // Effective inverse mass along the normal and the tangent.
  const kn = totalInv
    + cross(rax, ray, nx, ny) ** 2 * a.invInertia
    + cross(rbx, rby, nx, ny) ** 2 * b.invInertia;
  const kt = totalInv
    + cross(rax, ray, tx, ty) ** 2 * a.invInertia
    + cross(rbx, rby, tx, ty) ** 2 * b.invInertia;
  const rest = Math.max(a.rest, b.rest);
  const impulse = -(1 + (vn < -120 ? rest : 0)) * vn / kn;
  const ix = impulse * nx, iy = impulse * ny;
  applyImpulse(a, -ix, -iy, px, py);
  applyImpulse(b, ix, iy, px, py);
  // Friction, clamped to the normal impulse.
  const vt = rvx * tx + rvy * ty;
  const mu = Math.sqrt(a.fric * b.fric);
  let jt = -vt / kt;
  const maxFriction = impulse * mu;
  jt = Math.max(-maxFriction, Math.min(maxFriction, jt));
  applyImpulse(a, -jt * tx, -jt * ty, px, py);
  applyImpulse(b, jt * tx, jt * ty, px, py);
  return Math.abs(vn);
}

function collideCircleCircle(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const pen = a.r + b.r - dist;
  if (pen <= 0) return 0;
  const nx = dist > 0.001 ? dx / dist : 1, ny = dist > 0.001 ? dy / dist : 0;
  const px = a.x + nx * (a.r - pen / 2), py = a.y + ny * (a.r - pen / 2);
  return resolveContact(a, b, nx, ny, pen, px, py);
}

function collideCircleBox(circle, box) {
  const c = Math.cos(-box.angle), s = Math.sin(-box.angle);
  const dx = circle.x - box.x, dy = circle.y - box.y;
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  const hw = box.w / 2, hh = box.h / 2;
  const cx = Math.max(-hw, Math.min(hw, lx));
  const cy = Math.max(-hh, Math.min(hh, ly));
  let nx, ny, pen, px, py;
  if (lx === cx && ly === cy) {
    // Circle centre inside the box: push out along the smallest exit.
    const ex = hw - Math.abs(lx), ey = hh - Math.abs(ly);
    const cb = Math.cos(box.angle), sb = Math.sin(box.angle);
    if (ex < ey) { nx = (lx >= 0 ? 1 : -1) * cb; ny = (lx >= 0 ? 1 : -1) * sb; pen = ex + circle.r; }
    else { nx = (ly >= 0 ? 1 : -1) * sb; ny = (ly >= 0 ? -1 : 1) * cb; pen = ey + circle.r; }
    px = circle.x; py = circle.y;
  } else {
    // Step-up: a circle whose centre is above a box's top edge and which
    // only grazes the top corner should ride up onto the top face, not
    // bounce off the corner. Low steps (planks lying flat) become climbable;
    // tall obstacles (crates) still block, because the centre sits below
    // their top edge. Works for tilted boxes too: the normal is the box's
    // local up, so a ball rides onto a ramp's lower end smoothly.
    const isTopCorner = cy === -hh && Math.abs(cx) >= hw - 0.001;
    if (isTopCorner && ly < -hh && ly + circle.r > -hh) {
      const cb = Math.cos(box.angle), sb = Math.sin(box.angle);
      nx = sb; ny = -cb; // local (0,-1) rotated by the box angle
      pen = ly + circle.r + hh;
      const lx2 = Math.max(-hw, Math.min(hw, lx));
      px = box.x + (lx2 * cb + hh * sb);
      py = box.y + (lx2 * sb - hh * cb);
      return resolveContact(box, circle, nx, ny, pen, px, py);
    }
    const wx = box.x + (cx * Math.cos(box.angle) - cy * Math.sin(box.angle));
    const wy = box.y + (cx * Math.sin(box.angle) + cy * Math.cos(box.angle));
    const ddx = circle.x - wx, ddy = circle.y - wy;
    const dist = Math.hypot(ddx, ddy);
    pen = circle.r - dist;
    if (pen <= 0) return 0;
    nx = dist > 0.001 ? ddx / dist : 0; ny = dist > 0.001 ? ddy / dist : -1;
    px = wx; py = wy;
  }
  return resolveContact(box, circle, nx, ny, pen, px, py);
}

function project(corners, ax, ay) {
  let min = Infinity, max = -Infinity;
  for (const p of corners) {
    const d = p.x * ax + p.y * ay;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return { min, max };
}

function collideBoxBox(a, b) {
  const ca = boxCorners(a), cb = boxCorners(b);
  const axes = [];
  for (const angle of [a.angle, a.angle + Math.PI / 2, b.angle, b.angle + Math.PI / 2]) {
    axes.push({ x: Math.cos(angle), y: Math.sin(angle) });
  }
  let bestPen = Infinity, bestAxis = null;
  for (const ax of axes) {
    const pa = project(ca, ax.x, ax.y), pb = project(cb, ax.x, ax.y);
    const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
    if (overlap <= 0) return 0;
    if (overlap < bestPen) { bestPen = overlap; bestAxis = ax; }
  }
  // Face the axis from a toward b.
  let nx = bestAxis.x, ny = bestAxis.y;
  if ((b.x - a.x) * nx + (b.y - a.y) * ny < 0) { nx = -nx; ny = -ny; }
  // Contact manifold: every vertex of one box inside the other, deepest
  // first, up to two points. One point is not enough: a box resting on a
  // flat surface needs both bottom corners, or the single corner's torque
  // rocks it, then flips it.
  const dot = (p) => p.x * nx + p.y * ny;
  const supportAMax = Math.max(...ca.map(dot));
  const supportBMin = Math.min(...cb.map(dot));
  const points = [];
  const inside = (p, corners) => {
    // Point-in-convex-quad test via half-planes.
    for (let i = 0; i < 4; i++) {
      const p1 = corners[i], p2 = corners[(i + 1) % 4];
      if (cross(p2.x - p1.x, p2.y - p1.y, p.x - p1.x, p.y - p1.y) < 0) return false;
    }
    return true;
  };
  for (const p of cb) if (inside(p, ca)) points.push({ x: p.x, y: p.y, depth: supportAMax - dot(p) });
  for (const p of ca) if (inside(p, cb)) points.push({ x: p.x, y: p.y, depth: dot(p) - supportBMin });
  points.sort((p, q) => q.depth - p.depth);
  const manifold = [];
  for (const p of points) {
    if (manifold.length >= 2) break;
    if (manifold.some((m) => Math.hypot(m.x - p.x, m.y - p.y) < 4)) continue;
    manifold.push(p);
  }
  if (manifold.length === 0) manifold.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, depth: bestPen });
  // One impulse at the manifold's centroid: a box landing flat gets its
  // push under its centre (no spin), a box landing on one corner gets it at
  // that corner (real spin). Resolving the two corners one after another
  // instead ping-pongs the spin between them and the plank flips itself.
  const cx = manifold.reduce((s, p) => s + p.x, 0) / manifold.length;
  const cy = manifold.reduce((s, p) => s + p.y, 0) / manifold.length;
  return resolveContact(a, b, nx, ny, bestPen, cx, cy);
}

function collidePair(a, b) {
  if (a.invMass === 0 && b.invMass === 0) return 0;
  if (a.shape === 'circle' && b.shape === 'circle') return collideCircleCircle(a, b);
  if (a.shape === 'circle' && b.shape === 'box') return collideCircleBox(a, b);
  if (a.shape === 'box' && b.shape === 'circle') return collideCircleBox(b, a);
  return collideBoxBox(a, b);
}

/** World-space anchor of a joint endpoint on its body. */
export function jointAnchor(joint, end) {
  const b = end === 'a' ? joint.a : joint.b;
  const lx = end === 'a' ? joint.ax : joint.bx;
  const ly = end === 'a' ? joint.ay : joint.by;
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  return { x: b.x + lx * c - ly * s, y: b.y + lx * s + ly * c };
}

/** Spring / rope / weld forces, applied as impulses over dt. */
function solveJoint(joint, dt) {
  const pa = jointAnchor(joint, 'a');
  const pb = jointAnchor(joint, 'b');
  const dx = pb.x - pa.x, dy = pb.y - pa.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.001) return;
  const nx = dx / dist, ny = dy / dist;
  const stretch = dist - joint.restLength;
  if (joint.type === 'rope' && stretch <= 0) return; // rope only pulls
  const va = pointVelocity(joint.a, pa.x, pa.y);
  const vb = pointVelocity(joint.b, pb.x, pb.y);
  const rel = (vb.x - va.x) * nx + (vb.y - va.y) * ny;
  // Spring-damper force, clamped so one joint can never explode the sim.
  let force = joint.k * stretch + joint.damping * rel;
  const cap = joint.maxForce ?? 2500;
  force = Math.max(-cap, Math.min(cap, force));
  const ix = force * nx * dt, iy = force * ny * dt;
  applyImpulse(joint.a, ix, iy, pa.x, pa.y);
  applyImpulse(joint.b, -ix, -iy, pb.x, pb.y);
}

export function createPhysics() {
  const bodies = [];
  const joints = [];
  return {
    bodies, joints,
    addBody(body) { bodies.push(body); return body; },
    removeBody(body) {
      const i = bodies.indexOf(body);
      if (i >= 0) bodies.splice(i, 1);
      for (let j = joints.length - 1; j >= 0; j--) {
        if (joints[j].a === body || joints[j].b === body) joints.splice(j, 1);
      }
    },
    addJoint(joint) { joints.push(joint); return joint; },
    clearDynamic() {
      for (let i = bodies.length - 1; i >= 0; i--) if (!bodies[i].static) bodies.splice(i, 1);
      joints.length = 0;
    },
    /** Advance dt seconds. Returns the hardest impact speed this step (for sound/particles). */
    step(dt, events) {
      const sub = 2, h = dt / sub;
      let hardest = 0;
      for (let s = 0; s < sub; s++) {
        // Rockets push their whole welded assembly: each rocket's
        // weld-connected component accelerates along the rocket's axis, so a
        // rocket lifts a crate or a sled the same way it lifts itself, and
        // two rockets push twice as hard.
        for (const r of bodies) {
          if (r.kind !== 'rocket' || r.fuel <= 0) continue;
          const component = [r];
          const seen = new Set([r]);
          const queue = [r];
          while (queue.length > 0) {
            const cur = queue.pop();
            for (const j of joints) {
              if (j.type !== 'weld' && j.type !== 'pin') continue;
              const other = j.a === cur ? j.b : j.b === cur ? j.a : null;
              if (other && !seen.has(other)) { seen.add(other); queue.push(other); component.push(other); }
            }
          }
          const ax = Math.sin(r.angle) * 2400, ay = -Math.cos(r.angle) * 2400;
          for (const b of component) {
            if (b.static) continue;
            b.vx += ax * h; b.vy += ay * h;
          }
          r.fuel = Math.max(0, r.fuel - h);
          if (events) events.push({ type: 'thrust', body: r });
        }
        for (const b of bodies) {
          if (b.static) continue;
          b.vy += GRAVITY * h;
          b.x += b.vx * h; b.y += b.vy * h;
          b.angle += b.av * h;
          // Spin damps slowly (wheels and balls must keep rolling); speed is
          // capped so nothing tunnels through a thin plank or ledge.
          b.av *= b.shape === 'circle' ? 0.9999 : 0.999;
          b.av = Math.max(-12, Math.min(12, b.av));
          const speed = Math.hypot(b.vx, b.vy);
          if (speed > 1600) { b.vx *= 1600 / speed; b.vy *= 1600 / speed; }
          b.vx *= 0.9995; b.vy *= 0.9995;
        }
        for (const j of joints) solveJoint(j, h);
        // Welded / pinned bodies never collide with each other: the joint already
        // holds their relative position, and a contact between them would
        // fight the joint (overlapping planks bolted together would spin).
        const welded = new Set();
        for (const j of joints) {
          if (j.type !== 'weld' && j.type !== 'pin') continue;
          const lo = Math.min(j.a.id, j.b.id), hi = Math.max(j.a.id, j.b.id);
          welded.add(`${lo}:${hi}`);
        }
        for (let iter = 0; iter < 6; iter++) {
          for (let i = 0; i < bodies.length; i++) {
            for (let k = i + 1; k < bodies.length; k++) {
              const a = bodies[i], b = bodies[k];
              const lo = Math.min(a.id, b.id), hi = Math.max(a.id, b.id);
              // Only between two loose bodies: a plank bolted to a cliff
              // must still rest on that cliff.
              if (!a.static && !b.static && welded.has(`${lo}:${hi}`)) continue;
              // Broad phase: bounding circles.
              const rr = (a.shape === 'circle' ? a.r : Math.hypot(a.w, a.h) / 2)
                + (b.shape === 'circle' ? b.r : Math.hypot(b.w, b.h) / 2);
              if (Math.abs(a.x - b.x) > rr || Math.abs(a.y - b.y) > rr) continue;
              const hit = collidePair(a, b);
              if (hit > hardest) hardest = hit;
            }
          }
        }
      }
      return hardest;
    },
  };
}
