// audio.js - all sound is synthesised with WebAudio: kicks, whistle, post clang,
// net and catch, the goal horn and crowd roar, UI clicks, a continuous crowd bed
// that reacts to the match and a short procedural music loop. Nothing is loaded
// from disk. Audio starts only after the first user gesture.

(function (FC) {
  'use strict';

  const A = {
    ctx: null,
    ready: false,
    muted: false,
    volumes: { master: FC.config.audio.master, sfx: FC.config.audio.sfx, music: FC.config.audio.music, crowd: FC.config.audio.crowd },
    nodes: {},
    noiseBuffer: null,
    musicTimer: 0,
    musicStep: 0,
    excitement: 0.2,
  };

  function makeNoise(ctx, seconds) {
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.5;
    }
    return buf;
  }

  A.init = function () {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volumes.master;
    this.master.connect(ctx.destination);
    this.sfx = ctx.createGain();
    this.sfx.gain.value = this.volumes.sfx;
    this.sfx.connect(this.master);
    this.music = ctx.createGain();
    this.music.gain.value = this.volumes.music * 0.5;
    this.music.connect(this.master);
    this.crowd = ctx.createGain();
    this.crowd.gain.value = 0;
    this.crowd.connect(this.master);
    this.noiseBuffer = makeNoise(ctx, 2.5);

    // Crowd bed: looping filtered noise with a slow swell.
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 700;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 120;
    src.connect(hp); hp.connect(lp); lp.connect(this.crowd);
    src.start();
    this.crowdFilter = lp;
    this.crowdGain = this.crowd;

    // Music pad: two slow detuned triangles under the arpeggio.
    this.padGain = ctx.createGain();
    this.padGain.gain.value = 0.05;
    this.padGain.connect(this.music);
    for (const f of [110, 164.81]) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = 0.5;
      o.connect(g); g.connect(this.padGain);
      o.start();
    }

    this.ready = true;
    if (ctx.state === 'suspended') ctx.resume();
  };

  A.setVolume = function (kind, v) {
    this.volumes[kind] = v;
    if (!this.ready) return;
    if (kind === 'master') this.master.gain.value = this.muted ? 0 : v;
    if (kind === 'sfx') this.sfx.gain.value = v;
    if (kind === 'music') this.music.gain.value = v * 0.5;
    if (kind === 'crowd') this.crowdGain.gain.value = v * this.excitement;
  };

  A.toggleMute = function () {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : this.volumes.master;
    return this.muted;
  };

  A.setExcitement = function (x) {
    this.excitement = Math.max(0, Math.min(1, x));
    if (this.readySoftware()) {
      const target = this.muted ? 0 : this.volumes.crowd * (0.25 + this.excitement * 0.75);
      this.crowdGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.4);
      this.crowdFilter.frequency.setTargetAtTime(500 + this.excitement * 1400, this.ctx.currentTime, 0.6);
    }
  };

  A.readySoftware = function () { return this.ready && this.ctx; };

  // -------------------------------------------------------------- one-shots ---
  A.kick = function (power) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const p = Math.max(0.1, Math.min(1, power || 0.5));
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160 + p * 60, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.08);
    g.gain.setValueAtTime(0.5 * p, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(g); g.connect(this.sfx);
    osc.start(t); osc.stop(t + 0.14);

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900 + p * 700;
    bp.Q.value = 0.9;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.35 * p, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    noise.connect(bp); bp.connect(ng); ng.connect(this.sfx);
    noise.start(t); noise.stop(t + 0.08);
  };

  A.post = function (strength) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const s = Math.max(0.2, strength || 0.5);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(880, t);
    osc.frequency.exponentialRampToValueAtTime(620, t + 0.25);
    g.gain.setValueAtTime(0.35 * s, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    osc.connect(g); g.connect(this.sfx);
    osc.start(t); osc.stop(t + 0.55);
    const o2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    o2.type = 'sine';
    o2.frequency.value = 1760;
    g2.gain.setValueAtTime(0.12 * s, t);
    g2.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    o2.connect(g2); g2.connect(this.sfx);
    o2.start(t); o2.stop(t + 0.32);
  };

  A.whistle = function (strength) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const s = Math.max(0.2, Math.min(1, strength || 0.6));
    const dur = 0.18 + s * 0.35;
    for (const detune of [0, 14]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 2750 + detune;
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 32;
      lfoGain.gain.value = 60;
      lfo.connect(lfoGain); lfoGain.connect(osc.frequency);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.10 * s, t + 0.02);
      g.gain.setValueAtTime(0.10 * s, t + dur - 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g); g.connect(this.sfx);
      osc.start(t); osc.stop(t + dur + 0.02);
      lfo.start(t); lfo.stop(t + dur);
    }
  };

  A.goalHorn = function () {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    for (const f of [196, 247, 294]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.setValueAtTime(f * 1.01, t + 0.7);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.10, t + 0.06);
      g.gain.setValueAtTime(0.10, t + 0.9);
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.5);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 1200;
      osc.connect(lp); lp.connect(g); g.connect(this.sfx);
      osc.start(t); osc.stop(t + 1.55);
    }
    this.cheer(1);
  };

  A.cheer = function (intensity) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const s = Math.max(0.2, Math.min(1, intensity || 0.7));
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900;
    bp.Q.value = 0.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.5 * s, t + 0.15);
    g.gain.exponentialRampToValueAtTime(0.001, t + 2.6);
    noise.connect(bp); bp.connect(g); g.connect(this.sfx);
    noise.start(t); noise.stop(t + 2.7);
    this.setExcitement(Math.min(1, this.excitement + 0.5));
  };

  A.groan = function () {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(120, t + 0.7);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.06, t + 0.1);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.8);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 500;
    osc.connect(lp); lp.connect(g); g.connect(this.sfx);
    osc.start(t); osc.stop(t + 0.85);
  };

  A.catch = function () {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(300, t);
    osc.frequency.exponentialRampToValueAtTime(180, t + 0.1);
    g.gain.setValueAtTime(0.25, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    osc.connect(g); g.connect(this.sfx);
    osc.start(t); osc.stop(t + 0.16);
  };

  A.card = function () {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = 880;
    g.gain.setValueAtTime(0.06, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(g); g.connect(this.sfx);
    osc.start(t); osc.stop(t + 0.13);
  };

  A.uiClick = function () {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = 660;
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(g); g.connect(this.sfx);
    osc.start(t); osc.stop(t + 0.07);
  };

  // ---------------------------------------------------------------- music ----
  const ARP = [0, 7, 12, 7, 3, 10, 15, 10, 5, 12, 17, 12, 3, 10, 15, 7];

  A.update = function (dt) {
    if (!this.ready || !this.ctx || this.ctx.state !== 'running') return;
    this.musicTimer -= dt;
    if (this.musicTimer <= 0) {
      this.musicTimer = 0.42;
      const step = this.musicStep++;
      const base = 110;
      const semis = ARP[step % ARP.length];
      const freq = base * Math.pow(2, semis / 12);
      const ctx = this.ctx, t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.03, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      osc.connect(g); g.connect(this.music);
      osc.start(t); osc.stop(t + 0.45);
    }
  };

  FC.audio = A;
}(window.FC = window.FC || {}));
