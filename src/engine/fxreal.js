// التأثيرات الواقعية بقصة (طلب أ. علي، 2026-11-29): كل تأثير له بداية وذروة ونهاية تتمدد مع مدته،
// وله صوت (fxsound.js) مجدول على أحداث الرسم نفسها، فيتطابق الصوت والصورة في المعاينة والتصدير.
// draw(ctx, w, h, t, I, seed, D, o): الأصل في مركز المنطقة، t زمن محلي، D مدة التأثير، o الطبقة (لنقطة البداية ox/oy).
import { TAU, fract, clamp, lerp, smooth, rnd, vnoise, fbm, iseed, blob, fireColor, fieldSize, drawField, cached, snapshot, drawSnap, boltPath, drawBolt } from './fxcore.js';

const ease = (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
const backOut = (x) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const fadeEnd = (t, D, part = 0.1) => 1 - smooth(D * (1 - part), D, t);
const orig = (o, def) => [o?.ox ?? def[0], o?.oy ?? def[1]];

// منحنى ومضة البرق (ومضتان ثم خفوت)
export function flashCurve(dt) {
  if (dt < 0) return 0;
  if (dt < 0.06) return 1;
  if (dt < 0.11) return 0.25;
  if (dt < 0.17) return 0.85;
  if (dt < 0.22) return 0.3;
  return Math.exp(-(dt - 0.22) * 9) * 0.6;
}

// ———— جداول الأحداث (مشتركة بين الرسم والصوت) ————
export const burnPhases = (D) => ({ spread: 0.42 * D, ashA: 0.52 * D, ashB: 0.68 * D, clear: 0.7 * D, clearSpan: 0.27 * D });
export function stormFlashes(seed, D) {
  const n = Math.max(1, Math.round(D / 3.2));
  return Array.from({ length: n }, (_, i) => (i + 0.3 + rnd(seed, i + 40) * 0.45) * (D / n));
}
export const strikeTime = (D) => Math.min(0.22 * D, 1.2);
export function monsterSlashes(D) {
  const a = Math.max(0.6, 0.15 * D);
  const out = [{ t: a, ang: -0.85 }];
  if (D >= 3.5) out.push({ t: 0.52 * D, ang: Math.PI + 0.75 });
  return out;
}
export function bulletShots(seed, D, I, ox, oy) {
  const n = I < 1.2 ? 1 : I < 1.9 ? 2 : 3;
  const out = [{ t: Math.min(0.3, D * 0.08), x: ox, y: oy }];
  for (let k = 1; k < n; k++) out.push({ t: out[0].t + k * Math.min(0.55, D * 0.15), x: 0.2 + rnd(seed, k + 70) * 0.6, y: 0.2 + rnd(seed, k + 71) * 0.6 });
  return out;
}
export const glassTimes = (D) => ({ hit: 0.05, fall: Math.min(D * 0.3, 1.2) });
export function kissTimes(seed, D, I) {
  const n = Math.max(1, Math.round((2 + 3 * I) * (D / 6)));
  return Array.from({ length: n }, (_, k) => 0.3 + (k + rnd(seed, k + 90) * 0.6) * ((D * 0.72) / n));
}
export function flashTimes(seed, D, I) {
  const n = Math.max(2, Math.round(D * 3 * I));
  return Array.from({ length: n }, (_, k) => ({ t: 0.1 + rnd(seed, k + 120) * (D - 0.5), x: rnd(seed, k + 121), y: rnd(seed, k + 122) })).sort((a, b) => a.t - b.t);
}
export function fireworkBursts(seed, D, I) {
  const n = Math.max(1, Math.round(D * 0.9 * I));
  return Array.from({ length: n }, (_, k) => {
    const tl = 0.1 + rnd(seed, k + 150) * Math.max(0.2, D - 2.4);
    return { tl, rise: 0.9 + rnd(seed, k + 151) * 0.5, x: (rnd(seed, k + 152) - 0.5) * 0.75, y: -0.08 - rnd(seed, k + 153) * 0.3, col: k % FW_COLS.length, type: rnd(seed, k + 154) < 0.25 ? 'willow' : rnd(seed, k + 155) < 0.2 ? 'ring' : 'sphere', k };
  }).sort((a, b) => a.tl - b.tl);
}
const FW_COLS = [['255,90,90', '255,200,180'], ['255,210,90', '255,250,210'], ['120,200,255', '230,245,255'], ['190,120,255', '240,220,255'], ['120,255,160', '220,255,230'], ['255,140,220', '255,225,245']];

// ———— أشكال ————
function batShape(ctx, s, f) {
  ctx.beginPath(); ctx.ellipse(0, 0, s * 0.18, s * 0.32, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-s * 0.1, -s * 0.25); ctx.lineTo(-s * 0.16, -s * 0.48); ctx.lineTo(-s * 0.02, -s * 0.3); ctx.moveTo(s * 0.1, -s * 0.25); ctx.lineTo(s * 0.16, -s * 0.48); ctx.lineTo(s * 0.02, -s * 0.3); ctx.fill();
  for (const d of [-1, 1]) {
    const ty = -s * f * 0.7;
    ctx.beginPath(); ctx.moveTo(0, -s * 0.12);
    ctx.quadraticCurveTo(d * s * 0.5, -s * 0.15 - s * f * 0.5, d * s * 1.35, ty);
    ctx.quadraticCurveTo(d * s * 1.15, ty * 0.3 + s * 0.12, d * s * 1.0, ty * 0.2 + s * 0.22);
    ctx.quadraticCurveTo(d * s * 0.82, s * 0.05, d * s * 0.62, s * 0.2);
    ctx.quadraticCurveTo(d * s * 0.45, s * 0.05, d * s * 0.3, s * 0.24);
    ctx.quadraticCurveTo(d * s * 0.18, s * 0.08, 0, s * 0.18);
    ctx.closePath(); ctx.fill();
  }
}
const petalPath = (() => { let p = null; return () => { if (!p && typeof Path2D !== 'undefined') { p = new Path2D(); p.moveTo(0, -1); p.bezierCurveTo(0.9, -0.9, 0.75, 0.55, 0, 1); p.bezierCurveTo(-0.75, 0.55, -0.9, -0.9, 0, -1); } return p; }; })();
function lips(ctx, s, col) {
  // شفتان بقوس كيوبيد، ثم خطوط التجاعيد بلون أفتح
  const up = new Path2D();
  up.moveTo(-1, 0.02);
  up.bezierCurveTo(-0.75, -0.25, -0.45, -0.52, -0.2, -0.42);
  up.bezierCurveTo(-0.1, -0.38, -0.04, -0.3, 0, -0.26);
  up.bezierCurveTo(0.04, -0.3, 0.1, -0.38, 0.2, -0.42);
  up.bezierCurveTo(0.45, -0.52, 0.75, -0.25, 1, 0.02);
  up.bezierCurveTo(0.6, -0.02, 0.3, -0.04, 0, 0.0);
  up.bezierCurveTo(-0.3, -0.04, -0.6, -0.02, -1, 0.02);
  const lo = new Path2D();
  lo.moveTo(-0.95, 0.06);
  lo.bezierCurveTo(-0.55, 0.12, -0.25, 0.1, 0, 0.1);
  lo.bezierCurveTo(0.25, 0.1, 0.55, 0.12, 0.95, 0.06);
  lo.bezierCurveTo(0.7, 0.5, 0.3, 0.62, 0, 0.62);
  lo.bezierCurveTo(-0.3, 0.62, -0.7, 0.5, -0.95, 0.06);
  ctx.save();
  ctx.scale(s, s);
  ctx.fillStyle = `rgba(${col},0.88)`;
  ctx.fill(up); ctx.fill(lo);
  ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 0.025;
  for (let k = -6; k <= 6; k++) {
    const x = k * 0.13;
    ctx.beginPath(); ctx.moveTo(x, -0.05 - 0.25 * (1 - Math.abs(x))); ctx.lineTo(x * 1.05, -0.02); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, 0.14); ctx.lineTo(x * 1.08, 0.14 + 0.4 * (1 - Math.abs(x) * 0.9)); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath(); ctx.ellipse(-0.25, 0.32, 0.18, 0.06, -0.2, 0, TAU); ctx.fill();
  ctx.restore();
}
function heart(ctx, x, y, s, col, a) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.globalAlpha *= a; ctx.fillStyle = col;
  ctx.beginPath(); ctx.moveTo(0, 0.9); ctx.bezierCurveTo(-1.2, -0.1, -0.6, -1.1, 0, -0.45); ctx.bezierCurveTo(0.6, -1.1, 1.2, -0.1, 0, 0.9); ctx.fill();
  ctx.restore();
}
function flower(ctx, s, c1, c2) {
  ctx.fillStyle = c1;
  for (let k = 0; k < 5; k++) { ctx.save(); ctx.rotate((k * TAU) / 5); ctx.beginPath(); ctx.ellipse(0, -s * 0.55, s * 0.32, s * 0.5, 0, 0, TAU); ctx.fill(); ctx.restore(); }
  ctx.fillStyle = c2; ctx.beginPath(); ctx.arc(0, 0, s * 0.28, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.arc(-s * 0.08, -s * 0.08, s * 0.1, 0, TAU); ctx.fill();
}

// ———— نار تحرق الشاشة ثم رماد ثم نسمة ————
function burnField(fw, fh, si, ox, oy) {
  const n = fw * fh, bt = new Float32Array(n), ct = new Float32Array(n), em = new Float32Array(n), gr = new Float32Array(n);
  const fs = Math.min(fw, fh) / 4, M = Math.max(fw, fh);
  let a = 1e9, b = -1e9, c = 1e9, d = -1e9;
  for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
    const i = y * fw + x;
    const dist = Math.hypot(x - ox * fw, y - oy * fh) / M;
    bt[i] = dist + (fbm(x / fs, y / fs, si) - 0.5) * 0.5;
    ct[i] = (1 - x / fw) + (fbm(x / fs * 1.3 + 7, y / fs * 1.3, si + 3) - 0.5) * 0.7;
    em[i] = fbm(x / fs * 3, y / fs * 3, si + 5, 3);
    gr[i] = vnoise(x * 0.9, y * 0.9, si + 9);
    a = Math.min(a, bt[i]); b = Math.max(b, bt[i]); c = Math.min(c, ct[i]); d = Math.max(d, ct[i]);
  }
  for (let i = 0; i < n; i++) { bt[i] = (bt[i] - a) / (b - a); ct[i] = (ct[i] - c) / (d - c); }
  const pts = [];
  for (let k = 0; k < 340; k++) {
    const px = rnd(si, k * 3 + 1), py = rnd(si, k * 3 + 2);
    const j = Math.min(fh - 1, Math.floor(py * fh)) * fw + Math.min(fw - 1, Math.floor(px * fw));
    pts.push({ px, py, bt: bt[j], ct: ct[j], r: rnd(si, k * 3 + 3) });
  }
  return { bt, ct, em, gr, pts };
}

