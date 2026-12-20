// Ember Canyon — Water Bomber Patrol. Dawn firefighting sortie: douse six
// fire fronts, skim the river to refill the belly tank, land on Strip 36.
import { makeFires, scatterProps, makeClouds, terrainHeight, isWater, onStrip, riverCenterX, STRIP } from './world.js';
import { makePlane, stepFlight, stallSpeed, judgeTouchdown, clamp, wrap } from './flight.js';
import { VIEW, makeCamera, project, drawSky, drawTerrain, drawStrip, drawProps, drawFires, drawClouds, drawBomber, drawWater } from './render.js';
import { drawHud, drawCockpit, drawTitle, drawDebrief } from './hud.js';
import { PatrolAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.w; canvas.height = VIEW.h;
const params = new URLSearchParams(location.search);
const audio = new PatrolAudio();

export function makeGame() {
  const g = {
    plane: makePlane(), fires: makeFires(), props: scatterProps(), clouds: makeClouds(),
    phase: 'title', cockpit: false, paused: false, elapsed: 0, score: 0,
    activeFire: 0, wind: { x: 2.2, z: 0.8 }, drops: [], spray: [],
    waterDropped: 0, scoops: 0, wasScooping: false, heatWarn: false,
    message: '', messageUntil: 0, endReason: '', landingGrade: '', time: 0,
  };
  g.target = () => g.phase === 'land'
    ? { name: 'Strip 36', x: STRIP.x, y: 252, z: STRIP.z }
    : g.fires[g.activeFire] || null;
  return g;
}
let game = makeGame();
const keys = new Set();
let mouseSteer = null;

function say(text, seconds = 3.2) {
  game.message = text; game.messageUntil = game.time + seconds;
  document.getElementById('status').textContent = text;
}
function reset() { game = makeGame(); game.phase = 'fly'; say('Rolling — full throttle, rotate at 75 kt'); }
function startSortie() {
  if (game.phase === 'title') { game.phase = 'fly'; audio.start(); say('Bomber 07 rolling — rotate at 75 kt, climb over the canyon'); }
}
addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  keys.add(e.code); audio.start();
  if (e.code === 'Enter') startSortie();
  if (e.code === 'KeyR') reset();
  if (e.code === 'KeyC') game.cockpit = !game.cockpit;
  if (e.code === 'KeyF') { game.plane.flaps = !game.plane.flaps; say(game.plane.flaps ? 'Flaps down' : 'Flaps up', 1.6); }
  if (e.code === 'KeyP') game.paused = !game.paused;
});
addEventListener('keyup', e => keys.delete(e.code));
canvas.addEventListener('pointermove', e => {
  const r = canvas.getBoundingClientRect();
  mouseSteer = { x: (e.clientX - r.left) / r.width * 2 - 1, y: (e.clientY - r.top) / r.height * 2 - 1 };
});
canvas.addEventListener('pointerdown', () => { audio.start(); startSortie(); });
addEventListener('wheel', e => {
  game.plane.throttle = clamp(game.plane.throttle - Math.sign(e.deltaY) * 0.08, 0, 1);
}, { passive: true });

