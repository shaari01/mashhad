// استوديو التأثيرات (طلب أ. علي، 2026-11-29): برنامج مستقل يصنع تأثيرات ويُدرجها في «تأثيراتي» داخل مشهد.
// 1) من فيديو: يزيل الخلفية غير المرغوبة (لون تلتقطه بلمسة، أو أسود للنار والضوء، أو أبيض)، ويقتطع الجزء المطلوب.
// 2) توليد: تأثير من مكتبة مشهد الواقعية بإعداداتك (الشدة والسرعة واللون والسطوع ونقطة البداية والمدة).
// 3) بالذكاء الاصطناعي: يرسل الوصف إلى خدمة توليد فيديو يختارها المستخدم بمفتاحه، ثم يعالج الناتج كأي فيديو.
// يعمل بلا إنترنت (عدا الذكاء الاصطناعي)، ويحفظ في قاعدة بيانات مشهد نفسها، ويُعلم مشهد فورًا بقناة بث.
import '../fonts.js';
import '../styles.css';
import './studio.css';
import * as db from '../storage/db.js';
import * as lib from '../media/library.js';
import { FXLIB, FX_GROUPS, drawFx } from '../engine/fxlib.js';
import { previewFxSound, stopFxPreview } from '../engine/fxsound.js';
import { keyPixels, lumaPixels, hexToRgb } from '../engine/chroma.js';
import { h, $, btn, slider, seg, toast, closeModal } from '../ui/dom.js';
import { hydrateIcons } from '../ui/icons.js';

const cv = $('#st-cv');
const g = cv.getContext('2d');
const work = document.createElement('canvas');
const wg = work.getContext('2d', { willReadFrequently: true });
const S = {
  tab: 'video',
  bg: 'checker', bgImg: null,
  // من فيديو
  file: null, video: null, name: '', key: { mode: 'color', color: '#00d000', tol: 0.3, soft: 0.12, th: 0.06, lsoft: 0.5 }, in: 0, out: 0, picking: false,
  // توليد
  gen: { base: 'burn', I: 1, speed: 1, hue: 0, bright: 1, dur: 0, ox: null, oy: null, vol: 0.5 }, t0: performance.now(), pickOrigin: false,
  ai: { url: '', key: '', prompt: '' },
};

$('#modal-close').onclick = () => closeModal();

async function settings() { return (await db.get('kv', 'settings')) || {}; }
async function saveUserFx(entry) {
  const s = await settings();
  (s.userFx ||= []).push({ id: 'uf' + Date.now().toString(36), ...entry });
  await db.put('kv', s, 'settings');
  try { new BroadcastChannel('mashhad').postMessage('userfx'); } catch (e) {}
  toast(`حُفظ «${entry.label}» في «تأثيراتي» داخل مشهد`, 3500);
}

// ———— الخلفيات خلف المعاينة ————
function renderBgs() {
  const el = $('#st-bgs');
  el.innerHTML = '';
  el.append(seg([['checker', 'شفاف'], ['dark', 'داكن'], ['light', 'فاتح'], ['img', 'صورة']], S.bg, async (v) => {
    if (v === 'img' && !S.bgImg) {
      const files = await lib.pickFiles('image', { multiple: false });
      if (!files.length) return;
      const f = files[0].file || (await files[0].handle?.getFile());
      S.bgImg = await createImageBitmap(f);
    }
    S.bg = v;
  }));
}
function drawBg() {
  const W = cv.width, H = cv.height;
  if (S.bg === 'checker') { for (let y = 0; y < H; y += 16) for (let x = 0; x < W; x += 16) { g.fillStyle = (x + y) % 32 ? '#3a3a3a' : '#2a2a2a'; g.fillRect(x, y, 16, 16); } }
  else if (S.bg === 'img' && S.bgImg) { const s = Math.max(W / S.bgImg.width, H / S.bgImg.height); g.drawImage(S.bgImg, (W - S.bgImg.width * s) / 2, (H - S.bgImg.height * s) / 2, S.bgImg.width * s, S.bgImg.height * s); }
  else { g.fillStyle = S.bg === 'light' ? '#d9d9d9' : '#101318'; g.fillRect(0, 0, W, H); }
}

