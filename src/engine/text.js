// رسم النصوص العربية: Canvas 2D في Chrome يشكّل العربية صحيحًا (اتصال الحروف واتجاهها)
// لأنه يستخدم HarfBuzz داخليًا، بشرط ضبط direction = 'rtl'.
// يدعم: الخط، واللون، والحد، والظل، والخلفية، وحركات الدخول والخروج، والكاراوكي.
import { fontInfo } from '../fontlist.js';
import { clamp } from '../core/timeline.js';

// حركات النص في ملف مشهد (الإصدار 2، القسم 4): دخول، وخروج، وأثناء الظهور.
export const ENTER = {
  none: 'بلا',
  fade: 'تلاشٍ',
  type: 'حرفًا حرفًا',
  words: 'كلمة كلمة',
  right: 'طيران من الجانب',
  bounce: 'سقوط وارتداد',
  pop: 'تكبير مفاجئ',
  burst: 'انفجار حروف',
  shine: 'مسح بضوء',
  wave: 'دخول بتموج',
  shatter: 'زجاج مكسور',
  smoke: 'دخان',
};
export const EXIT = {
  none: 'بلا',
  fade: 'تلاشٍ',
  scatter: 'تطاير الحروف',
  melt: 'ذوبان',
  burn: 'احتراق',
  zoom: 'تصغير',
  left: 'خروج من الجانب',
};
export const LOOP = {
  none: 'بلا',
  pulse: 'نبض',
  shake: 'اهتزاز',
  shineloop: 'لمعان يمر',
  glowloop: 'توهج',
};
// قائمة أساسية (للتوافق مع المشاريع والاختبارات السابقة)
export const ANIMS = { ...ENTER, up: 'صعود', down: 'نزول', left: 'من اليسار', zoom: 'تكبير', wipe: 'كشف' };
// حركات إضافية تظهر على اللابتوب فقط (قائمة «المزيد»)، وتُعرض في أي جهاز إن استُعملت في المشروع
export const ANIMS_PRO = {
  up: 'صعود',
  down: 'نزول',
  left: 'من اليسار',
  zoom: 'تكبير',
  wipe: 'كشف',
  blur: 'ضباب',
  spin: 'دوران',
  shrink: 'تصغير من كبير',
  flip: 'انقلاب',
  swing: 'تأرجح',
  stretch: 'تمدد',
  fly: 'طيران من بعيد',
  wipeup: 'كشف من الأسفل',
  drop: 'سقوط الكلمات',
  rise: 'صعود الكلمات',
  glow: 'توهج',
};
// حركات تُرسم على صورة النص كاملة (تقطيع إلى شظايا أو شرائح) فلا ينكسر اتصال الحروف العربية
export const RASTER_FX = new Set(['burst', 'shine', 'wave', 'shatter', 'smoke', 'scatter', 'melt', 'burn']);
export const animLabel = (k) => ENTER[k] || EXIT[k] || LOOP[k] || ANIMS[k] || ANIMS_PRO[k] || k;

export function newText(opts = {}) {
  return {
    id: 'txt_' + Math.random().toString(36).slice(2, 10),
    text: 'اكتب هنا',
    start: 0,
    end: 3,
    x: 0.5,
    y: 0.8,
    font: 'Cairo',
    bold: true,
    size: 0.08, // نسبة من الضلع الأقصر
    color: '#ffffff',
    stroke: { color: '#000000', width: 0.6 },
    shadow: true,
    bg: null, // {color, opacity}
    align: 'center',
    animIn: 'pop',
    animOut: 'fade',
    animDur: 0.4,
    karaoke: false,
    kcolor: '#ffd400',
    rotation: 0,
    ...opts,
  };
}

const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const bounceIn = (p) => { const x = 1 - p; return Math.abs(Math.cos(p * Math.PI * 2.5)) * x * x; }; // ارتفاع يتناقص مع الارتداد
const backOutC = (x) => Math.max(0, 1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2));
const backOut = (x) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };

