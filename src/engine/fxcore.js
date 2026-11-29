// أدوات مشتركة للتأثيرات الواقعية: ضجيج عضوي (fbm)، وبقع ضوء، وحقول منخفضة الدقة تُكبَّر بنعومة،
// ولقطة من الإطار الحالي (لتحطيم الزجاج واهتزاز الشاشة). كل شيء دالة صافية في الزمن،
// فيطابق التصدير المعاينة إطارًا بإطار.

export const TAU = Math.PI * 2;
export const fract = (x) => x - Math.floor(x);
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const rnd = (seed, i) => fract(Math.sin(seed * 12.9898 + i * 78.233 + 0.1) * 43758.5453);

// ضجيج قيمي ثنائي الأبعاد
function h2(x, y, s) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
export function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = h2(xi, yi, s), b = h2(xi + 1, yi, s), c = h2(xi, yi + 1, s), d = h2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, s, oct = 4) {
  let f = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) { f += a * vnoise(x, y, s + i * 17); n += a; x = x * 2.03 + 1.7; y = y * 2.03 + 9.2; a *= 0.5; }
  return f / n;
}
export const iseed = (seed) => Math.floor(Math.abs(seed) * 1000) % 100000;

const mk = (w, h) => (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }));

// بقع ضوء ناعمة محضَّرة مسبقًا
const sprites = new Map();
export function soft(color, hard = 0) {
  const k = color + hard;
  let c = sprites.get(k);
  if (c) return c;
  c = mk(64, 64);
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
export function blob(ctx, color, x, y, r, a = 1, hard = 0) {
  if (r <= 0.3 || a <= 0.003) return;
  const ga = ctx.globalAlpha;
  ctx.globalAlpha = ga * clamp(a, 0, 1);
  ctx.drawImage(soft(color, hard), x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = ga;
}
const FIRE = ['rgba(255,250,225,1)', 'rgba(255,225,110,1)', 'rgba(255,160,40,1)', 'rgba(235,90,20,1)', 'rgba(150,40,10,1)'];
export const fireColor = (q) => FIRE[Math.min(FIRE.length - 1, Math.max(0, Math.floor(q * FIRE.length)))];

// حقل منخفض الدقة: نملأ بكسلاته ثم نكبّره على المنطقة بنعومة (دخان، غبار، ماء، احتراق)
const fields = new Map();
export function fieldSize(w, h, short = 120) {
  const r = w / h;
  return r < 1 ? [short, Math.min(short * 3, Math.round(short / r))] : [Math.min(short * 3, Math.round(short * r)), short];
}
export function drawField(ctx, w, h, fw, fh, key, fill) {
  let f = fields.get(key);
  if (!f || f.w !== fw || f.h !== fh) {
    const cv = mk(fw, fh);
    const g = cv.getContext('2d');
    f = { w: fw, h: fh, cv, g, img: g.createImageData(fw, fh) };
    fields.set(key, f);
    if (fields.size > 24) fields.delete(fields.keys().next().value);
  }
  fill(f.img.data, fw, fh);
  f.g.putImageData(f.img, 0, 0);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(f.cv, -w / 2, -h / 2, w, h);
  ctx.restore();
}

// حقول ثابتة محسوبة مرة واحدة (مثل زمن احتراق كل نقطة)
const statics = new Map();
export function cached(key, make) {
  let v = statics.get(key);
  if (!v) { v = make(); statics.set(key, v); if (statics.size > 40) statics.delete(statics.keys().next().value); }
  return v;
}

// لقطة من الإطار الحالي تحت التأثير، ورسمها في الإحداثيات المحلية مع أي إزاحة أو دوران
let snapCv = null;
export function snapshot(ctx) {
  const c = ctx.canvas;
  if (!c?.width) return null;
  if (!snapCv || snapCv.width !== c.width || snapCv.height !== c.height) snapCv = mk(c.width, c.height);
  const g = snapCv.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, c.width, c.height);
  g.drawImage(c, 0, 0);
  return snapCv;
}
// ارسم اللقطة بحيث تنطبق على مكانها الأصلي حين لا يكون هناك تحويل إضافي بعد base
export function drawSnap(ctx, snap, base) {
  const inv = base.inverse();
  ctx.save();
  ctx.transform(inv.a, inv.b, inv.c, inv.d, inv.e, inv.f);
  ctx.drawImage(snap, 0, 0);
  ctx.restore();
}

// برق متفرّع بإزاحة النقطة الوسطى (حتمي بالبذرة)
export function boltPath(seed, x0, y0, x1, y1, rough, depth = 6, branches = true) {
  const segs = [];
  let k = 0;
  const go = (ax, ay, bx, by, r, d, w) => {
    if (d === 0) { segs.push([ax, ay, bx, by, w]); return; }
    const mx = (ax + bx) / 2 + (rnd(seed, k++) - 0.5) * r, my = (ay + by) / 2 + (rnd(seed, k++) - 0.5) * r * 0.4;
    go(ax, ay, mx, my, r / 2, d - 1, w);
    go(mx, my, bx, by, r / 2, d - 1, w);
    if (branches && d >= 3 && rnd(seed, k++) < 0.35) {
      const a = Math.atan2(by - ay, bx - ax) + (rnd(seed, k++) - 0.5) * 1.6, L = Math.hypot(bx - ax, by - ay) * (0.5 + rnd(seed, k++) * 0.6);
      go(mx, my, mx + Math.cos(a) * L, my + Math.sin(a) * L, r / 2, d - 2, w * 0.5);
    }
  };
  go(x0, y0, x1, y1, rough, depth, 1);
  return segs;
}
export function drawBolt(ctx, segs, S, a, col = '200,220,255') {
  if (a <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const [lw, al, c] of [[S * 0.03, 0.18, col], [S * 0.012, 0.45, col], [S * 0.004, 1, '255,255,255']]) {
    ctx.strokeStyle = `rgba(${c},${al * a})`;
    for (const [ax, ay, bx, by, w] of segs) { ctx.lineWidth = Math.max(0.6, lw * w); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); }
  }
  ctx.restore();
}