export const REAL = {
  burn: { label: 'نار تحرق الشاشة', group: 'real', dur: 9, origin: [0.5, 0.82], sound: 'burn', blend: 'source-over', draw(ctx, w, h, t, I, seed, D, o) {
    const S = Math.min(w, h), [fw, fh] = fieldSize(w, h, 150), si = iseed(seed);
    const [ox, oy] = orig(o, [0.5, 0.82]);
    const F = cached(`burn|${si}|${fw}|${fh}|${ox.toFixed(3)}|${oy.toFixed(3)}`, () => burnField(fw, fh, si, ox, oy));
    const ph = burnPhases(D);
    const ashA = smooth(ph.ashA, ph.ashB, t);
    drawField(ctx, w, h, fw, fh, 'burn', (data) => {
      for (let i = 0, n = fw * fh; i < n; i++) {
        const d = t - F.bt[i] * ph.spread;
        let r = 0, g = 0, b = 0, a = 0;
        if (d > -0.5) {
          if (d < 0) { const k = 1 + d / 0.5; r = 120; g = 62; b = 22; a = k * k * 0.6; }
          else if (d < 0.3) { const k = d / 0.3; r = 255; g = lerp(235, 120, k); b = lerp(150, 20, k); a = 0.97; }
          else {
            const k = clamp((d - 0.3) / 0.9, 0, 1);
            r = lerp(75, 16, k); g = lerp(32, 12, k); b = lerp(12, 10, k); a = 0.97;
            const e = F.em[i];
            if (e > 0.6 && ashA < 1) {
              const f = ((e - 0.6) / 0.4) * (0.55 + 0.45 * Math.sin(t * 7 + e * 60)) * (1 - ashA) * clamp(1.8 - d * 0.3, 0, 1);
              r += f * 235; g += f * 95; b += f * 10;
            }
            if (ashA > 0) { const gv = F.gr[i] * 46 - 23; r = lerp(r, 128 + gv, ashA); g = lerp(g, 122 + gv, ashA); b = lerp(b, 116 + gv, ashA); }
            const cd = t - (ph.clear + F.ct[i] * ph.clearSpan);
            if (cd > -0.15) { if (cd > 0) a *= Math.max(0, 1 - cd / 0.2); else { r = lerp(r, 178, 0.5); g = lerp(g, 172, 0.5); b = lerp(b, 166, 0.5); } }
          }
        }
        const j = i * 4;
        data[j] = r; data[j + 1] = g; data[j + 2] = b; data[j + 3] = a * 255;
      }
    });
    const L = clamp(D / 9, 0.5, 1.5), N = Math.min(F.pts.length, Math.round(F.pts.length * clamp(I, 0.3, 1)));
    // دخان داكن يتصاعد مما احترق
    for (let k = 0; k < Math.min(N, 110); k++) {
      const p = F.pts[k], age = t - p.bt * ph.spread;
      if (age < 0 || age > 3.5) continue;
      blob(ctx, 'rgba(30,26,24,1)', (p.px - 0.5) * w + age * S * 0.03, (p.py - 0.5) * h - age * S * 0.12, S * (0.05 + age * 0.05), 0.24 * smooth(0, 0.3, age) * (1 - age / 3.5) * (1 - ashA));
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (t < 0.5) blob(ctx, 'rgba(255,230,150,1)', (ox - 0.5) * w, (oy - 0.5) * h, S * (0.1 + t * 0.4), 1 - t / 0.5);
    for (let k = 0; k < N; k++) {
      const p = F.pts[k], tb = p.bt * ph.spread, life = (0.9 + p.r * 2.1) * L * I;
      const age = t - tb;
      if (age < 0 || age > life || t > ph.ashB) continue;
      const env = smooth(0, 0.15, age) * (1 - smooth(life * 0.6, life, age)) * (1 - smooth(ph.ashA, ph.ashB, t));
      const x0 = (p.px - 0.5) * w, y0 = (p.py - 0.5) * h;
      for (let q3 = 0; q3 < 3; q3++) {
        const q = fract(age * 1.7 + q3 / 3 + p.r);
        blob(ctx, fireColor(0.25 + q * 0.75), x0 + Math.sin(age * 8 + k) * S * 0.012 * q, y0 - q * S * (0.1 + p.r * 0.14), S * (0.05 + 0.045 * p.r) * (1 - q * 0.7), (1 - q) * 0.38 * env);
      }
      if (k % 5 === 0) { const q = fract(age * 0.8 + p.r); blob(ctx, 'rgba(255,200,90,1)', x0 + Math.sin(k + age * 3) * S * 0.04, y0 - q * S * 0.45, S * 0.006, (1 - q) * env, 0.5); }
    }
    ctx.restore();
    // نسمة تحمل الرماد بعيدًا
    for (let k = 0; k < F.pts.length; k++) {
      const p = F.pts[k], age = t - (ph.clear + p.ct * ph.clearSpan);
      if (age < 0 || age > 1.8) continue;
      for (let m = 0; m < 2; m++) {
        const r2 = rnd(si, k * 7 + m);
        const x = (p.px - 0.5) * w - age * S * (0.6 + r2) + Math.sin(age * 4 + k) * S * 0.01;
        const y = (p.py - 0.5) * h - age * S * (0.12 + 0.3 * r2) + Math.sin(age * 5 + k + m) * S * 0.02;
        blob(ctx, m ? 'rgba(160,154,148,1)' : 'rgba(110,105,100,1)', x, y, S * (0.004 + 0.009 * r2), (1 - age / 1.8) * 0.9, 0.5);
      }
    }
  } },

  // ———— لهب يملأ الشاشة (مثل فيديو فيفافيديو) ————
  fire: { label: 'نار', group: 'real', dur: 6, sound: 'fire', blend: 'screen', draw(ctx, w, h, t, I, seed, D) {
    const [fw, fh] = fieldSize(w, h, 110), si = iseed(seed), fs = Math.min(fw, fh) / 3;
    const top = lerp(1.05, lerp(0.55, -0.1, clamp((I - 0.3) / 1.4, 0, 1)), smooth(0, Math.min(1.5, D * 0.25), t));
    const out = smooth(D - Math.min(1.5, D * 0.25), D, t);
    drawField(ctx, w, h, fw, fh, 'fire', (data) => {
      for (let y = 0; y < fh; y++) {
        const yn = y / fh, gy = clamp((yn - top - out * 0.9) / 0.85, 0, 1.15);
        for (let x = 0; x < fw; x++) {
          const xs = x / fs, ys = y / fs;
          const v = fbm(xs * 2.2, ys * 0.85 + t * 2.3, si, 4) * 0.7 + fbm(xs * 4.4 + 3, ys * 1.9 + t * 3.8, si + 7, 2) * 0.4;
          const heat = clamp((v * 1.35 + gy * 0.95 - 1.08) * 2.4, 0, 1);
          let r, g, b;
          if (heat < 0.25) { const k = heat / 0.25; r = 190 * k; g = 30 * k; b = 0; }
          else if (heat < 0.5) { const k = (heat - 0.25) / 0.25; r = lerp(190, 255, k); g = lerp(30, 115, k); b = lerp(0, 10, k); }
          else if (heat < 0.8) { const k = (heat - 0.5) / 0.3; r = 255; g = lerp(115, 205, k); b = lerp(10, 70, k); }
          else { const k = (heat - 0.8) / 0.2; r = 255; g = lerp(205, 235, k); b = lerp(70, 140, k); }
          const j = (y * fw + x) * 4;
          data[j] = r; data[j + 1] = g; data[j + 2] = b; data[j + 3] = 255;
        }
      }
    });
  } },

  // ———— موجة ماء تغمر الشاشة ثم تنحسر ————
  wave: { label: 'موجة تغمر الشاشة', group: 'real', dur: 8, sound: 'wave', blend: 'source-over', draw(ctx, w, h, t, I, seed, D) {
    const S = Math.min(w, h), P = t / D, [fw, fh] = fieldSize(w, h, 110), si = iseed(seed), fs = Math.min(fw, fh) / 5;
    const front = lerp(1.3, -0.4, ease(clamp(P / 0.3, 0, 1)));
    const level = lerp(-0.1, 1.2, smooth(0.68, 0.97, P));
    const drain = P > 0.68;
    drawField(ctx, w, h, fw, fh, 'wave', (data) => {
      for (let y = 0; y < fh; y++) {
        const yn = y / fh;
        for (let x = 0; x < fw; x++) {
          const xn = x / fw, xs = x / fs, ys = y / fs;
          let edge;
          if (!drain) edge = xn - (front - (1 - yn) * 0.18 + (fbm(yn * 3, t * 0.8, si, 3) - 0.5) * 0.1);
          else edge = yn - (level + Math.sin(xn * 9 + t * 3) * 0.015 + (fbm(xn * 4, t, si, 3) - 0.5) * 0.05);
          const j = (y * fw + x) * 4;
          if (edge < 0) {
            const wet = drain ? 0.14 * (1 - smooth(0.85, 1, P)) : 0;
            data[j] = 120; data[j + 1] = 170; data[j + 2] = 200; data[j + 3] = wet * 255;
            continue;
          }
          const c = fbm(xs * 1.3 + t * 0.3, ys * 1.3 - t * 0.6, si + 2, 2), caust = Math.pow(1 - Math.abs(c * 2 - 1), 12) * 0.35;
          const depth = clamp(edge * 3, 0, 1);
          let r = 20 + caust * 150 + (1 - depth) * 50, g = 105 + caust * 140 + (1 - depth) * 60, b = 120 + caust * 120 + (1 - depth) * 55, a = 0.42 + depth * 0.3;
          if (edge < 0.04) { const f = (1 - edge / 0.04) * (0.55 + 0.45 * vnoise(x * 0.7, y * 0.7 + t * 20, si)); r = lerp(r, 246, f); g = lerp(g, 250, f); b = lerp(b, 255, f); a = Math.max(a, 0.92 * f); }
          data[j] = r; data[j + 1] = g; data[j + 2] = b; data[j + 3] = a * 255;
        }
      }
    });
    if (P < 0.32) { // رذاذ عند قمة الموجة
      const fx = (front - 0.5) * w;
      for (let i = 0; i < 70 * I; i++) {
        const q = fract(t * 1.3 + rnd(si, i)), y = (rnd(si, i + 1) - 0.5) * h;
        const x = fx - (1 - (y / h + 0.5)) * 0.18 * w - q * S * (0.1 + rnd(si, i + 2) * 0.2);
        blob(ctx, 'rgba(235,248,255,1)', x, y - q * S * 0.1 + q * q * S * 0.2, S * (0.006 + rnd(si, i + 3) * 0.012), (1 - q) * 0.85, 0.5);
      }
    } else if (!drain) { // فقاعات تحت الماء
      for (let i = 0; i < 45 * I; i++) {
        const q = fract(t * (0.25 + rnd(si, i) * 0.3) + rnd(si, i + 1));
        ctx.strokeStyle = 'rgba(225,245,255,.55)'; ctx.lineWidth = Math.max(1, S * 0.002);
        ctx.beginPath(); ctx.arc((rnd(si, i + 2) - 0.5) * w + Math.sin(t * 3 + i) * S * 0.01, h / 2 - q * h * 1.1, S * (0.004 + rnd(si, i + 3) * 0.01), 0, TAU); ctx.stroke();
      }
    } else { // قطرات تسيل بعد الانحسار
      const ly = (level - 0.5) * h;
      ctx.strokeStyle = `rgba(200,230,245,${0.35 * (1 - smooth(0.9, 1, P))})`; ctx.lineWidth = Math.max(1, S * 0.004); ctx.lineCap = 'round';
      for (let i = 0; i < 30; i++) {
        const x = (rnd(si, i + 300) - 0.5) * w, y0 = (rnd(si, i + 301) - 0.5) * h * 0.8;
        if (y0 > ly) continue;
        const len = Math.min(ly - y0, S * 0.25) * smooth(0.68, 0.85, P);
        ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y0 + len); ctx.stroke();
      }
    }
  } },

  // ———— مطر مع رعد وبروق ————
  storm: { label: 'مطر مع رعد وبرق', group: 'real', dur: 10, sound: 'storm', blend: 'source-over', draw(ctx, w, h, t, I, seed, D) {
    const S = Math.min(w, h), env = smooth(0, 0.8, t) * fadeEnd(t, D, 0.08);
    ctx.fillStyle = `rgba(10,16,32,${0.38 * env})`; ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.lineCap = 'round';
    for (const [n, sp, len, lw, al] of [[230, 1.6, 0.05, 0.0022, 0.35], [70, 2.3, 0.11, 0.0045, 0.5]]) {
      ctx.strokeStyle = `rgba(205,220,240,${al * env})`;
      ctx.lineWidth = Math.max(1, S * lw);
      ctx.beginPath();
      for (let i = 0; i < n * I; i++) {
        const L = S * len * (0.7 + rnd(seed, i + n) * 0.6);
        const y = fract(t * sp * (0.8 + rnd(seed, i) * 0.4) + rnd(seed, i + 2)) * (h + L) - h / 2 - L;
        const x = (rnd(seed, i + 3) - 0.5) * w * 1.2 + (y + h / 2) * 0.12;
        ctx.moveTo(x, y); ctx.lineTo(x + L * 0.12, y + L);
      }
      ctx.stroke();
    }
    // رذاذ عند الأرض
    for (let i = 0; i < 40 * I; i++) {
      const q = fract(t * 3 + rnd(seed, i + 500)), x = (rnd(seed, i + 501) - 0.5) * w, y = h * (0.3 + rnd(seed, i + 502) * 0.18);
      ctx.strokeStyle = `rgba(220,230,245,${(1 - q) * 0.5 * env})`; ctx.lineWidth = Math.max(1, S * 0.002);
      ctx.beginPath(); ctx.ellipse(x, y, S * 0.012 * q, S * 0.004 * q, 0, Math.PI, TAU); ctx.stroke();
    }
    // قطرات على زجاج الكاميرا
    for (let i = 0; i < 22; i++) {
      const t0 = rnd(seed, i + 600) * D * 0.7;
      if (t < t0) continue;
      const slide = rnd(seed, i + 601) < 0.4 ? Math.max(0, t - t0 - 1) * S * 0.08 : 0;
      const x = (rnd(seed, i + 602) - 0.5) * w, y = (rnd(seed, i + 603) - 0.5) * h + slide, r = S * (0.006 + rnd(seed, i + 604) * 0.012);
      ctx.fillStyle = `rgba(170,190,210,${0.25 * env})`; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      ctx.fillStyle = `rgba(255,255,255,${0.6 * env})`; ctx.beginPath(); ctx.arc(x - r * 0.35, y - r * 0.35, r * 0.28, 0, TAU); ctx.fill();
    }
    stormFlashes(seed, D).forEach((tf, k) => {
      const dt = t - tf;
      if (dt < 0 || dt > 1.2) return;
      const f = flashCurve(dt);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(200,215,255,${0.55 * f})`; ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.restore();
      const x0 = (rnd(seed, k + 700) - 0.5) * w * 0.8;
      drawBolt(ctx, boltPath(seed + k, x0, -h / 2, x0 + (rnd(seed, k + 701) - 0.5) * w * 0.5, h * (0.05 + rnd(seed, k + 702) * 0.3), S * 0.3, 7), S, Math.max(f, Math.exp(-dt * 4) * 0.2));
    });
  } },

  // ———— صاعقة بضوء قوي ثم تُظلم الشاشة ————
  lightning: { label: 'صاعقة', group: 'real', dur: 5, origin: [0.5, 0.8], sound: 'lightning', blend: 'source-over', draw(ctx, w, h, t, I, seed, D, o) {
    const S = Math.min(w, h), ts = strikeTime(D), dt = t - ts, [ox, oy] = orig(o, [0.5, 0.8]);
    const dark = (dt < 0 ? 0.62 * smooth(0, ts, t) : lerp(0.62, 0.9, smooth(0.3, 1.2, dt))) * fadeEnd(t, D, 0.12);
    const g = ctx.createRadialGradient(0, 0, S * 0.2, 0, 0, Math.hypot(w, h) * 0.6);
    g.addColorStop(0, `rgba(4,6,16,${dark * 0.85})`); g.addColorStop(1, `rgba(0,0,6,${Math.min(1, dark * 1.1)})`);
    ctx.fillStyle = g; ctx.fillRect(-w / 2, -h / 2, w, h);
    if (dt < 0) return;
    const f = flashCurve(dt), ix = (ox - 0.5) * w, iy = (oy - 0.5) * h;
    const x0 = ix + (rnd(seed, 3) - 0.5) * w * 0.6;
    drawBolt(ctx, boltPath(seed, x0, -h / 2, ix, iy, S * 0.4, 7), S * 1.3, Math.max(f, 0.18 * Math.exp(-dt * 1.2)) * fadeEnd(t, D, 0.12));
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(230,240,255,${0.92 * f})`; ctx.fillRect(-w / 2, -h / 2, w, h);
    blob(ctx, 'rgba(180,210,255,1)', ix, iy, S * (0.2 + 0.2 * f), 0.9 * Math.max(f, Math.exp(-dt * 2) * 0.5));
    for (let i = 0; i < 45 * I; i++) {
      const life = 0.5 + rnd(seed, i + 30) * 0.6, q = dt / life;
      if (q >= 1) continue;
      const a = -Math.PI * rnd(seed, i + 31), sp = S * (0.3 + rnd(seed, i + 32) * 0.6);
      blob(ctx, 'rgba(255,240,200,1)', ix + Math.cos(a) * sp * dt, iy + Math.sin(a) * sp * dt + dt * dt * S * 0.8, S * 0.006, 1 - q, 0.6);
    }
    ctx.restore();
  } },

  // ———— غبار يحجب الشاشة ————
  sandstorm: { label: 'غبار يحجب الشاشة', group: 'real', dur: 8, sound: 'dust', blend: 'source-over', draw(ctx, w, h, t, I, seed, D) {
    const S = Math.min(w, h), P = t / D, [fw, fh] = fieldSize(w, h, 100), si = iseed(seed), fs = Math.min(fw, fh) / 3;
    const front = lerp(1.35, -0.35, smooth(0, 0.35, P)), thin = 1 - smooth(0.7, 0.98, P), I2 = clamp(I, 0.3, 1.6);
    drawField(ctx, w, h, fw, fh, 'sand', (data) => {
      for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
        const n = fbm(x / fs * 1.2 + t * 0.9, y / fs * 1.2 + t * 0.12, si, 4);
        const cov = smooth(-0.05, 0.14, x / fw - front + (n - 0.5) * 0.4) * thin;
        const a = clamp(cov * (0.5 + n * 0.75) * (0.7 + 0.3 * I2) * 1.2, 0, 0.98);
        const sh = 0.72 + 0.5 * n, j = (y * fw + x) * 4;
        data[j] = 192 * sh; data[j + 1] = 146 * sh; data[j + 2] = 92 * sh; data[j + 3] = a * 255;
      }
    });
    const fxp = (front - 0.5) * w;
    for (let i = 0; i < 150 * I; i++) {
      const x = fract(rnd(si, i) - t * (0.5 + rnd(si, i + 1) * 0.7)) * w * 1.2 - w * 0.6;
      if (x < fxp) continue;
      const y = (rnd(si, i + 2) - 0.5) * h + Math.sin(t * 5 + i) * S * 0.01;
      ctx.fillStyle = `rgba(225,190,130,${0.7 * thin})`; ctx.fillRect(x, y, S * 0.012, S * 0.0025);
    }
  } },

  // ———— دخان كثيف ————
  smokewall: { label: 'دخان كثيف', group: 'real', dur: 8, sound: 'smoke', blend: 'source-over', draw(ctx, w, h, t, I, seed, D) {
    const P = t / D, [fw, fh] = fieldSize(w, h, 100), si = iseed(seed), fs = Math.min(fw, fh) / 3;
    const top = lerp(1.2, -0.3, smooth(0, 0.45, P)), bottom = lerp(1.35, -0.35, smooth(0.72, 0.99, P)), I2 = clamp(I, 0.3, 1.6);
    drawField(ctx, w, h, fw, fh, 'smoke', (data) => {
      for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
        const yn = y / fh;
        const n = fbm(x / fs * 1.1 + Math.sin(t * 0.3) * 0.5, y / fs * 1.1 + t * 0.55, si, 5);
        const cov = smooth(-0.08, 0.16, yn - top + (n - 0.5) * 0.35) * smooth(-0.1, 0.12, bottom - yn + (n - 0.5) * 0.35);
        const a = clamp(cov * (0.45 + n * 0.95) * (0.75 + 0.25 * I2), 0, 0.97);
        const v = 62 + n * 120, j = (y * fw + x) * 4;
        data[j] = v; data[j + 1] = v; data[j + 2] = v * 1.03; data[j + 3] = a * 255;
      }
    });
  } },

  // ———— زجاج يتحطم ————
  glass: { label: 'زجاج يتحطم', group: 'real', dur: 4, origin: [0.5, 0.45], sound: 'glass', blend: 'source-over', draw(ctx, w, h, t, I, seed, D, o) {
    const S = Math.min(w, h), [ox, oy] = orig(o, [0.5, 0.45]), X = (ox - 0.5) * w, Y = (oy - 0.5) * h, si = iseed(seed);
    const T = glassTimes(D), diag = Math.hypot(w, h);
    const G = cached(`glass|${si}|${Math.round(w)}|${Math.round(h)}|${ox.toFixed(3)}|${oy.toFixed(3)}`, () => {
      const K = 16, R = [0, 0.05, 0.13, 0.26, 0.45, 0.75, 1.3];
      const ang = Array.from({ length: K }, (_, k) => ((k + 0.5 * rnd(si, k)) / K) * TAU);
      const pt = (k, j) => { const a = ang[k % K], r = j === 0 ? 0 : R[j] * diag * (0.8 + 0.4 * rnd(si, k * 13 + j)); return [X + Math.cos(a) * r, Y + Math.sin(a) * r]; };
      const P = [];
      for (let k = 0; k < K; k++) for (let j = 0; j < R.length - 1; j++) P.push([k, j]);
      const shards = P.map(([k, j], n) => {
        const poly = j === 0 ? [pt(k, 0), pt(k, 1), pt(k + 1, 1)] : [pt(k, j), pt(k + 1, j), pt(k + 1, j + 1), pt(k, j + 1)];
        const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length, cy = poly.reduce((s, p) => s + p[1], 0) / poly.length;
        const dist = Math.hypot(cx - X, cy - Y) / diag;
        return { poly, cx, cy, delay: dist * 0.6 + rnd(si, n + 400) * 0.25, vx: (cx - X) * (0.3 + rnd(si, n + 401) * 0.5) + (rnd(si, n + 402) - 0.5) * S * 0.2, vy: -S * rnd(si, n + 403) * 0.25, w: (rnd(si, n + 404) - 0.5) * 6 };
      });
      return { K, R, pt, shards };
    });
    const base = ctx.getTransform();
    const snap = snapshot(ctx);
    const u = S / 420;
    const crackLen = diag * smooth(0, 0.14, t - T.hit);
    if (t < T.fall) {
      if (t < T.hit) return;
      ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (const [col, lw, dx] of [['rgba(0,0,0,0.35)', 2.4, u], ['rgba(255,255,255,0.85)', 1.1, 0]]) {
        ctx.strokeStyle = col; ctx.lineWidth = lw * u;
        ctx.beginPath();
        for (let k = 0; k < G.K; k++) {
          ctx.moveTo(X + dx, Y + dx);
          for (let j = 1; j < G.R.length; j++) { const [px, py] = G.pt(k, j); if (Math.hypot(px - X, py - Y) > crackLen) break; ctx.lineTo(px + dx, py + dx); }
          for (let j = 1; j < G.R.length - 1; j++) { const a = G.pt(k, j), b = G.pt(k + 1, j); if (Math.hypot(a[0] - X, a[1] - Y) > crackLen * 0.9) break; ctx.moveTo(a[0] + dx, a[1] + dx); ctx.lineTo(b[0] + dx, b[1] + dx); }
        }
        ctx.stroke();
      }
      ctx.restore();
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      blob(ctx, 'rgba(255,255,255,1)', X, Y, S * 0.25, 1 - smooth(0, 0.12, t - T.hit));
      blob(ctx, 'rgba(255,255,255,1)', X, Y, S * 0.03, 0.9);
      ctx.restore();
      return;
    }
    if (!snap) return;
    ctx.fillStyle = '#050506'; ctx.fillRect(-w / 2, -h / 2, w, h);
    for (const s of G.shards) {
      const a = Math.max(0, t - T.fall - s.delay);
      const dx = s.vx * a, dy = s.vy * a + 0.5 * S * 2.6 * a * a;
      if (s.cy + dy - S > h / 2) continue;
      ctx.save();
      ctx.translate(s.cx + dx, s.cy + dy); ctx.rotate(s.w * a * 0.6); ctx.scale(1 - Math.min(0.3, a * 0.15), 1 - Math.min(0.3, a * 0.15)); ctx.translate(-s.cx, -s.cy);
      ctx.beginPath(); s.poly.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py))); ctx.closePath();
      ctx.save(); ctx.clip(); drawSnap(ctx, snap, base);
      ctx.fillStyle = 'rgba(200,225,255,0.08)'; ctx.fill();
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.2 * u; ctx.stroke();
      ctx.restore();
    }
    const back = smooth(D * 0.82, D, t);
    if (back > 0) { ctx.save(); ctx.globalAlpha *= back; drawSnap(ctx, snap, base); ctx.restore(); }
  } },

  // ———— خفافيش تحجب الشاشة ————
  batswarm: { label: 'خفافيش تحجب', group: 'real', dur: 6, sound: 'bats', blend: 'source-over', draw(ctx, w, h, t, I, seed, D) {
    const S = Math.min(w, h), diag = Math.hypot(w, h);
    const cover = smooth(D * 0.22, D * 0.42, t) * (1 - smooth(D * 0.62, D * 0.85, t));
    ctx.fillStyle = `rgba(4,4,8,${0.5 * cover})`; ctx.fillRect(-w / 2, -h / 2, w, h);
    const list = [];
    const N = Math.round(80 * I * Math.max(0.6, D / 6));
    for (let i = 0; i < N; i++) {
      const t0 = rnd(seed, i) * D * 0.7, life = 1.2 + rnd(seed, i + 1) * 1.5, q = (t - t0) / life;
      if (q < 0 || q > 1) continue;
      const a = rnd(seed, i + 2) * TAU, vx = (rnd(seed, i + 3) - 0.5) * w * 0.3, vy = -h * 0.12;
      const d = Math.pow(q, 2.2) * diag * 0.75;
      list.push({ x: vx + Math.cos(a) * d + Math.sin(t * 4 + i) * S * 0.01, y: vy + Math.sin(a) * d * 0.8, s: S * (0.012 + 0.5 * q * q * q), f: Math.sin(t * (13 + rnd(seed, i + 4) * 6) + i), al: smooth(0, 0.08, q) });
    }
    list.sort((a, b) => a.s - b.s);
    ctx.fillStyle = '#0b0a0d';
    for (const b of list) { ctx.save(); ctx.translate(b.x, b.y); ctx.globalAlpha *= b.al; batShape(ctx, b.s, b.f); ctx.restore(); }
  } },

  // ———— وحش أسطوري: خدش الشاشة ودم ————
  monster: { label: 'وحش أسطوري (خدش ودم)', group: 'real', dur: 6, origin: [0.5, 0.45], sound: 'monster', blend: 'source-over', draw(ctx, w, h, t, I, seed, D, o) {
    const S = Math.min(w, h), [ox, oy] = orig(o, [0.5, 0.45]), C = [(ox - 0.5) * w, (oy - 0.5) * h], si = iseed(seed);
    const sl = monsterSlashes(D), fe = fadeEnd(t, D, 0.12);
    let shake = 0;
    for (const s of sl) if (t >= s.t) shake += Math.exp(-(t - s.t) * 6) * S * 0.03;
    if (shake > 0.5) {
      const base = ctx.getTransform(), snap = snapshot(ctx);
      if (snap) { ctx.fillStyle = '#000'; ctx.fillRect(-w / 2, -h / 2, w, h); ctx.save(); ctx.translate(Math.sin(t * 91) * shake, Math.cos(t * 77) * shake); drawSnap(ctx, snap, base); ctx.restore(); }
    }
    const pulse = 0.5 + 0.5 * Math.sin(t * 7);
    const v = (0.35 + 0.25 * pulse) * smooth(0, sl[0].t, t) * fe;
    const g = ctx.createRadialGradient(0, 0, S * 0.25, 0, 0, Math.hypot(w, h) * 0.6);
    g.addColorStop(0, 'rgba(30,0,0,0)'); g.addColorStop(1, `rgba(45,0,0,${v})`);
    ctx.fillStyle = g; ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.save();
    ctx.globalAlpha *= fe;
    sl.forEach((s, j) => {
      if (t < s.t) return;
      const red = Math.exp(-(t - s.t) * 8) * 0.4;
      if (red > 0.01) { ctx.fillStyle = `rgba(150,0,0,${red})`; ctx.fillRect(-w / 2, -h / 2, w, h); }
      const dir = [Math.cos(s.ang), Math.sin(s.ang)], nr = [-dir[1], dir[0]];
      for (let k = 0; k < 4; k++) {
        const off = (k - 1.5) * S * 0.085 + (rnd(si, j * 9 + k) - 0.5) * S * 0.02, L = S * (0.75 + rnd(si, j * 9 + k + 50) * 0.25);
        const P0 = [C[0] - dir[0] * L / 2 + nr[0] * off, C[1] - dir[1] * L / 2 + nr[1] * off], P1 = [C[0] + dir[0] * L / 2 + nr[0] * off, C[1] + dir[1] * L / 2 + nr[1] * off];
        const M = [(P0[0] + P1[0]) / 2 + nr[0] * S * 0.05, (P0[1] + P1[1]) / 2 + nr[1] * S * 0.05];
        const B = (u) => [(1 - u) * (1 - u) * P0[0] + 2 * (1 - u) * u * M[0] + u * u * P1[0], (1 - u) * (1 - u) * P0[1] + 2 * (1 - u) * u * M[1] + u * u * P1[1]];
        const p = smooth(0, 0.16, t - s.t - k * 0.015);
        if (p <= 0) continue;
        const gash = (scale, col) => {
          const L1 = [], L2 = [];
          for (let m = 0; m <= 28; m++) {
            const u = (m / 28) * p, [x, y] = B(u);
            const wd = S * 0.034 * scale * Math.pow(Math.sin(Math.PI * u), 0.6) * (0.7 + 0.6 * vnoise(u * 14, k + j * 5, si));
            L1.push([x + nr[0] * wd, y + nr[1] * wd]); L2.push([x - nr[0] * wd * 0.7, y - nr[1] * wd * 0.7]);
          }
          ctx.fillStyle = col; ctx.beginPath();
          L1.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
          for (let i = L2.length - 1; i >= 0; i--) ctx.lineTo(L2[i][0], L2[i][1]);
          ctx.closePath(); ctx.fill();
          return L1;
        };
        const edge = gash(1, 'rgba(28,0,2,0.96)');
        gash(0.5, 'rgba(160,10,16,0.95)');
        ctx.strokeStyle = 'rgba(255,140,140,0.35)'; ctx.lineWidth = Math.max(1, S * 0.002);
        ctx.beginPath(); edge.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
        // دم يتناثر ثم يسيل
        for (let m = 0; m < 12; m++) {
          const id = j * 200 + k * 20 + m, u = rnd(si, id), te = s.t + u * 0.16, a = t - te;
          if (a < 0) continue;
          const [bx, by] = B(u), side = rnd(si, id + 1) < 0.5 ? 1 : -1, sp = S * (0.25 + rnd(si, id + 2) * 0.6);
          const ft = Math.min(a, 0.32), vx = (nr[0] * side + dir[0] * 0.4) * sp, vy = (nr[1] * side + dir[1] * 0.4) * sp;
          const x = bx + vx * ft, y = by + vy * ft + 0.5 * S * 3 * ft * ft;
          const rr = S * (0.006 + rnd(si, id + 3) * 0.014);
          ctx.fillStyle = 'rgba(120,0,6,0.92)';
          if (a < 0.32) { ctx.beginPath(); ctx.arc(x, y, rr * 0.7, 0, TAU); ctx.fill(); continue; }
          for (let q = 0; q < 4; q++) { ctx.beginPath(); ctx.arc(x + (rnd(si, id + 10 + q) - 0.5) * rr * 2.2, y + (rnd(si, id + 20 + q) - 0.5) * rr * 2.2, rr * (0.4 + rnd(si, id + 30 + q) * 0.7), 0, TAU); ctx.fill(); }
          if (rnd(si, id + 4) < 0.45) {
            const dl = Math.min(S * (0.08 + rnd(si, id + 5) * 0.25), (a - 0.32) * S * 0.07);
            ctx.fillRect(x - rr * 0.22, y, rr * 0.44, dl);
            ctx.beginPath(); ctx.arc(x, y + dl, rr * 0.35, 0, TAU); ctx.fill();
          }
        }
      }
    });
    ctx.restore();
  } },

  // ———— رصاصة تحطم زجاج الشاشة ————
  bullet: { label: 'رصاصة تكسر الزجاج', group: 'real', dur: 4, origin: [0.5, 0.45], sound: 'bullet', blend: 'source-over', draw(ctx, w, h, t, I, seed, D, o) {
    const S = Math.min(w, h), [ox, oy] = orig(o, [0.5, 0.45]), si = iseed(seed), u = Math.max(0.8, S / 380), fe = fadeEnd(t, D, 0.1);
    ctx.save(); ctx.globalAlpha *= fe; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    bulletShots(seed, D, I, ox, oy).forEach((sh, n) => {
      const dt = t - sh.t;
      if (dt < 0) return;
      const X = (sh.x - 0.5) * w, Y = (sh.y - 0.5) * h, g = smooth(0, 0.12, dt);
      const R = cached(`bul|${si}|${n}|${Math.round(S)}`, () => {
        const K = 11 + Math.floor(rnd(si, n + 5) * 5), rays = [];
        for (let k = 0; k < K; k++) {
          const a0 = ((k + rnd(si, n * 40 + k) * 0.6) / K) * TAU, L = S * (0.12 + rnd(si, n * 40 + k + 1) * 0.45), pts = [[0, 0]];
          let a = a0;
          for (let m = 1; m <= 7; m++) { a += (rnd(si, n * 40 + k * 7 + m + 2) - 0.5) * 0.35; const r = (L * m) / 7; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
          rays.push({ pts, L });
        }
        const rings = [0.035, 0.08, 0.15].map((r, m) => r * S * (0.8 + rnd(si, n * 9 + m + 300) * 0.4));
        return { rays, rings };
      });
      const at = (ray, r) => { const i = Math.min(ray.pts.length - 1, Math.max(1, Math.round((r / ray.L) * 7))); return ray.pts[i]; };
      for (const [col, lw, d] of [['rgba(0,0,0,0.35)', 2.4, u], ['rgba(255,255,255,0.88)', 1.1, 0]]) {
        ctx.strokeStyle = col; ctx.lineWidth = lw * u; ctx.beginPath();
        for (const ray of R.rays) {
          const lim = g * ray.L;
          ctx.moveTo(X + d, Y + d);
          for (let m = 1; m < ray.pts.length; m++) { if ((ray.L * m) / 7 > lim) break; ctx.lineTo(X + ray.pts[m][0] + d, Y + ray.pts[m][1] + d); }
        }
        R.rings.forEach((r) => {
          for (let k = 0; k < R.rays.length; k++) {
            const a = R.rays[k], b = R.rays[(k + 1) % R.rays.length];
            if (a.L * g < r || b.L * g < r || rnd(si, n * 50 + k + r) < 0.25) continue;
            const pa = at(a, r), pb = at(b, r);
            ctx.moveTo(X + pa[0] + d, Y + pa[1] + d); ctx.lineTo(X + (pa[0] + pb[0]) * 0.55 + d, Y + (pa[1] + pb[1]) * 0.55 + d); ctx.lineTo(X + pb[0] + d, Y + pb[1] + d);
          }
        });
        ctx.stroke();
      }
      for (let m = 0; m < 26; m++) { const a = rnd(si, n * 70 + m) * TAU, r = S * (0.012 + rnd(si, n * 70 + m + 1) * 0.022); blob(ctx, 'rgba(255,255,255,1)', X + Math.cos(a) * r, Y + Math.sin(a) * r, S * 0.012, 0.35, 0.3); }
      ctx.fillStyle = 'rgba(12,12,14,0.95)'; ctx.beginPath(); ctx.arc(X, Y, S * 0.011, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = u; ctx.stroke();
      if (dt < 0.1) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; blob(ctx, 'rgba(255,240,200,1)', X, Y, S * 0.2, 1 - dt / 0.1); ctx.restore(); }
    });
    ctx.restore();
  } },

  // ———— رومانسي ————
  petalrain: { label: 'بتلات تتساقط كالمطر', group: 'romance', dur: 8, sound: 'chimes', blend: 'source-over', draw(ctx, w, h, t, I, seed, D) {
    const S = Math.min(w, h), cols = [['255,205,220', '240,120,160'], ['255,235,240', '250,170,190'], ['255,180,200', '220,70,120'], ['255,250,250', '245,200,210']];
    const N = Math.round(16 * I * D), p = petalPath();
    for (let i = 0; i < N; i++) {
      const t0 = rnd(seed, i) * Math.max(0.5, D - 2.5), z = rnd(seed, i + 1), v = h * (0.16 + 0.14 * z), sz = S * (0.012 + 0.03 * z);
      const y = -h / 2 - sz * 2 + (t - t0) * v;
      if (t < t0 || y > h / 2 + sz * 2) continue;
      const x = (rnd(seed, i + 2) - 0.5) * w * 1.1 + Math.sin(t * 1.1 + i) * S * 0.06 + (t - t0) * S * 0.03;
      const [c1, c2] = cols[i % cols.length];
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * (0.8 + z) + i); ctx.scale(sz * (0.35 + 0.65 * Math.abs(Math.cos(t * 2.2 + i))), sz);
      ctx.globalAlpha *= 0.6 + 0.4 * z;
      const gr = ctx.createLinearGradient(0, -1, 0, 1); gr.addColorStop(0, `rgb(${c1})`); gr.addColorStop(1, `rgb(${c2})`);
      ctx.fillStyle = gr; ctx.fill(p);
      ctx.restore();
    }
  } },
  flowers: { label: 'زهور مع نسمة هواء', group: 'romance', dur: 8, sound: 'breeze', blend: 'source-over', draw(ctx, w, h, t, I, seed, D) {
    const S = Math.min(w, h), cols = [['#FFB7C5', '#FFD54F'], ['#FFFFFF', '#FFC107'], ['#F8BBD0', '#F06292'], ['#E1BEE7', '#FFEB3B'], ['#FFCCBC', '#FF7043']];
    ctx.lineCap = 'round';
    for (let i = 0; i < 10; i++) { // خيوط النسمة
      const q = fract(t * 0.35 + rnd(seed, i + 900)), y = (rnd(seed, i + 901) - 0.5) * h * 0.8, x = lerp(w * 0.7, -w * 0.7, q);
      ctx.strokeStyle = `rgba(255,255,255,${0.12 * Math.sin(Math.PI * q)})`; ctx.lineWidth = Math.max(1, S * 0.003);
      ctx.beginPath(); for (let k = 0; k <= 12; k++) { const xx = x + k * S * 0.025, yy = y + Math.sin(xx / S * 6 + t * 2) * S * 0.02; k ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); } ctx.stroke();
    }
    const N = Math.round(26 * I * Math.max(0.6, D / 8));
    for (let i = 0; i < N; i++) {
      const t0 = rnd(seed, i) * Math.max(0.3, D * 0.55), T = 3.5 + rnd(seed, i + 1) * 2, s = (t - t0) / T;
      if (s < 0 || s > 1) continue;
      const r = rnd(seed, i + 2), A = Math.pow(Math.sin(Math.PI * s), 2) * S * 0.28 * (0.5 + r), ph = s * TAU * 1.4 + i;
      const xb = lerp(w * 0.7, -w * 0.7, s), yb = (r - 0.5) * h * 0.55 + Math.sin(s * 3 + i) * S * 0.05;
      const x = xb * (1 - 0.6 * Math.sin(Math.PI * s)) + Math.cos(ph) * A, y = yb * (1 - 0.4 * Math.sin(Math.PI * s)) + Math.sin(ph) * A * 0.8;
      const [c1, c2] = cols[i % cols.length];
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * 2 + i); ctx.scale(1, 0.55 + 0.45 * Math.abs(Math.cos(t * 1.7 + i)));
      flower(ctx, S * (0.022 + 0.02 * rnd(seed, i + 3)), c1, c2);
      ctx.restore();
    }
  } },
  butterflies: { label: 'فراشات تطير', group: 'romance', dur: 8, sound: 'flutter', blend: 'source-over', draw(ctx, w, h, t, I, seed, D) {
    const S = Math.min(w, h), cols = [['#FFB300', '#E65100', '#3E2723'], ['#4FC3F7', '#1565C0', '#0D1B2A'], ['#F48FB1', '#AD1457', '#311B92'], ['#FFFFFF', '#B0BEC5', '#37474F'], ['#CE93D8', '#6A1B9A', '#1A0033']];
    const N = Math.max(1, Math.round(7 * I));
    for (let i = 0; i < N; i++) {
      const t0 = rnd(seed, i) * D * 0.3, q = t - t0;
      if (q < 0) continue;
      const side = rnd(seed, i + 1) < 0.5 ? -1 : 1, cx = side * (w * 0.6 - q * S * 0.18), wx = Math.sin(q * 0.9 + i) * w * 0.25;
      const x = clamp(cx, -w * 0.4, w * 0.4) + wx + (Math.abs(cx) > w * 0.4 ? cx - Math.sign(cx) * w * 0.4 : 0);
      const y = Math.sin(q * 0.7 + i * 2) * h * 0.3 + Math.sin(q * 3.1 + i) * S * 0.02 + (rnd(seed, i + 2) - 0.5) * h * 0.2;
      const s = S * (0.04 + rnd(seed, i + 3) * 0.03), f = 0.15 + 0.85 * Math.abs(Math.sin(q * 11 + i));
      const [c1, c2, c3] = cols[i % cols.length];
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.cos(q * 0.9 + i) * 0.5 - 0.2 * side);
      ctx.globalAlpha *= smooth(0, 0.5, q) * fadeEnd(t, D, 0.1);
      for (const d of [-1, 1]) {
        ctx.save(); ctx.scale(d * f, 1);
        const gr = ctx.createRadialGradient(s * 0.2, -s * 0.1, 0, s * 0.4, -s * 0.2, s * 0.9);
        gr.addColorStop(0, c1); gr.addColorStop(0.75, c2); gr.addColorStop(1, c3);
        ctx.fillStyle = gr; ctx.strokeStyle = c3; ctx.lineWidth = s * 0.05;
        ctx.beginPath(); ctx.moveTo(0, -s * 0.05); ctx.bezierCurveTo(s * 0.3, -s * 0.95, s * 1.15, -s * 0.85, s * 0.95, -s * 0.2); ctx.bezierCurveTo(s * 0.85, s * 0.05, s * 0.4, s * 0.05, 0, 0); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, s * 0.02); ctx.bezierCurveTo(s * 0.6, s * 0.05, s * 0.75, s * 0.55, s * 0.4, s * 0.65); ctx.bezierCurveTo(s * 0.2, s * 0.7, s * 0.05, s * 0.4, 0, s * 0.1); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.arc(s * 0.7, -s * 0.45, s * 0.07, 0, TAU); ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = c3; ctx.beginPath(); ctx.ellipse(0, s * 0.1, s * 0.06, s * 0.45, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = c3; ctx.lineWidth = s * 0.03; ctx.beginPath(); ctx.moveTo(0, -s * 0.3); ctx.quadraticCurveTo(-s * 0.1, -s * 0.55, -s * 0.2, -s * 0.6); ctx.moveTo(0, -s * 0.3); ctx.quadraticCurveTo(s * 0.1, -s * 0.55, s * 0.2, -s * 0.6); ctx.stroke();
      ctx.restore();
    }
  } },
  twinkle: { label: 'أضواء صغيرة تلمع', group: 'romance', dur: 6, sound: 'sparkle', blend: 'lighter', draw(ctx, w, h, t, I, seed, D) {
    const S = Math.min(w, h), cols = ['255,255,255', '255,230,170', '255,190,220', '200,225,255'], env = smooth(0, 0.6, t) * fadeEnd(t, D, 0.12);
    ctx.lineCap = 'round';
    for (let i = 0; i < 80 * I; i++) {
      const p = 1.2 + rnd(seed, i) * 1.8, b = Math.pow(Math.max(0, Math.sin((t / p) * TAU + rnd(seed, i + 1) * TAU)), 6) * env;
      if (b < 0.02) continue;
      const x = (rnd(seed, i + 2) - 0.5) * w, y = (rnd(seed, i + 3) - 0.5) * h, c = cols[i % 4], L = S * (0.015 + 0.03 * rnd(seed, i + 4)) * b;
      blob(ctx, `rgba(${c},1)`, x, y, S * 0.012 * (0.5 + b), b, 0.3);
      ctx.strokeStyle = `rgba(${c},${b * 0.8})`; ctx.lineWidth = Math.max(1, S * 0.0025);
      ctx.beginPath(); ctx.moveTo(x - L, y); ctx.lineTo(x + L, y); ctx.moveTo(x, y - L); ctx.lineTo(x, y + L);
      ctx.moveTo(x - L * 0.35, y - L * 0.35); ctx.lineTo(x + L * 0.35, y + L * 0.35); ctx.moveTo(x + L * 0.35, y - L * 0.35); ctx.lineTo(x - L * 0.35, y + L * 0.35); ctx.stroke();
    }
  } },
  kisses: { label: 'قبلات وآثار شفاه', group: 'romance', dur: 6, sound: 'kiss', blend: 'source-over', draw(ctx, w, h, t, I, seed, D) {
    const S = Math.min(w, h), cols = ['200,16,46', '226,40,90', '170,10,40', '240,80,120'], fe = fadeEnd(t, D, 0.12);
    kissTimes(seed, D, I).forEach((tk, k) => {
      const a = t - tk;
      if (a < 0) return;
      const x = (rnd(seed, k + 800) - 0.5) * w * 0.75, y = (rnd(seed, k + 801) - 0.5) * h * 0.7, s = S * (0.07 + rnd(seed, k + 802) * 0.05);
      const sc = a < 0.25 ? backOut(a / 0.25) : 1;
      ctx.save(); ctx.translate(x, y); ctx.rotate((rnd(seed, k + 803) - 0.5) * 0.9); ctx.scale(sc, sc); ctx.globalAlpha *= fe * clamp(a * 8, 0, 1);
      lips(ctx, s, cols[k % cols.length]);
      ctx.restore();
      for (let m = 0; m < 3; m++) { const q = (a - m * 0.15) / 1.4; if (q < 0 || q > 1) continue; heart(ctx, x + (m - 1) * s * 0.6 + Math.sin(q * 6 + m) * s * 0.15, y - s * 0.4 - q * S * 0.18, s * 0.18, '#ff4d7a', (1 - q) * fe); }
    });
  } },
  flashes: { label: 'فلاشات كاميرات', group: 'romance', dur: 5, sound: 'flashes', blend: 'lighter', draw(ctx, w, h, t, I, seed, D) {
    const S = Math.min(w, h);
    for (const f of flashTimes(seed, D, I)) {
      const dt = t - f.t;
      if (dt < 0 || dt > 0.4) continue;
      const k = dt < 0.03 ? dt / 0.03 : Math.exp(-(dt - 0.03) * 13), x = (f.x - 0.5) * w, y = (f.y - 0.5) * h;
      ctx.fillStyle = `rgba(255,255,255,${0.16 * k})`; ctx.fillRect(-w / 2, -h / 2, w, h);
      blob(ctx, 'rgba(255,255,255,1)', x, y, S * 0.22 * (0.6 + k * 0.4), k);
      blob(ctx, 'rgba(190,215,255,1)', x, y, S * 0.4, 0.35 * k);
      ctx.strokeStyle = `rgba(255,255,255,${0.8 * k})`; ctx.lineWidth = Math.max(1, S * 0.004); ctx.lineCap = 'round';
      const L = S * 0.35 * k;
      ctx.beginPath(); ctx.moveTo(x - L, y); ctx.lineTo(x + L, y); ctx.moveTo(x, y - L * 0.5); ctx.lineTo(x, y + L * 0.5); ctx.stroke();
    }
  } },
  fireworks: { label: 'ألعاب نارية', group: 'romance', dur: 8, sound: 'fireworks', blend: 'lighter', draw(ctx, w, h, t, I, seed, D) {
    const S = Math.min(w, h);
    for (const b of fireworkBursts(seed, D, I)) {
      const a = t - b.tl;
      if (a < 0 || a > b.rise + 2.4) continue;
      const bx = b.x * w, by = b.y * h, x0 = bx + (rnd(seed, b.k + 160) - 0.5) * w * 0.1, y0 = h / 2;
      const [c1, c2] = FW_COLS[b.col];
      if (a < b.rise) {
        const q = 1 - Math.pow(1 - a / b.rise, 2);
        for (let m = 0; m < 6; m++) { const qq = Math.max(0, q - m * 0.03); blob(ctx, `rgba(${c2},1)`, lerp(x0, bx, qq), lerp(y0, by, qq), S * 0.008 * (1 - m / 6), 0.8 * (1 - m / 6), 0.4); }
        continue;
      }
      const dt = a - b.rise, life = b.type === 'willow' ? 2.4 : 1.8;
      if (dt < 0.12) blob(ctx, `rgba(${c2},1)`, bx, by, S * 0.18, 1 - dt / 0.12);
      const M = 72;
      for (let m = 0; m < M; m++) {
        const th = b.type === 'ring' ? (m / M) * TAU : rnd(seed, b.k * 100 + m) * TAU;
        const sp = S * (b.type === 'ring' ? 0.42 : 0.2 + 0.28 * Math.sqrt(rnd(seed, b.k * 100 + m + 1)));
        const al = Math.pow(clamp(1 - dt / life, 0, 1), 1.5) * (b.type === 'willow' || dt > 1 ? 0.6 + 0.4 * Math.sin(dt * 30 + m) : 1);
        if (al <= 0.02) continue;
        for (let tr = 0; tr < 3; tr++) {
          const d = Math.max(0, dt - tr * 0.04), r = (sp * (1 - Math.exp(-2.6 * d))) / 2.6;
          const x = bx + Math.cos(th) * r, y = by + Math.sin(th) * r * (b.type === 'ring' ? 0.45 : 1) + 0.5 * S * (b.type === 'willow' ? 0.22 : 0.12) * d * d;
          blob(ctx, `rgba(${tr ? c1 : c2},1)`, x, y, S * 0.007 * (1 - tr * 0.25), al * (1 - tr * 0.3), 0.4);
        }
      }
    }
  } },
};