function animState(tx, local, dur, px) {
  const d = Math.min(tx.animDur || 0.4, dur / 2);
  const s = { alpha: 1, dx: 0, dy: 0, scale: 1, reveal: 1, wipe: 1, blur: 0, rot: 0, sx: 1, sy: 1, glow: 0, chars: 1, wipeV: 1, wordFx: null, raster: null, loop: null };
  const apply = (type, p) => { // p: 0 مخفي ← 1 ظاهر
    const e = easeOut(p);
    switch (type) {
      case 'fade': s.alpha *= p; break;
      case 'up': s.dy += (1 - e) * px * 1.5; s.alpha *= p; break;
      case 'down': s.dy -= (1 - e) * px * 1.5; s.alpha *= p; break;
      case 'right': s.dx += (1 - e) * px * 4; s.alpha *= p; break;
      case 'left': s.dx -= (1 - e) * px * 4; s.alpha *= p; break;
      case 'zoom': s.scale *= 0.3 + 0.7 * e; s.alpha *= p; break;
      case 'pop': s.scale *= Math.max(0.01, backOut(p)); s.alpha *= Math.min(1, p * 3); break;
      case 'words': s.reveal = Math.min(s.reveal, p); break;
      case 'wipe': s.wipe = Math.min(s.wipe, e); break;
      case 'blur': s.blur = Math.max(s.blur, (1 - p) * px * 0.3); s.alpha *= p; break;
      case 'type': s.chars = Math.min(s.chars, p); break;
      case 'spin': s.rot += (1 - e) * Math.PI * 2; s.scale *= 0.2 + 0.8 * e; s.alpha *= p; break;
      case 'bounce': s.dy -= bounceIn(p) * px * 4; s.alpha *= Math.min(1, p * 4); break;
      case 'shrink': s.scale *= 1 + (1 - e) * 2; s.alpha *= p; break;
      case 'flip': s.sy *= Math.max(0.02, e); break;
      case 'swing': s.rot += Math.sin((1 - p) * Math.PI * 4) * (1 - p) * 0.5; s.alpha *= Math.min(1, p * 3); break;
      case 'stretch': s.sx *= 0.05 + 0.95 * backOutC(p); s.alpha *= Math.min(1, p * 2); break;
      case 'fly': s.scale *= 0.1 + 0.9 * e; s.dy += (1 - e) * px * 3; s.alpha *= p; break;
      case 'wipeup': s.wipeV = Math.min(s.wipeV, e); break;
      case 'drop': case 'rise': s.wordFx = { type, p }; break;
      case 'glow': s.glow = Math.max(s.glow, 1 - p); s.alpha *= Math.min(1, p * 2); break;
      default: if (RASTER_FX.has(type)) s.raster = { type, p }; break;
    }
  };
  if (d > 0) {
    if (tx.animIn && tx.animIn !== 'none' && local < d) apply(tx.animIn, clamp(local / d, 0, 1));
    if (tx.animOut && tx.animOut !== 'none' && local > dur - d) apply(tx.animOut === 'words' || tx.animOut === 'type' ? 'fade' : tx.animOut, clamp((dur - local) / d, 0, 1));
  }
  // حركات أثناء الظهور (تتكرر طوال مدة النص)
  const L = tx.animLoop;
  if (L && L !== 'none') {
    const T = local;
    if (L === 'pulse') s.scale *= 1 + 0.07 * Math.sin(T * Math.PI * 2 * 1.4);
    else if (L === 'shake') { s.dx += Math.sin(T * 47) * px * 0.05 + Math.sin(T * 23) * px * 0.03; s.rot += Math.sin(T * 31) * 0.025; }
    else if (L === 'glowloop') s.glow = Math.max(s.glow, 0.35 + 0.35 * Math.sin(T * Math.PI * 2 * 0.8));
    else if (L === 'shineloop') s.loop = { type: 'shine', p: (T % 2.2) / 2.2 };
  }
  return s;
}

