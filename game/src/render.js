// Tumbleworks renderer: everything the player sees, painted on one canvas.
// The field is a fixed 1280x720 logical area scaled to the window. It draws
// the yard (sky, hills, ground), every body by its kind, joints, the goal,
// particles, the build toolbar, the HUD and the title / level-select / win
// screens. It keeps the clickable regions it just drew so the loop can test
// a mouse click against them. It never steps physics or reads keys.

import { FIELD, PALETTE, FONT, TOOLS } from './config.js';
import { jointAnchor } from './physics.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_LEVELS = 'levels';
export const SCREEN_PLAY = 'play';
export const SCREEN_WIN = 'win';

const HUD_H = 46;
const TOOL_H = 58;
const TOOL_Y = FIELD.height - TOOL_H - 6;

const CLOUDS = [
  { x: 140, y: 90, s: 1.1 }, { x: 480, y: 60, s: 0.8 }, { x: 820, y: 110, s: 1.3 },
  { x: 980, y: 180, s: 0.9 }, { x: 660, y: 140, s: 0.6 }, { x: 240, y: 200, s: 0.7 },
  { x: 1180, y: 210, s: 0.75 },
];

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function star(ctx, x, y, r, points, rot) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const rr = i % 2 === 0 ? r : r * 0.45;
    const a = rot + (i * Math.PI) / points;
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/** Bolt colour for a joint's live load (0..1 of its force cap): gold while
 *  a joint only carries its own timber, amber under a rolling ball or a
 *  cart, red when a hit or a heavy load strains it. */