// ———— المعاينة ————
function frameRect(vw, vh) { const s = Math.min(cv.width / vw, cv.height / vh); return [(cv.width - vw * s) / 2, (cv.height - vh * s) / 2, vw * s, vh * s]; }
function loop() {
  requestAnimationFrame(loop);
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.filter = 'none';
  drawBg();
  if (S.tab === 'gen') {
    const f = FXLIB[S.gen.base];
    if (!f) return;
    const D = S.gen.dur || f.dur || 5, t = (((performance.now() - S.t0) / 1000) % D);
    g.save(); g.translate(cv.width / 2, cv.height / 2);
    if (f.blend && f.blend !== 'source-over') g.globalCompositeOperation = f.blend;
    if (S.gen.hue || S.gen.bright !== 1) g.filter = `hue-rotate(${S.gen.hue}deg) brightness(${S.gen.bright})`;
    const [dx, dy] = f.origin || [0.5, 0.5];
    drawFx(g, S.gen.base, cv.width, cv.height, t * S.gen.speed, D * S.gen.speed, { id: S.gen.base, intensity: S.gen.I, ox: S.gen.ox ?? dx, oy: S.gen.oy ?? dy });
    g.restore();
    return;
  }
  const v = S.video;
  if (!v || v.readyState < 2) return;
  if (S.out > S.in && (v.currentTime > S.out || v.currentTime < S.in - 0.05)) v.currentTime = S.in;
  const vw = v.videoWidth, vh = v.videoHeight, sc = Math.min(1, 480 / Math.max(vw, vh));
  work.width = Math.round(vw * sc); work.height = Math.round(vh * sc);
  wg.drawImage(v, 0, 0, work.width, work.height);
  const k = S.key;
  if (k.mode !== 'none') {
    const id = wg.getImageData(0, 0, work.width, work.height);
    if (k.mode === 'color') keyPixels(id.data, hexToRgb(k.color), k.tol, k.soft);
    else lumaPixels(id.data, k.mode, k.th, k.lsoft);
    wg.putImageData(id, 0, 0);
  }
  const [x, y, w, hh] = frameRect(vw, vh);
  g.drawImage(work, x, y, w, hh);
}

// لمسة على المعاينة: التقاط لون الخلفية، أو نقطة بداية التأثير
cv.addEventListener('pointerdown', (e) => {
  const r = cv.getBoundingClientRect();
  const nx = (e.clientX - r.left) / r.width, ny = (e.clientY - r.top) / r.height;
  if (S.tab === 'gen') { S.gen.ox = nx; S.gen.oy = ny; S.t0 = performance.now(); toast('حُدّدت نقطة البداية'); return; }
  if (S.tab !== 'video' || !S.video || S.key.mode !== 'color') return;
  const v = S.video;
  const [x, y, w, hh] = frameRect(v.videoWidth, v.videoHeight);
  const px = ((e.clientX - r.left) * (cv.width / r.width) - x) / w, py = ((e.clientY - r.top) * (cv.height / r.height) - y) / hh;
  if (px < 0 || px > 1 || py < 0 || py > 1) return;
  const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight;
  const cg = c.getContext('2d'); cg.drawImage(v, 0, 0);
  const d = cg.getImageData(Math.floor(px * c.width), Math.floor(py * c.height), 1, 1).data;
  S.key.color = '#' + [d[0], d[1], d[2]].map((n) => n.toString(16).padStart(2, '0')).join('');
  toast('التُقط لون الخلفية');
  render();
});

// لون الخلفية الغالب من أطراف الإطار
function autoColor() {
  const v = S.video;
  if (!v) return;
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const cg = c.getContext('2d'); cg.drawImage(v, 0, 0, 64, 64);
  const d = cg.getImageData(0, 0, 64, 64).data;
  const bins = new Map();
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    if (x > 4 && x < 59 && y > 4 && y < 59) continue;
    if (!d[(y * 64 + x) * 4 + 3]) continue;
    const i = (y * 64 + x) * 4, k = (d[i] >> 4) + ',' + (d[i + 1] >> 4) + ',' + (d[i + 2] >> 4);
    const b = bins.get(k) || [0, 0, 0, 0]; b[0] += d[i]; b[1] += d[i + 1]; b[2] += d[i + 2]; b[3]++; bins.set(k, b);
  }
  const best = [...bins.values()].sort((a, b) => b[3] - a[3])[0];
  if (!best) return;
  const rgb = best.slice(0, 3).map((x) => Math.round(x / best[3]));
  const lum = Math.max(...rgb);
  if (lum < 40) { S.key.mode = 'black'; toast('الخلفية سوداء: اخترت «أسود» (مناسب للنار والضوء)'); }
  else if (Math.min(...rgb) > 215) { S.key.mode = 'white'; toast('الخلفية بيضاء: اخترت «أبيض»'); }
  else { S.key.mode = 'color'; S.key.color = '#' + rgb.map((n) => n.toString(16).padStart(2, '0')).join(''); toast('اكتُشف لون الخلفية'); }
  render();
}

