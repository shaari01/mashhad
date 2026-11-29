// أصوات التأثيرات: تُولَّد داخل البرنامج (بلا ملفات ولا حقوق) بطول التأثير نفسه،
// وعلى أحداث الرسم نفسها (ومضة البرق، الخدش، الرصاصة، الانفجارات)، فتتطابق مع الصورة في المعاينة والتصدير.
import { FXLIB, fxSeed } from './fxlib.js';
import { rnd } from './fxcore.js';
import { burnPhases, stormFlashes, strikeTime, monsterSlashes, bulletShots, glassTimes, kissTimes, flashTimes, fireworkBursts } from './fxreal.js';

const SR = 48000;
const cache = new Map();
const pending = new Map();

export const fxVol = (o) => o.vol ?? 0.5;
export function fxSoundKey(o) {
  const fx = FXLIB[o.content];
  if (o.kind !== 'fx' || !fx?.sound || fxVol(o) <= 0 || o.muted) return null;
  const D = Math.max(0.2, o.end - o.start);
  return `fxs:${o.content}:${D.toFixed(2)}:${(o.intensity ?? 1).toFixed(2)}:${fxSeed(o.seedId || o.id || o.content).toFixed(4)}`;
}
export const fxSoundBuffer = (key) => cache.get(key) || null;

export function renderFxSound(key) {
  if (cache.has(key)) return Promise.resolve(cache.get(key));
  if (pending.has(key)) return pending.get(key);
  const [, name, D, I, seed] = key.split(':');
  const fx = FXLIB[name];
  const pr = (async () => {
    const dur = +D;
    const ctx = new OfflineAudioContext(2, Math.ceil((dur + 0.05) * SR), SR);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    const out = ctx.createGain(); out.gain.value = 0.9;
    out.connect(comp); comp.connect(ctx.destination);
    const B = BUILD[fx.sound];
    if (B) B(ctx, out, dur, +seed, +I);
    const buf = await ctx.startRendering();
    cache.set(key, buf);
    if (cache.size > 60) cache.delete(cache.keys().next().value);
    pending.delete(key);
    return buf;
  })();
  pending.set(key, pr);
  return pr;
}

export async function ensureFxSounds(project) {
  const keys = (project.overlays || []).map(fxSoundKey).filter(Boolean);
  await Promise.all(keys.map((k) => renderFxSound(k).catch(() => null)));
}
// يضيف أصوات التأثيرات الجاهزة إلى خريطة الأصوات
export function addFxBuffers(buffers, project) {
  for (const o of project.overlays || []) { const k = fxSoundKey(o); const b = k && cache.get(k); if (b) buffers.set(k, b); }
  return buffers;
}

// ———— لبنات الصوت ————
const nb = new WeakMap();
function noiseBuf(ctx) {
  let b = nb.get(ctx);
  if (b) return b;
  b = ctx.createBuffer(2, SR * 2, SR);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let s = 1234 + c * 999; for (let i = 0; i < d.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; d[i] = s / 0x3fffffff - 1; } }
  nb.set(ctx, b);
  return b;
}
const rv = new WeakMap();
function reverb(ctx, out, sec = 2, wet = 0.35) {
  let c = rv.get(ctx);
  if (!c) {
    const ir = ctx.createBuffer(2, Math.ceil(SR * sec), SR);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3); }
    const conv = ctx.createConvolver(); conv.buffer = ir;
    const g = ctx.createGain(); g.gain.value = wet;
    conv.connect(g); g.connect(out);
    c = conv; rv.set(ctx, c);
  }
  return c;
}
// ضجيج مرشَّح مع غلاف: env = [[t, v], ...]
function noise(ctx, out, { t0 = 0, t1, type = 'lowpass', f = 1000, q = 0.7, env, pan = 0, fCurve } = {}) {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf(ctx); s.loop = true;
  const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
  if (fCurve) fCurve(fl.frequency);
  const g = ctx.createGain(); g.gain.value = 0;
  const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  s.connect(fl); fl.connect(g);
  if (p) { p.pan.value = pan; g.connect(p); p.connect(out); } else g.connect(out);
  g.gain.setValueAtTime(0, t0);
  for (const [t, v] of env) g.gain.linearRampToValueAtTime(v, Math.max(t0, t));
  s.start(t0, Math.random() * 1.5); s.stop(t1 ?? env[env.length - 1][0] + 0.05);
  return { fl, g };
}
function tone(ctx, out, { t0, type = 'sine', f, f2, fT, dur, peak = 0.3, a = 0.005, pan = 0 }) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t0);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + (fT || dur));
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(peak, t0 + a); g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + dur);
  o.connect(g);
  if (ctx.createStereoPanner && pan) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(out); } else g.connect(out);
  o.start(t0); o.stop(t0 + a + dur + 0.05);
  return o;
}
const burst = (ctx, out, t, dur, peak, f, type = 'bandpass', q = 1, pan = 0) => noise(ctx, out, { t0: t, type, f, q, pan, env: [[t + 0.002, peak], [t + dur, 0]] });

