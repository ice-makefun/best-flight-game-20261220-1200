# Ember Canyon — Water Bomber Patrol

[![make.fun competition](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/ice-makefun/best-flight-game-20261220-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/ice-makefun/best-flight-game-20261220-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)

Dawn patrol over a burning canyon. **Ember Canyon** is a complete flight
game in the browser: pilot water bomber *07* over a procedural desert canyon
at first light — red-rock strata, a winding teal river, cottonwoods, cacti,
mesas and a dirt strip with a fire camp — and douse six named wildfire
fronts before the wind rises.

## The sortie

- **Take off** from Strip 36, climb over the canyon and follow the gold
  diamond to the active fire front, ringed in gold under its smoke column.
- **Drop water** (SPACE): the belly doors open and the stream falls with
  your speed and the wind — lead the fire, fly low, but not so low the heat
  cooks your hull and turbulence throws the wings around.
- **Refill by scooping**: skim the river low and steady and the tank fills;
  a full tank is heavy, raises your stall speed and drags in the climb.
- Fires creep back if left smouldering, fuel burns with throttle, and the
  dawn wind builds and gusts through the sortie.
- **Bring her home**: with all six fronts out, land on Strip 36 — flaps
  down, aligned, gentle sink — for a touchdown grade S/A/B/C and the debrief.

## Flying

Keyboard and mouse: arrows/WASD or mouse steer pitch and roll (bank-to-turn
model with stall buffet and nose-drop), Shift/Ctrl or wheel for throttle,
SPACE drop, F flaps, C chase/cockpit camera (lit gauges: airspeed, attitude,
altimeter, heading, water tank, warning lamps, moving yoke), P pause,
R restart. HUD shows heading tape, speed and altitude tapes, flight-path
marker, target diamond with distance, mission card, water/fuel/hull bars and
a canyon chart minimap. Sound is synthesised WebAudio: radial engine,
slipstream, water rush and mission chimes. No network, no assets, system
fonts only.

## Source layout

- `game/src/world.js` — canyon terrain, river, strip, fires, scatter props
- `game/src/flight.js` — flight model, scoop/drop, touchdown judging
- `game/src/render.js` — dawn sky, terrain mesh, fires, strip, the bomber
- `game/src/hud.js` — HUD tapes, minimap, cockpit instruments, screens
- `game/src/audio.js` — synthesised engine/wind/water audio
- `game/src/main.js` — sortie loop, mission logic, input, selftest, shots

Open `game/index.html` in desktop Chrome, or serve it with `node serve.ts`.
`?selftest=1` runs the built-in checks; `?shot=cover|cockpit|drop|land`
stages the screenshot moments.

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

MIT licensed; see `LICENSE`.