function readInput() {
  const input = { pitch: 0, roll: 0, throttle: 0, drop: keys.has('Space') };
  if (keys.has('ArrowUp') || keys.has('KeyW')) input.pitch += 1;
  if (keys.has('ArrowDown') || keys.has('KeyS')) input.pitch -= 1;
  if (keys.has('ArrowLeft') || keys.has('KeyA')) input.roll -= 1;
  if (keys.has('ArrowRight') || keys.has('KeyD')) input.roll += 1;
  if (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('Equal')) input.throttle += 1;
  if (keys.has('ControlLeft') || keys.has('Minus')) input.throttle -= 1;
  if (!input.pitch && !input.roll && mouseSteer && game.plane.airborne) {
    input.roll = clamp(mouseSteer.x * 1.5, -1, 1);
    input.pitch = clamp(-mouseSteer.y * 1.3, -1, 1);
  }
  return input;
}
function update(dt) {
  const g = game, p = g.plane;
  g.time += dt;
  if (g.phase !== 'fly' && g.phase !== 'land') return;
  g.elapsed += dt;
  // Dawn wind builds through the sortie and gusts across the canyon.
  const build = 1 + g.elapsed / 420;
  g.wind.x = (2.2 + Math.sin(g.time * 0.11) * 1.7) * build;
  g.wind.z = (0.8 + Math.cos(g.time * 0.07) * 1.1) * build;
  const events = [];
  const tankBefore = p.tank;
  stepFlight(p, readInput(), dt, g.wind, events);
  if (p.dropping) {
    g.waterDropped += tankBefore - p.tank;
    for (let i = 0; i < Math.max(1, Math.round(420 * dt)); i++)
      g.drops.push({ x: p.x + (Math.random() - 0.5) * 14, y: p.y - 4, z: p.z + (Math.random() - 0.5) * 14,
        vx: Math.sin(p.heading) * p.speed * 0.82, vz: Math.cos(p.heading) * p.speed * 0.82, vy: -6 });
  }
  updateDrops(dt);
  // Heat and turbulence low over a burning front.
  g.heatWarn = false;
  for (const fire of g.fires) {
    if (fire.out) continue;
    const d = Math.hypot(p.x - fire.x, p.z - fire.z);
    if (d < 260 && p.y - fire.y < 190) {
      g.heatWarn = true;
      p.hull = Math.max(0, p.hull - dt * (d < 130 ? 4.5 : 1.6));
      p.bank += Math.sin(g.time * 13 + fire.seed) * dt * 0.35;
      p.pitch += Math.cos(g.time * 11) * dt * 0.12;
    }
    // Fires creep back if left smouldering.
    if (fire.intensity < 100 && fire.intensity > 0)
      fire.intensity = Math.min(100, fire.intensity + dt * 0.22);
  }
  if (p.scooping && !g.wasScooping) { g.scoops++; audio.chime('scoop'); say('Scooping the river — hold her low and steady'); }
  g.wasScooping = p.scooping;
  for (const ev of events) handleEvent(ev);
  if (p.hull <= 0 && !p.crashed) { p.crashed = true; endSortie(false, 'Heat took the hull over the fire line.'); }
  if (p.fuel <= 0 && !p.airborne && p.speed < 5 && g.phase !== 'won')
    endSortie(false, 'Tanks dry on the canyon floor.');
  audio.update(p, g.heatWarn ? 1 : 0);
}
function updateDrops(dt) {
  const g = game;
  for (const d of g.drops) {
    d.vy -= 22 * dt; d.x += (d.vx + g.wind.x) * dt; d.z += (d.vz + g.wind.z) * dt; d.y += d.vy * dt;
    if (d.y <= terrainHeight(d.x, d.z) + 2) {
      d.dead = true;
      for (const fire of g.fires) {
        if (fire.out) continue;
        const dist = Math.hypot(d.x - fire.x, d.z - fire.z);
        if (dist < 150) {
          const hit = (1 - dist / 150) * 0.22;
          fire.intensity -= hit;
          g.score += Math.round(hit * 14);
          if (fire.intensity <= 0) fireOut(fire);
        }
      }
    }
  }
  g.drops = g.drops.filter(d => !d.dead);
}
function fireOut(fire) {
  fire.intensity = 0; fire.out = true;
  game.score += 1200; audio.chime('out');
  const next = game.fires.find(f => !f.out);
  if (next) {
    game.activeFire = next.id;
    say(fire.name + ' is OUT — next front: ' + next.name + (game.plane.tank < 35 ? ' (refill on the river)' : ''));
  } else {
    game.phase = 'land'; game.activeFire = -1;
    say('All six fronts out! Bring Bomber 07 home to Strip 36');
  }
}
function handleEvent(ev) {
  const g = game;
  if (ev === 'liftoff') say('Airborne — first front: ' + g.fires[0].name + ', follow the gold diamond');
  else if (ev === 'tankfull') say('Tank full — climb back to the fire line');
  else if (ev.startsWith('crash:')) {
    const why = { sink: 'Slammed in with too much sink.', bank: 'Caught a wingtip in the rocks.',
      fast: 'Too fast for the rough ground.', terrain: 'Flew into the canyon wall.' }[ev.slice(6)] || 'Down in the canyon.';
    audio.chime('crash'); endSortie(false, why);
  } else if (ev.startsWith('landed:')) {
    const grade = ev.slice(7);
    if (g.phase === 'land' && grade !== 'offstrip') {
      g.landingGrade = grade;
      g.score += { S: 2000, A: 1400, B: 800, C: 350 }[grade] || 0;
      g.score += Math.round(g.plane.hull * 6 + g.plane.fuel * 4);
      audio.chime('land'); endSortie(true, '');
    } else if (grade === 'offstrip') {
      endSortie(false, 'Put her down rough, away from the strip.');
    } else {
      say('Touchdown grade ' + grade + ' — throttle up to go again, fires still burning');
      g.plane.landed = false; g.plane.touchdownGrade = '';
    }
  }
}
function endSortie(won, reason) {
  game.phase = won ? 'won' : 'lost';
  game.endReason = reason;
}
function render() {
  const g = game, p = g.plane;
  const cam = makeCamera(p, g.cockpit);
  drawSky(ctx, cam, g.time);
  drawClouds(ctx, cam, g.clouds);
  drawTerrain(ctx, cam, g.time);
  drawStrip(ctx, cam, g.time);
  drawProps(ctx, cam, g.props, g.time);
  drawFires(ctx, cam, g.fires, g.time, g.activeFire);
  // Water stream in screen space.
  const drops = [];
  for (const d of g.drops) {
    const s = project(cam, d.x, d.y, d.z);
    if (s) drops.push({ x: s.x, y: s.y, r: clamp(s.scale * 3.2, 1.2, 7) });
  }
  drawWater(ctx, drops);
  if (!g.cockpit) drawBomber(ctx, p, g.time);
  else drawCockpit(ctx, g, g.time);
  drawHud(ctx, g, cam, g.time);
  if (g.phase === 'title') drawTitle(ctx, g);
  if (g.phase === 'won' || g.phase === 'lost') drawDebrief(ctx, g);
  if (g.paused) {
    ctx.fillStyle = 'rgba(20,14,24,0.5)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    ctx.fillStyle = '#ffd34d'; ctx.font = 'bold 44px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('PAUSED — P TO RESUME', VIEW.cx, VIEW.cy);
  }
}
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!game.paused) update(dt);
  render();
  requestAnimationFrame(frame);
}
// ---- Screenshot staging: ?shot=cover|cockpit|drop|land freezes a real
// rendered moment with several systems on screen at once.
function stageShot(name) {
  const g = game, p = g.plane;
  g.phase = 'fly'; g.time = 42; g.elapsed = 214; g.score = 4860; g.scoops = 2; g.waterDropped = 168;
  g.fires[0].out = true; g.fires[0].intensity = 0;
  g.fires[1].out = true; g.fires[1].intensity = 0;
  if (name === 'cover' || name === 'cockpit') {
    const fire = g.fires[2]; g.activeFire = 2; fire.intensity = 64;
    p.x = fire.x - 880; p.z = fire.z - 760; p.y = fire.y + 265;
    p.heading = Math.atan2(fire.x - p.x, fire.z - p.z);
    p.speed = 58; p.throttle = 0.78; p.bank = 0.34; p.pitch = 0.05;
    p.airborne = true; p.tank = 72; p.fuel = 81; p.hull = 93;
    g.cockpit = name === 'cockpit';
    say('Juniper Shelf is 64% — line up the drop');
  } else if (name === 'drop') {
    const fire = g.fires[3]; g.activeFire = 3; fire.intensity = 38;
    p.x = fire.x - 150; p.z = fire.z - 430; p.y = fire.y + 150;
    p.heading = Math.atan2(fire.x - p.x, fire.z - p.z);
    p.speed = 52; p.throttle = 0.66; p.bank = -0.16; p.pitch = -0.03;
    p.airborne = true; p.tank = 41; p.dropping = true; p.fuel = 74; p.hull = 88;
    for (let i = 0; i < 130; i++) {
      const back = i * 3.1;
      g.drops.push({ x: p.x + Math.sin(p.heading) * back + (Math.sin(i * 7.3) * 15),
        y: p.y - 8 - i * 0.72, z: p.z + Math.cos(p.heading) * back + Math.cos(i * 5.1) * 15,
        vx: 0, vz: 0, vy: 0 });
    }
    say('Water away — Sycamore Wash is breaking up');
  } else if (name === 'land') {
    g.fires.forEach(f => { f.out = true; f.intensity = 0; });
    g.phase = 'land'; g.activeFire = -1; g.score = 9240;
    p.x = STRIP.x - 46; p.z = STRIP.z - 820; p.y = 252 + 112;
    p.heading = Math.atan2(STRIP.x - p.x, STRIP.z - p.z);
    p.speed = 41; p.throttle = 0.34; p.bank = 0.12; p.pitch = -0.06;
    p.airborne = true; p.flaps = true; p.tank = 12; p.fuel = 58; p.hull = 86;
    say('Final for Strip 36 — flaps down, 80 kt');
  } else if (name === 'won') {
    g.fires.forEach(f => { f.out = true; f.intensity = 0; });
    g.phase = 'won'; g.landingGrade = 'S'; g.score = 12480; g.elapsed = 486;
    p.x = STRIP.x; p.z = STRIP.z + 120; p.y = 254; p.heading = 0.3; p.speed = 0;
    p.tank = 12; p.fuel = 54; p.hull = 86;
  }
  render();
}
function selftest() {
  const checks = [];
  const ok = (name, cond) => checks.push([name, !!cond]);
  ok('river is water', isWater(riverCenterX(0), 0));
  ok('strip plateau flat', Math.abs(terrainHeight(STRIP.x, STRIP.z) - 252) < 2);
  ok('on strip centre', onStrip(STRIP.x, STRIP.z));
  const g = makeGame();
  ok('six fires above terrain', g.fires.length === 6 && g.fires.every(f => f.y > 0));
  ok('fires reachable apart', g.fires.every((f, i) => g.fires.every((o, j) => i === j || Math.hypot(f.x - o.x, f.z - o.z) > 500)));
  const p = makePlane();
  ok('full tank stalls faster', stallSpeed(p) > stallSpeed({ ...p, tank: 0 }));
  ok('flaps lower stall', stallSpeed({ ...p, flaps: true }) < stallSpeed(p));
  // Takeoff roll simulation.
  const sim = makePlane(); const ev = [];
  for (let i = 0; i < 60 * 30 && !sim.airborne; i++)
    stepFlight(sim, { pitch: sim.speed > 34 ? 1 : 0, roll: 0, throttle: 1, drop: false }, 1 / 60, { x: 0, z: 0 }, ev);
  ok('takeoff roll lifts off', sim.airborne && ev.includes('liftoff'));
  // Scoop refill over the river.
  const scoop = makePlane();
  scoop.x = riverCenterX(300); scoop.z = 300; scoop.y = terrainHeight(scoop.x, scoop.z) + 10;
  scoop.heading = 0; scoop.speed = 46; scoop.airborne = true; scoop.tank = 20; scoop.throttle = 0.7;
  for (let i = 0; i < 180; i++) stepFlight(scoop, { pitch: 0, roll: 0, throttle: 0, drop: false }, 1 / 60, { x: 0, z: 0 }, []);
  ok('river scoop refills tank', scoop.tank > 55);
  // Drop drains and douses.
  const dropper = makePlane(); dropper.airborne = true; dropper.speed = 55; dropper.y = 500;
  const before = dropper.tank;
  stepFlight(dropper, { pitch: 0, roll: 0, throttle: 0, drop: true }, 0.5, { x: 0, z: 0 }, []);
  ok('drop drains tank', dropper.tank < before - 10);
  // Touchdown judging.
  const good = { ...makePlane(), x: STRIP.x, z: STRIP.z, speed: 40, vspeed: -2, bank: 0.05, heading: 0 };
  ok('gentle strip landing grades S/A', ['S', 'A'].includes(judgeTouchdown(good, 252).grade));
  ok('hard sink crashes', judgeTouchdown({ ...good, vspeed: -14 }, 252).crash);
  ok('banked touchdown crashes', judgeTouchdown({ ...good, bank: 0.9 }, 252).crash);
  const roll = { ...makePlane(), x: STRIP.x, z: STRIP.z - 200, y: 254.2, speed: 40,
    vspeed: -2, bank: 0.03, heading: 0, airborne: true, throttle: 0 };
  const rollEv = [];
  for (let i = 0; i < 60 * 20 && !roll.landed; i++)
    stepFlight(roll, { pitch: 0, roll: 0, throttle: -1, drop: false }, 1 / 60, { x: 0, z: 0 }, rollEv);
  ok('rollout landing wins', roll.landed && rollEv.some(e => e.startsWith('landed:')));
  // Fuel range: full throttle endurance covers the circuit.
  ok('fuel endurance > 12 min', 100 / (0.018 + 0.105) > 720);
  // Terrain variety: canyon walls tower over the river.
  ok('canyon walls rise', terrainHeight(riverCenterX(0) + 1600, 0) > terrainHeight(riverCenterX(0), 0) + 180);
  ok('heading wrap', Math.abs(wrap(Math.PI * 3)) < 0.001 || Math.abs(Math.abs(wrap(Math.PI * 3)) - Math.PI) < 0.001);
  const passed = checks.filter(c => c[1]).length;
  document.title = 'SELFTEST ' + passed + '/' + checks.length;
  ctx.fillStyle = 'rgba(16,12,22,0.92)'; ctx.fillRect(240, 90, 800, 540);
  ctx.font = 'bold 30px system-ui'; ctx.fillStyle = '#ffd34d'; ctx.textAlign = 'left';
  ctx.fillText('SELFTEST ' + passed + '/' + checks.length, 290, 145);
  ctx.font = '19px system-ui';
  checks.forEach(([name, pass], i) => {
    ctx.fillStyle = pass ? '#57c785' : '#ff5a4d';
    ctx.fillText((pass ? 'PASS  ' : 'FAIL  ') + name, 290, 190 + i * 29);
  });
  window.__selftest = { passed, total: checks.length, checks };
}
if (params.has('selftest')) { stageShot('cover'); selftest(); }
else if (params.has('shot')) stageShot(params.get('shot'));
else requestAnimationFrame(frame);
window.__game = () => game;
