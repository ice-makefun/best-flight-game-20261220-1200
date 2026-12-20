// Ember Canyon world: a dawn desert canyon with a winding river, mesas,
// a dirt strip on the east plateau and six wildfire fronts to douse.
export const STRIP = { x: 1500, z: -900, heading: 0, length: 900, width: 46 };
export const WORLD_R = 5200;

export function riverCenterX(z) {
  return 300 * Math.sin(z * 0.00105) + 140 * Math.sin(z * 0.00034 + 1.7);
}
function noise2(x, z) {
  return Math.sin(x * 0.0031 + Math.sin(z * 0.0022) * 2.1) * 0.55
       + Math.cos(z * 0.0043 + Math.sin(x * 0.0017) * 1.6) * 0.45;
}
function smooth(a, b, v) {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
// Terrain height in metres. River floor ~6, canyon walls and mesas to ~330,
// east plateau flattened around the dirt strip.
export function terrainHeight(x, z) {
  const d = Math.abs(x - riverCenterX(z));
  const wall = 300 * (1 - Math.exp(-Math.pow(d / 780, 2)));
  const mesa = 70 * Math.max(0, noise2(x * 0.6, z * 0.6)) * smooth(500, 1400, d);
  const detail = 16 * noise2(x, z) * smooth(120, 620, d) + 4 * Math.sin(x * 0.02) * Math.cos(z * 0.017) * smooth(90, 400, d);
  let h = 6 + wall + mesa + detail;
  // River channel carved flat and wet.
  h = h * smooth(46, 150, d) + 4 * (1 - smooth(46, 150, d));
  // Dirt strip plateau.
  const sd = Math.hypot((x - STRIP.x) / 620, (z - STRIP.z) / 900);
  const flat = 1 - smooth(0.55, 1.25, sd);
  h = h * (1 - flat) + 252 * flat;
  // World rim rises so the canyon reads as enclosed.
  const rim = Math.hypot(x, z);
  h += 260 * smooth(4300, 5600, rim);
  return h;
}
export function isWater(x, z) {
  return Math.abs(x - riverCenterX(z)) < 52 && terrainHeight(x, z) < 14;
}
export function biomeColor(x, z, h) {
  const d = Math.abs(x - riverCenterX(z));
  if (d < 68) return [38, 118, 138];                    // river teal
  if (d < 104) return [196, 164, 110];                   // wet sand bank
  if (d < 240 && h < 90) return [116, 128, 76];         // cottonwood green
  const band = Math.sin(h * 0.045 + noise2(x, z) * 1.1); // strata bands
  if (h > 300) return [168, 104, 72];
  if (band > 0.45) return [190, 120, 78];               // red rock
  if (band > -0.2) return [205, 146, 92];               // sandstone
  return [180, 108, 72];                                 // shadow strata
}
// Six fire fronts on the canyon slopes, named for the patrol chart.
export function makeFires() {
  const spots = [
    ['Cottonwood Bend', -260, -1750], ['Horseshoe Wall', 430, -820],
    ['Juniper Shelf', -520, 60], ['Sycamore Wash', 380, 760],
    ['Ember Mesa', -700, 1420], ['Last Light Ridge', 560, 2050],
  ];
  return spots.map(([name, off, z], i) => {
    const x = riverCenterX(z) + off;
    return { id: i, name, x, z, y: terrainHeight(x, z), intensity: 100, out: false, seed: i * 37.7 };
  });
}
// Deterministic scatter: cacti, junipers, rocks, camp props near the strip.
function hash(n) { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); }
export function scatterProps() {
  const props = [];
  for (let i = 0; i < 900; i++) {
    const x = (hash(i * 3 + 1) - 0.5) * 8600, z = (hash(i * 3 + 2) - 0.5) * 8600;
    const h = terrainHeight(x, z), d = Math.abs(x - riverCenterX(z));
    if (d < 70 || h > 330) continue;
    const kind = d < 260 ? 'tree' : (hash(i * 7) < 0.55 ? 'cactus' : 'rock');
    props.push({ kind, x, z, y: h, s: 0.7 + hash(i * 11) * 0.9, rot: hash(i * 13) * 6.28 });
  }
  // Fire camp beside the strip: tents, water tower, windsock, truck.
  props.push({ kind: 'tower', x: STRIP.x + 120, z: STRIP.z - 260, y: 252, s: 1, rot: 0 });
  props.push({ kind: 'sock', x: STRIP.x + 52, z: STRIP.z + 210, y: 252, s: 1, rot: 0 });
  for (let i = 0; i < 5; i++)
    props.push({ kind: 'tent', x: STRIP.x + 150 + i * 34, z: STRIP.z + 60 + (i % 2) * 40, y: 252, s: 1, rot: i });
  props.push({ kind: 'truck', x: STRIP.x + 96, z: STRIP.z - 60, y: 252, s: 1, rot: 0.4 });
  return props;
}
export function makeClouds() {
  const clouds = [];
  for (let i = 0; i < 26; i++)
    clouds.push({ x: (hash(i * 17 + 3) - 0.5) * 9000, z: (hash(i * 19 + 5) - 0.5) * 9000,
      y: 640 + hash(i * 23) * 260, s: 180 + hash(i * 29) * 320 });
  return clouds;
}
export function stripLocal(x, z) {
  // u along strip (north +), v across.
  return { u: z - STRIP.z, v: x - STRIP.x };
}
export function onStrip(x, z) {
  const { u, v } = stripLocal(x, z);
  return Math.abs(u) < STRIP.length / 2 && Math.abs(v) < STRIP.width / 2;
}