function crackle(ctx, out, D, seed, from, to, level = 1, I = 1) {
  noise(ctx, out, { t0: from, type: 'lowpass', f: 380, env: [[from + 0.6, 0.35 * level], [Math.max(from + 0.7, to - 0.6), 0.32 * level], [to, 0]] });
  noise(ctx, out, { t0: from, type: 'bandpass', f: 900, q: 0.6, env: [[from + 0.8, 0.12 * level], [Math.max(from + 0.9, to - 0.6), 0.12 * level], [to, 0]] });
  const n = Math.round((to - from) * 22 * I);
  for (let i = 0; i < n; i++) {
    const t = from + rnd(seed, i) * (to - from);
    burst(ctx, out, t, 0.004 + rnd(seed, i + 1) * 0.025, (0.15 + rnd(seed, i + 2) * 0.45) * level, 1500 + rnd(seed, i + 3) * 4000, 'bandpass', 2, rnd(seed, i + 4) - 0.5);
  }
}
function wind(ctx, out, seed, from, to, level = 1, f0 = 500) {
  const curve = (p) => { const n = 24, arr = new Float32Array(n); for (let i = 0; i < n; i++) arr[i] = f0 * (0.6 + rnd(seed, i + 300) * 0.9); p.setValueCurveAtTime(arr, from, Math.max(0.1, to - from)); };
  noise(ctx, out, { t0: from, type: 'bandpass', f: f0, q: 1.4, fCurve: curve, env: [[from + Math.min(1, (to - from) / 3), 0.5 * level], [Math.max(from + 0.2, to - Math.min(1, (to - from) / 3)), 0.5 * level], [to, 0]] });
  noise(ctx, out, { t0: from, type: 'highpass', f: 3000, env: [[from + 0.8, 0.05 * level], [to, 0]] });
}
function thunder(ctx, out, t, level = 1, seed = 1) {
  burst(ctx, out, t, 0.12, 0.8 * level, 2500, 'highpass');
  noise(ctx, out, { t0: t, type: 'lowpass', f: 160, env: [[t + 0.08, 0.9 * level], [t + 0.6, 0.5 * level], [t + 1.1, 0.75 * level], [t + 2.8, 0.2 * level], [t + 4, 0]] });
  for (let k = 0; k < 4; k++) { const tt = t + 0.3 + rnd(seed, k + 50) * 1.6; noise(ctx, out, { t0: tt, type: 'lowpass', f: 90, env: [[tt + 0.1, 0.6 * level], [tt + 1.2, 0]] }); }
}
function chimes(ctx, out, seed, from, to, rate = 2.5, level = 1) {
  const notes = [1318.5, 1568, 1760, 2093, 2349.3, 2637, 3136];
  const rev = reverb(ctx, out, 2.5, 0.5);
  const n = Math.round((to - from) * rate);
  for (let i = 0; i < n; i++) {
    const t = from + (i + rnd(seed, i) * 0.8) / rate;
    if (t > to - 0.3) break;
    const f = notes[Math.floor(rnd(seed, i + 1) * notes.length)], pan = rnd(seed, i + 2) - 0.5;
    tone(ctx, out, { t0: t, f, dur: 1.2, peak: 0.12 * level, pan });
    tone(ctx, rev, { t0: t, f, dur: 1.2, peak: 0.12 * level, pan });
  }
}