async function loadVideo(file, name) {
  S.file = file;
  S.name = (name || file.name || 'تأثيري').replace(/\.[^.]+$/, '');
  const v = document.createElement('video');
  v.muted = true; v.loop = true; v.playsInline = true; v.src = URL.createObjectURL(file);
  await new Promise((res, rej) => { v.onloadeddata = res; v.onerror = () => rej(new Error('تعذّر فتح الفيديو')); });
  S.video = v; S.in = 0; S.out = v.duration || 0;
  const r = v.videoWidth / v.videoHeight;
  cv.width = r >= 1 ? 640 : 360; cv.height = r >= 1 ? 360 : 640;
  await v.play().catch(() => {});
  await new Promise((r) => (v.requestVideoFrameCallback ? v.requestVideoFrameCallback(() => r()) : setTimeout(r, 300)));
  autoColor();
  render();
}

// ———— اللوحات ————
function videoPanel(p) {
  p.append(h('div.row', {}, btn(S.video ? 'فيديو آخر' : 'اختر فيديو التأثير', async () => {
    const files = await lib.pickFiles('visual', { multiple: false });
    if (!files.length) return;
    const f = files[0].file || (await files[0].handle?.getFile());
    if (!f || !/^video/.test(f.type)) return toast('اختر ملف فيديو');
    try { await loadVideo(f); } catch (e) { toast(e.message, 4000); }
  }, { icon: 'folder', cls: 'pri' })));
  if (!S.video) { p.append(h('p.hint', {}, 'اختر فيديو تأثير (نار، دخان، انفجار، مطر…) مصوَّرًا على خلفية خضراء أو سوداء أو بأي لون ثابت. يكتشف الاستوديو لون الخلفية ويزيله، ويمكنك التقاطه بلمس المعاينة.')); return; }
  const k = S.key;
  p.append(h('div.row', {}, h('label', {}, 'الخلفية'), seg([['color', 'لون'], ['black', 'أسود'], ['white', 'أبيض'], ['none', 'بلا']], k.mode, (v) => { k.mode = v; render(); })), btn('اكتشاف', autoColor, { icon: 'wand', cls: 'sm' }));
  if (k.mode === 'color') {
    const inp = h('input', { type: 'color', value: k.color, 'aria-label': 'لون الخلفية' });
    inp.addEventListener('input', () => { k.color = inp.value; });
    p.append(h('div.row', {}, h('label', {}, 'اللون'), inp, h('small.hint', {}, 'أو المس الخلفية في المعاينة')));
    p.append(slider('التسامح', { min: 0.05, max: 0.8, step: 0.01, value: k.tol, fmt: (v) => Math.round(v * 100) + '%', oninput: (v) => { k.tol = v; } }));
    p.append(slider('نعومة الحواف', { min: 0, max: 0.5, step: 0.01, value: k.soft, fmt: (v) => Math.round(v * 100) + '%', oninput: (v) => { k.soft = v; } }));
  } else if (k.mode !== 'none') {
    p.append(slider('العتبة', { min: 0, max: 0.5, step: 0.01, value: k.th, fmt: (v) => Math.round(v * 100) + '%', oninput: (v) => { k.th = v; } }));
    p.append(slider('النعومة', { min: 0.05, max: 1, step: 0.01, value: k.lsoft, fmt: (v) => Math.round(v * 100) + '%', oninput: (v) => { k.lsoft = v; } }));
  }
  const D = S.video.duration || 1;
  p.append(slider('يبدأ من', { min: 0, max: Math.max(0.1, D - 0.2), step: 0.05, value: S.in, fmt: (v) => v.toFixed(1) + ' ث', oninput: (v) => { S.in = v; if (S.out < v + 0.2) S.out = Math.min(D, v + 0.2); S.video.currentTime = v; } }));
  p.append(slider('ينتهي عند', { min: 0.2, max: D, step: 0.05, value: S.out || D, fmt: (v) => v.toFixed(1) + ' ث', oninput: (v) => { S.out = Math.max(S.in + 0.2, v); S.video.currentTime = Math.max(S.in, v - 0.5); } }));
  saveRow(p, async (label) => {
    const rec = await lib.importBlob(S.file, (label || 'تأثيري') + '.' + ((S.file.name || '').split('.').pop() || 'mp4'), 'video', { role: 'fx' });
    const key = { ...k };
    await saveUserFx({ label, mediaId: rec.id, key, in: S.in, out: S.out || D, vol: 0.5 });
  });
}

