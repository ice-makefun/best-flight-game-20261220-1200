// HUD and cockpit: heading/speed/altitude tapes, target diamond, mission
// card, tank and hull bars, canyon minimap, lit instrument panel, screens.
import { VIEW, project } from './render.js';
import { clamp, headingDeg } from './flight.js';
import { riverCenterX, STRIP } from './world.js';

const INK = '#fff6e6', AMBER = '#ffd34d', PANEL = 'rgba(24,20,28,0.78)';
function panel(ctx, x, y, w, h, r = 12) {
  ctx.fillStyle = PANEL; ctx.strokeStyle = 'rgba(255,211,77,0.35)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); ctx.stroke();
}
export function drawHud(ctx, g, cam, t) {
  const p = g.plane;
  ctx.textBaseline = 'middle';
  drawHeadingTape(ctx, p);
  drawTape(ctx, 58, 'SPD', Math.round(p.speed * 1.94), 'kt', 10);
  drawTape(ctx, VIEW.w - 58, 'ALT', Math.round(p.y * 3.28), 'ft', 100);
  drawFlightPath(ctx, p);
  drawTarget(ctx, g, cam, t);
  drawMissionCard(ctx, g);
  drawMinimap(ctx, g);
  drawBars(ctx, g);
  if (p.stalled && Math.sin(t * 10) > -0.2) banner(ctx, 'STALL — NOSE DOWN, ADD POWER', '#ff5a4d');
  else if (g.message && t < g.messageUntil) banner(ctx, g.message, AMBER);
  if (p.scooping) banner(ctx, 'SCOOPING — TANK FILLING', '#7fd4f2');
}
function banner(ctx, text, color) {
  ctx.font = 'bold 25px system-ui'; ctx.textAlign = 'center';
  const w = ctx.measureText(text).width + 44;
  panel(ctx, VIEW.cx - w / 2, 118, w, 42, 10);
  ctx.fillStyle = color; ctx.fillText(text, VIEW.cx, 140);
}
function drawHeadingTape(ctx, p) {
  const hdg = headingDeg(p);
  panel(ctx, VIEW.cx - 210, 16, 420, 44);
  ctx.save(); ctx.beginPath(); ctx.roundRect(VIEW.cx - 210, 16, 420, 44, 12); ctx.clip();
  ctx.font = 'bold 17px system-ui'; ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 10) {
    const deg = ((Math.round(hdg / 10) * 10 + d) % 360 + 360) % 360;
    const x = VIEW.cx + (deg - hdg + (deg - hdg > 180 ? -360 : deg - hdg < -180 ? 360 : 0)) * 3.4;
    const label = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : String(deg / 10).padStart(2, '0');
    ctx.fillStyle = deg % 90 === 0 ? AMBER : INK;
    ctx.fillText(label, x, 32);
    ctx.fillRect(x - 1, 46, 2, 8);
  }
  ctx.restore();
  ctx.fillStyle = AMBER;
  ctx.beginPath(); ctx.moveTo(VIEW.cx - 9, 60); ctx.lineTo(VIEW.cx + 9, 60); ctx.lineTo(VIEW.cx, 72); ctx.closePath(); ctx.fill();
  ctx.font = 'bold 19px system-ui'; ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(hdg)).padStart(3, '0') + '°', VIEW.cx, 88);
}
function drawTape(ctx, x, label, value, unit, step) {
  panel(ctx, x - 42, 190, 84, 300);
  ctx.save(); ctx.beginPath(); ctx.roundRect(x - 42, 190, 84, 300, 12); ctx.clip();
  ctx.font = '15px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,246,230,0.75)';
  const base = Math.round(value / step) * step;
  for (let d = -5; d <= 5; d++) {
    const v = base + d * step, y = 340 - (v - value) * (step === 10 ? 2.6 : 0.26);
    if (v < 0) continue;
    ctx.fillText(String(v), x, y);
    ctx.fillRect(x - 30, y - 1, 12, 2); ctx.fillRect(x + 18, y - 1, 12, 2);
  }
  ctx.restore();
  ctx.fillStyle = '#1d1826'; ctx.strokeStyle = AMBER; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x - 40, 318, 80, 44, 8); ctx.fill(); ctx.stroke();
  ctx.fillStyle = INK; ctx.font = 'bold 24px system-ui'; ctx.textAlign = 'center';
  ctx.fillText(String(value), x, 336);
  ctx.font = '13px system-ui'; ctx.fillStyle = AMBER;
  ctx.fillText(label + ' ' + unit, x, 356);
}
function drawFlightPath(ctx, p) {
  const x = VIEW.cx, y = VIEW.cy - p.pitch * 300 + 40;
  ctx.strokeStyle = 'rgba(127,255,170,0.9)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(x, y, 13, 0, 7); ctx.stroke();
  line(ctx, x - 34, y, x - 15, y); line(ctx, x + 15, y, x + 34, y); line(ctx, x, y - 26, x, y - 15);
}
function line(ctx, x1, y1, x2, y2) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
function drawTarget(ctx, g, cam, t) {
  const target = g.target();
  if (!target) return;
  const s = project(cam, target.x, target.y + 90, target.z);
  const dist = Math.hypot(target.x - g.plane.x, target.z - g.plane.z);
  ctx.font = 'bold 16px system-ui'; ctx.textAlign = 'center';
  if (s && s.x > 30 && s.x < VIEW.w - 30 && s.y > 80 && s.y < VIEW.h - 40) {
    ctx.strokeStyle = AMBER; ctx.lineWidth = 2.6;
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(Math.PI / 4 + Math.sin(t * 3) * 0.06);
    ctx.strokeRect(-15, -15, 30, 30); ctx.restore();
    ctx.fillStyle = INK;
    ctx.fillText(target.name + '  ' + (dist / 1000).toFixed(1) + ' km', s.x, s.y - 34);
  } else {
    // Off-screen arrow clamped to the frame edge.
    const bearing = Math.atan2(target.x - g.plane.x, target.z - g.plane.z);
    let rel = bearing - g.plane.heading;
    while (rel > Math.PI) rel -= Math.PI * 2; while (rel < -Math.PI) rel += Math.PI * 2;
    const x = clamp(VIEW.cx + Math.sin(rel) * 520, 90, VIEW.w - 90);
    const y = Math.cos(rel) < 0 ? VIEW.h - 90 : 120;
    ctx.fillStyle = AMBER;
    ctx.save(); ctx.translate(x, y); ctx.rotate(rel);
    ctx.beginPath(); ctx.moveTo(0, -18); ctx.lineTo(12, 12); ctx.lineTo(0, 5); ctx.lineTo(-12, 12); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = INK; ctx.fillText(target.name + ' ' + (dist / 1000).toFixed(1) + ' km', x, y + 32);
  }
}
function drawMissionCard(ctx, g) {
  panel(ctx, 18, 16, 252, 140);
  ctx.textAlign = 'left';
  ctx.fillStyle = AMBER; ctx.font = 'bold 17px system-ui';
  ctx.fillText('EMBER CANYON PATROL', 34, 40);
  ctx.fillStyle = INK; ctx.font = '15px system-ui';
  const out = g.fires.filter(f => f.out).length;
  ctx.fillText(g.phase === 'land' ? 'All fires out — land on Strip 36' :
    'Douse the fire fronts: ' + out + ' / ' + g.fires.length, 34, 66);
  g.fires.forEach((f, i) => {
    const x = 40 + i * 36, y = 96;
    ctx.fillStyle = f.out ? '#57c785' : (g.activeFire === i ? '#ff7a2e' : '#8a4a34');
    ctx.beginPath(); ctx.arc(x, y, 11, 0, 7); ctx.fill();
    ctx.fillStyle = '#1d1826'; ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'center';
    ctx.fillText(f.out ? '✓' : String(i + 1), x, y + 1);
    ctx.textAlign = 'left';
    if (!f.out) { ctx.fillStyle = 'rgba(255,246,230,0.8)'; ctx.font = '11px system-ui';
      ctx.fillText(Math.round(f.intensity) + '%', x - 11, y + 24); }
  });
  ctx.fillStyle = INK; ctx.font = '14px system-ui';
  ctx.fillText('Score ' + g.score + '   Time ' + fmtTime(g.elapsed), 34, 140);
}
export function fmtTime(s) {
  const m = Math.floor(s / 60), ss = Math.floor(s % 60);
  return m + ':' + String(ss).padStart(2, '0');
}
function drawBars(ctx, g) {
  const p = g.plane;
  bar(ctx, 18, VIEW.h - 108, 'WATER TANK', p.tank, '#4db8e8', p.tank < 20 ? '#ff5a4d' : null);
  bar(ctx, 18, VIEW.h - 74, 'FUEL', p.fuel, '#ffb84d', p.fuel < 20 ? '#ff5a4d' : null);
  bar(ctx, 18, VIEW.h - 40, 'HULL', p.hull, '#57c785', p.hull < 35 ? '#ff5a4d' : null);
  // Throttle lever.
  panel(ctx, VIEW.w - 252, VIEW.h - 108, 234, 92);
  ctx.fillStyle = AMBER; ctx.font = 'bold 14px system-ui'; ctx.textAlign = 'left';
  ctx.fillText('THROTTLE', VIEW.w - 234, VIEW.h - 86);
  ctx.fillStyle = 'rgba(255,246,230,0.25)'; ctx.fillRect(VIEW.w - 234, VIEW.h - 70, 198, 14);
  ctx.fillStyle = '#ff7a2e'; ctx.fillRect(VIEW.w - 234, VIEW.h - 70, 198 * p.throttle, 14);
  ctx.fillStyle = INK; ctx.font = '14px system-ui';
  ctx.fillText((p.flaps ? 'FLAPS DOWN' : 'FLAPS UP') + '   ' + (g.cockpit ? 'COCKPIT' : 'CHASE') +
    '   WIND ' + Math.round(Math.hypot(g.wind.x, g.wind.z) * 1.94) + ' kt', VIEW.w - 234, VIEW.h - 38);
}
function bar(ctx, x, y, label, v, color, warn) {
  panel(ctx, x, y, 252, 30, 8);
  ctx.fillStyle = 'rgba(255,246,230,0.22)'; ctx.fillRect(x + 104, y + 9, 118, 12);
  ctx.fillStyle = warn || color; ctx.fillRect(x + 104, y + 9, 118 * clamp(v, 0, 100) / 100, 12);
  ctx.fillStyle = INK; ctx.font = 'bold 12.5px system-ui'; ctx.textAlign = 'left';
  ctx.fillText(label, x + 12, y + 16);
  ctx.textAlign = 'right'; ctx.fillText(Math.round(v) + '%', x + 244, y + 16); ctx.textAlign = 'left';
}
function drawMinimap(ctx, g) {
  const x = VIEW.w - 252, y = 16, w = 234, h = 196;
  panel(ctx, x, y, w, h);
  const mx = wx => x + w / 2 + wx * 0.021, mz = wz => y + h / 2 - wz * 0.021;
  ctx.strokeStyle = '#4db8e8'; ctx.lineWidth = 5; ctx.beginPath();
  for (let z = -4200; z <= 4200; z += 200) {
    const px = mx(riverCenterX(z)), py = mz(z);
    if (z === -4200) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.fillStyle = '#e8dcc0'; ctx.fillRect(mx(STRIP.x) - 3, mz(STRIP.z + 450), 6, 900 * 0.021);
  ctx.font = '11px system-ui'; ctx.fillStyle = INK; ctx.textAlign = 'left';
  ctx.fillText('STRIP 36', mx(STRIP.x) + 7, mz(STRIP.z));
  for (const f of g.fires) {
    ctx.fillStyle = f.out ? '#57c785' : '#ff5a1e';
    ctx.beginPath(); ctx.arc(mx(f.x), mz(f.z), f.id === g.activeFire && !f.out ? 7 : 5, 0, 7); ctx.fill();
  }
  const p = g.plane;
  ctx.save(); ctx.translate(mx(p.x), mz(p.z)); ctx.rotate(p.heading);
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = AMBER; ctx.font = 'bold 12px system-ui';
  ctx.fillText('CANYON CHART', x + 12, y + 18);
}
// Lit cockpit: glareshield, six gauges, warning lamps, yoke that moves.
export function drawCockpit(ctx, g, t) {
  const p = g.plane;
  const dash = ctx.createLinearGradient(0, 430, 0, VIEW.h);
  dash.addColorStop(0, '#3a3340'); dash.addColorStop(1, '#17131f');
  ctx.fillStyle = dash;
  ctx.beginPath(); ctx.moveTo(0, VIEW.h); ctx.lineTo(0, 520);
  ctx.quadraticCurveTo(VIEW.cx, 428, VIEW.w, 520); ctx.lineTo(VIEW.w, VIEW.h); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,211,77,0.4)'; ctx.lineWidth = 2; ctx.stroke();
  // Window pillars.
  ctx.fillStyle = '#241e2e';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(86, 0); ctx.lineTo(210, 540); ctx.lineTo(0, 600); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(VIEW.w, 0); ctx.lineTo(VIEW.w - 86, 0); ctx.lineTo(VIEW.w - 210, 540); ctx.lineTo(VIEW.w, 600); ctx.closePath(); ctx.fill();
  gauge(ctx, 330, 592, 62, 'AIRSPEED', p.speed * 1.94 / 200, Math.round(p.speed * 1.94) + ' kt');
  attitude(ctx, 500, 592, 62, p);
  gauge(ctx, 670, 592, 62, 'ALTIMETER', (p.y * 3.28 % 1000) / 1000, Math.round(p.y * 3.28) + ' ft');
  gauge(ctx, 840, 592, 62, 'HEADING', headingDeg(p) / 360, String(Math.round(headingDeg(p))).padStart(3, '0') + '°');
  gauge(ctx, 1006, 592, 62, 'WATER TANK', p.tank / 100, Math.round(p.tank) + '%');
  // Warning lamps.
  const lamps = [['STALL', p.stalled, '#ff5a4d'], ['FLAPS', p.flaps, '#57c785'],
    ['TANK LOW', p.tank < 20, '#ffb84d'], ['HEAT', g.heatWarn, '#ff7a2e'], ['SCOOP', p.scooping, '#4db8e8']];
  lamps.forEach(([label, on, color], i) => {
    const x = 438 + i * 104, y = 496;
    ctx.fillStyle = on ? color : 'rgba(255,246,230,0.14)';
    ctx.beginPath(); ctx.roundRect(x - 46, y - 15, 92, 30, 7); ctx.fill();
    ctx.fillStyle = on ? '#1d1826' : 'rgba(255,246,230,0.45)';
    ctx.font = 'bold 13px system-ui'; ctx.textAlign = 'center'; ctx.fillText(label, x, y + 1);
  });
  // Yoke.
  ctx.save(); ctx.translate(VIEW.cx, 700); ctx.rotate(p.bank * 0.8);
  ctx.strokeStyle = '#0f0c16'; ctx.lineWidth = 17; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-86, -26); ctx.quadraticCurveTo(0, 22, 86, -26); ctx.stroke();
  ctx.strokeStyle = '#574b63'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(-86, -30); ctx.quadraticCurveTo(0, 16, 86, -30); ctx.stroke();
  ctx.fillStyle = '#e86a2e'; ctx.beginPath(); ctx.arc(0, 6, 17, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 13px system-ui'; ctx.textAlign = 'center'; ctx.fillText('07', 0, 7);
  ctx.restore();
}
function gauge(ctx, x, y, r, label, frac, value) {
  ctx.fillStyle = '#100d18'; ctx.strokeStyle = '#8a7a5c'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,240,210,0.85)'; ctx.lineWidth = 2;
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + i * Math.PI * 1.5 / 10;
    line(ctx, x + Math.cos(a) * (r - 12), y + Math.sin(a) * (r - 12),
      x + Math.cos(a) * (r - 5), y + Math.sin(a) * (r - 5));
  }
  const a = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  line(ctx, x, y, x + Math.cos(a) * (r - 16), y + Math.sin(a) * (r - 16));
  ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fill();
  ctx.fillStyle = INK; ctx.font = 'bold 14px system-ui'; ctx.textAlign = 'center';
  ctx.fillText(value, x, y + r - 20);
  ctx.fillStyle = 'rgba(255,246,230,0.65)'; ctx.font = '11px system-ui';
  ctx.fillText(label, x, y + r + 14);
}
function attitude(ctx, x, y, r, p) {
  ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.clip();
  ctx.translate(x, y); ctx.rotate(-p.bank);
  ctx.fillStyle = '#5d86b8'; ctx.fillRect(-r, -r + p.pitch * 90, r * 2, r);
  ctx.fillStyle = '#8a5638'; ctx.fillRect(-r, p.pitch * 90, r * 2, r);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; line(ctx, -r, p.pitch * 90, r, p.pitch * 90);
  ctx.restore();
  ctx.strokeStyle = '#8a7a5c'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
  ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 4;
  line(ctx, x - 30, y, x - 10, y); line(ctx, x + 10, y, x + 30, y);
  ctx.fillStyle = 'rgba(255,246,230,0.65)'; ctx.font = '11px system-ui'; ctx.textAlign = 'center';
  ctx.fillText('ATTITUDE', x, y + r + 14);
}
export function drawTitle(ctx, g) {
  ctx.fillStyle = 'rgba(20,14,24,0.42)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.textAlign = 'center';
  ctx.fillStyle = AMBER; ctx.font = 'bold 74px system-ui';
  ctx.fillText('EMBER CANYON', VIEW.cx, 168);
  ctx.fillStyle = INK; ctx.font = 'bold 30px system-ui';
  ctx.fillText('WATER BOMBER PATROL', VIEW.cx, 216);
  ctx.font = '19px system-ui';
  ctx.fillText('Dawn patrol, Bomber 07: douse six fire fronts, skim the river to refill,', VIEW.cx, 268);
  ctx.fillText('then bring her home to Strip 36 before the wind rises.', VIEW.cx, 296);
  panel(ctx, VIEW.cx - 330, 336, 660, 196);
  ctx.textAlign = 'left'; ctx.font = '17px system-ui'; ctx.fillStyle = INK;
  const rows = [
    '↑ ↓  or mouse        pitch          ← →  roll / turn',
    'Shift / Ctrl / wheel   throttle       SPACE  drop water',
    'Skim the river low    refill tank    F  flaps    C  cockpit',
    'P  pause               R  restart     ENTER  take off',
  ];
  rows.forEach((r, i) => ctx.fillText(r, VIEW.cx - 292, 378 + i * 38));
  ctx.textAlign = 'center'; ctx.fillStyle = AMBER; ctx.font = 'bold 26px system-ui';
  ctx.fillText('PRESS ENTER TO ROLL', VIEW.cx, 596);
}
export function drawDebrief(ctx, g) {
  ctx.fillStyle = 'rgba(20,14,24,0.55)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  panel(ctx, VIEW.cx - 320, 130, 640, 440);
  ctx.textAlign = 'center';
  const won = g.phase === 'won';
  ctx.fillStyle = won ? '#57c785' : '#ff5a4d'; ctx.font = 'bold 52px system-ui';
  ctx.fillText(won ? 'CANYON SAVED' : 'BOMBER DOWN', VIEW.cx, 205);
  ctx.fillStyle = INK; ctx.font = '20px system-ui';
  const out = g.fires.filter(f => f.out).length;
  ctx.fillText(won ? 'All six fronts doused and Bomber 07 is home.' : g.endReason, VIEW.cx, 252);
  ctx.font = '19px system-ui'; ctx.textAlign = 'left';
  const rows = [
    ['Fires out', out + ' / ' + g.fires.length],
    ['Water dropped', Math.round(g.waterDropped) + ' % of tank'],
    ['River scoops', String(g.scoops)],
    ['Hull remaining', Math.round(g.plane.hull) + '%'],
    ['Sortie time', fmtTime(g.elapsed)],
    ['Landing grade', g.landingGrade || '—'],
    ['FINAL SCORE', String(g.score)],
  ];
  rows.forEach(([k, v], i) => {
    ctx.fillStyle = i === rows.length - 1 ? AMBER : INK;
    ctx.font = (i === rows.length - 1 ? 'bold ' : '') + '20px system-ui';
    ctx.fillText(k, VIEW.cx - 230, 306 + i * 36);
    ctx.textAlign = 'right'; ctx.fillText(v, VIEW.cx + 230, 306 + i * 36); ctx.textAlign = 'left';
  });
  ctx.textAlign = 'center'; ctx.fillStyle = AMBER; ctx.font = 'bold 23px system-ui';
  ctx.fillText('PRESS R TO FLY AGAIN', VIEW.cx, 640);
}