// تقدم الكاراوكي لكل سطر: يُوزَّع زمن النص على الكلمات بحسب عدد حروفها
export function karaokeProgress(lines, p) {
  const lens = lines.map((l) => l.replace(/\s+/g, '').length || 1);
  const total = lens.reduce((a, b) => a + b, 0);
  let pos = p * total;
  return lens.map((n) => { const v = clamp(pos / n, 0, 1); pos -= n; return v; });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export const hitBoxes = new Map(); // id -> {x,y,w,h} بنسب اللوحة (لسحب النص على المعاينة)

export function drawText(ctx, W, H, tx, local, dur, opts = {}) {
  const outer = ctx;
  const fi = fontInfo(tx.font);
  const px = Math.max(4, tx.size * Math.min(W, H) * (fi.scale || 1));
  const weight = tx.bold && fi.bold !== false ? 700 : 400;
  ctx.save();
  ctx.font = `${weight} ${px}px "${fi.id}", "Cairo", sans-serif`;
  ctx.direction = 'rtl';
  ctx.textBaseline = 'middle';
  const lines = String(tx.text || '').split('\n');
  const lh = px * (fi.lh || 1.45);
  const widths = lines.map((l) => ctx.measureText(l).width);
  const maxW = Math.max(1, ...widths);
  const blockH = lh * lines.length;
  const st = animState(tx, local, dur, px);
  const cx = tx.x * W + st.dx, cy = tx.y * H + st.dy;
  hitBoxes.set(tx.id, { x: (cx - maxW / 2 - px * 0.3) / W, y: (cy - blockH / 2 - px * 0.2) / H, w: (maxW + px * 0.6) / W, h: (blockH + px * 0.4) / H });
  ctx.globalAlpha = clamp(st.alpha, 0, 1);
  ctx.translate(cx, cy);
  if (tx.rotation || st.rot) ctx.rotate(((tx.rotation || 0) * Math.PI) / 180 + st.rot);
  ctx.scale(st.scale * st.sx, st.scale * st.sy);
  // الحركات المرسومة على صورة النص: يُرسم النص أولًا في لوحة جانبية ثم يُقطَّع ويُحرَّك
  const fx = st.raster || st.loop;
  let off = null;
  if (fx) {
    const ow = Math.ceil(maxW + px * 1.4), oh = Math.ceil(blockH + px * 1.0);
    off = rasterCanvas(ow, oh);
    const oc = off.getContext('2d');
    oc.setTransform(1, 0, 0, 1, 0, 0);
    oc.clearRect(0, 0, off.width, off.height);
    oc.save();
    oc.font = ctx.font; oc.direction = 'rtl'; oc.textBaseline = 'middle';
    oc.translate(ow / 2, oh / 2);
    ctx = oc;
  }
  if (st.blur > 0.5) ctx.filter = `blur(${st.blur.toFixed(1)}px)`;
  // الكشف من اليمين إلى اليسار
  if (st.wipe < 1) { ctx.beginPath(); ctx.rect(maxW / 2 - (maxW + px) * st.wipe, -blockH, (maxW + px) * st.wipe + px, blockH * 2); ctx.clip(); }
  if (st.wipeV < 1) { const hh = blockH + px; ctx.beginPath(); ctx.rect(-maxW, hh / 2 - hh * st.wipeV, maxW * 2, hh * st.wipeV); ctx.clip(); }
  if (tx.bg) {
    ctx.save();
    ctx.globalAlpha *= tx.bg.opacity ?? 0.6;
    ctx.fillStyle = tx.bg.color || '#000';
    const pad = px * 0.35;
    roundRect(ctx, -maxW / 2 - pad, -blockH / 2 - pad * 0.5, maxW + pad * 2, blockH + pad, px * 0.25);
    ctx.fill();
    ctx.restore();
  }
  const kp = tx.karaoke ? karaokeProgress(lines, opts.karaokeP ?? clamp(local / Math.max(0.01, dur), 0, 1)) : null;
  // كشف الكلمات تدريجيًا
  const totalWords = lines.reduce((a, l) => a + l.split(/\s+/).filter(Boolean).length, 0);
  let wordsLeft = st.reveal < 1 ? Math.ceil(st.reveal * totalWords) : Infinity;
  const totalChars = lines.reduce((a, l) => a + [...l].length, 0);
  let charsLeft = st.chars < 1 ? Math.floor(st.chars * totalChars) : Infinity;
  let wordIdx = 0;
  lines.forEach((line, i) => {
    const y = -blockH / 2 + lh * (i + 0.5);
    const w = widths[i];
    let xr; // الحافة اليمنى للسطر
    if (tx.align === 'right') xr = maxW / 2; else if (tx.align === 'left') xr = -maxW / 2 + w; else xr = w / 2;
    let str = line;
    if (wordsLeft !== Infinity) {
      const ws = line.split(/\s+/).filter(Boolean);
      str = ws.slice(0, Math.max(0, wordsLeft)).join(' ');
      wordsLeft -= ws.length;
      if (!str) return;
    }
    if (charsLeft !== Infinity) {
      const cs = [...line];
      str = cs.slice(0, Math.max(0, charsLeft)).join('');
      charsLeft -= cs.length;
      if (!str) return;
    }
    ctx.textAlign = 'right';
    if (st.glow > 0) { ctx.shadowColor = tx.color; ctx.shadowBlur = px * (0.3 + st.glow * 1.6); }
    if (st.wordFx && !kp) {
      // كل كلمة تتحرك وحدها بتتابع (الكلمات منفصلة فلا يتأثر اتصال الحروف)
      const ws = str.split(/\s+/).filter(Boolean);
      const sp = ctx.measureText(' ').width;
      let x = xr;
      for (const wd of ws) {
        const k = wordIdx++ / Math.max(1, totalWords);
        const q = clamp((st.wordFx.p - k * 0.5) / 0.5, 0, 1);
        const e2 = 1 - Math.pow(1 - q, 3);
        ctx.save();
        ctx.globalAlpha *= q;
        ctx.translate(0, (1 - e2) * px * 1.6 * (st.wordFx.type === 'drop' ? -1 : 1));
        paintStr(wd, x, y, tx.color);
        ctx.restore();
        x -= ctx.measureText(wd).width + sp;
      }
      return;
    }
    const paint = (color) => paintStr(str, xr, y, color);
    function paintStr(str, xr, y, color) {
      if (tx.shadow && !st.glow) { ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.65)'; ctx.shadowBlur = px * 0.18; ctx.shadowOffsetY = px * 0.06; paintRaw(str, xr, y, color); ctx.restore(); }
      else paintRaw(str, xr, y, color);
    }
    function paintRaw(str, xr, y, color) {
      if (tx.stroke && tx.stroke.width > 0) {
        ctx.lineJoin = 'round';
        ctx.miterLimit = 2;
        ctx.lineWidth = tx.stroke.width * px * 0.16;
        ctx.strokeStyle = tx.stroke.color;
        ctx.strokeText(str, xr, y);
      }
      ctx.fillStyle = color;
      ctx.fillText(str, xr, y);
    }
    paint(tx.color);
    if (kp && kp[i] > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(xr - w * kp[i], y - lh / 2, w * kp[i] + px * 0.3, lh);
      ctx.clip();
      paintRaw(str, xr, y, tx.kcolor || '#ffd400');
      ctx.restore();
    }
  });
  if (off) { ctx.restore(); composeFx(outer, off, fx, px, tx.id, tx.color); }
  outer.restore();
}

// ———— الحركات المرسومة على صورة النص ————
let rcan = null;
function rasterCanvas(w, h) {
  if (!rcan) rcan = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  if (rcan.width < w || rcan.height < h) { rcan.width = Math.max(rcan.width, w); rcan.height = Math.max(rcan.height, h); }
  rcan._w = w; rcan._h = h;
  return rcan;
}
// عشوائية ثابتة لكل نص (حتى تتطابق المعاينة والتصدير إطارًا بإطار)
function rnd(seed, i) {
  let x = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453;
  return x - Math.floor(x);
}
const seedOf = (id) => { let h = 7; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) % 100000; return h / 1000; };
let burnTmp = null;

