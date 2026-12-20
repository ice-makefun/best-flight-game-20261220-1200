// Flight model: bank-to-turn, thrust/drag, stall, flaps, water tank weight,
// scoop refill on the river, heat damage over fires, judged touchdown.
import { terrainHeight, isWater, onStrip, stripLocal, STRIP } from './world.js';

export function makePlane() {
  return {
    x: STRIP.x, z: STRIP.z - 330, y: 254, heading: 0, pitch: 0, bank: 0,
    speed: 0, throttle: 0, vspeed: 0, flaps: false, airborne: false,
    tank: 100, fuel: 100, hull: 100, dropping: false, scooping: false,
    stalled: false, crashed: false, landed: false, prop: 0, touchdownGrade: '',
  };
}
export function stallSpeed(p) { return (p.flaps ? 24 : 31) + p.tank * 0.045; }
export function agl(p) { return p.y - terrainHeight(p.x, p.z); }

export function stepFlight(p, input, dt, wind, events) {
  p.prop += dt * (6 + p.throttle * 55);
  if (p.crashed || p.landed) { p.speed = Math.max(0, p.speed - 14 * dt); return; }
  p.throttle = clamp(p.throttle + input.throttle * dt * 0.85, 0, 1);
  const authority = clamp(p.speed / 42, 0.15, 1);
  p.bank += (input.roll * 0.95 - p.bank) * Math.min(1, dt * 3.2) * authority + (input.roll ? 0 : 0);
  if (!input.roll) p.bank *= Math.max(0, 1 - dt * 1.1);
  p.bank = clamp(p.bank, -1.15, 1.15);
  const targetPitch = input.pitch * 0.42;
  p.pitch += (targetPitch - p.pitch) * Math.min(1, dt * 2.4) * authority;
  p.stalled = p.airborne && p.speed < stallSpeed(p);
  if (p.stalled) p.pitch -= dt * 0.55;
  p.pitch = clamp(p.pitch, -0.62, 0.55);

  const weight = 1 + p.tank * 0.0035;
  const thrust = p.throttle * 24 / weight;
  const drag = 0.0038 * p.speed * p.speed / weight + (p.flaps ? 1.6 : 0) + Math.abs(p.bank) * 1.1;
  const gravityAlong = -9.81 * Math.sin(p.pitch) * 0.62;
  p.speed = Math.max(0, p.speed + (thrust - drag + gravityAlong) * dt);
  p.fuel = Math.max(0, p.fuel - dt * (0.018 + p.throttle * 0.105));
  if (p.fuel <= 0) p.throttle = 0;

  if (p.airborne) {
    const turn = Math.tan(p.bank) * 9.81 / Math.max(26, p.speed) * 0.92;
    p.heading = wrap(p.heading + turn * dt);
    const liftSink = p.stalled ? -7.5 : 0;
    p.vspeed = p.speed * Math.sin(p.pitch) * 0.86 + liftSink;
  } else {
    if (p.touchdownGrade) { // rollout braking after a judged touchdown
      p.speed = Math.max(0, p.speed - dt * (4 + p.speed * 0.22));
      if (p.speed < 12 && !p.landed) { p.landed = true; events.push('landed:' + p.touchdownGrade); }
    }
    p.heading = wrap(p.heading + input.roll * dt * clamp(p.speed / 30, 0, 1) * 0.35);
    p.vspeed = 0;
    p.y = terrainHeight(p.x, p.z) + 2.2;
    if (p.speed > stallSpeed(p) + 5 && (input.pitch > 0.12 || p.speed > 58)) {
      p.airborne = true; p.touchdownGrade = ''; p.pitch = 0.24; p.vspeed = 4.5; p.y += 1.5; events.push('liftoff');
    }
  }
  const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
  p.x += (fx * p.speed * Math.cos(p.pitch) + wind.x) * dt;
  p.z += (fz * p.speed * Math.cos(p.pitch) + wind.z) * dt;
  p.y += p.vspeed * dt;
  const ground = terrainHeight(p.x, p.z);
  const overWater = isWater(p.x, p.z);

  // Scoop: skim the river low and slow to refill the belly tank.
  p.scooping = false;
  if (p.airborne && overWater && p.y - ground < 16 && p.speed > 30 && p.speed < 62 && p.tank < 100) {
    p.scooping = true;
    p.tank = Math.min(100, p.tank + dt * 26);
    p.speed = Math.max(28, p.speed - dt * 3.2);
    if (p.tank >= 100) events.push('tankfull');
  }
  // Water drop stream.
  p.dropping = input.drop && p.tank > 0 && p.airborne;
  if (p.dropping) p.tank = Math.max(0, p.tank - dt * 22);

  if (p.y <= ground + 2.2 && p.vspeed < 2) {
    p.y = ground + 2.2;
    if (!p.airborne) return;
    const verdict = judgeTouchdown(p, ground);
    if (verdict.crash) { p.crashed = true; events.push('crash:' + verdict.why); }
    else if (onStrip(p.x, p.z) && p.speed < 46) {
      p.airborne = false; p.touchdownGrade = verdict.grade;
      if (p.speed < 12) { p.landed = true; events.push('landed:' + verdict.grade); }
    } else if (overWater && p.speed > 30 && p.speed < 62 && Math.abs(p.bank) < 0.3) {
      p.y = ground + 6; // planing on the river, keep flying
    } else if (p.speed < 20 && Math.abs(p.bank) < 0.35 && p.vspeed > -4) {
      p.airborne = false; p.landed = true; events.push('landed:offstrip');
    } else { p.crashed = true; events.push('crash:terrain'); }
  }
  if (p.y > 1500) { p.y = 1500; p.pitch = Math.min(p.pitch, 0); }
}
export function judgeTouchdown(p, ground) {
  const { v } = stripLocal(p.x, p.z);
  const align = Math.abs(wrap(p.heading - STRIP.heading));
  if (p.vspeed < -9) return { crash: true, why: 'sink' };
  if (Math.abs(p.bank) > 0.55) return { crash: true, why: 'bank' };
  if (p.speed > 78) return { crash: true, why: 'fast' };
  let score = 100 - Math.abs(p.vspeed) * 6 - Math.abs(p.bank) * 60
    - Math.max(0, p.speed - 44) * 1.2 - align * 46 - Math.abs(v) * 0.5;
  if (!onStrip(p.x, p.z)) score -= 35;
  const grade = score >= 82 ? 'S' : score >= 64 ? 'A' : score >= 44 ? 'B' : 'C';
  return { crash: false, grade, score: Math.round(score) };
}
export function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
export function wrap(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }
export function headingDeg(p) { return ((p.heading * 180 / Math.PI) % 360 + 360) % 360; }