const SUGGEST = [
  [/نار|لهب/, 'fire', 0], [/حريق|تحرق|يحترق|احتراق|تشتعل/, 'burn', 0], [/موج|ماء|غرق|فيضان/, 'wave', 0], [/مطر|رعد|عاصفة/, 'storm', 0], [/صاعق|برق/, 'lightning', 0],
  [/غبار|رمل/, 'sandstorm', 0], [/دخان|ضباب/, 'smokewall', 0], [/زجاج|تحطم|كسر/, 'glass', 0], [/خفاش|خفافيش/, 'batswarm', 0], [/وحش|خدش|دم|مخالب/, 'monster', 0],
  [/رصاص|طلق/, 'bullet', 0], [/بتلات|ورد/, 'petalrain', 0], [/زهور|زهر/, 'flowers', 0], [/فراش/, 'butterflies', 0], [/نجوم|لمعان|أضواء|تلألؤ/, 'twinkle', 0],
  [/قبل|شفاه/, 'kisses', 0], [/فلاش|كاميرا|تصوير/, 'flashes', 0], [/ألعاب نارية|احتفال|مفرقعات/, 'fireworks', 0],
];
const HUES = [[/أزرق|زرقاء/, 190], [/أخضر|خضراء/, 110], [/بنفسج/, 250], [/وردي|زهري/, 300], [/ذهب|أصفر|صفراء/, 25], [/أحمر|حمراء/, -20]];

function genPanel(p) {
  const G = S.gen;
  const sug = h('input.inp', { placeholder: 'صف التأثير: نار زرقاء تحرق الشاشة، مطر ورعد، زهور مع نسمة…', dir: 'rtl', 'aria-label': 'وصف التأثير' });
  p.append(h('div.row', {}, sug, btn('اقترح', () => {
    const v = sug.value;
    const m = SUGGEST.filter(([re]) => re.test(v)).pop();
    if (!m) return toast('لم أجد تأثيرًا قريبًا. اختر من القائمة.');
    G.base = m[1]; G.hue = m[2]; for (const [re, hu] of HUES) if (re.test(v)) G.hue = hu - (/نار|لهب/.test(v) ? 25 : 0);
    if (/سريع/.test(v)) G.speed = 1.6; if (/بطيء|هادئ/.test(v)) G.speed = 0.6; if (/كثيف|قوي|ضخم/.test(v)) G.I = 1.8; if (/خفيف/.test(v)) G.I = 0.6;
    S.t0 = performance.now(); render();
  }, { icon: 'wand', cls: 'sm' })));
  const strip = h('div.fx-strip');
  for (const [k, f] of Object.entries(FXLIB)) {
    if (!f.draw) continue;
    strip.append(h('button.chip' + (G.base === k ? '.on' : ''), { type: 'button', 'data-base': k, onclick: () => { G.base = k; G.ox = G.oy = null; G.dur = 0; S.t0 = performance.now(); render(); } }, f.label, h('small', {}, FX_GROUPS[f.group] || '')));
  }
  p.append(strip);
  const f = FXLIB[G.base];
  p.append(slider('الشدة', { min: 0.2, max: 2.5, step: 0.05, value: G.I, fmt: (v) => Math.round(v * 100) + '%', oninput: (v) => { G.I = v; } }));
  p.append(slider('السرعة', { min: 0.3, max: 2.5, step: 0.05, value: G.speed, fmt: (v) => v.toFixed(2) + '×', oninput: (v) => { G.speed = v; } }));
  p.append(slider('اللون', { min: -180, max: 180, step: 1, value: G.hue, fmt: (v) => v + '°', oninput: (v) => { G.hue = v; } }));
  p.append(slider('السطوع', { min: 0.4, max: 1.8, step: 0.05, value: G.bright, fmt: (v) => Math.round(v * 100) + '%', oninput: (v) => { G.bright = v; } }));
  p.append(slider('المدة', { min: 1, max: 20, step: 0.5, value: G.dur || f.dur || 5, fmt: (v) => v + ' ث', oninput: (v) => { G.dur = v; S.t0 = performance.now(); } }));
  p.append(h('div.row', {}, f.sound ? btn('اسمع الصوت', () => previewFxSound(G.base, 0.5), { icon: 'volume', cls: 'sm' }) : null, f.sound ? btn('أوقف', () => stopFxPreview(), { icon: 'stop', cls: 'sm' }) : null,
    f.origin ? h('small.hint', {}, 'المس المعاينة لتحديد نقطة البداية') : null));
  saveRow(p, async (label) => { await saveUserFx({ label, gen: { ...G, dur: G.dur || f.dur || 5 } }); }, f.label + (G.hue ? ' ملوّن' : ''));
}