const BUILD = {
  burn(ctx, out, D, seed, I) {
    const ph = burnPhases(D);
    noise(ctx, out, { t0: 0, type: 'bandpass', f: 400, q: 1, fCurve: (p) => { p.setValueAtTime(200, 0); p.exponentialRampToValueAtTime(1800, 0.5); }, env: [[0.15, 0.7], [0.7, 0] ] });
    crackle(ctx, out, D, seed, 0.1, ph.ashB, 1.1, I);
    noise(ctx, out, { t0: ph.ashA, type: 'lowpass', f: 600, env: [[ph.ashB, 0.08], [ph.clear + 0.3, 0.04], [D, 0]] });
    wind(ctx, out, seed, ph.clear - 0.3, D, 0.9, 650);
  },
  fire(ctx, out, D, seed, I) { crackle(ctx, out, D, seed, 0, D, 1.1, I); noise(ctx, out, { t0: 0, type: 'lowpass', f: 140, env: [[0.8, 0.5], [D - 0.6, 0.5], [D, 0]] }); },
  wave(ctx, out, D, seed) {
    const a = 0.3 * D, b = 0.68 * D;
    noise(ctx, out, { t0: 0, type: 'lowpass', f: 500, q: 0.5, fCurve: (p) => { p.setValueAtTime(300, 0); p.linearRampToValueAtTime(2500, a); p.linearRampToValueAtTime(350, a + 0.8); }, env: [[a * 0.6, 0.6], [a, 1], [a + 1, 0.55], [b, 0.4], [D, 0]] });
    noise(ctx, out, { t0: a, type: 'lowpass', f: 220, env: [[a + 0.5, 0.5], [b, 0.45], [b + 0.5, 0.2], [D, 0]] });
    for (let i = 0; i < Math.round((b - a) * 4); i++) { const t = a + rnd(seed, i) * (b - a); tone(ctx, out, { t0: t, f: 300 + rnd(seed, i + 1) * 300, f2: 900 + rnd(seed, i + 2) * 600, dur: 0.06, peak: 0.12 }); }
    noise(ctx, out, { t0: b, type: 'highpass', f: 2500, env: [[b + 0.5, 0.15], [D, 0]] });
  },
  storm(ctx, out, D, seed) {
    noise(ctx, out, { t0: 0, type: 'bandpass', f: 3500, q: 0.4, env: [[0.8, 0.4], [D - 0.8, 0.4], [D, 0]] });
    noise(ctx, out, { t0: 0, type: 'lowpass', f: 700, env: [[1, 0.15], [D - 0.8, 0.15], [D, 0]] });
    stormFlashes(seed, D).forEach((tf, k) => thunder(ctx, out, tf + 0.25 + rnd(seed, k + 60) * 0.5, 0.9, seed + k));
  },
  lightning(ctx, out, D, seed) {
    const ts = strikeTime(D);
    noise(ctx, out, { t0: 0, type: 'lowpass', f: 120, env: [[ts, 0.25], [ts + 0.05, 0]] });
    for (let i = 0; i < 18; i++) burst(ctx, out, ts - 0.25 + i * 0.014, 0.01, 0.35, 5000, 'highpass');
    thunder(ctx, out, ts, 1.2, seed);
  },
  dust(ctx, out, D, seed) { wind(ctx, out, seed, 0, D, 1.1, 420); noise(ctx, out, { t0: 0, type: 'highpass', f: 5000, env: [[0.35 * D, 0.1], [0.7 * D, 0.1], [D, 0]] }); },
  smoke(ctx, out, D, seed) { noise(ctx, out, { t0: 0, type: 'lowpass', f: 260, env: [[0.45 * D, 0.45], [0.72 * D, 0.4], [D, 0]] }); wind(ctx, out, seed, 0, D, 0.35, 300); },
  glass(ctx, out, D, seed) {
    const T = glassTimes(D);
    tone(ctx, out, { t0: T.hit, f: 120, f2: 40, dur: 0.3, peak: 0.9 });
    burst(ctx, out, T.hit, 0.35, 0.9, 3500, 'highpass');
    burst(ctx, out, T.fall, 0.6, 0.7, 2500, 'highpass');
    for (let i = 0; i < 70; i++) {
      const t = T.fall + rnd(seed, i) * 1.8;
      tone(ctx, out, { t0: t, f: 2500 + rnd(seed, i + 1) * 5000, dur: 0.04 + rnd(seed, i + 2) * 0.35, peak: 0.08 + rnd(seed, i + 3) * 0.12, pan: rnd(seed, i + 4) - 0.5 });
    }
  },
  bats(ctx, out, D, seed, I) {
    const n = Math.round(D * 14 * I);
    for (let i = 0; i < n; i++) { const t = rnd(seed, i) * D * 0.85; tone(ctx, out, { t0: t, f: 6000 + rnd(seed, i + 1) * 3000, f2: 3500, dur: 0.04, peak: 0.1, pan: rnd(seed, i + 2) - 0.5 }); }
    noise(ctx, out, { t0: 0, type: 'lowpass', f: 400, env: [[0.3 * D, 0.35], [0.6 * D, 0.45], [0.85 * D, 0.1], [D, 0]] });
    const lfo = ctx.createOscillator(); lfo.frequency.value = 14; const lg = ctx.createGain(); lg.gain.value = 0.2;
    const fl = noise(ctx, out, { t0: 0, type: 'bandpass', f: 600, q: 1, env: [[0.3 * D, 0.25], [0.65 * D, 0.3], [D, 0]] });
    lfo.connect(lg); lg.connect(fl.g.gain); lfo.start(0); lfo.stop(D);
  },
  monster(ctx, out, D, seed) {
    const sl = monsterSlashes(D);
    const roar = (t, len) => {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(95, t); o.frequency.linearRampToValueAtTime(70, t + len);
      const vib = ctx.createOscillator(); vib.frequency.value = 23; const vg = ctx.createGain(); vg.gain.value = 18; vib.connect(vg); vg.connect(o.frequency);
      const f1 = ctx.createBiquadFilter(); f1.type = 'lowpass'; f1.frequency.value = 900;
      const f2 = ctx.createBiquadFilter(); f2.type = 'peaking'; f2.frequency.value = 550; f2.gain.value = 12;
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.7, t + 0.25); g.gain.linearRampToValueAtTime(0.5, t + len * 0.7); g.gain.linearRampToValueAtTime(0, t + len);
      o.connect(f1); f1.connect(f2); f2.connect(g); g.connect(out);
      o.start(t); o.stop(t + len + 0.1); vib.start(t); vib.stop(t + len + 0.1);
      noise(ctx, out, { t0: t, type: 'bandpass', f: 700, q: 0.8, env: [[t + 0.2, 0.35], [t + len, 0]] });
    };
    roar(Math.max(0, sl[0].t - 0.9), 1.6);
    sl.forEach((s, j) => {
      for (let k = 0; k < 4; k++) noise(ctx, out, { t0: s.t + k * 0.015, type: 'bandpass', f: 2500, q: 1.5, fCurve: (p) => { p.setValueAtTime(1500, s.t); p.exponentialRampToValueAtTime(6000, s.t + 0.18); }, env: [[s.t + k * 0.015 + 0.03, 0.4], [s.t + k * 0.015 + 0.2, 0]] });
      for (let m = 0; m < 6; m++) burst(ctx, out, s.t + 0.3 + rnd(seed, m + j * 10) * 0.4, 0.06, 0.3, 500, 'lowpass');
      if (j > 0) roar(s.t + 0.2, 1.3);
    });
  },
  bullet(ctx, out, D, seed, I) {
    const [ox, oy] = [0.5, 0.45];
    bulletShots(seed, D, I, ox, oy).forEach((s, k) => {
      burst(ctx, out, s.t, 0.18, 1, 1800, 'lowpass');
      tone(ctx, out, { t0: s.t, f: 160, f2: 45, dur: 0.25, peak: 1 });
      burst(ctx, out, s.t + 0.01, 0.08, 0.6, 4000, 'highpass');
      for (let i = 0; i < 25; i++) burst(ctx, out, s.t + 0.02 + rnd(seed, i + k * 30) * 0.15, 0.006, 0.35, 6000, 'highpass', 1, rnd(seed, i + 7) - 0.5);
      for (let i = 0; i < 8; i++) tone(ctx, out, { t0: s.t + 0.1 + rnd(seed, i + 40 + k * 9) * 0.6, f: 3500 + rnd(seed, i + 41) * 3500, dur: 0.15, peak: 0.07 });
    });
  },
  chimes(ctx, out, D, seed) { chimes(ctx, out, seed, 0, D, 2.2); noise(ctx, out, { t0: 0, type: 'bandpass', f: 600, q: 0.8, env: [[1, 0.06], [D - 1, 0.06], [D, 0]] }); },
  breeze(ctx, out, D, seed) { wind(ctx, out, seed, 0, D, 0.5, 700); chimes(ctx, out, seed + 3, 0.3, D, 1.6, 0.8); },
  flutter(ctx, out, D, seed) { chimes(ctx, out, seed, 0.2, D, 1.2, 0.7); for (let i = 0; i < D * 3; i++) { const t = rnd(seed, i + 9) * D; for (let k = 0; k < 6; k++) burst(ctx, out, t + k * 0.05, 0.02, 0.05, 900, 'bandpass'); } },
  sparkle(ctx, out, D, seed) { chimes(ctx, out, seed, 0.1, D, 4.5, 0.7); },
  kiss(ctx, out, D, seed, I) {
    kissTimes(seed, D, I).forEach((t, k) => {
      burst(ctx, out, t - 0.02, 0.03, 0.5, 1400, 'bandpass', 3);
      const o = tone(ctx, out, { t0: t, type: 'triangle', f: 700, f2: 380, dur: 0.12, peak: 0.25, pan: rnd(seed, k + 3) - 0.5 });
      void o;
    });
    chimes(ctx, out, seed, 0.2, D, 0.8, 0.6);
  },
  flashes(ctx, out, D, seed, I) {
    flashTimes(seed, D, I).forEach((f, k) => {
      const pan = f.x * 2 - 1;
      burst(ctx, out, f.t - 0.01, 0.015, 0.45, 3000, 'highpass', 1, pan);
      burst(ctx, out, f.t + 0.06, 0.02, 0.3, 1800, 'bandpass', 2, pan);
      if (k % 3 === 0) tone(ctx, out, { t0: Math.max(0, f.t - 0.4), f: 3000, f2: 6500, dur: 0.35, peak: 0.03, pan });
    });
  },
  fireworks(ctx, out, D, seed, I) {
    for (const b of fireworkBursts(seed, D, I)) {
      const pan = b.x * 1.6;
      tone(ctx, out, { t0: b.tl, f: 700, f2: 2400, fT: b.rise, dur: b.rise, peak: 0.06, a: 0.1, pan });
      const tb = b.tl + b.rise;
      tone(ctx, out, { t0: tb, f: 90, f2: 35, dur: 0.8, peak: 0.9, pan });
      noise(ctx, out, { t0: tb, type: 'lowpass', f: 900, pan, env: [[tb + 0.01, 0.8], [tb + 1.2, 0]] });
      thunder(ctx, reverb(ctx, out, 2.5, 0.3), tb, 0.2, seed + b.k);
      for (let i = 0; i < 30; i++) burst(ctx, out, tb + 0.3 + rnd(seed, i + b.k * 40) * 1.5, 0.005, 0.15, 5000, 'highpass', 1, pan + (rnd(seed, i) - 0.5) * 0.4);
    }
  },
  // أصوات التأثيرات القديمة
  boom(ctx, out, D) { for (let t = 0; t < D - 0.2; t += 3.2) { tone(ctx, out, { t0: t, f: 90, f2: 30, dur: 1.4, peak: 1 }); noise(ctx, out, { t0: t, type: 'lowpass', f: 900, env: [[t + 0.01, 0.9], [t + 1.5, 0]] }); } },
  rain(ctx, out, D) { noise(ctx, out, { t0: 0, type: 'bandpass', f: 3500, q: 0.4, env: [[0.6, 0.4], [D - 0.6, 0.4], [D, 0]] }); },
  water(ctx, out, D, seed) { noise(ctx, out, { t0: 0, type: 'lowpass', f: 600, env: [[0.8, 0.5], [D - 0.8, 0.5], [D, 0]] }); for (let i = 0; i < D * 3; i++) tone(ctx, out, { t0: rnd(seed, i) * D, f: 350, f2: 1000, dur: 0.06, peak: 0.1 }); },
  wind(ctx, out, D, seed) { wind(ctx, out, seed, 0, D, 0.9, 500); },
  hum(ctx, out, D) { const o = tone(ctx, out, { t0: 0, f: 70, dur: D, peak: 0.25, a: 0.5 }); void o; tone(ctx, out, { t0: 0, f: 140, dur: D, peak: 0.1, a: 0.5 }); },
  zap(ctx, out, D, seed) { for (let i = 0; i < D * 3; i++) tone(ctx, out, { t0: rnd(seed, i) * D, type: 'sawtooth', f: 2200, f2: 200, dur: 0.2, peak: 0.12 }); },
  splash(ctx, out, D) { for (let t = 0; t < D - 0.2; t += 1.6) noise(ctx, out, { t0: t, type: 'bandpass', f: 1200, q: 0.5, env: [[t + 0.02, 0.7], [t + 0.8, 0]] }); },
};

