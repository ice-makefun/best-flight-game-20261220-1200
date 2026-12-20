// Synthesised WebAudio: radial engine, slipstream wind, water rush,
// fire crackle near fronts, and soft chimes for mission events.
export class PatrolAudio {
  constructor() { this.ctx = null; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.gain.value = 0.5;
    this.master.connect(ctx.destination);
    // Engine: two detuned saws through a lowpass, pitch follows throttle.
    this.engineOsc = ctx.createOscillator(); this.engineOsc.type = 'sawtooth';
    this.engineOsc2 = ctx.createOscillator(); this.engineOsc2.type = 'square';
    this.engineFilter = ctx.createBiquadFilter(); this.engineFilter.type = 'lowpass';
    this.engineGain = ctx.createGain(); this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter); this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain); this.engineGain.connect(this.master);
    this.engineOsc.start(); this.engineOsc2.start();
    // Wind + water: filtered noise, gain follows speed / dropping / scooping.
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noise = ctx.createBufferSource(); this.noise.buffer = buf; this.noise.loop = true;
    this.noiseFilter = ctx.createBiquadFilter(); this.noiseFilter.type = 'bandpass';
    this.noiseFilter.frequency.value = 700;
    this.noiseGain = ctx.createGain(); this.noiseGain.gain.value = 0;
    this.noise.connect(this.noiseFilter); this.noiseFilter.connect(this.noiseGain);
    this.noiseGain.connect(this.master); this.noise.start();
  }
  update(p, heat) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = 42 + p.throttle * 88 + p.speed * 0.25;
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
    this.engineOsc2.frequency.setTargetAtTime(rpm * 1.494, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(320 + p.throttle * 900, t, 0.1);
    this.engineGain.gain.setTargetAtTime(p.crashed ? 0 : 0.05 + p.throttle * 0.1, t, 0.1);
    const rush = Math.min(0.16, p.speed / 900) + (p.dropping ? 0.14 : 0) + (p.scooping ? 0.18 : 0) + heat * 0.05;
    this.noiseGain.gain.setTargetAtTime(rush, t, 0.12);
    this.noiseFilter.frequency.setTargetAtTime(p.dropping || p.scooping ? 1500 : 620 + p.speed * 5, t, 0.12);
  }
  chime(kind) {
    if (!this.ctx) return;
    const notes = { out: [660, 880, 1180], scoop: [520, 780], warn: [220, 196],
      land: [523, 659, 784, 1046], crash: [140, 90] }[kind] || [660];
    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
      osc.type = kind === 'crash' ? 'sawtooth' : 'sine'; osc.frequency.value = freq;
      const at = this.ctx.currentTime + i * 0.13;
      gain.gain.setValueAtTime(0.16, at);
      gain.gain.exponentialRampToValueAtTime(0.001, at + 0.42);
      osc.connect(gain); gain.connect(this.master);
      osc.start(at); osc.stop(at + 0.45);
    });
  }
}