function aiPanel(p) {
  const A = S.ai;
  p.append(h('p.hint', {}, 'توليد فيديو بالذكاء الاصطناعي يحتاج خدمة خارجية مدفوعة. ضع عنوان الخدمة ومفتاحك (يُحفظان على هذا الجهاز فقط). يُرسل الوصف، ويُطلب فيديو بخلفية خضراء، ثم ينتقل الناتج إلى «من فيديو» لإزالة الخلفية وحفظه.'));
  const url = h('input.inp', { value: A.url, placeholder: 'https://… عنوان خدمة توليد الفيديو', dir: 'ltr', 'aria-label': 'عنوان الخدمة' });
  const key = h('input.inp', { value: A.key, type: 'password', placeholder: 'المفتاح', dir: 'ltr', 'aria-label': 'مفتاح الخدمة' });
  const pr = h('textarea', { value: A.prompt, dir: 'rtl', placeholder: 'مثال: لهب واقعي يتصاعد من أسفل الشاشة على خلفية خضراء صافية', 'aria-label': 'وصف التأثير' });
  const keep = () => { A.url = url.value.trim(); A.key = key.value.trim(); A.prompt = pr.value; try { localStorage.setItem('mashhad.studio.ai', JSON.stringify({ url: A.url, key: A.key })); } catch (e) {} };
  [url, key, pr].forEach((x) => x.addEventListener('change', keep));
  p.append(url, key, pr);
  const go = btn('ولّد الفيديو', async () => {
    keep();
    if (!A.url || !A.prompt.trim()) return toast('أدخل عنوان الخدمة والوصف');
    go.disabled = true; toast('يجري التوليد… قد يستغرق دقائق', 6000);
    try {
      const res = await fetch(A.url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(A.key ? { Authorization: 'Bearer ' + A.key } : {}) }, body: JSON.stringify({ prompt: A.prompt + '، على خلفية خضراء صافية (chroma key green)', background: 'green', duration: 5 }) });
      if (!res.ok) throw new Error('ردّت الخدمة بخطأ ' + res.status);
      let blob;
      if (/^video\//.test(res.headers.get('content-type') || '')) blob = await res.blob();
      else {
        const j = await res.json();
        const u = j.url || j.video_url || j.video?.url || j.output?.[0] || j.data?.[0]?.url;
        if (!u) throw new Error('لم أجد رابط الفيديو في رد الخدمة');
        blob = await (await fetch(u)).blob();
      }
      S.tab = 'video'; S.key.mode = 'color'; S.key.color = '#00d000';
      await loadVideo(new File([blob], 'ذكاء.mp4', { type: blob.type || 'video/mp4' }), A.prompt.slice(0, 24));
      renderTabs();
    } catch (e) { toast('تعذّر التوليد: ' + e.message, 5000); }
    go.disabled = false;
  }, { icon: 'wand', cls: 'pri' });
  p.append(h('div.row', {}, go));
}

function saveRow(p, save, def) {
  const name = h('input.inp', { value: S.tab === 'video' ? S.name : def || '', placeholder: 'اسم التأثير', dir: 'rtl', 'aria-label': 'اسم التأثير' });
  const b = btn('احفظ في تأثيراتي', async () => {
    b.disabled = true;
    try { await save(name.value.trim() || def || 'تأثيري'); } catch (e) { toast('تعذّر الحفظ: ' + e.message, 4000); }
    b.disabled = false;
  }, { icon: 'download', cls: 'pri' });
  p.append(h('div.row.st-save', {}, name, b));
}

function render() {
  const p = $('#st-panel');
  p.innerHTML = '';
  if (S.tab === 'video') videoPanel(p);
  else if (S.tab === 'gen') genPanel(p);
  else aiPanel(p);
  hydrateIcons(p);
}
function renderTabs() { document.querySelectorAll('#st-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === S.tab)); render(); }
document.querySelectorAll('#st-tabs button').forEach((b) => (b.onclick = () => {
  S.tab = b.dataset.tab;
  if (S.tab === 'gen') { cv.width = 360; cv.height = 640; S.t0 = performance.now(); }
  else if (S.video) { const r = S.video.videoWidth / S.video.videoHeight; cv.width = r >= 1 ? 640 : 360; cv.height = r >= 1 ? 360 : 640; }
  stopFxPreview();
  renderTabs();
}));
try { Object.assign(S.ai, JSON.parse(localStorage.getItem('mashhad.studio.ai') || '{}')); } catch (e) {}
renderBgs();
render();
hydrateIcons(document);
requestAnimationFrame(loop);
document.body.dataset.ready = '1';
window.__studio = S;