function boltColorFor(load) {
  if (load >= 0.5) return { color: '#e5534b', radius: 6.5, ring: true };
  if (load >= 0.2) return { color: '#ff8c00', radius: 5, ring: false };
  return { color: '#ffb703', radius: 3.5, ring: false };
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const hit = { toolbar: [], hud: [], cards: [], winButtons: [] };
  let scale = 1, offX = 0, offY = 0;

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    offX = (canvas.width - FIELD.width * scale) / 2;
    offY = (canvas.height - FIELD.height * scale) / 2;
  }

  function toField(px, py, cw, ch) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const s = Math.min((cw * dpr) / FIELD.width, (ch * dpr) / FIELD.height);
    const ox = (cw * dpr - FIELD.width * s) / 2;
    const oy = (ch * dpr - FIELD.height * s) / 2;
    return { x: (px * dpr - ox) / s, y: (py * dpr - oy) / s };
  }

  function drawBody(b, time) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    if (b.shape === 'circle') {
      ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2);
      ctx.fillStyle = b.color; ctx.fill(); ctx.stroke();
      if (b.kind === 'ball') {
        ctx.beginPath(); ctx.arc(-b.r * 0.3, -b.r * 0.35, b.r * 0.35, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fill();
        ctx.beginPath(); ctx.arc(b.r * 0.4, b.r * 0.4, 3, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fill();
      } else if (b.kind === 'wheel') {
        ctx.beginPath(); ctx.arc(0, 0, b.r * 0.55, 0, Math.PI * 2);
        ctx.fillStyle = '#6b7280'; ctx.fill(); ctx.stroke();
        ctx.beginPath();
        for (let i = 0; i < 3; i++) {
          const a = (i * Math.PI) / 3;
          ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * b.r * 0.9, Math.sin(a) * b.r * 0.9);
        }
        ctx.strokeStyle = '#d8dee9'; ctx.lineWidth = 4; ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2);
        ctx.fillStyle = '#ffb703'; ctx.fill();
      } else if (b.kind === 'bomb') {
        ctx.beginPath(); ctx.arc(-b.r * 0.35, -b.r * 0.4, b.r * 0.3, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fill();
        ctx.strokeStyle = '#c98f4e'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(0, -b.r); ctx.quadraticCurveTo(6, -b.r - 12, 12, -b.r - 8); ctx.stroke();
        const flick = 3 + Math.sin(time * 14) * 2;
        ctx.beginPath(); ctx.arc(12, -b.r - 8, flick, 0, Math.PI * 2);
        ctx.fillStyle = '#ff9f1c'; ctx.fill();
      }
    } else {
      const w = b.w, h = b.h;
      if (b.kind === 'static') {
        roundRect(ctx, -w / 2, -h / 2, w, h, 4);
        ctx.fillStyle = b.color; ctx.fill(); ctx.stroke();
        if (w > 300) {
          ctx.fillStyle = PALETTE.groundTop;
          ctx.fillRect(-w / 2, -h / 2, w, 10);
        }
        ctx.strokeStyle = 'rgba(0,0,0,0.15)';
        for (let x = -w / 2 + 40; x < w / 2; x += 80) {
          ctx.beginPath(); ctx.moveTo(x, -h / 2 + 12); ctx.lineTo(x, h / 2); ctx.stroke();
        }
      } else if (b.kind === 'plank') {
        roundRect(ctx, -w / 2, -h / 2, w, h, 5);
        ctx.fillStyle = b.color; ctx.fill(); ctx.stroke();
        ctx.strokeStyle = 'rgba(120,70,20,0.6)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(-w / 2 + 8, -2); ctx.lineTo(w / 2 - 8, -2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-w / 2 + 8, 3); ctx.lineTo(w / 2 - 8, 3); ctx.stroke();
        // Timber, not a flat bar: sunlit top edge, short diagonal grain
        // ticks, dark nail heads at the ends.
        ctx.strokeStyle = 'rgba(255,228,170,0.55)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(-w / 2 + 6, -h / 2 + 1); ctx.lineTo(w / 2 - 6, -h / 2 + 1); ctx.stroke();
        ctx.strokeStyle = 'rgba(120,70,20,0.45)';
        for (const gx of [-w / 4, 0, w / 4]) {
          ctx.beginPath(); ctx.moveTo(gx - 9, -1); ctx.lineTo(gx + 9, 2); ctx.stroke();
        }
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.beginPath(); ctx.arc(-w / 2 + 8, 0, 2.5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(w / 2 - 8, 0, 2.5, 0, Math.PI * 2); ctx.fill();
      } else if (b.kind === 'crate') {
        roundRect(ctx, -w / 2, -h / 2, w, h, 3);
        ctx.fillStyle = b.color; ctx.fill(); ctx.stroke();
        ctx.strokeStyle = 'rgba(120,70,20,0.7)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(-w / 2, -h / 2); ctx.lineTo(w / 2, h / 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(w / 2, -h / 2); ctx.lineTo(-w / 2, h / 2); ctx.stroke();
        ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 2;
        ctx.strokeRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8);
        if (b.label === 'cargo') {
          ctx.fillStyle = '#20242e'; ctx.font = `bold 11px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('CARGO', 0, 0);
        }
      } else if (b.kind === 'spring') {
        roundRect(ctx, -w / 2, -h / 2, w, h, 4);
        ctx.fillStyle = b.color; ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
        ctx.beginPath();
        for (let i = 0; i <= 4; i++) {
          const x = -w / 2 + 6 + (i * (w - 12)) / 4;
          const y = i % 2 === 0 ? -h / 2 + 4 : h / 2 - 4;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      } else if (b.kind === 'rocket') {
        roundRect(ctx, -w / 2, -h / 2 + 8, w, h - 8, 6);
        ctx.fillStyle = '#e8ecf1'; ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-w / 2, -h / 2 + 8); ctx.lineTo(0, -h / 2 - 12); ctx.lineTo(w / 2, -h / 2 + 8); ctx.closePath();
        ctx.fillStyle = '#e5534b'; ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, -2, 7, 0, Math.PI * 2);
        ctx.fillStyle = '#7ec8e3'; ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#e5534b';
        ctx.beginPath(); ctx.moveTo(-w / 2, h / 2 - 14); ctx.lineTo(-w / 2 - 10, h / 2); ctx.lineTo(-w / 2, h / 2); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(w / 2, h / 2 - 14); ctx.lineTo(w / 2 + 10, h / 2); ctx.lineTo(w / 2, h / 2); ctx.closePath(); ctx.fill();
        if (b.fuel > 0) {
          const fl = 16 + Math.sin(time * 40) * 8;
          ctx.beginPath(); ctx.moveTo(-8, h / 2); ctx.lineTo(0, h / 2 + fl); ctx.lineTo(8, h / 2); ctx.closePath();
          ctx.fillStyle = '#ff9f1c'; ctx.fill();
        }
      } else {
        roundRect(ctx, -w / 2, -h / 2, w, h, 4);
        ctx.fillStyle = b.color; ctx.fill(); ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawGoal(goal, time, world) {
    if (!goal) return;
    ctx.save();
    if (goal.type === 'zone') {
      const pulse = 0.5 + Math.sin(time * 3) * 0.2;
      ctx.strokeStyle = `rgba(255,183,3,${0.65 + pulse * 0.3})`;
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 8]);
      ctx.strokeRect(goal.x, goal.y, goal.w, goal.h);
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255,183,3,0.10)';
      ctx.fillRect(goal.x, goal.y, goal.w, goal.h);
      if (goal.anyBody) {
        const cx = goal.x + goal.w / 2, cy = goal.y + goal.h / 2;
        star(ctx, cx, cy, 44 + Math.sin(time * 3) * 5, 5, -Math.PI / 2);
        ctx.fillStyle = PALETTE.star; ctx.fill();
        ctx.strokeStyle = '#b8860b'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = '#20242e'; ctx.font = `bold 13px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('STAR', cx, cy + 62);
      } else {
        // Flag pole + waving flag at the zone's right edge.
        const fx = goal.x + goal.w - 6, fy = goal.y + goal.h;
        ctx.strokeStyle = '#5a4632'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, goal.y - 26); ctx.stroke();
        const wave = Math.sin(time * 5) * 5;
        ctx.beginPath(); ctx.moveTo(fx, goal.y - 26);
        ctx.lineTo(fx + 34, goal.y - 18 + wave); ctx.lineTo(fx, goal.y - 8);
        ctx.closePath(); ctx.fillStyle = PALETTE.flag; ctx.fill();
        ctx.fillStyle = '#20242e'; ctx.font = `bold 12px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(goal.name.toUpperCase(), goal.x + goal.w / 2, goal.y - 12);
      }
    } else if (goal.type === 'topple') {
      const starts = world.state.towerStarts || [];
      const blocks = world.bodies.filter((b) => b.label === goal.label);
      const left = starts.filter((s) => {
        const b = s.body;
        const moved = Math.hypot(b.x - s.x, b.y - s.y);
        return !(moved > 50 || Math.abs(b.angle) > 0.5);
      }).length;
      const total = world.state.towerTotal || blocks.length;
      // Counter lives in the HUD corner, clear of the tower itself.
      ctx.save();
      ctx.fillStyle = 'rgba(32,36,46,0.85)';
      roundRect(ctx, 14, HUD_H + 78, 236, 30, 8); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.font = `bold 14px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(`Blocks still standing: ${left} / ${total}`, 26, HUD_H + 93);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawToolbar(tool, partsUsed) {
    hit.toolbar.length = 0;
    ctx.save();
    roundRect(ctx, 4, TOOL_Y, FIELD.width - 8, TOOL_H, 10);
    ctx.fillStyle = 'rgba(32,36,46,0.94)'; ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 1.5; ctx.stroke();
    const bw = (FIELD.width - 16 - 10 * 6) / TOOLS.length;
    TOOLS.forEach((t, i) => {
      const x = 8 + i * (bw + 6), y = TOOL_Y + 5, w = bw, h = TOOL_H - 10;
      hit.toolbar.push({ id: t.id, x, y, w, h });
      roundRect(ctx, x, y, w, h, 7);
      ctx.fillStyle = tool === t.id ? '#3d4a63' : '#2a2f3c';
      ctx.fill();
      if (tool === t.id) { ctx.strokeStyle = PALETTE.accent; ctx.lineWidth = 2.5; ctx.stroke(); }
      // Mini icon.
      ctx.save();
      ctx.translate(x + w / 2, y + 15);
      ctx.fillStyle = '#e8ecf1';
      if (t.id === 'select') { ctx.strokeStyle = '#e8ecf1'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-6, -8); ctx.lineTo(6, 0); ctx.lineTo(-6, 8); ctx.closePath(); ctx.stroke(); }
      else if (t.id === 'ball') { ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fillStyle = '#8d9bb5'; ctx.fill(); }
      else if (t.id === 'plank') { ctx.fillStyle = '#c98f4e'; ctx.fillRect(-14, -3, 28, 6); }
      else if (t.id === 'wheel') { ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fillStyle = '#3d4454'; ctx.fill(); ctx.beginPath(); ctx.arc(0, 0, 3, 0, Math.PI * 2); ctx.fillStyle = '#ffb703'; ctx.fill(); }
      else if (t.id === 'crate') { ctx.fillStyle = '#e0a458'; ctx.fillRect(-8, -8, 16, 16); ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.strokeRect(-8, -8, 16, 16); }
      else if (t.id === 'spring') { ctx.strokeStyle = '#e5534b'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-12, 5); ctx.lineTo(-6, -5); ctx.lineTo(0, 5); ctx.lineTo(6, -5); ctx.lineTo(12, 5); ctx.stroke(); }
      else if (t.id === 'rope') { ctx.strokeStyle = '#d8c49a'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(-12, 6); ctx.quadraticCurveTo(0, -8, 12, 6); ctx.stroke(); }
      else if (t.id === 'rocket') { ctx.fillStyle = '#e8ecf1'; ctx.fillRect(-4, -9, 8, 14); ctx.fillStyle = '#e5534b'; ctx.beginPath(); ctx.moveTo(-4, -9); ctx.lineTo(0, -14); ctx.lineTo(4, -9); ctx.closePath(); ctx.fill(); }
      else if (t.id === 'bomb') { ctx.beginPath(); ctx.arc(0, 2, 8, 0, Math.PI * 2); ctx.fillStyle = '#23272f'; ctx.fill(); ctx.fillStyle = '#ff9f1c'; ctx.beginPath(); ctx.arc(5, -7, 2.5, 0, Math.PI * 2); ctx.fill(); }
      else if (t.id === 'bolt') { ctx.fillStyle = '#ffb703'; ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#20242e'; ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('+', 0, 0); }
      else if (t.id === 'erase') { ctx.strokeStyle = '#e5534b'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-7, -7); ctx.lineTo(7, 7); ctx.moveTo(7, -7); ctx.lineTo(-7, 7); ctx.stroke(); }
      ctx.restore();
      ctx.fillStyle = tool === t.id ? '#ffffff' : '#c8d0dc';
      ctx.font = `bold 11px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(t.name, x + w / 2, y + h - 12);
      ctx.fillStyle = '#7c8698'; ctx.font = `10px ${FONT}`;
      ctx.fillText(t.key, x + w - 12, y + 11);
    });
    ctx.restore();
  }

  function drawHUD(world, screen, best) {
    hit.hud.length = 0;
    ctx.save();
    ctx.fillStyle = 'rgba(32,36,46,0.94)';
    ctx.fillRect(0, 0, FIELD.width, HUD_H);
    ctx.fillStyle = PALETTE.text; ctx.font = `bold 17px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('🔧 TUMBLEWORKS', 14, HUD_H / 2);
    ctx.fillStyle = PALETTE.muted; ctx.font = `13px ${FONT}`;
    ctx.fillText(`${world.state.level.name}  —  ${world.state.level.sub}`, 190, HUD_H / 2);
    const buttons = [
      { id: 'run', label: world.state.mode === 'run' ? '⏸ Pause' : '▶ Run', w: 92 },
      { id: 'reset', label: '↺ Reset', w: 84 },
      { id: 'levels', label: '▦ Levels', w: 88 },
      { id: 'mute', label: 'Sound', w: 64 },
    ];
    let x = FIELD.width - 14;
    for (const b of buttons) {
      x -= b.w;
      hit.hud.push({ id: b.id, x, y: 7, w: b.w, h: HUD_H - 14 });
      roundRect(ctx, x, 7, b.w, HUD_H - 14, 7);
      ctx.fillStyle = b.id === 'run' ? (world.state.mode === 'run' ? '#7a4a12' : '#1f7a3d') : '#2a2f3c';
      ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.font = `bold 13px ${FONT}`; ctx.textAlign = 'center';
      ctx.fillText(b.label, x + b.w / 2, HUD_H / 2);
      x -= 8;
    }
    ctx.fillStyle = PALETTE.accent; ctx.font = `bold 15px ${FONT}`; ctx.textAlign = 'right';
    ctx.fillText(`SCORE ${world.state.score}   BEST ${best}   PARTS ${world.state.partsUsed}/26`, x - 12, HUD_H / 2);
    ctx.restore();
  }

  function drawGhost(tool, ghost) {
    if (!tool || !ghost || tool === 'select' || tool === 'erase' || tool === 'bolt' || tool === 'rope') return;
    ctx.save();
    const ghostColor = ghost.valid ? '#ffffff' : '#e5534b';
    ctx.translate(ghost.x, ghost.y);
    const def = { ball: { r: 22 }, wheel: { r: 26 }, bomb: { r: 20 } }[tool];
    if (def) {
      ctx.beginPath(); ctx.arc(0, 0, def.r, 0, Math.PI * 2);
      ctx.fillStyle = ghost.valid ? 'rgba(255,255,255,0.45)' : 'rgba(229,83,75,0.45)'; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = ghostColor; ctx.stroke();
    } else {
      const sizes = { plank: [150, 8], crate: [46, 46], spring: [54, 20], rocket: [34, 58] };
      const [w, h] = sizes[tool] || [40, 40];
      ctx.rotate(ghost.angle || 0);
      ctx.fillStyle = ghost.valid ? 'rgba(255,255,255,0.45)' : 'rgba(229,83,75,0.45)';
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.lineWidth = 3; ctx.strokeStyle = ghostColor;
      ctx.strokeRect(-w / 2, -h / 2, w, h);
    }
    ctx.restore();
  }

  function drawOverlayPanel(x, y, w, h) {
    ctx.save();
    ctx.fillStyle = 'rgba(16,18,24,0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    roundRect(ctx, x, y, w, h, 16);
    ctx.fillStyle = '#232833'; ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
  }

  function drawTitle(best) {
    drawOverlayPanel(240, 120, 800, 460);
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.accent; ctx.font = `bold 64px ${FONT}`;
    ctx.fillText('TUMBLEWORKS', 640, 210);
    ctx.fillStyle = PALETTE.text; ctx.font = `22px ${FONT}`;
    ctx.fillText('Build it. Run it. Watch it tumble.', 640, 268);
    ctx.fillStyle = PALETTE.muted; ctx.font = `16px ${FONT}`;
    ctx.fillText('A gravity-yard physics sandbox: planks, wheels, springs,', 640, 320);
    ctx.fillText('ropes, rockets and bombs — five challenges, one free yard.', 640, 346);
    ctx.fillStyle = '#ffffff'; ctx.font = `bold 18px ${FONT}`;
    ctx.fillText('Click or press Space to play', 640, 420);
    ctx.fillStyle = PALETTE.muted; ctx.font = `14px ${FONT}`;
    ctx.fillText('1–0 pick a tool  ·  R rotate  ·  Space run / pause  ·  right-click erases', 640, 462);
    ctx.fillText('Drag parts with the Move tool  ·  Bolt welds parts  ·  Rope ties them', 640, 488);
    if (best > 0) {
      ctx.fillStyle = PALETTE.accent; ctx.font = `bold 16px ${FONT}`;
      ctx.fillText(`Best score: ${best}`, 640, 536);
    }
    ctx.restore();
  }

  function drawLevels(world) {
    drawOverlayPanel(140, 90, 1000, 520);
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.text; ctx.font = `bold 28px ${FONT}`;
    ctx.fillText('Choose a yard', 640, 140);
    ctx.fillStyle = PALETTE.muted; ctx.font = `14px ${FONT}`;
    ctx.fillText('Esc back to the title · click a card to open it', 640, 170);
    hit.cards.length = 0;
    const levels = world.levels;
    levels.forEach((lv, i) => {
      const col = i % 3, row = Math.floor(i / 3);
      const x = 180 + col * 320, y = 200 + row * 170, w = 290, h = 140;
      hit.cards.push({ index: i, x, y, w, h });
      roundRect(ctx, x, y, w, h, 12);
      ctx.fillStyle = world.state.levelIndex === i ? '#3d4a63' : '#2a2f3c'; ctx.fill();
      ctx.strokeStyle = world.state.levelIndex === i ? PALETTE.accent : PALETTE.panelEdge; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = PALETTE.text; ctx.font = `bold 17px ${FONT}`;
      ctx.fillText(lv.name, 640 + (col - 1) * 320, y + 30);
      ctx.fillStyle = PALETTE.muted; ctx.font = `13px ${FONT}`;
      ctx.fillText(lv.sub, 640 + (col - 1) * 320, y + 58);
      const stars = world.state.levelStars[i];
      ctx.font = `20px ${FONT}`;
      ctx.fillText(stars > 0 ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : '☆☆☆', 640 + (col - 1) * 320, y + 92);
      ctx.fillStyle = PALETTE.accent; ctx.font = `bold 13px ${FONT}`;
      const sc = world.state.levelScores[i];
      ctx.fillText(sc > 0 ? `${sc} pts` : (lv.par ? `par ${lv.par} parts` : 'free play'), 640 + (col - 1) * 320, y + 118);
    });
    ctx.restore();
  }

  function drawWin(world) {
    const info = world.state.winInfo;
    if (!info) return; // win screen with no win yet: draw nothing, crash nothing.
    drawOverlayPanel(390, 170, 500, 330);
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.accent; ctx.font = `bold 34px ${FONT}`;
    ctx.fillText('Level complete!', 640, 230);
    ctx.font = `34px ${FONT}`;
    ctx.fillStyle = PALETTE.star;
    ctx.fillText('★'.repeat(info.stars) + '☆'.repeat(3 - info.stars), 640, 285);
    ctx.fillStyle = PALETTE.text; ctx.font = `17px ${FONT}`;
    ctx.fillText(`+${info.gained} points  (time bonus +${info.timeBonus})`, 640, 335);
    ctx.fillStyle = PALETTE.muted; ctx.font = `15px ${FONT}`;
    ctx.fillText(`Total score: ${info.total}`, 640, 365);
    hit.winButtons.length = 0;
    const buttons = [
      { id: 'next', label: 'Next level ▶', w: 150 },
      { id: 'replay', label: '↺ Replay', w: 120 },
      { id: 'levels', label: '▦ Levels', w: 120 },
    ];
    let totalW = buttons.reduce((a, b) => a + b.w + 10, -10);
    let x = 640 - totalW / 2;
    for (const b of buttons) {
      hit.winButtons.push({ id: b.id, x, y: 410, w: b.w, h: 48 });
      roundRect(ctx, x, 410, b.w, 48, 9);
      ctx.fillStyle = b.id === 'next' ? '#1f7a3d' : '#2a2f3c'; ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.font = `bold 15px ${FONT}`;
      ctx.fillText(b.label, x + b.w / 2, 434);
      x += b.w + 10;
    }
    ctx.fillStyle = PALETTE.muted; ctx.font = `13px ${FONT}`;
    ctx.fillText('N next  ·  R replay  ·  Esc levels', 640, 480);
    ctx.restore();
  }

  function draw(world, screen, extras) {
    resize();
    const time = extras.time;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, offX, offY);
    // Deterministic from the frame time (not Math.random), so a screenshot
    // scene re-shoots byte-identical: the shake still jitters every frame.
    const shx = world.state.shake ? Math.sin(time * 47.3) * world.state.shake * 0.5 : 0;
    const shy = world.state.shake ? Math.cos(time * 39.7) * world.state.shake * 0.5 : 0;
    ctx.save();
    ctx.translate(shx, shy);
    // Sky.
    const sky = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(1, PALETTE.skyBottom);
    ctx.fillStyle = sky;
    ctx.fillRect(-20, -20, FIELD.width + 40, FIELD.height + 40);
    // Sun.
    ctx.beginPath(); ctx.arc(1120, 90, 42, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd60a'; ctx.fill();
    ctx.beginPath(); ctx.arc(1120, 90, 56, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,214,10,0.25)'; ctx.fill();
    // Clouds.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const c of CLOUDS) {
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, 46 * c.s, 16 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(c.x + 26 * c.s, c.y + 6 * c.s, 30 * c.s, 12 * c.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Birds, so the upper half of the yard is not empty sky.
    ctx.strokeStyle = 'rgba(32,36,46,0.55)'; ctx.lineWidth = 2;
    for (const [bx, by, bs] of [[300, 150, 1], [560, 110, 0.8], [900, 170, 1.1], [1050, 240, 0.7]]) {
      ctx.beginPath();
      ctx.moveTo(bx - 9 * bs, by); ctx.quadraticCurveTo(bx - 3 * bs, by - 6 * bs, bx, by);
      ctx.quadraticCurveTo(bx + 3 * bs, by - 6 * bs, bx + 9 * bs, by);
      ctx.stroke();
    }
    // A hot-air balloon and a kite, so the sky holds big shapes too.
    // Positions are fixed and the bob comes only from the frame time,
    // so a screenshot re-shoots byte-identical.
    const bobY = Math.sin(time * 0.7) * 6, bobX = Math.sin(time * 0.4) * 4;
    const balX = 640 + bobX, balY = 150 + bobY;
    ctx.fillStyle = '#e5534b';
    ctx.beginPath(); ctx.ellipse(balX, balY, 46, 54, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath(); ctx.ellipse(balX, balY, 20, 54, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2ec4b6';
    ctx.beginPath(); ctx.ellipse(balX, balY, 7, 54, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5a4632'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(balX - 26, balY + 44); ctx.lineTo(balX - 9, balY + 66); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(balX + 26, balY + 44); ctx.lineTo(balX + 9, balY + 66); ctx.stroke();
    ctx.fillStyle = '#8a6b46';
    ctx.fillRect(balX - 10, balY + 66, 20, 14);
    // Kite with a tail, swaying gently.
    const kiteX = 980 + Math.sin(time * 1.1) * 5, kiteY = 150 + Math.cos(time * 0.9) * 5;
    ctx.fillStyle = '#2ec4b6';
    ctx.beginPath(); ctx.moveTo(kiteX, kiteY - 22); ctx.lineTo(kiteX + 16, kiteY); ctx.lineTo(kiteX, kiteY + 22); ctx.lineTo(kiteX - 16, kiteY); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffb703';
    ctx.beginPath(); ctx.moveTo(kiteX, kiteY - 22); ctx.lineTo(kiteX + 16, kiteY); ctx.lineTo(kiteX, kiteY); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(32,36,46,0.6)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(kiteX, kiteY + 22);
    ctx.quadraticCurveTo(kiteX - 8, kiteY + 52, kiteX + 2, kiteY + 78); ctx.stroke();
    ctx.fillStyle = '#e5534b';
    for (const [tx, ty] of [[kiteX - 4, kiteY + 44], [kiteX + 1, kiteY + 62], [kiteX - 1, kiteY + 78]]) {
      ctx.beginPath(); ctx.arc(tx, ty, 3, 0, Math.PI * 2); ctx.fill();
    }
    // Hills.
    ctx.fillStyle = PALETTE.hillFar;
    ctx.beginPath(); ctx.moveTo(0, 640); ctx.quadraticCurveTo(320, 480, 640, 620); ctx.quadraticCurveTo(960, 500, 1280, 620); ctx.lineTo(1280, 720); ctx.lineTo(0, 720); ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.hillNear;
    ctx.beginPath(); ctx.moveTo(0, 640); ctx.quadraticCurveTo(420, 560, 800, 630); ctx.quadraticCurveTo(1080, 580, 1280, 640); ctx.lineTo(1280, 720); ctx.lineTo(0, 720); ctx.closePath(); ctx.fill();

    // The pit of Bridge the Gap: a dark chasm between the cliffs, drawn
    // after the hills so it cuts through them — otherwise the hills hide
    // the gap and the bridge looks like it lies on flat ground.
    if (world.state.level.id === 'bridge-gap') {
      // The rim rises well above the toolbar (to y≈590) so the chasm
      // reads as a dark band ~55 px tall in the build shot instead of a
      // thin slit hidden behind the toolbar and the hills.
      const pit = ctx.createLinearGradient(0, 585, 0, 720);
      pit.addColorStop(0, '#2e1c0e');
      pit.addColorStop(0.5, '#1c1108');
      pit.addColorStop(1, '#0d0703');
      ctx.fillStyle = pit;
      ctx.beginPath();
      ctx.moveTo(520, 640);
      ctx.lineTo(545, 596); ctx.lineTo(570, 610); ctx.lineTo(600, 592);
      ctx.lineTo(640, 608); ctx.lineTo(680, 594); ctx.lineTo(710, 610);
      ctx.lineTo(740, 596); ctx.lineTo(760, 640);
      ctx.lineTo(760, 720); ctx.lineTo(520, 720);
      ctx.closePath(); ctx.fill();
      // Rocky teeth on the cliff edges and a few stones far below.
      ctx.fillStyle = '#5a4632';
      for (const [tx, ty, s] of [[528, 636, 10], [752, 634, 9], [560, 626, 7], [720, 628, 7]]) {
        ctx.beginPath(); ctx.moveTo(tx - s, ty); ctx.lineTo(tx, ty + s * 1.6); ctx.lineTo(tx + s, ty); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      for (const [sx, sy] of [[590, 690], [660, 700], [625, 712]]) {
        ctx.beginPath(); ctx.arc(sx, sy, 3, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Build-mode grid.
    if (world.state.mode === 'build' && screen === SCREEN_PLAY) {
      ctx.strokeStyle = PALETTE.grid; ctx.lineWidth = 1;
      for (let x = 40; x < FIELD.width; x += 40) { ctx.beginPath(); ctx.moveTo(x, HUD_H); ctx.lineTo(x, FIELD.groundY); ctx.stroke(); }
      for (let y = HUD_H + 40; y < FIELD.groundY; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(FIELD.width, y); ctx.stroke(); }
    }

    drawGoal(world.state.level.goal, time, world);

    // Joints: ropes as sagging lines, welds as bolt dots coloured by live
    // load — gold relaxed, amber loaded, red straining (ring when heavily
    // loaded): stress you can see. Display only, physics is untouched.
    for (const j of world.joints) {
      const pa = jointAnchor(j, 'a'), pb = jointAnchor(j, 'b');
      const load = j.load ?? 0;
      if (j.type === 'rope') {
        ctx.strokeStyle = load >= 0.5 ? '#e08a7a' : load >= 0.2 ? '#e0b96a' : '#d8c49a';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(pa.x, pa.y);
        const mx = (pa.x + pb.x) / 2, my = (pa.y + pb.y) / 2 + 14;
        ctx.quadraticCurveTo(mx, my, pb.x, pb.y); ctx.stroke();
      } else {
        // Bolt dots coloured by live load — stress you can see (gold
        // relaxed, amber loaded, red straining, ring when heavily
        // loaded). Display only, physics is untouched.
        const { color, radius, ring } = boltColorFor(j.load ?? 0);
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.arc(pa.x, pa.y, radius, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(pb.x, pb.y, radius, 0, Math.PI * 2); ctx.fill();
        if (ring) {
          ctx.strokeStyle = 'rgba(229,83,75,0.8)'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(pa.x, pa.y, 8, 0, Math.PI * 2); ctx.stroke();
          ctx.beginPath(); ctx.arc(pb.x, pb.y, 8, 0, Math.PI * 2); ctx.stroke();
        }
      }
    }

    for (const b of world.bodies) {
      if (b.kind === 'anchor') continue;
      drawBody(b, time);
    }

    // Particles.
    for (const p of world.state.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Pending link marker.
    if (world.state.pendingLink) {
      const b = world.state.pendingLink.body;
      ctx.strokeStyle = PALETTE.accent; ctx.lineWidth = 3;
      ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.arc(b.x, b.y, (b.shape === 'circle' ? b.r : 40) + 10, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }

    // Ghost preview + drag highlight.
    if (screen === SCREEN_PLAY && world.state.mode === 'build') {
      drawGhost(extras.tool, extras.ghost);
      if (extras.dragBody) {
        const b = extras.dragBody;
        ctx.strokeStyle = PALETTE.accent2; ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 5]);
        ctx.beginPath(); ctx.arc(b.x, b.y, (b.shape === 'circle' ? b.r : Math.hypot(b.w, b.h) / 2) + 8, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // Mode badge + message, both on dark pills so they read over the sky.
    if (screen === SCREEN_PLAY) {
      ctx.save();
      ctx.font = `bold 14px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      const badge = world.state.mode === 'run' ? '● RUNNING — Space pauses' : '■ BUILD — Space runs it';
      const bw = ctx.measureText(badge).width + 24;
      ctx.fillStyle = 'rgba(32,36,46,0.88)';
      roundRect(ctx, 14, HUD_H + 6, bw, 28, 8); ctx.fill();
      ctx.fillStyle = world.state.mode === 'run' ? '#ff8a7a' : '#7ef0e2';
      ctx.fillText(badge, 26, HUD_H + 20);
      if (world.state.message && world.state.messageTime > 0) {
        ctx.fillStyle = 'rgba(32,36,46,0.85)';
        const w = ctx.measureText(world.state.message).width + 24;
        roundRect(ctx, 14, HUD_H + 34, w, 30, 8); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.font = `13px ${FONT}`;
        ctx.fillText(world.state.message, 26, HUD_H + 49);
      }
      ctx.restore();
    }

    ctx.restore(); // unshake
    drawHUD(world, screen, extras.best);
    if (screen === SCREEN_PLAY) drawToolbar(extras.tool, world.state.partsUsed);
    if (screen === SCREEN_TITLE) drawTitle(extras.best);
    if (screen === SCREEN_LEVELS) drawLevels(world);
    if (screen === SCREEN_WIN) drawWin(world);
    if (screen === SCREEN_PLAY && world.state.mode === 'run') {
      // Pause hint, bottom-right above toolbar, on a dark pill.
      const hint = 'Space pauses · R resets';
      ctx.font = `12px ${FONT}`;
      const hw = ctx.measureText(hint).width + 20;
      ctx.fillStyle = 'rgba(32,36,46,0.88)';
      roundRect(ctx, FIELD.width - 14 - hw, TOOL_Y - 28, hw, 22, 7); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.fillText(hint, FIELD.width - 24, TOOL_Y - 17);
    }
  }

  return {
    draw, toField,
    hit,
    get toolbarY() { return TOOL_Y; },
  };
}
