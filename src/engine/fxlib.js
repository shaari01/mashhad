// مكتبة التأثيرات الواقعية (ملف مشهد، القسم 4): كل تأثير طبقة فوق المقطع.
// كلها مولَّدة بالكود (جزيئات وأشكال)، رسم أصلي لبرنامج مشهد بلا ملفات خارجية.
// كل جزيء دالة صافية في الزمن (لا محاكاة تراكمية)، فيطابق التصدير المعاينة إطارًا بإطار.

import { REAL } from './fxreal.js';

export const FX_GROUPS = {
  real: 'واقعية',
  romance: 'رومانسية',
  fire: 'انفجار ونار',
  water: 'ماء',
  wind: 'رياح وغبار',
  creatures: 'مخلوقات',
  scifi: 'خيال علمي',
  fun: 'مرح',
};

const TAU = Math.PI * 2;
const fract = (x) => x - Math.floor(x);
export const rnd = (seed, i) => fract(Math.sin(seed * 12.9898 + i * 78.233 + 0.1) * 43758.5453);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;

// بقع ضوء ناعمة محضَّرة مسبقًا (أسرع من إنشاء تدرج لكل جزيء)
const sprites = new Map();
function soft(color, hard = 0) {
  const k = color + hard;
  let c = sprites.get(k);
  if (c) return c;
  c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(64, 64) : Object.assign(document.createElement('canvas'), { width: 64, height: 64 });
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, color);
  gr.addColorStop(clamp(hard, 0, 0.95), color);
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  sprites.set(k, c);
  return c;
}
function blob(ctx, color, x, y, r, a = 1, hard = 0) {
  if (r <= 0.3 || a <= 0.003) return;
  const ga = ctx.globalAlpha;
  ctx.globalAlpha = ga * clamp(a, 0, 1);
  ctx.drawImage(soft(color, hard), x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = ga;
}
// إطلاق مستمر: كل جزيء له زمن ولادة n/rate، ويعيش life ثانية
function emit(t, rate, life, fn) {
  const n0 = Math.max(0, Math.floor((t - life) * rate)), n1 = Math.floor(t * rate);
  for (let n = n0; n <= n1; n++) {
    const age = t - n / rate;
    if (age < 0 || age > life) continue;
    fn(n, age, age / life);
  }
}
// لون اللهب حسب العمر: أبيض ← أصفر ← برتقالي ← أحمر
const FIRE = ['rgba(255,255,230,1)', 'rgba(255,220,90,1)', 'rgba(255,140,30,1)', 'rgba(220,60,20,1)', 'rgba(120,30,10,1)'];
const fireColor = (q) => FIRE[Math.min(FIRE.length - 1, Math.floor(q * FIRE.length))];

function flames(ctx, w, h, t, I, seed, { width = 1, base = 0.5, height = 0.6, rate = 90 } = {}) {
  const prev = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = 'lighter';
  const S = Math.min(w, h);
  emit(t, rate * I, 1.1, (n, age, q) => {
    const r1 = rnd(seed, n), r2 = rnd(seed, n + 0.5), r3 = rnd(seed, n + 0.25);
    const x = (r1 - 0.5) * w * width * (1 - q * 0.6) + Math.sin(age * 9 + r2 * 6) * S * 0.02 * q;
    const y = h * base - q * h * height * (0.7 + r3 * 0.5);
    const r = S * 0.09 * (1 - q * 0.75) * (0.6 + r2 * 0.8);
    blob(ctx, fireColor(q), x, y, r, (1 - q) * 0.55);
  });
  ctx.globalCompositeOperation = prev;
}
function smoke(ctx, w, h, t, I, seed, { rate = 14, base = 0.45, spread = 0.6, dark = false } = {}) {
  const S = Math.min(w, h);
  emit(t, rate * I, 3.2, (n, age, q) => {
    const r1 = rnd(seed, n + 3), r2 = rnd(seed, n + 7);
    const x = (r1 - 0.5) * w * spread + Math.sin(age * 1.3 + r2 * 9) * S * 0.06 + q * S * 0.1;
    const y = h * base - q * h * 0.9;
    const r = S * (0.08 + q * 0.28) * (0.7 + r2 * 0.6);
    blob(ctx, dark ? 'rgba(40,40,40,1)' : 'rgba(150,150,150,1)', x, y, r, (q < 0.15 ? q / 0.15 : 1 - q) * 0.35);
  });
}

export const FXLIB = {
  // ———— انفجار ونار ————
  explosion: { label: 'انفجار', group: 'fire', blend: 'source-over', draw(ctx, w, h, t, I, seed) {
    const S = Math.min(w, h);
    const T = t % 3.2; // يتكرر كل 3.2 ث إن طالت المدة
    // ومضة وموجة صدمة
    if (T < 0.25) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; blob(ctx, 'rgba(255,250,220,1)', 0, 0, S * (0.3 + T * 2.5), 1 - T / 0.25); ctx.restore(); }
    if (T < 0.6) { ctx.save(); ctx.strokeStyle = `rgba(255,230,180,${0.6 * (1 - T / 0.6)})`; ctx.lineWidth = S * 0.02; ctx.beginPath(); ctx.arc(0, 0, S * T * 1.4, 0, TAU); ctx.stroke(); ctx.restore(); }
    // دخان بعد الانفجار
    const N = Math.round(40 * I);
    for (let i = 0; i < N; i++) {
      const a = rnd(seed, i) * TAU, sp = S * (0.25 + rnd(seed, i + 1) * 0.5), start = 0.15 + rnd(seed, i + 2) * 0.3;
      const age = T - start; if (age < 0) continue;
      const q = clamp(age / 2.8, 0, 1), d = sp * (1 - Math.pow(1 - Math.min(1, age / 1.2), 3));
      blob(ctx, 'rgba(70,65,60,1)', Math.cos(a) * d, Math.sin(a) * d * 0.7 - q * S * 0.35, S * (0.1 + q * 0.22), (1 - q) * 0.55);
    }
    // كرة النار
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 70 * I; i++) {
      const a = rnd(seed, i + 50) * TAU, sp = S * (0.15 + rnd(seed, i + 51) * 0.45), life = 0.6 + rnd(seed, i + 52) * 0.8;
      const q = clamp(T / life, 0, 1); if (q >= 1) continue;
      const d = sp * (1 - Math.pow(1 - q, 3));
      blob(ctx, fireColor(q), Math.cos(a) * d, Math.sin(a) * d * 0.8 - q * S * 0.12, S * (0.07 + 0.08 * (1 - q)), (1 - q) * 0.7);
    }
    // شظايا مضيئة
    for (let i = 0; i < 30 * I; i++) {
      const a = rnd(seed, i + 90) * TAU, sp = S * (0.8 + rnd(seed, i + 91)), life = 0.9;
      const q = T / life; if (q >= 1) continue;
      const x = Math.cos(a) * sp * q, y = Math.sin(a) * sp * q + q * q * S * 0.5;
      blob(ctx, 'rgba(255,200,80,1)', x, y, S * 0.012, 1 - q, 0.5);
    }
    ctx.restore();
  } },
  fire: { label: 'نار', group: 'fire', blend: 'source-over', draw(ctx, w, h, t, I, seed) {
    smoke(ctx, w, h, t, I * 0.6, seed, { base: 0.1, spread: 0.8, dark: true });
    flames(ctx, w, h, t, I, seed, { width: 0.95, base: 0.5, height: 0.75, rate: 160 });
  } },
  flame: { label: 'لهب', group: 'fire', blend: 'source-over', draw(ctx, w, h, t, I, seed) {
    flames(ctx, w, h, t, I, seed, { width: 0.16, base: 0.35, height: 0.6, rate: 70 });
  } },
  smoke: { label: 'دخان', group: 'fire', blend: 'source-over', draw(ctx, w, h, t, I, seed) {
    smoke(ctx, w, h, t, I * 1.6, seed, { base: 0.5, spread: 0.7 });
  } },
  sparks: { label: 'شرر', group: 'fire', blend: 'lighter', draw(ctx, w, h, t, I, seed) {
    const S = Math.min(w, h);
    ctx.lineCap = 'round';
    emit(t, 60 * I, 1.2, (n, age, q) => {
      const a = -Math.PI / 2 + (rnd(seed, n) - 0.5) * 1.6, sp = S * (0.6 + rnd(seed, n + 1) * 0.9);
      const vx = Math.cos(a) * sp, vy = Math.sin(a) * sp, g = S * 1.4;
      const x = vx * age, y = h * 0.4 + vy * age + 0.5 * g * age * age;
      const x2 = x - vx * 0.03, y2 = y - (vy + g * age) * 0.03;
      ctx.strokeStyle = `rgba(255,${Math.round(220 - q * 120)},${Math.round(120 - q * 100)},${1 - q})`;
      ctx.lineWidth = S * 0.006;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2); ctx.stroke();
    });
  } },
  // ———— ماء ————
  splash: { label: 'ماء ورذاذ', group: 'water', blend: 'source-over', draw(ctx, w, h, t, I, seed) {
    const S = Math.min(w, h), T = t % 1.6;
    for (let i = 0; i < 90 * I; i++) {
      const a = -Math.PI / 2 + (rnd(seed, i) - 0.5) * 2.2, sp = S * (0.5 + rnd(seed, i + 1) * 0.9), g = S * 2.2;
      const x = Math.cos(a) * sp * T, y = h * 0.35 + Math.sin(a) * sp * T + 0.5 * g * T * T;
      if (y > h / 2) continue;
      const r = S * (0.006 + rnd(seed, i + 2) * 0.012);
      blob(ctx, 'rgba(220,240,255,1)', x, y, r * 2, 0.9 * (1 - T / 1.6), 0.55);
    }
    blob(ctx, 'rgba(200,230,255,1)', 0, h * 0.38, S * 0.3 * Math.min(1, T * 3), 0.25 * (1 - T / 1.6));
  } },
  drown: { label: 'غرق', group: 'water', blend: 'source-over', draw(ctx, w, h, t, I, seed, dur) {
    const lvl = clamp(t / Math.max(0.5, dur * 0.8), 0, 1) * I;
    waterBody(ctx, w, h, t, h / 2 - h * clamp(lvl, 0, 1.05), seed, 0.6);
  } },
  waves: { label: 'أمواج', group: 'water', blend: 'source-over', draw(ctx, w, h, t, I, seed) {
    waterBody(ctx, w, h, t, h / 2 - h * 0.28 * I, seed, 0.55, true);
  } },
  rain: { label: 'مطر', group: 'water', blend: 'source-over', draw(ctx, w, h, t, I, seed) { rainDraw(ctx, w, h, t, I, seed); } },
  flood: { label: 'طوفان', group: 'water', blend: 'source-over', draw(ctx, w, h, t, I, seed, dur) {
    ctx.fillStyle = 'rgba(20,30,50,.25)'; ctx.fillRect(-w / 2, -h / 2, w, h);
    rainDraw(ctx, w, h, t, I * 2, seed);
    waterBody(ctx, w, h, t, h / 2 - h * 0.6 * clamp(t / Math.max(0.5, dur * 0.7), 0, 1), seed, 0.7);
  } },
  // ———— رياح وغبار ————
  wind: { label: 'رياح', group: 'wind', blend: 'source-over', draw(ctx, w, h, t, I, seed) {
    const S = Math.min(w, h);
    ctx.lineCap = 'round';
    for (let i = 0; i < 26 * I; i++) {
      const sp = w * (0.8 + rnd(seed, i) * 0.8), y0 = (rnd(seed, i + 1) - 0.5) * h, len = w * (0.15 + rnd(seed, i + 2) * 0.25);
      const x = fract(t * sp / (w * 1.6) + rnd(seed, i + 3)) * (w * 1.6) - w * 0.8 - len;
      ctx.strokeStyle = `rgba(255,255,255,${0.12 + rnd(seed, i + 4) * 0.18})`;
      ctx.lineWidth = S * (0.003 + rnd(seed, i + 5) * 0.004);
      ctx.beginPath();
      for (let k = 0; k <= 10; k++) { const xx = x + (len * k) / 10, yy = y0 + Math.sin((xx / w) * 6 + t * 3 + i) * S * 0.02; k ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); }
      ctx.stroke();
    }
  } },
  dust: { label: 'عاصفة غبار', group: 'wind', blend: 'source-over', draw(ctx, w, h, t, I, seed) {
    const S = Math.min(w, h);
    const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    g.addColorStop(0, `rgba(190,140,80,${0.25 * I})`); g.addColorStop(1, `rgba(150,100,50,${0.5 * I})`);
    ctx.fillStyle = g; ctx.fillRect(-w / 2, -h / 2, w, h);
    for (let i = 0; i < 18 * I; i++) {
      const x = fract(t * (0.15 + rnd(seed, i) * 0.2) + rnd(seed, i + 1)) * w * 1.6 - w * 0.8, y = (rnd(seed, i + 2) - 0.5) * h;
      blob(ctx, 'rgba(170,120,65,1)', x, y + Math.sin(t + i) * S * 0.05, S * (0.15 + rnd(seed, i + 3) * 0.2), 0.35);
    }
    for (let i = 0; i < 160 * I; i++) {
      const x = fract(t * (0.4 + rnd(seed, i + 9) * 0.6) + rnd(seed, i + 10)) * w * 1.2 - w * 0.6, y = (rnd(seed, i + 11) - 0.5) * h + Math.sin(t * 4 + i) * S * 0.01;
      ctx.fillStyle = 'rgba(210,170,110,.7)'; ctx.fillRect(x, y, S * 0.004, S * 0.004);
    }
  } },
  leaves: { label: 'أوراق متطايرة', group: 'wind', blend: 'source-over', draw(ctx, w, h, t, I, seed) {
    const S = Math.min(w, h), cols = ['#7CB342', '#C0CA33', '#F9A825', '#EF6C00', '#8D6E63'];
    for (let i = 0; i < 22 * I; i++) {
      const sp = 0.18 + rnd(seed, i) * 0.2, ph = fract(t * sp + rnd(seed, i + 1));
      const x = ph * w * 1.3 - w * 0.65, y = (rnd(seed, i + 2) - 0.5) * h * 0.9 + Math.sin(t * 2 + i) * S * 0.08 + ph * h * 0.2;
      const s = S * (0.03 + rnd(seed, i + 3) * 0.025);
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * (2 + rnd(seed, i + 4) * 3) + i); ctx.scale(1, Math.abs(Math.cos(t * 3 + i)) * 0.8 + 0.2);
      ctx.fillStyle = cols[i % cols.length];
      ctx.beginPath(); ctx.moveTo(-s, 0); ctx.quadraticCurveTo(0, -s * 0.7, s, 0); ctx.quadraticCurveTo(0, s * 0.7, -s, 0); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = s * 0.08; ctx.beginPath(); ctx.moveTo(-s, 0); ctx.lineTo(s, 0); ctx.stroke();
      ctx.restore();
    }
  } },
  // ———— مخلوقات ————
  bats: { label: 'خفافيش', group: 'creatures', blend: 'source-over', draw(ctx, w, h, t, I, seed) {
    const S = Math.min(w, h);
    for (let i = 0; i < 14 * I; i++) {
      const sp = 0.12 + rnd(seed, i) * 0.15, ph = fract(t * sp + rnd(seed, i + 1));
      const x = lerp(-w * 0.6, w * 0.6, ph) * (rnd(seed, i + 5) > 0.5 ? 1 : -1), y = (rnd(seed, i + 2) - 0.5) * h * 0.8 + Math.sin(t * 3 + i) * S * 0.05;
      const s = S * (0.03 + rnd(seed, i + 3) * 0.04), f = Math.sin(t * 16 + i * 2);
      ctx.save(); ctx.translate(x, y); ctx.fillStyle = '#111';
      ctx.beginPath(); ctx.ellipse(0, 0, s * 0.25, s * 0.35, 0, 0, TAU); ctx.fill();
      for (const d of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(0, -s * 0.1);
        ctx.quadraticCurveTo(d * s * 0.6, -s * (0.2 + f * 0.6), d * s * 1.3, -s * f * 0.5);
        ctx.quadraticCurveTo(d * s * 0.9, s * 0.15, d * s * 0.7, s * 0.05);
        ctx.quadraticCurveTo(d * s * 0.45, s * 0.25, 0, s * 0.15);
        ctx.fill();
      }
      ctx.beginPath(); ctx.moveTo(-s * 0.12, -s * 0.3); ctx.lineTo(-s * 0.18, -s * 0.5); ctx.lineTo(-s * 0.02, -s * 0.32); ctx.moveTo(s * 0.12, -s * 0.3); ctx.lineTo(s * 0.18, -s * 0.5); ctx.lineTo(s * 0.02, -s * 0.32); ctx.fill();
      ctx.restore();
    }
  } },
  // ———— خيال علمي ————
  ufo: { label: 'مركبات فضائية معادية', group: 'scifi', blend: 'source-over', draw(ctx, w, h, t, I, seed) {
    const S = Math.min(w, h);
    for (let i = 0; i < Math.max(1, Math.round(3 * I)); i++) {
      const ph = fract(t * (0.08 + rnd(seed, i) * 0.06) + rnd(seed, i + 1));
      const x = lerp(-w * 0.65, w * 0.65, ph), y = -h * 0.25 + (rnd(seed, i + 2) - 0.5) * h * 0.3 + Math.sin(t * 2 + i) * S * 0.03;
      const s = S * (0.08 + rnd(seed, i + 3) * 0.06);
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 1.5 + i) * 0.08);
      if (fract(t * 0.3 + i * 0.37) < 0.3) { // شعاع
        const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(120,255,140,.45)'); g.addColorStop(1, 'rgba(120,255,140,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-s * 0.3, 0); ctx.lineTo(s * 0.3, 0); ctx.lineTo(s * 1.2, h); ctx.lineTo(-s * 1.2, h); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#5d6b78'; ctx.beginPath(); ctx.ellipse(0, 0, s, s * 0.28, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#9fb3c4'; ctx.beginPath(); ctx.ellipse(0, -s * 0.06, s * 0.85, s * 0.15, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(140,255,200,.8)'; ctx.beginPath(); ctx.ellipse(0, -s * 0.2, s * 0.35, s * 0.28, 0, Math.PI, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 6; k++) blob(ctx, k % 2 ? 'rgba(255,60,60,1)' : 'rgba(255,220,80,1)', (k / 5 - 0.5) * s * 1.5, s * 0.08, s * 0.09, 0.6 + 0.4 * Math.sin(t * 10 + k));
      ctx.restore();
    }
  } },
  laser: { label: 'أشعة', group: 'scifi', blend: 'lighter', draw(ctx, w, h, t, I, seed) {
    const S = Math.min(w, h);
    ctx.lineCap = 'round';
    for (let i = 0; i < 6 * I; i++) {
      const per = 0.9 + rnd(seed, i) * 0.8, ph = fract(t / per + rnd(seed, i + 1));
      if (ph > 0.45) continue;
      const q = ph / 0.45, side = rnd(seed, i + 2) > 0.5 ? 1 : -1;
      const y0 = (rnd(seed, i + 3) - 0.5) * h, y1 = (rnd(seed, i + 4) - 0.5) * h;
      const x0 = side * w * 0.55, x1 = -side * w * 0.55;
      const hx = lerp(x0, x1, Math.min(1, q * 1.6)), hy = lerp(y0, y1, Math.min(1, q * 1.6));
      const tx = lerp(x0, x1, Math.max(0, q * 1.6 - 0.6)), ty = lerp(y0, y1, Math.max(0, q * 1.6 - 0.6));
      const col = i % 2 ? '255,40,60' : '60,200,255';
      for (const [lw, a] of [[S * 0.03, 0.25], [S * 0.012, 0.6], [S * 0.004, 1]]) { ctx.strokeStyle = `rgba(${col},${a})`; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(hx, hy); ctx.stroke(); }
      blob(ctx, `rgba(${col},1)`, hx, hy, S * 0.04, 0.8);
    }
  } },
  portal: { label: 'بوابة', group: 'scifi', blend: 'lighter', draw(ctx, w, h, t, I, seed) {
    const S = Math.min(w, h), R = S * 0.32 * Math.min(1, t * 1.5);
    blob(ctx, 'rgba(80,40,200,1)', 0, 0, R * 1.3, 0.5);
    for (let k = 0; k < 5; k++) {
      ctx.strokeStyle = `rgba(${k % 2 ? '120,200,255' : '200,120,255'},${0.5 + 0.1 * k})`;
      ctx.lineWidth = S * 0.012;
      ctx.beginPath(); ctx.ellipse(0, 0, R * (1 - k * 0.12), R * 1.35 * (1 - k * 0.12), 0, t * (2 + k) + k, t * (2 + k) + k + Math.PI * 1.3); ctx.stroke();
    }
    for (let i = 0; i < 70 * I; i++) {
      const ph = fract(t * 0.6 + rnd(seed, i)), a = rnd(seed, i + 1) * TAU + ph * 4, r = R * 1.6 * (1 - ph);
      blob(ctx, 'rgba(180,220,255,1)', Math.cos(a) * r * 0.75, Math.sin(a) * r, S * 0.012, ph, 0.4);
    }
  } },
  // ———— مرح ————
  money: { label: 'أموال تتساقط', group: 'fun', blend: 'source-over', draw(ctx, w, h, t, I, seed) {
    const S = Math.min(w, h);
    for (let i = 0; i < 26 * I; i++) {
      const sp = 0.15 + rnd(seed, i) * 0.15, ph = fract(t * sp + rnd(seed, i + 1));
      const x = (rnd(seed, i + 2) - 0.5) * w + Math.sin(t * 2 + i) * S * 0.05, y = ph * h * 1.3 - h * 0.65;
      const bw = S * 0.12, bh = bw * 0.48;
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 2.5 + i) * 0.6); ctx.scale(Math.cos(t * 4 + i * 1.7), 1);
      ctx.fillStyle = '#7BC67E'; ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
      ctx.strokeStyle = '#2E7D32'; ctx.lineWidth = bw * 0.04; ctx.strokeRect(-bw / 2 + bw * 0.05, -bh / 2 + bh * 0.1, bw * 0.9, bh * 0.8);
      ctx.fillStyle = '#2E7D32'; ctx.beginPath(); ctx.arc(0, 0, bh * 0.25, 0, TAU); ctx.fill();
      ctx.restore();
    }
  } },
  confetti: { label: 'قصاصات احتفال', group: 'fun', blend: 'source-over', draw(ctx, w, h, t, I, seed) {
    const S = Math.min(w, h), cols = ['#FF5252', '#FFD740', '#69F0AE', '#40C4FF', '#E040FB', '#FF9100'];
    for (let i = 0; i < 90 * I; i++) {
      const sp = 0.18 + rnd(seed, i) * 0.2, ph = fract(t * sp + rnd(seed, i + 1));
      const x = (rnd(seed, i + 2) - 0.5) * w + Math.sin(t * 3 + i) * S * 0.03, y = ph * h * 1.2 - h * 0.6;
      const s = S * (0.012 + rnd(seed, i + 3) * 0.012);
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * 4 + i); ctx.scale(Math.cos(t * 6 + i), 1);
      ctx.fillStyle = cols[i % cols.length]; ctx.fillRect(-s, -s * 0.5, s * 2, s);
      ctx.restore();
    }
  } },
  // ———— رومانسي ————
  petals: { label: 'نسيم محمّل بالزهور', group: 'romance', blend: 'source-over', draw(ctx, w, h, t, I, seed) {
    const S = Math.min(w, h), cols = ['#F8BBD0', '#F48FB1', '#FFFFFF', '#FFCDD2'];
    for (let i = 0; i < 30 * I; i++) {
      const sp = 0.1 + rnd(seed, i) * 0.12, ph = fract(t * sp + rnd(seed, i + 1));
      const x = ph * w * 1.4 - w * 0.7, y = (rnd(seed, i + 2) - 0.5) * h + ph * h * 0.35 + Math.sin(t * 1.5 + i) * S * 0.06;
      const s = S * (0.018 + rnd(seed, i + 3) * 0.015);
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * 1.5 + i); ctx.scale(1, 0.4 + 0.6 * Math.abs(Math.sin(t * 2 + i)));
      ctx.fillStyle = cols[i % cols.length]; ctx.globalAlpha *= 0.9;
      ctx.beginPath(); ctx.moveTo(0, -s); ctx.bezierCurveTo(s, -s, s, s * 0.6, 0, s); ctx.bezierCurveTo(-s, s * 0.6, -s, -s, 0, -s); ctx.fill();
      ctx.restore();
    }
  } },
  butterflies: { label: 'فراشات تطير', group: 'romance', blend: 'source-over', draw(ctx, w, h, t, I, seed) {
    const S = Math.min(w, h), cols = [['#FFB300', '#6D4C41'], ['#4FC3F7', '#283593'], ['#F06292', '#4A148C'], ['#FFFFFF', '#555']];
    for (let i = 0; i < 7 * I; i++) {
      const a = t * (0.3 + rnd(seed, i) * 0.3) + rnd(seed, i + 1) * TAU;
      const x = Math.sin(a * 1.3) * w * 0.38, y = Math.sin(a * 0.9 + i) * h * 0.35;
      const s = S * (0.035 + rnd(seed, i + 2) * 0.025), f = 0.25 + 0.75 * Math.abs(Math.sin(t * 12 + i));
      const [c1, c2] = cols[i % cols.length];
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.cos(a * 1.3) * 0.4);
      for (const d of [-1, 1]) {
        ctx.save(); ctx.scale(d * f, 1);
        ctx.fillStyle = c1; ctx.strokeStyle = c2; ctx.lineWidth = s * 0.08;
        ctx.beginPath(); ctx.ellipse(s * 0.5, -s * 0.3, s * 0.55, s * 0.45, -0.4, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(s * 0.4, s * 0.35, s * 0.35, s * 0.3, 0.4, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = c2; ctx.beginPath(); ctx.ellipse(0, 0, s * 0.08, s * 0.5, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
  } },
  lights: { label: 'أنوار رومانسية', group: 'romance', blend: 'lighter', draw(ctx, w, h, t, I, seed) {
    const S = Math.min(w, h), cols = ['rgba(255,120,170,1)', 'rgba(255,200,120,1)', 'rgba(255,90,120,1)'];
    for (let i = 0; i < 14 * I; i++) {
      const x = (rnd(seed, i) - 0.5) * w + Math.sin(t * 0.4 + i) * S * 0.05, y = (rnd(seed, i + 1) - 0.5) * h + Math.cos(t * 0.3 + i) * S * 0.05;
      blob(ctx, cols[i % 3], x, y, S * (0.08 + rnd(seed, i + 2) * 0.12), 0.25 + 0.2 * Math.sin(t * 1.2 + i * 2));
    }
  } },
  bokeh: { label: 'أضواء متلألئة', group: 'romance', blend: 'lighter', draw(ctx, w, h, t, I, seed) {
    const S = Math.min(w, h), cols = ['rgba(255,220,150,1)', 'rgba(255,170,200,1)', 'rgba(180,220,255,1)', 'rgba(255,255,255,1)'];
    for (let i = 0; i < 30 * I; i++) {
      const x = fract(rnd(seed, i) + t * 0.01 * (rnd(seed, i + 4) - 0.5)) * w - w / 2, y = fract(rnd(seed, i + 1) - t * 0.02 * (0.5 + rnd(seed, i + 5))) * h - h / 2;
      blob(ctx, cols[i % 4], x, y, S * (0.02 + rnd(seed, i + 2) * 0.06), (0.3 + 0.3 * Math.sin(t * 2 + i * 1.7)) * 0.8, 0.75);
    }
  } },
};

function rainDraw(ctx, w, h, t, I, seed) {
  const S = Math.min(w, h);
  ctx.strokeStyle = 'rgba(200,215,235,.55)';
  ctx.lineWidth = Math.max(1, S * 0.0025);
  ctx.beginPath();
  for (let i = 0; i < 160 * I; i++) {
    const sp = 1.4 + rnd(seed, i) * 0.8, len = S * (0.04 + rnd(seed, i + 1) * 0.05);
    const y = fract(t * sp * 0.9 + rnd(seed, i + 2)) * (h + len) - h / 2 - len;
    const x = (rnd(seed, i + 3) - 0.5) * w * 1.1 + (y + h / 2) * 0.15;
    ctx.moveTo(x, y); ctx.lineTo(x + len * 0.15, y + len);
  }
  ctx.stroke();
}

function waterBody(ctx, w, h, t, top, seed, alpha, foam = false) {
  if (top >= h / 2) return;
  const S = Math.min(w, h), amp = S * 0.025;
  const surf = (x, k) => top + Math.sin(x / (w * 0.12) + t * (1.6 + k * 0.4) + k) * amp * (1 - k * 0.3) + Math.sin(x / (w * 0.05) - t * 2.3) * amp * 0.3;
  for (let k = 2; k >= 0; k--) {
    const g = ctx.createLinearGradient(0, top - amp, 0, h / 2);
    g.addColorStop(0, `rgba(${60 + k * 20},${150 + k * 15},${200 + k * 10},${alpha * (0.55 + k * 0.1)})`);
    g.addColorStop(1, `rgba(10,50,90,${alpha})`);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(-w / 2, h / 2);
    for (let x = -w / 2; x <= w / 2 + 4; x += w / 40) ctx.lineTo(x, surf(x, k) + k * amp * 0.8);
    ctx.lineTo(w / 2, h / 2); ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = `rgba(230,250,255,${foam ? 0.8 : 0.5})`; ctx.lineWidth = S * (foam ? 0.008 : 0.004);
  ctx.beginPath(); for (let x = -w / 2; x <= w / 2 + 4; x += w / 40) { const y = surf(x, 0); x === -w / 2 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.stroke();
  // فقاعات
  for (let i = 0; i < 25; i++) {
    const ph = fract(t * (0.2 + rnd(seed, i) * 0.3) + rnd(seed, i + 1));
    const y = lerp(h / 2, top, ph), x = (rnd(seed, i + 2) - 0.5) * w + Math.sin(t * 3 + i) * S * 0.01;
    if (y < top + amp) continue;
    ctx.strokeStyle = 'rgba(220,245,255,.6)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(x, y, S * (0.004 + rnd(seed, i + 3) * 0.008), 0, TAU); ctx.stroke();
  }
}

// التأثيرات الواقعية بقصة تحل محل القديمة بالاسم نفسه (نار، فراشات) فتتحسن المشاريع القديمة تلقائيًا
Object.assign(FXLIB, REAL);
// الترتيب: الواقعية والرومانسية أولًا
for (const k of Object.keys(FXLIB)) if (FXLIB[k].group !== 'real' && FXLIB[k].group !== 'romance') { const v = FXLIB[k]; delete FXLIB[k]; FXLIB[k] = v; }

export const fxSeed = (id) => { let h = 7; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) % 100000; return h / 977; };

// رسم تأثير داخل منطقة w×h حول المركز
export function drawFx(ctx, key, w, h, t, dur, o = {}) {
  const fx = FXLIB[key];
  if (!fx?.draw) return;
  ctx.save();
  ctx.beginPath(); ctx.rect(-w / 2, -h / 2, w, h); ctx.clip();
  fx.draw(ctx, w, h, t, clamp(o.intensity ?? 1, 0.2, 2.5), fxSeed(o.seedId || o.id || key), dur, o);
  ctx.restore();
}