// أصوات للتأثيرات القديمة التي ليس لها صوت
const OLD = { explosion: 'boom', flame: 'fire', smoke: 'smoke', sparks: 'fire', splash: 'splash', drown: 'water', waves: 'water', rain: 'rain', flood: 'water', wind: 'wind', dust: 'dust', leaves: 'wind', bats: 'bats', ufo: 'hum', laser: 'zap', portal: 'hum', petals: 'breeze', lights: 'chimes', bokeh: 'sparkle' };
for (const [k, s] of Object.entries(OLD)) if (FXLIB[k] && !FXLIB[k].sound) FXLIB[k].sound = s;

// معاينة صوت التأثير عند اختياره من المكتبة
let pctx = null, psrc = null;
export async function previewFxSound(key, vol = 0.5) {
  stopFxPreview();
  if (!FXLIB[key]?.sound) return;
  const D = FXLIB[key].dur || 6;
  const k = `fxs:${key}:${D.toFixed(2)}:1.00:${fxSeed(key).toFixed(4)}`;
  const buf = await renderFxSound(k);
  pctx ||= new AudioContext();
  try { await pctx.resume(); } catch (e) {}
  const s = pctx.createBufferSource(); s.buffer = buf; s.loop = true;
  const g = pctx.createGain(); g.gain.value = vol * 1.6;
  s.connect(g); g.connect(pctx.destination); s.start();
  psrc = s;
}
export function stopFxPreview() { try { psrc?.stop(); } catch (e) {} psrc = null; }
