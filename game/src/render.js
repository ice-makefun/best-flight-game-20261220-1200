// Renderer: dawn sky, projected canyon terrain mesh, river, props, fire
// fronts with smoke columns and target rings, dirt strip, and the bomber.
import { terrainHeight, biomeColor, riverCenterX, STRIP } from './world.js';
import { clamp } from './flight.js';

export const VIEW = { w: 1280, h: 720, cx: 640, cy: 330, focal: 760 };
export function makeCamera(p, cockpit) {
  const back = cockpit ? 0 : 46, up = cockpit ? 3.4 : 13;
  const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
  return {
    x: p.x - fx * back, z: p.z - fz * back, y: p.y + up,
    fx, fz, rx: fz, rz: -fx, pitch: p.pitch, bank: p.bank, cockpit,
  };
}
export function project(cam, x, y, z) {
  const dx = x - cam.x, dz = z - cam.z;
  const f = dx * cam.fx + dz * cam.fz;
  const r = dx * cam.rx + dz * cam.rz;
  if (f < 8) return null;
  let sx = VIEW.cx + (r / f) * VIEW.focal;
  let sy = VIEW.cy - ((y - cam.y) / f) * VIEW.focal + cam.pitch * 300;
  // Roll the world opposite the bank.
  const roll = -cam.bank * 0.72, cos = Math.cos(roll), sin = Math.sin(roll);
  const ox = sx - VIEW.cx, oy = sy - VIEW.cy;
  sx = VIEW.cx + ox * cos - oy * sin; sy = VIEW.cy + ox * sin + oy * cos;
  return { x: sx, y: sy, f, scale: VIEW.focal / f };
}
function fogMix(c, f) {
  const t = clamp((f - 900) / 3400, 0, 0.82);
  return `rgb(${Math.round(c[0] + (246 - c[0]) * t)},${Math.round(c[1] + (176 - c[1]) * t)},${Math.round(c[2] + (120 - c[2]) * t)})`;
}
export function drawSky(ctx, cam, t) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  g.addColorStop(0, '#2c3e63'); g.addColorStop(0.34, '#7d5a78');
  g.addColorStop(0.52, '#e07a4e'); g.addColorStop(0.62, '#f7b267'); g.addColorStop(1, '#8a5638');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // Sun low in the east, ahead-left of the dawn patrol.
  const sun = project(cam, cam.x + 2600, cam.y + 260, cam.z + 3400);
  if (sun) {
    const glow = ctx.createRadialGradient(sun.x, sun.y, 8, sun.x, sun.y, 340);
    glow.addColorStop(0, 'rgba(255,236,180,0.95)'); glow.addColorStop(0.25, 'rgba(255,190,110,0.45)');
    glow.addColorStop(1, 'rgba(255,170,90,0)');
    ctx.fillStyle = glow; ctx.fillRect(sun.x - 340, sun.y - 340, 680, 680);
    ctx.fillStyle = '#fff3cf'; ctx.beginPath(); ctx.arc(sun.x, sun.y, 34, 0, 7); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,240,220,0.8)';
  for (let i = 0; i < 40; i++) { // fading dawn stars up high
    const x = (i * 173) % VIEW.w, y = (i * 97) % 170;
    ctx.globalAlpha = 0.5 * (1 - y / 170) * (0.6 + 0.4 * Math.sin(t * 2 + i));
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.globalAlpha = 1;
}
const ROWS = [];
for (let f = 50; f < 4600; f *= 1.16) ROWS.push(f);
export function drawTerrain(ctx, cam, t) {
  const cols = 46;
  let prev = null;
  for (let ri = ROWS.length - 1; ri >= 0; ri--) {
    const f = ROWS[ri], half = f * 1.15;
    const row = [];
    for (let ci = 0; ci <= cols; ci++) {
      const r = -half + (2 * half * ci) / cols;
      const wx = cam.x + cam.fx * f + cam.rx * r;
      const wz = cam.z + cam.fz * f + cam.rz * r;
      const wy = terrainHeight(wx, wz);
      row.push({ p: project(cam, wx, wy, wz), wx, wz, wy });
    }
    if (prev) {
      for (let ci = 0; ci < cols; ci++) {
        const a = prev[ci], b = prev[ci + 1], c = row[ci + 1], d = row[ci];
        if (!a.p || !b.p || !c.p || !d.p) continue;
        const mx = (a.wx + c.wx) / 2, mz = (a.wz + c.wz) / 2, mh = (a.wy + c.wy) / 2;
        let col = biomeColor(mx, mz, mh);
        const slope = clamp(((a.wy - d.wy) / Math.max(1, f * 0.16)) * 0.22 + 0.92, 0.78, 1.1);
        col = col.map(v => clamp(v * slope, 0, 255));
        // River shimmer.
        if (Math.abs(mx - riverCenterX(mz)) < 54)
          col = [col[0] + 26 * Math.sin(t * 3 + mz * 0.05), col[1] + 22, col[2] + 30];
        ctx.fillStyle = fogMix(col, f);
        ctx.beginPath();
        ctx.moveTo(a.p.x, a.p.y); ctx.lineTo(b.p.x, b.p.y);
        ctx.lineTo(c.p.x, c.p.y); ctx.lineTo(d.p.x, d.p.y);
        ctx.closePath(); ctx.fill();
      }
    }
    prev = row;
  }
}
export function drawStrip(ctx, cam, t) {
  const corners = [[-23, -450], [23, -450], [23, 450], [-23, 450]]
    .map(([v, u]) => project(cam, STRIP.x + v, 253, STRIP.z + u));
  if (corners.some(c => !c)) return;
  ctx.fillStyle = '#9a7a52';
  poly(ctx, corners); ctx.fill();
  ctx.strokeStyle = 'rgba(255,244,214,0.85)'; ctx.lineWidth = 2;
  for (let u = -420; u <= 420; u += 60) { // centreline dashes
    const a = project(cam, STRIP.x, 254, STRIP.z + u), b = project(cam, STRIP.x, 254, STRIP.z + u + 30);
    if (a && b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
  }
  for (let u = -450; u <= 450; u += 75) for (const v of [-27, 27]) { // edge lights
    const s = project(cam, STRIP.x + v, 255, STRIP.z + u);
    if (!s) continue;
    ctx.fillStyle = Math.sin(t * 4 + u) > 0 ? '#ffe9a8' : '#ffb84d';
    ctx.beginPath(); ctx.arc(s.x, s.y, clamp(s.scale * 1.6, 1.5, 5), 0, 7); ctx.fill();
  }
  // Threshold keys + big 36 numbers end.
  ctx.fillStyle = 'rgba(255,248,225,0.9)';
  for (let i = -3; i <= 3; i++) {
    const a = project(cam, STRIP.x + i * 6, 254, STRIP.z - 438), b = project(cam, STRIP.x + i * 6, 254, STRIP.z - 392);
    if (a && b) { ctx.lineWidth = clamp(a.scale * 2.4, 1, 7); ctx.strokeStyle = ctx.fillStyle;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
  }
}
function poly(ctx, pts) {
  ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}
export function drawProps(ctx, cam, props, t) {
  const vis = [];
  for (const pr of props) {
    const s = project(cam, pr.x, pr.y, pr.z);
    if (s && s.f < 2600 && s.x > -80 && s.x < VIEW.w + 80) vis.push({ pr, s });
  }
  vis.sort((a, b) => b.s.f - a.s.f);
  for (const { pr, s } of vis) {
    const u = s.scale * pr.s;
    if (u < 0.35) continue;
    ctx.save(); ctx.translate(s.x, s.y);
    if (pr.kind === 'cactus') {
      ctx.strokeStyle = '#3f6b3a'; ctx.lineWidth = clamp(u * 1.5, 1, 7); ctx.lineCap = 'round';
      line(ctx, 0, 0, 0, -11 * u); line(ctx, 0, -7 * u, -4 * u, -7 * u); line(ctx, -4 * u, -7 * u, -4 * u, -10 * u);
      line(ctx, 0, -5 * u, 4 * u, -5 * u); line(ctx, 4 * u, -5 * u, 4 * u, -8.5 * u);
    } else if (pr.kind === 'tree') {
      ctx.strokeStyle = '#5a4030'; ctx.lineWidth = clamp(u * 1.4, 1, 6); line(ctx, 0, 0, 0, -8 * u);
      ctx.fillStyle = '#4d7038';
      for (const [ox, oy, r] of [[0, -13, 7], [-5, -10, 5], [5, -10, 5]]) {
        ctx.beginPath(); ctx.arc(ox * u, oy * u, r * u, 0, 7); ctx.fill();
      }
    } else if (pr.kind === 'rock') {
      ctx.fillStyle = '#8d6248';
      ctx.beginPath(); ctx.moveTo(-6 * u, 0); ctx.lineTo(-2 * u, -5 * u);
      ctx.lineTo(4 * u, -6 * u); ctx.lineTo(7 * u, 0); ctx.closePath(); ctx.fill();
    } else if (pr.kind === 'tent') {
      ctx.fillStyle = '#d8c9a3';
      ctx.beginPath(); ctx.moveTo(-9 * u, 0); ctx.lineTo(0, -8 * u); ctx.lineTo(9 * u, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#b3542e'; ctx.fillRect(-2 * u, -4.5 * u, 4 * u, 4.5 * u);
    } else if (pr.kind === 'tower') {
      ctx.strokeStyle = '#6b4a34'; ctx.lineWidth = clamp(u * 1.6, 1, 6);
      line(ctx, -7 * u, 0, -4 * u, -34 * u); line(ctx, 7 * u, 0, 4 * u, -34 * u);
      ctx.fillStyle = '#c8d4d8'; ctx.beginPath(); ctx.ellipse(0, -40 * u, 11 * u, 8 * u, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#b3542e'; ctx.fillRect(-11 * u, -42 * u, 22 * u, 3.4 * u);
    } else if (pr.kind === 'sock') {
      ctx.strokeStyle = '#e8e2d2'; ctx.lineWidth = clamp(u, 1, 4); line(ctx, 0, 0, 0, -16 * u);
      const w = Math.sin(t * 3) * 2 * u;
      ctx.fillStyle = '#e86a2e';
      ctx.beginPath(); ctx.moveTo(0, -16 * u); ctx.lineTo(13 * u, -14.6 * u + w);
      ctx.lineTo(13 * u, -12.4 * u + w); ctx.lineTo(0, -12.8 * u); ctx.closePath(); ctx.fill();
    } else if (pr.kind === 'truck') {
      ctx.fillStyle = '#c23b22'; ctx.fillRect(-11 * u, -6 * u, 22 * u, 6 * u);
      ctx.fillStyle = '#e8e2d2'; ctx.fillRect(3 * u, -10 * u, 7 * u, 4.5 * u);
      ctx.fillStyle = '#222'; ctx.beginPath();
      ctx.arc(-6 * u, 0, 2.6 * u, 0, 7); ctx.arc(6 * u, 0, 2.6 * u, 0, 7); ctx.fill();
    }
    ctx.restore();
  }
}
function line(ctx, x1, y1, x2, y2) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
export function drawFires(ctx, cam, fires, t, activeId) {
  const sorted = [...fires].sort((a, b) =>
    Math.hypot(b.x - cam.x, b.z - cam.z) - Math.hypot(a.x - cam.x, a.z - cam.z));
  for (const fire of sorted) {
    const base = project(cam, fire.x, fire.y, fire.z);
    if (!base || base.f > 5200) continue;
    const u = base.scale;
    if (!fire.out) {
      // Smoke column leaning with the dawn wind.
      for (let i = 0; i < 9; i++) {
        const hgt = 26 + i * 42, drift = i * 17 + Math.sin(t * 0.7 + i + fire.seed) * 8;
        const s = project(cam, fire.x + drift, fire.y + hgt, fire.z + i * 6);
        if (!s) continue;
        ctx.fillStyle = `rgba(88,72,76,${0.26 - i * 0.022})`;
        ctx.beginPath(); ctx.ellipse(s.x, s.y, (26 + i * 13) * u, (17 + i * 8) * u, 0, 0, 7); ctx.fill();
      }
      // Flame front: layered tongues flickering.
      for (let i = 0; i < 14; i++) {
        const ox = Math.sin(fire.seed + i * 2.39) * 62, oz = Math.cos(fire.seed + i * 1.71) * 62;
        const s = project(cam, fire.x + ox, terrainHeight(fire.x + ox, fire.z + oz), fire.z + oz);
        if (!s) continue;
        const fh = (20 + 15 * Math.sin(t * 9 + i * 2.7)) * (fire.intensity / 100) * s.scale;
        const grad = ctx.createLinearGradient(s.x, s.y, s.x, s.y - fh);
        grad.addColorStop(0, '#ff5a1e'); grad.addColorStop(0.55, '#ff9a2e'); grad.addColorStop(1, 'rgba(255,220,120,0)');
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.moveTo(s.x - 9 * s.scale, s.y);
        ctx.quadraticCurveTo(s.x, s.y - fh, s.x + 9 * s.scale, s.y); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,110,30,0.35)';
      ctx.beginPath(); ctx.ellipse(base.x, base.y, 86 * u, 20 * u, 0, 0, 7); ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(60,50,48,0.55)';
      ctx.beginPath(); ctx.ellipse(base.x, base.y, 80 * u, 18 * u, 0, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(200,205,210,0.5)';
      ctx.beginPath(); ctx.ellipse(base.x, base.y - 30 * u, 34 * u, 16 * u, 0, 0, 7); ctx.fill();
    }
    // Target ring hovering over the active fire.
    if (fire.id === activeId && !fire.out) {
      ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = clamp(u * 2.2, 1.6, 5);
      ctx.setLineDash([10, 7]); ctx.lineDashOffset = -t * 26;
      ctx.beginPath();
      for (let i = 0; i <= 28; i++) {
        const a = (i / 28) * Math.PI * 2;
        const s = project(cam, fire.x + Math.cos(a) * 95, fire.y + 120 + Math.sin(t * 2) * 6, fire.z + Math.sin(a) * 95);
        if (!s) continue;
        if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
      }
      ctx.stroke(); ctx.setLineDash([]);
    }
  }
}
export function drawClouds(ctx, cam, clouds) {
  for (const c of clouds) {
    const s = project(cam, c.x, c.y, c.z);
    if (!s || s.f > 6000) continue;
    ctx.fillStyle = 'rgba(255,214,190,0.5)';
    for (const [ox, oy, r] of [[0, 0, 1], [-0.6, 0.12, 0.7], [0.6, 0.1, 0.75], [0.1, -0.22, 0.8]]) {
      ctx.beginPath();
      ctx.ellipse(s.x + ox * c.s * s.scale, s.y + oy * c.s * s.scale,
        r * c.s * s.scale, r * c.s * s.scale * 0.32, 0, 0, 7);
      ctx.fill();
    }
  }
}
// The water bomber from chase view: orange/white livery, belly tank doors,
// spinning prop blur, nav lights, flaps and ailerons that answer the stick.
export function drawBomber(ctx, p, t) {
  const cx = VIEW.cx, cy = VIEW.cy + 118 - p.pitch * 130;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(p.bank * 0.86);
  const s = 1.18;
  ctx.scale(s, s);
  // Shadow-side wing + flaps/ailerons.
  const ail = clamp(p.bank, -1, 1) * 10;
  ctx.fillStyle = '#e8eef2';
  wing(ctx, -1, ail, p.flaps); wing(ctx, 1, -ail, p.flaps);
  // Tailplane + fin with patrol stripe.
  ctx.fillStyle = '#dfe7ec';
  ctx.beginPath(); ctx.moveTo(-58, 34); ctx.lineTo(58, 34); ctx.lineTo(44, 46); ctx.lineTo(-44, 46); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e86a2e';
  ctx.beginPath(); ctx.moveTo(-7, 40); ctx.lineTo(0, -34); ctx.lineTo(9, 40); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 15px system-ui'; ctx.textAlign = 'center';
  ctx.fillText('07', 1, 8);
  // Fuselage.
  const body = ctx.createLinearGradient(-30, 0, 30, 0);
  body.addColorStop(0, '#b9c6ce'); body.addColorStop(0.5, '#f4f8fa'); body.addColorStop(1, '#aebec7');
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.ellipse(0, 6, 30, 58, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#e86a2e'; ctx.fillRect(-30, 16, 60, 13);
  ctx.fillStyle = '#274b63';
  ctx.beginPath(); ctx.ellipse(0, -34, 19, 17, 0, 0, 7); ctx.fill(); // canopy glass
  ctx.fillStyle = 'rgba(190,230,255,0.75)';
  ctx.beginPath(); ctx.ellipse(-6, -40, 8, 6, -0.5, 0, 7); ctx.fill();
  // Belly tank doors (open while dropping).
  const open = p.dropping ? 15 : 2;
  ctx.fillStyle = '#8fa3ad';
  ctx.beginPath(); ctx.moveTo(-16, 30); ctx.lineTo(-16 - open, 52); ctx.lineTo(-2, 56); ctx.lineTo(-2, 30); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(16, 30); ctx.lineTo(16 + open, 52); ctx.lineTo(2, 56); ctx.lineTo(2, 30); ctx.closePath(); ctx.fill();
  // Prop blur disc ahead of the nose.
  ctx.strokeStyle = 'rgba(240,246,250,0.4)'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.ellipse(0, -58, 44, 10, 0, 0, 7); ctx.stroke();
  ctx.strokeStyle = 'rgba(40,48,56,0.55)'; ctx.lineWidth = 4;
  const pa = p.prop;
  line(ctx, Math.cos(pa) * -42, -58 + Math.sin(pa) * 8, Math.cos(pa) * 42, -58 - Math.sin(pa) * 8);
  // Nav lights + strobe.
  ctx.fillStyle = '#ff4040'; glowDot(ctx, -196, 2, 5);
  ctx.fillStyle = '#38e06a'; glowDot(ctx, 196, 2, 5);
  if (Math.sin(t * 7) > 0.86) { ctx.fillStyle = '#fff'; glowDot(ctx, 0, 58, 6); }
  ctx.restore();
  // Ground shadow.
  const ground = terrainHeight(p.x, p.z);
  ctx.fillStyle = `rgba(40,20,10,${clamp(0.4 - (p.y - ground) / 900, 0.04, 0.4)})`;
  ctx.beginPath(); ctx.ellipse(cx + 26, cy + 150, 120, 16, 0, 0, 7); ctx.fill();
}
function wing(ctx, side, ail, flaps) {
  ctx.beginPath();
  ctx.moveTo(side * 18, -6); ctx.lineTo(side * 198, 8 + ail);
  ctx.lineTo(side * 198, 20 + ail); ctx.lineTo(side * 18, 24);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e86a2e';
  ctx.beginPath();
  ctx.moveTo(side * 150, 5 + ail * 0.8); ctx.lineTo(side * 198, 8 + ail);
  ctx.lineTo(side * 198, 20 + ail); ctx.lineTo(side * 150, 17 + ail * 0.8);
  ctx.closePath(); ctx.fill();
  if (flaps) {
    ctx.fillStyle = '#c8d4da';
    ctx.beginPath();
    ctx.moveTo(side * 24, 24); ctx.lineTo(side * 96, 21);
    ctx.lineTo(side * 96, 33); ctx.lineTo(side * 24, 36);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#e8eef2';
}
function glowDot(ctx, x, y, r) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.arc(x, y, r * 2.4, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
}
export function drawWater(ctx, drops) {
  ctx.fillStyle = 'rgba(150,215,245,0.75)';
  for (const d of drops) {
    ctx.beginPath(); ctx.ellipse(d.x, d.y, d.r, d.r * 1.7, 0, 0, 7); ctx.fill();
  }
}