export function composeFx(ctx, src, fx, px, id, color) {
  const w = src._w, h = src._h, x0 = -w / 2, y0 = -h / 2;
  const p = clamp(fx.p, 0, 1), q = 1 - p, e = 1 - Math.pow(q, 3);
  const seed = seedOf(id);
  const tile = (sx, sy, sw, sh, dx, dy, rot = 0, sc = 1, a = 1) => {
    if (a <= 0.003 || sw < 1 || sh < 1) return;
    ctx.save();
    ctx.globalAlpha *= a;
    ctx.translate(x0 + sx + sw / 2 + dx, y0 + sy + sh / 2 + dy);
    if (rot) ctx.rotate(rot);
    if (sc !== 1) ctx.scale(sc, sc);
    ctx.drawImage(src, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh);
    ctx.restore();
  };
  switch (fx.type) {
    case 'burst': case 'scatter': {
      // شظايا مربعة تتجمع من كل اتجاه (انفجار حروف) أو تتطاير بعيدًا (تطاير الحروف)
      const ts = Math.max(6, Math.round(px * 0.28));
      let i = 0;
      for (let y = 0; y < h; y += ts) for (let x = 0; x < w; x += ts, i++) {
        const ang = rnd(seed, i) * Math.PI * 2, dist = px * (2 + rnd(seed, i + 999) * 4);
        const k = fx.type === 'scatter' ? clamp((q - rnd(seed, i + 7) * 0.4) / 0.6, 0, 1) : clamp((q - (1 - rnd(seed, i + 7)) * 0.3) / 0.7, 0, 1);
        const m = fx.type === 'scatter' ? k * k : 1 - Math.pow(1 - k, 2) ;
        const up = fx.type === 'scatter' ? -px * 2 * m : 0;
        tile(x, y, ts, ts, Math.cos(ang) * dist * m, Math.sin(ang) * dist * m + up, (rnd(seed, i + 3) - 0.5) * 6 * m, 1 - 0.5 * m, 1 - m);
      }
      break;
    }
    case 'shatter': {
      // زجاج مكسور: شظايا مثلثة تسقط من أعلى وتلتئم، مع ومضة بيضاء عند الاكتمال
      const cs = Math.max(10, Math.round(px * 0.6));
      let i = 0;
      for (let y = 0; y < h; y += cs) for (let x = 0; x < w; x += cs, i++) {
        const jx = (rnd(seed, i) - 0.5) * cs * 0.6, jy = (rnd(seed, i + 5) - 0.5) * cs * 0.6;
        const tris = [[[x, y], [x + cs + jx, y], [x + jx, y + cs + jy]], [[x + cs + jx, y], [x + cs, y + cs], [x + jx, y + cs + jy]]];
        tris.forEach((tri, k) => {
          const r = rnd(seed, i * 2 + k + 11);
          const m = clamp((q - r * 0.35) / 0.65, 0, 1);
          const mm = m * m;
          ctx.save();
          ctx.globalAlpha *= 1 - mm;
          ctx.translate((r - 0.5) * px * 3 * mm, -px * 4 * mm * (0.6 + r));
          const ccx = x0 + (tri[0][0] + tri[1][0] + tri[2][0]) / 3, ccy = y0 + (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
          ctx.translate(ccx, ccy); ctx.rotate((r - 0.5) * 3 * mm); ctx.translate(-ccx, -ccy);
          ctx.beginPath();
          tri.forEach(([a, b], j) => (j ? ctx.lineTo(x0 + a, y0 + b) : ctx.moveTo(x0 + a, y0 + b)));
          ctx.closePath();
          ctx.clip();
          ctx.drawImage(src, 0, 0, w, h, x0, y0, w, h);
          if (mm > 0.02) { ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1; ctx.stroke(); }
          ctx.restore();
        });
      }
      if (p > 0.85 && p < 1) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha *= (1 - p) * 4; ctx.drawImage(src, 0, 0, w, h, x0, y0, w, h); ctx.restore(); }
      break;
    }
    case 'wave': {
      // دخول بتموج: شرائح عمودية تتمايل وتهدأ
      const sw = Math.max(2, Math.round(px * 0.08));
      for (let x = 0; x < w; x += sw) {
        const dy = Math.sin(x / (px * 0.6) + p * 10) * px * 0.8 * q;
        tile(x, 0, sw + 1, h, 0, dy, 0, 1, Math.min(1, p * 1.6));
      }
      break;
    }
    case 'melt': {
      // ذوبان: شرائح تسيل للأسفل بأطوال مختلفة
      const sw = Math.max(2, Math.round(px * 0.07));
      let i = 0;
      for (let x = 0; x < w; x += sw, i++) {
        const r = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(i * 0.7 + seed) * rnd(seed, i));
        const drop = q * q * px * 3.5 * r;
        ctx.save();
        ctx.globalAlpha *= clamp(1 - q * 1.1 + 0.1, 0, 1);
        ctx.drawImage(src, x, 0, sw + 1, h, x0 + x, y0 + drop, sw + 1, h * (1 + q * 0.6 * r));
        ctx.restore();
      }
      break;
    }
    case 'smoke': {
      // دخان: يتكثف النص من ضباب صاعد يتلوى
      const sh = Math.max(2, Math.round(px * 0.1));
      ctx.save();
      if (q > 0.02) ctx.filter = `blur(${(q * px * 0.35).toFixed(1)}px)`;
      for (let y = 0; y < h; y += sh) {
        const dx = Math.sin(y / (px * 0.25) + q * 6 + seed) * px * 0.6 * q;
        tile(0, y, w, sh + 1, dx, -q * px * 1.2, 0, 1, Math.min(1, p * 1.3));
      }
      ctx.restore();
      break;
    }
    case 'shine': {
      // مسح بضوء: كشف من اليمين إلى اليسار يتقدمه شريط ضوء
      const edge = w * (1 - e);
      ctx.save();
      ctx.beginPath(); ctx.rect(x0 + edge, y0, w - edge, h); ctx.clip();
      ctx.drawImage(src, 0, 0, w, h, x0, y0, w, h);
      ctx.restore();
      if (p < 1) lightBand(ctx, src, x0, y0, w, h, x0 + edge, px);
      break;
    }
    case 'burn': {
      // احتراق: يختفي النص على شكل بقع تتسع، بحواف جمر برتقالية
      const ts = Math.max(3, Math.round(px * 0.09));
      const n = (x, y) => { const a = Math.sin(x * 0.11 + seed) + Math.sin(y * 0.17 - seed) + Math.sin((x + y) * 0.05 + seed * 2); return (a + 3) / 6 * 0.75 + rnd(seed, x * 131 + y) * 0.25; };
      const thr = q; // ما دون العتبة احترق
      if (!burnTmp) burnTmp = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
      if (burnTmp.width < w || burnTmp.height < h) { burnTmp.width = Math.max(burnTmp.width, w); burnTmp.height = Math.max(burnTmp.height, h); }
      const bc = burnTmp.getContext('2d');
      bc.clearRect(0, 0, w, h);
      bc.drawImage(src, 0, 0, w, h, 0, 0, w, h);
      bc.globalCompositeOperation = 'destination-out';
      bc.fillStyle = '#000';
      const embers = [];
      for (let y = 0; y < h; y += ts) for (let x = 0; x < w; x += ts) {
        const v = n(x, y);
        if (v < thr) bc.fillRect(x, y, ts, ts);
        else if (v < thr + 0.07) embers.push([x, y]);
      }
      bc.globalCompositeOperation = 'source-atop';
      bc.fillStyle = 'rgba(255,110,20,.9)';
      for (const [x, y] of embers) bc.fillRect(x, y, ts, ts);
      bc.globalCompositeOperation = 'source-over';
      ctx.drawImage(burnTmp, 0, 0, w, h, x0, y0, w, h);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(255,160,40,.55)';
      for (const [x, y] of embers) if (rnd(seed, x + y * 7) > 0.6) ctx.fillRect(x0 + x, y0 + y - q * px * 0.5, ts * 0.6, ts * 0.6);
      ctx.restore();
      break;
    }
    case 'shine-loop': case 'shineloop': default: {
      // لمعان يمر على النص كل ثانيتين
      ctx.drawImage(src, 0, 0, w, h, x0, y0, w, h);
      if (fx.type === 'shine') break;
      lightBand(ctx, src, x0, y0, w, h, x0 + w * (1.2 - p * 1.4), px);
    }
  }
}
// شريط ضوء مائل يلمع فوق حروف النص فقط
let bandTmp = null;
function lightBand(ctx, src, x0, y0, w, h, bx, px) {
  if (!bandTmp) bandTmp = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  if (bandTmp.width < w || bandTmp.height < h) { bandTmp.width = Math.max(bandTmp.width, w); bandTmp.height = Math.max(bandTmp.height, h); }
  const b = bandTmp.getContext('2d');
  b.globalCompositeOperation = 'source-over';
  b.clearRect(0, 0, bandTmp.width, bandTmp.height);
  b.drawImage(src, 0, 0, w, h, 0, 0, w, h);
  b.globalCompositeOperation = 'source-in';
  const lx = bx - x0, bw = px * 1.2;
  const g = b.createLinearGradient(lx - bw, 0, lx + bw, 0);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.5, 'rgba(255,255,255,.95)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  b.fillStyle = g;
  b.fillRect(0, 0, w, h);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(bandTmp, 0, 0, w, h, x0, y0, w, h);
  ctx.restore();
}

// يضبطها المعاينة فقط (لا التصدير): النص المحدد يظهر كاملًا أثناء التحرير
export const textStill = { on: false };
export function drawTexts(ctx, W, H, project, t) {
  hitBoxes.clear();
  for (const tx of project.texts || []) {
    if (t < tx.start || t >= tx.end || tx.hidden) continue;
    let local = t - tx.start;
    const dur = tx.end - tx.start;
    // النص المحدد أثناء التحرير (المعاينة متوقفة) يظهر كاملًا بلا حركة دخول أو خروج
    const a = textStill.on && typeof window !== 'undefined' ? window.__app : null;
    if (a && a.selected?.id === tx.id && a.preview && !a.preview.playing) {
      const d = Math.min(tx.animDur || 0.4, dur / 2);
      local = Math.min(Math.max(local, d), dur - d - 1e-3);
    }
    drawText(ctx, W, H, tx, local, dur);
  }
}
