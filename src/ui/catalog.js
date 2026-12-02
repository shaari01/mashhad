// تبويبات «مشهد» حسب نوع العمل (التصحيحات الموحّدة §10 و§12، والرسالة 4 §1):
// مقاطع، نص، موسيقى، ملصقات، مؤثرات. في كل تبويب صف الأدوات الرئيسية بأيقونات فقط،
// ولكل أداة أوامرها (صف صفحة العزل والقائمة السياقية). لم تُحذف أداة متخصصة؛ أُعيد توزيعها.
import { app, edit, live, commit, select, findSelected, targetClip, shown, saveSettings } from '../app.js';
import { layout, clipDuration, sourceTime, fmtTime, CURVES, srcLength, localTimeForSource } from '../core/timeline.js';
import * as E from '../core/edits.js';
import { ASPECTS, uid } from '../core/project.js';
import { FILTERS, EFFECTS, matchAdjust } from '../engine/effects.js';
import { TRANSITIONS, drawTransition } from '../engine/transitions.js';
import { ENTER, EXIT, LOOP, ANIMS_PRO, newText, drawText } from '../engine/text.js';
import { STICKER_IN, STICKER_OUT, SHAPES, newOverlay, drawOverlays } from '../engine/overlays.js';
import { CARTOONS, drawCartoon } from '../engine/cartoons.js';
import { FXLIB, FX_GROUPS, drawFx } from '../engine/fxlib.js';
import { previewFxSound, stopFxPreview, fxVol } from '../engine/fxsound.js';
import { SFX } from '../engine/sfx.js';
import { audioItemDuration } from '../engine/audioplan.js';
import { outputSize } from '../engine/render.js';
import { FONTS, ensureFont } from '../fonts.js';
import * as lib from '../media/library.js';
import { h, toast, confirmBox } from './dom.js';
import { icon } from './icons.js';
import { withName, refreshIso, renderCmds, isoTool, showControl } from './cmd.js';
import { trimmer } from './trimmer.js';
import { filmstrip } from './filmstrip.js';
import { drawPeaks } from './tracks.js';
import { setStagePick } from './stage.js';
import { doSplit, doDelete, doDuplicate, doReplace, doDetach } from './panels/clip.js';
import { doReverse } from './panels/quick.js';
import { doFreeze, sfxMedia, openMicPanel } from './panels/sound.js';
import { addAudioItem } from './panels/music.js';
import { addOverlay, overlayFromRecord, importOverlayMedia, EMOJI } from './panels/stickers.js';
import { trackOverlay } from './panels/extras.js';
import { openLyricsPanel, openBeatsPanel } from './panels/lyrics.js';
import { openCaptionsPanel } from './panels/extras.js';
import { openLibrary } from './panels/library.js';

export const TABS = [
  { id: 'clip', icon: 'scissors', label: 'مقاطع', color: '#F7A55C' },
  { id: 'text', icon: 'tletter', label: 'نص', color: '#4CD964' },
  { id: 'music', icon: 'music', label: 'موسيقى', color: '#5AC8FA' },
  { id: 'stickers', icon: 'sticker2', label: 'ملصقات', color: '#FF8A3D' },
  { id: 'effects', icon: 'star', label: 'مؤثرات', color: '#F5C542' },
];

const P = () => app.project;
export const isFx = (o) => !!o && (o.kind === 'fx' || !!o.fx);
const T = () => Math.max(0.5, layout(P()).duration);
const head = () => app.preview.time;
const pct = (v) => Math.round(v) + '%';

// ———— طبقات كل تبويب ————
export const layerSets = {
  text: () => P().texts,
  stickers: () => P().overlays.filter((o) => !isFx(o)),
  effects: () => P().overlays.filter(isFx),
  music: () => P().audio.map(audioProxy),
};
// الصوت يُعرض بزمن بدايته ونهايته؛ تغيير النهاية يغيّر الجزء المستخدم من الملف
const proxies = new WeakMap();
function audioProxy(a) {
  let p = proxies.get(a);
  if (p) return p;
  p = {
    get id() { return a.id; }, get hidden() { return a.hidden; }, get locked() { return a.locked; }, raw: a,
    get start() { return a.start; }, set start(v) { const e = a.start + audioItemDuration(a); a.start = v; a.out = Math.max(a.in + 0.2, a.in + (e - v) * (a.speed || 1)); },
    get end() { return a.start + audioItemDuration(a); }, set end(v) { const rec = lib.cachedRecord(a.mediaId); a.out = Math.min(rec?.duration || 1e9, Math.max(a.in + 0.2, a.in + (v - a.start) * (a.speed || 1))); },
  };
  proxies.set(a, p);
  return p;
}
const tabType = { clip: 'clip', text: 'text', stickers: 'overlay', effects: 'overlay', music: 'audio' };
export const typeOfTab = (t) => tabType[t];

function selIn(tab) {
  const s = app.selected;
  if (!s || s.type !== tabType[tab]) return null;
  if (tab === 'clip') return P().clips.find((c) => c.id === s.id) || null;
  if (tab === 'music') return P().audio.find((a) => a.id === s.id) || null;
  return layerSets[tab]().find((x) => x.id === s.id) || null;
}
// العنصر المحدد في التبويب، أو الذي تحت المؤشر (فيُحدَّد)
export function targetOf(tab) {
  if (tab === 'clip') return targetClip();
  const s = selIn(tab);
  if (s) return s;
  const t = head();
  const list = tab === 'music' ? P().audio : layerSets[tab]();
  const it = list.find((x) => t >= x.start && t < (tab === 'music' ? x.start + audioItemDuration(x) : x.end));
  if (it) { select(tabType[tab], it.id); return it; }
  return null;
}
const need = (tab) => () => targetOf(tab);

// ———— أدوات مساعدة للأوامر ————
const S = (min, max, step, get, set, fmt) => ({ min, max, step, get, set, fmt });
const act = (label, fn) => () => { edit(label, fn); };
const toggle = (id, ic, label, get, set) => ({ id, icon: ic, label, on: get, run: () => edit(label, () => set(!get())) });

// شريط اختيار: أيقونات صغيرة (صورة مصغرة أو معاينة متحركة)، الاسم عند الضغط المطوّل
export function stripOf(box, entries, { onPick, wide = false, anim = null } = {}) {
  const cells = [];
  for (const e of entries) {
    const b = h('button.sti' + (e.on ? '.on' : '') + (wide ? '.wide' : ''), { type: 'button', 'data-k': e.k, 'aria-label': e.label });
    if (e.el) b.append(e.el); else if (e.icon) b.innerHTML = icon(e.icon, 20); else b.append(h('span.stt', {}, e.text || ''));
    cells.push([b, e]);
    withName(b, e.label, () => { box.querySelectorAll('.sti').forEach((x) => x.classList.toggle('on', x === b)); onPick(e.k, e); });
    box.append(b);
  }
  if (!anim) return null;
  let raf = 0, stop = false;
  const t0 = performance.now();
  const loop = () => { if (stop) return; anim((performance.now() - t0) / 1000, cells); raf = setTimeout(() => requestAnimationFrame(loop), 60); };
  loop();
  return () => { stop = true; clearTimeout(raf); };
}
const cv = (w = 32, hh = 32) => h('canvas', { width: w * 2, height: hh * 2, style: { width: w + 'px', height: hh + 'px' } });

// معاينة صغيرة متحركة لحركة نص
function textAnimDraw(kind) {
  return (t, cells) => {
    for (const [b, e] of cells) {
      const c = b.querySelector('canvas'); if (!c) continue;
      const g = c.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
      const D = 2, local = (t % 2.4);
      const tx = newText({ text: 'بسم', size: 0.34, y: 0.55, x: 0.5, font: 'Cairo', bold: true, color: '#fff', stroke: null, shadow: false, start: 0, end: D, animDur: 0.6, animIn: kind === 'in' ? e.k : 'none', animOut: kind === 'out' ? e.k : 'none', animLoop: kind === 'loop' ? e.k : 'none' });
      drawText(g, c.width, c.height, tx, kind === 'out' ? Math.min(D, local + 0.9) : Math.min(D, local), D, {});
    }
  };
}
function stickerAnimDraw(kind) {
  return (t, cells) => {
    for (const [b, e] of cells) {
      const c = b.querySelector('canvas'); if (!c) continue;
      const g = c.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
      const local = t % 2.2;
      const o = newOverlay({ kind: 'emoji', content: '⭐', size: 0.6, x: 0.5, y: 0.5, start: 0, end: 2, animIn: kind === 'in' ? e.k : 'none', animOut: kind === 'out' ? e.k : 'none' });
      drawOverlays(g, c.width, c.height, { overlays: [o] }, kind === 'out' ? Math.min(2, 1 + local * 0.6) : Math.min(2, local * 0.7), new Map());
    }
  };
}

// ———— تسجيل المدة مثل فيفافيديو: يبدأ التشغيل من بداية العنصر، ولمسة ثانية تحدد نهايته ————
let rec = null;
function recCmd(get) {
  return {
    id: 'rec', icon: rec ? 'stop' : 'record', label: rec ? 'إنهاء' : 'تسجيل', on: () => !!rec, keep: true,
    run: () => {
      const it = get();
      if (!it) return;
      if (rec) {
        const r = rec; rec = null;
        app.preview.pause();
        r.end = Math.min(T() + 30, Math.max(r.start + 0.2, head()));
        commit('توقيت');
        return;
      }
      rec = it;
      it.start = head() >= T() - 0.1 ? 0 : head();
      it.end = Math.max(it.end, it.start + 1);
      live();
      app.preview.play();
      const off = app.preview.onTime((t, playing) => {
        if (rec !== it) return off?.();
        if (!playing || t >= T() - 0.02) { rec = null; it.end = Math.max(it.start + 0.2, t); commit('توقيت'); off?.(); renderCmds(); return; }
        if (it.end < t + 0.3) { it.end = t + 1; app.preview.dirty = true; }
      });
    },
  };
}

// ———— المقاطع ————
const clipT = () => targetClip();
const itemOf = (id) => layout(P()).items.find((x) => x.clip.id === id);
const isoClip = () => { const c = clipT(); return c ? { type: 'clip', id: c.id } : null; };
const clipNeed = (fn) => () => { const c = clipT(); if (!c) { toast('أضف مقطعًا'); return null; } return fn(c); };

function trimCmds() {
  const c = clipT();
  if (!c) return [];
  if (c.type !== 'video') return [
    { id: 'dur', icon: 'clock', label: 'مدة', slider: S(0.5, 20, 0.1, () => c.duration, (v) => { c.duration = v; }, (v) => v.toFixed(1)) },
    { id: 'all', icon: 'all', label: 'الكل', run: act('مدة الصور', (p) => p.clips.forEach((x) => { if (x.type === 'image') x.duration = c.duration; })) },
  ];
  const D = c.srcDuration || c.out;
  const trimStrip = (cut) => (box) => {
    box.classList.add('trimbox');
    const L = srcLength(c);
    const st = cut ? { a: c.in + L * 0.35, b: c.in + L * 0.65 } : null;
    const tr = trimmer({
      duration: D, a: cut ? st.a : c.in, b: cut ? st.b : c.out, cut,
      onInput: (a, b, which) => {
        const it = itemOf(c.id);
        if (cut) { st.a = Math.max(c.in, a); st.b = Math.min(c.out, b); if (it) app.preview.seek(it.start + localTimeForSource(c, which === 'a' ? st.a : st.b)); return; }
        c.in = a; c.out = b; live();
        if (it) app.preview.seek(which === 'a' ? it.start + 0.001 : it.end - 0.04);
      },
      onEnd: () => { if (!cut) commit('قص'); },
    });
    box.append(tr);
    if (cut) box._cut = st;
    filmstrip(c.mediaId).then((imgs) => { const s = tr.querySelector('.strip'); imgs.forEach((src) => s.append(h('img', { src, alt: '' }))); });
  };
  let cutSt = null;
  return [
    { id: 'range', icon: 'trim', label: 'مدى', strip: trimStrip(false) },
    { id: 'in', icon: 'markin', label: 'بداية', run: () => setAt('a') },
    { id: 'out', icon: 'markout', label: 'نهاية', run: () => setAt('b') },
    { id: 'cut', icon: 'cutmid', label: 'جزء', strip: (box) => { trimStrip(true)(box); cutSt = box._cut; } },
    { id: 'cutgo', icon: 'delete', label: 'حذف', run: () => {
      if (!cutSt) return toast('اختر «جزء»');
      const la = localTimeForSource(c, c.reverse ? cutSt.b : cutSt.a), lb = localTimeForSource(c, c.reverse ? cutSt.a : cutSt.b);
      edit('حذف جزء', (p) => E.deleteRange(p, c.id, la, lb));
      cutSt = null;
    } },
  ];
  function setAt(w) {
    const it = itemOf(c.id);
    if (!it) return;
    const s = sourceTime(c, head() - it.start);
    edit('قص', () => { if (w === 'a' && s < c.out - 0.1) c.in = s; if (w === 'b' && s > c.in + 0.1) c.out = s; });
  }
}

function speedCmds() {
  const c = clipT();
  if (!c || c.type !== 'video') return [];
  return [
    { id: 'speed', icon: 'speed', label: 'سرعة', slider: S(-2, 2, 0.05, () => Math.log2(c.speed || 1), (v) => { c.speed = Math.round(Math.pow(2, v) * 100) / 100; }, (v) => Math.pow(2, v).toFixed(2) + '×') },
    { id: 'curve', icon: 'curve', label: 'منحنى', strip: (box) => stripOf(box, Object.entries(CURVES).map(([k, v]) => {
      const el = cv(34, 24);
      const g = el.getContext('2d'); g.scale(2, 2); g.strokeStyle = '#F7A55C'; g.lineWidth = 1.6; g.beginPath();
      v.pts.forEach((s, i) => { const x = 32 - (i / Math.max(1, v.pts.length - 1)) * 30; const y = 22 - (Math.log2(s) + 2) / 4 * 20; i ? g.lineTo(x, y) : g.moveTo(x, y); });
      g.stroke();
      return { k, label: v.label, el, on: (c.curve || 'none') === k };
    }), { onPick: (k) => edit('منحنى السرعة', () => { c.curve = k; }) }) },
    { id: 'all', icon: 'all', label: 'الكل', run: act('السرعة للكل', (p) => p.clips.forEach((x) => { if (x.type === 'video') { x.speed = c.speed; x.curve = c.curve; } })) },
  ];
}

let trIndex = 0;
export function setTransitionIndex(i) { trIndex = i; }
function transitionCmds() {
  const clips = P().clips;
  if (clips.length < 2) return [];
  const sel = app.selected?.type === 'clip' ? clips.findIndex((c) => c.id === app.selected.id) : -1;
  const i = Math.max(0, Math.min(clips.length - 2, trIndex >= 0 ? trIndex : sel));
  const a = clips[i], b = clips[i + 1];
  const thumb = (c, color) => { const x = document.createElement('canvas'); x.width = x.height = 64; const g = x.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, 64, 64); const src = lib.cachedRecord(c.mediaId)?.thumb; if (src) { const im = new Image(); im.onload = () => { const s = Math.max(64 / im.width, 64 / im.height); g.drawImage(im, (64 - im.width * s) / 2, (64 - im.height * s) / 2, im.width * s, im.height * s); }; im.src = src; } return x; };
  const ta = thumb(a, '#2d5bff'), tb = thumb(b, '#ff6a3d');
  return [
    { id: 'type', icon: 'transition', label: 'نوع', strip: (box) => stripOf(box, Object.entries(TRANSITIONS).filter(([k]) => k === 'none' || shown('transitions', k)).map(([k, label]) => ({ k, label, el: cv(32, 32), on: (a.transition?.type || 'none') === k })), {
      onPick: (k) => { edit('انتقال', (p) => { p.clips[i].transition = k === 'none' ? null : { type: k, dur: p.clips[i].transition?.dur || 0.6 }; }); const it = layout(P()).items[i + 1]; if (it && k !== 'none') app.preview.seek(Math.max(0, it.start - 0.3)); },
      anim: (t, cells) => { const q = Math.min(1, Math.max(0, ((t % 1.6) - 0.2) / 1)); for (const [b2, e] of cells) { const c = b2.querySelector('canvas'); const g = c.getContext('2d'); g.clearRect(0, 0, 64, 64); if (e.k === 'none') g.drawImage(q < 0.5 ? ta : tb, 0, 0); else drawTransition(g, ta, tb, q, e.k, 64, 64); } },
    }) },
    { id: 'dur', icon: 'clock', label: 'مدة', disabled: () => !P().clips[i]?.transition, slider: S(0.2, 2, 0.1, () => P().clips[i]?.transition?.dur || 0.6, (v) => { if (P().clips[i].transition) P().clips[i].transition.dur = v; }, (v) => v.toFixed(1)) },
    { id: 'all', icon: 'all', label: 'الكل', run: () => { const tr = P().clips[i].transition; edit('انتقال للكل', (p) => p.clips.forEach((c, k) => { if (k < p.clips.length - 1) c.transition = tr ? { ...tr } : null; })); } },
    { id: 'rand', icon: 'dice', label: 'عشوائي', run: () => { const keys = Object.keys(TRANSITIONS).filter((k) => k !== 'none'); edit('انتقالات عشوائية', (p) => p.clips.forEach((c, k) => { if (k < p.clips.length - 1) c.transition = { type: keys[(k * 7 + 3) % keys.length], dur: 0.6 }; })); } },
    i > 0 ? { id: 'prev', icon: 'prevtr', label: 'السابق', run: () => { trIndex = i - 1; select('clip', P().clips[trIndex].id); } } : null,
    i < clips.length - 2 ? { id: 'next', icon: 'nexttr', label: 'التالي', run: () => { trIndex = i + 1; select('clip', P().clips[trIndex].id); } } : null,
  ];
}

// «تأطير»: إطار الفيديو ثابت، والمقطع داخله يُكبَّر ويُسحب ويُدار بالأصابع، وما يخرج عن الإطار يُقص
export const framingOf = (c) => (c.framing ||= { s: 1, x: 0, y: 0, r: 0 });
function framingCmds() {
  const c = clipT();
  if (!c) return [];
  const f = () => framingOf(c);
  const z = c.zoom;
  const kb = !z?.enabled ? 'off' : z.to.s > z.from.s ? 'in' : z.to.s < z.from.s ? 'out' : 'pan';
  const setKb = (v) => edit('حركة', () => {
    c.zoom = v === 'off' ? { ...(z || {}), enabled: false }
      : v === 'in' ? { enabled: true, from: { s: 1, x: 0.5, y: 0.5 }, to: { s: 1.25, x: 0.5, y: 0.5 } }
      : v === 'out' ? { enabled: true, from: { s: 1.25, x: 0.5, y: 0.5 }, to: { s: 1, x: 0.5, y: 0.5 } }
      : { enabled: true, from: { s: 1.25, x: 0.35, y: 0.5 }, to: { s: 1.25, x: 0.65, y: 0.5 } };
  });
  return [
    { id: 'fill', icon: 'fill', label: 'ملء', on: () => c.fit === 'cover', run: act('ملء', () => { c.fit = 'cover'; }) },
    { id: 'fit', icon: 'fitin', label: 'ملاءمة', on: () => (c.fit || 'contain') === 'contain', run: act('ملاءمة', () => { c.fit = 'contain'; }) },
    { id: 'reset', icon: 'reset', label: 'إعادة', run: act('إعادة الضبط', () => { c.framing = { s: 1, x: 0, y: 0, r: 0 }; c.crop = null; c.cropPreset = 'none'; }) },
    { id: 'zoom', icon: 'zoom', label: 'تكبير', slider: S(1, 4, 0.01, () => f().s, (v) => { f().s = v; }, (v) => Math.round(v * 100) + '%') },
    { id: 'tilt', icon: 'tilt', label: 'تدوير', slider: S(-45, 45, 0.5, () => f().r, (v) => { f().r = v; }, (v) => v + '°') },
    { id: 'kb', icon: 'kenburns', label: 'حركة', strip: (box) => stripOf(box, [['off', 'ثابت', 'stop2'], ['in', 'تقريب', 'zoomin'], ['out', 'تبعيد', 'zoomout'], ['pan', 'انزلاق', 'pan']].map(([k, label, ic]) => ({ k, label, icon: ic, on: kb === k })), { onPick: setKb }) },
  ];
}

const bgOf = () => P().background || { type: 'blur' };
function aspectCmds() {
  const ar = (k) => ({ id: 'ar' + k, icon: 'ar' + k.replace(':', ''), label: k, on: () => P().aspect === k, run: act('المقاس', (p) => { p.aspect = k; }) });
  return [
    ...Object.keys(ASPECTS).map(ar),
    { id: 'bgblur', icon: 'blurbg', label: 'ضبابية', on: () => bgOf().type === 'blur', run: act('الخلفية', (p) => { p.background = { ...bgOf(), type: 'blur' }; }) },
    { id: 'bgcolor', icon: 'bucket', label: 'لون', on: () => bgOf().type === 'color', color: { get: () => bgOf().color || '#000000', set: (v) => { P().background = { ...bgOf(), type: 'color', color: v }; } } },
    { id: 'bgimg', icon: 'image', label: 'صورة', on: () => bgOf().type === 'image', run: async () => {
      const files = await lib.pickFiles('image', { multiple: false, preferCopy: app.settings.copyAlways });
      if (!files.length) return;
      const r = await lib.importFile(files[0], { copyAlways: app.settings.copyAlways });
      edit('خلفية صورة', (p) => { p.background = { ...bgOf(), type: 'image', mediaId: r.id }; });
    } },
  ];
}

function adjustCmds() {
  const c = clipT();
  if (!c) return [];
  const a = () => (c.adjust ||= { brightness: 0, contrast: 0, saturation: 0, temperature: 0 });
  const sl = (id, ic, label, key) => ({ id, icon: ic, label, slider: S(-100, 100, 2, () => Math.round((a()[key] || 0) * 100), (v) => { a()[key] = v / 100; }, (v) => String(v)) });
  return [
    sl('br', 'sun', 'سطوع', 'brightness'), sl('ct', 'contrast', 'تباين', 'contrast'), sl('sat', 'sat', 'تشبع', 'saturation'), sl('tmp', 'thermo', 'حرارة', 'temperature'),
    { id: 'reset', icon: 'reset', label: 'إعادة', run: act('إعادة الضبط', () => { c.adjust = { brightness: 0, contrast: 0, saturation: 0, temperature: 0 }; }) },
    { id: 'all', icon: 'all', label: 'الكل', run: act('ضبط للكل', (p) => p.clips.forEach((x) => { x.adjust = { ...a() }; })) },
    { id: 'unify', icon: 'grade', label: 'توحيد', run: act('توحيد الألوان', (p) => p.clips.forEach((x) => { x.filter = c.filter; x.adjust = { ...a() }; })) },
    { id: 'auto', icon: 'autofix', label: 'موازنة', run: async () => {
      const stats = await Promise.all(P().clips.map((x) => thumbStats(lib.cachedRecord(x.mediaId)?.thumb)));
      const adj = matchAdjust(stats);
      edit('موازنة تلقائية', (p) => p.clips.forEach((x, i) => { x.adjust = { ...(x.adjust || {}), brightness: adj[i].brightness, saturation: adj[i].saturation }; }));
    } },
  ];
}
function thumbStats(src) {
  return new Promise((res) => {
    if (!src) return res({ luma: 0.5, sat: 0.3 });
    const im = new Image();
    im.onload = () => {
      const c = document.createElement('canvas'); c.width = 32; c.height = 32;
      const g = c.getContext('2d'); g.drawImage(im, 0, 0, 32, 32);
      const d = g.getImageData(0, 0, 32, 32).data;
      let L = 0, Sx = 0;
      for (let i = 0; i < d.length; i += 4) { const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255; const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b); L += 0.299 * r + 0.587 * gg + 0.114 * b; Sx += mx ? (mx - mn) / mx : 0; }
      res({ luma: L / 1024, sat: Sx / 1024 });
    };
    im.onerror = () => res({ luma: 0.5, sat: 0.3 });
    im.src = src;
  });
}

function filteredThumb(src, css) {
  const c = cv(32, 32);
  if (!src) return c;
  const im = new Image();
  im.onload = () => { const g = c.getContext('2d'); g.filter = css || 'none'; const s = Math.max(64 / im.width, 64 / im.height); g.drawImage(im, (64 - im.width * s) / 2, (64 - im.height * s) / 2, im.width * s, im.height * s); };
  im.src = src;
  return c;
}
function filterCmds() {
  const c = clipT();
  if (!c) return [];
  const th = lib.cachedRecord(c.mediaId)?.thumb;
  return [
    { id: 'filter', icon: 'filter', label: 'فلتر', strip: (box) => stripOf(box, Object.entries(FILTERS).filter(([k]) => k === 'none' || k === c.filter || shown('filters', k)).map(([k, f]) => ({ k, label: f.label, el: filteredThumb(th, f.css), on: (c.filter || 'none') === k })), { onPick: (k) => edit('فلتر', () => { c.filter = k; }) }) },
    { id: 'all', icon: 'all', label: 'الكل', run: act('فلتر للكل', (p) => p.clips.forEach((x) => { x.filter = c.filter; })) },
    { id: 'lib', icon: 'library', label: 'مكتبة', run: () => openLibrary('filters') },
  ];
}

let fxRange = 'head';
function clipFxCmds() {
  const c = clipT();
  if (!c) return [];
  const th = lib.cachedRecord(c.mediaId)?.thumb;
  const css = { shake: 'none', punch: 'contrast(1.2)', blur: 'blur(2px)', glow: 'brightness(1.4) saturate(1.3)', oldfilm: 'sepia(.8) contrast(1.1)', flash: 'brightness(2)', rgb: 'hue-rotate(90deg) saturate(2)', bw: 'grayscale(1)' };
  return [
    { id: 'fx', icon: 'sparkle', label: 'مؤثر', strip: (box) => stripOf(box, Object.entries(EFFECTS).filter(([k]) => shown('effects', k)).map(([k, label]) => ({ k, label, el: filteredThumb(th, css[k]), on: c.effects?.some((e) => e.type === k) })), {
      onPick: (k) => {
        const it = itemOf(c.id);
        const local = it ? Math.max(0, head() - it.start) : 0;
        const e = fxRange === 'all' ? { type: k, start: 0, end: 1e9 } : { type: k, start: local, end: local + (k === 'punch' ? 0.6 : 1) };
        edit('مؤثر', () => { (c.effects ||= []).push(e); });
        app.preview.seek((it?.start || 0) + e.start + 0.01);
      },
    }) },
    { id: 'whole', icon: 'range', label: 'كامل', on: () => fxRange === 'all', run: () => { fxRange = fxRange === 'all' ? 'head' : 'all'; } , keep: true },
    { id: 'del', icon: 'delete', label: 'حذف', disabled: () => !c.effects?.length, run: act('حذف مؤثر', () => { c.effects.pop(); }) },
  ];
}

function volumeCmds() {
  const c = clipT();
  if (!c || c.type !== 'video') return [];
  return [
    toggle('mute', 'mute', 'كتم', () => !!c.muted, (v) => { c.muted = v; }),
    { id: 'level', icon: 'volume', label: 'مستوى', slider: S(0, 200, 5, () => Math.round((c.volume ?? 1) * 100), (v) => { c.volume = v / 100; }, pct) },
    { id: 'detach', icon: 'detach', label: 'فصل', run: () => doDetach() },
    { id: 'all', icon: 'all', label: 'الكل', run: act('مستوى الصوت', (p) => p.clips.forEach((x) => { x.volume = c.volume; })) },
  ];
}

// ———— النص ————
const txT = () => targetOf('text');
const isoOf = (tab) => () => { const o = selIn(tab); return o ? { type: tabType[tab], id: o.id } : null; };
const textCmds = (fn) => () => { const t = txT(); return t ? fn(t) : []; };

function fontStrip(t) {
  return (box) => {
    const list = FONTS.filter((f) => f.id === t.font || shown('fonts', f.id));
    return stripOf(box, list.map((f) => {
      ensureFont(f.id).catch(() => {});
      return { k: f.id, label: f.label, el: h('span.fsample', { style: { fontFamily: `"${f.id}"` } }, 'خط'), on: t.font === f.id };
    }), { onPick: (k) => edit('الخط', () => { t.font = k; }), wide: true });
  };
}
function textAnim(t, key, set, kind) {
  return (box) => stripOf(box, Object.entries(set).filter(([k]) => k === 'none' || k === t[key] || shown('anims', k)).map(([k, label]) => ({ k, label, el: cv(32, 32), on: (t[key] || 'none') === k })), {
    onPick: (k) => {
      edit(kind === 'in' ? 'حركة الدخول' : kind === 'out' ? 'حركة الخروج' : 'حركة', () => { t[key] = k; });
      const d = t.animDur || 0.4;
      if (kind === 'out') playRange(Math.max(t.start, t.end - d - 0.6), t.end + 0.05);
      else playRange(t.start, Math.min(t.end, t.start + (kind === 'loop' ? 2.5 : d + 0.6)));
    },
    anim: textAnimDraw(kind),
  });
}
let stopTimer = 0;
export function playRange(a, b) {
  clearTimeout(stopTimer);
  app.preview.seek(Math.max(0, a));
  app.preview.play();
  stopTimer = setTimeout(() => { if (app.preview.playing) app.preview.pause(); }, Math.max(300, (b - a) * 1000));
}

function timingCmds(get) {
  return [
    { id: 'in', icon: 'markin', label: 'بداية', run: () => { const o = get(); if (o) edit('بداية', () => { o.start = Math.max(0, Math.min(head(), o.end - 0.1)); }); } },
    { id: 'out', icon: 'markout', label: 'نهاية', run: () => { const o = get(); if (o) edit('نهاية', () => { o.end = Math.max(o.start + 0.1, head()); }); } },
    { id: 'full', icon: 'expand', label: 'كامل', run: () => { const o = get(); if (o) edit('طوال الفيديو', () => { o.start = 0; o.end = T(); }); } },
    { id: 'try', icon: 'play', label: 'تجربة', run: () => { const o = get(); if (o) playRange(Math.max(0, o.start - 0.3), o.end + 0.2); }, keep: true },
    recCmd(get),
  ];
}

// ———— الموسيقى ————
const auT = () => targetOf('music');
const audioCmds = (fn) => () => { const a = auT(); return a ? fn(a) : []; };

// ———— الملصقات ————
const stT = () => targetOf('stickers');
const isMedia = (o) => ['image', 'video', 'anim'].includes(o?.kind);
const laptop = () => document.body.dataset.ui === 'laptop';
function addSticker(o) { addOverlay(o); refreshIso(); }
function stickerStrip(kind) {
  return (box) => {
    if (kind === 'emoji') return stripOf(box, EMOJI.map((e) => ({ k: e, label: e, text: e })), { onPick: (k) => addSticker({ kind: 'emoji', content: k, size: 0.25 }) });
    if (kind === 'cartoon' || kind === 'animated') {
      const list = Object.entries(CARTOONS).filter(([k, c]) => !!c.anim === (kind === 'animated') && shown('cartoons', k));
      return stripOf(box, list.map(([k, c]) => ({ k, label: c.label, el: cv(32, 32) })), {
        onPick: (k) => addSticker({ kind: 'cartoon', content: k, size: 0.32, animIn: CARTOONS[k].anim ? 'zoom' : 'pop' }),
        anim: (t, cells) => { for (const [b, e] of cells) { const c = b.querySelector('canvas'); const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 64, 64); g.translate(32, 32); drawCartoon(g, e.k, 56, kind === 'animated' ? t : 0.3); } },
      });
    }
    if (kind === 'shape') {
      const list = Object.entries(SHAPES).filter(([k]) => !['bubble', 'think', 'burst'].includes(k));
      return stripOf(box, list.map(([k, label]) => { const el = cv(32, 32); drawOverlays(el.getContext('2d'), 64, 64, { overlays: [newOverlay({ kind: 'shape', content: k, color: '#ffd400', size: 0.8, x: 0.5, y: 0.5, start: 0, end: 1, animIn: 'none', animOut: 'none' })] }, 0.5, new Map()); return { k, label, el }; }), {
        onPick: (k) => addSticker({ kind: 'shape', content: k, color: k === 'circle' || k === 'rect' ? '#ff3b30' : k === 'heart' ? '#ff2d55' : '#ffd400', size: 0.3 }),
      });
    }
    if (kind === 'bubble') {
      return stripOf(box, [['bubble', 'فقاعة', '💬'], ['think', 'تفكير', '💭'], ['burst', 'صيحة', '💥']].map(([k, label, e]) => ({ k, label, text: e })), {
        onPick: (k) => addSticker({ kind: 'shape', content: k, text: '', color: k === 'burst' ? '#ffd400' : '#ffffff', size: 0.45 }),
      });
    }
    if (kind === 'mine') {
      lib.allRecords?.().then((recs) => {
        const list = recs.filter((x) => (x.kind === 'image' || x.animated) && x.role === 'sticker').slice(0, 40);
        stripOf(box, list.map((r) => ({ k: r.id, label: r.name || 'ملصق', el: h('img', { src: r.thumb, alt: '' }) })), { onPick: (k) => { const r = list.find((x) => x.id === k); if (r) { overlayFromRecord(r); refreshIso(); } } });
      });
    }
    return null;
  };
}

// ———— المؤثرات ————
const fxT = () => targetOf('effects');
const fx = { pick: null, vol: 0.5, origin: null };
const userFx = (id) => (app.settings.userFx || []).find((u) => u.id === id);
function ghost(k) {
  const f = FXLIB[k];
  if (!f?.draw) { app.preview.ghost = null; return; }
  const D = f.dur || 5;
  const [ox, oy] = fx.origin || f.origin || [0.5, 0.5];
  app.preview.ghost = newOverlay({ id: 'ghost', seedId: k, kind: 'fx', content: k, start: 0, end: D, size: 1, x: 0.5, y: 0.5, intensity: 1, ox, oy, animIn: 'none', animOut: 'none' });
  app.preview.ghost.t0 = performance.now();
  app.preview.dirty = true;
}
export function ghostOff() { if (app.preview.ghost) { app.preview.ghost = null; app.preview.dirty = true; } stopFxPreview(); setStagePick(null); }
// إضافة المؤثر المختار عند المؤشر بمدته الطبيعية
function addPicked() {
  const k = fx.pick;
  if (!k) return null;
  const t = head();
  let o;
  if (k.startsWith('uf:')) {
    const uf = userFx(k.slice(3));
    if (!uf) return null;
    if (uf.gen) {
      const g = uf.gen, f = FXLIB[g.base];
      if (!f) return null;
      o = newOverlay({ kind: 'fx', content: g.base, label: uf.label, size: 1, x: 0.5, y: 0.5, intensity: g.I ?? 1, speed: g.speed ?? 1, hue: g.hue || 0, bright: g.bright ?? 1, ox: g.ox ?? f.origin?.[0] ?? 0.5, oy: g.oy ?? f.origin?.[1] ?? 0.5, vol: g.vol ?? fx.vol, start: t, end: t + (g.dur || f.dur || 5), animIn: 'none', animOut: 'none' });
    } else {
      const { w, h: hh } = outputSize(P().aspect, 100);
      const key = uf.key || { mode: uf.bg === 'green' ? 'color' : uf.bg === 'black' ? 'black' : 'none', color: '#00d000', tol: 0.3, soft: 0.12 };
      const rec = lib.cachedRecord(uf.mediaId);
      const a = uf.in || 0, b = uf.out || rec?.duration || 4;
      o = newOverlay({ kind: 'video', fx: true, label: uf.label, mediaId: uf.mediaId, size: w / Math.min(w, hh), start: t, end: t + Math.min(b - a, 15), srcIn: a, vol: uf.vol ?? fx.vol, blend: 'normal',
        chroma: key.mode === 'color' ? { color: key.color, tol: key.tol ?? 0.3, soft: key.soft ?? 0.12 } : null,
        luma: key.mode === 'black' || key.mode === 'white' ? { mode: key.mode, th: key.th ?? 0.06, soft: key.lsoft ?? 0.5 } : null, animIn: 'none', animOut: 'none' });
    }
  } else {
    const f = FXLIB[k];
    const [ox, oy] = fx.origin || f.origin || [0.5, 0.5];
    o = newOverlay({ kind: 'fx', content: k, size: 1, x: 0.5, y: 0.5, intensity: 1, vol: fx.vol, ox, oy, start: t, end: t + (f.dur || 5), animIn: f.dur ? 'none' : 'fade', animOut: f.dur ? 'none' : 'fade' });
  }
  edit('إضافة مؤثر', (p) => p.overlays.push(o));
  select('overlay', o.id);
  fx.pick = null; fx.origin = null;
  ghostOff();
  return o;
}
function fxThumbAnim(bgSrc) {
  const bg = new Image();
  if (bgSrc) bg.src = bgSrc;
  return (t, cells) => {
    for (const [b, e] of cells) {
      const c = b.querySelector('canvas'); if (!c) continue;
      const k = e.k, F = FXLIB[k]; if (!F) continue;
      const g = c.getContext('2d');
      const D = F.dur || 5, tt = (t + 0.4 * D) % D;
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      if (bg.complete && bg.naturalWidth) g.drawImage(bg, 0, 0, c.width, c.height); else { g.fillStyle = '#2b3542'; g.fillRect(0, 0, c.width, c.height); }
      g.translate(c.width / 2, c.height / 2);
      if (F.blend && F.blend !== 'source-over') g.globalCompositeOperation = F.blend;
      const [ox, oy] = F.origin || [0.5, 0.5];
      drawFx(g, k, c.width, c.height, tt, D, { id: k, intensity: 0.9, ox, oy });
    }
  };
}
const ORDER = ['burn', 'fire', 'wave', 'storm', 'lightning', 'sandstorm', 'smokewall', 'glass', 'batswarm', 'monster', 'bullet', 'petalrain', 'flowers', 'butterflies', 'twinkle', 'kisses', 'flashes', 'fireworks'];
const FXW = { fire: 'انفجار', wind: 'رياح', scifi: 'خيال' };
function fxGroupTool(g, ic) {
  return {
    id: 'fx_' + g, icon: ic, label: FXW[g] || FX_GROUPS[g], tab: 'effects', noIsoTarget: true,
    onOpen: () => { fx.pick = null; fx.origin = null; },
    onClose: (ok) => { if (ok && fx.pick) addPicked(); ghostOff(); fx.pick = null; },
    dirty: () => !!fx.pick,
    cmds: () => [
      { id: 'lib', icon: 'grid', label: 'مؤثرات', strip: (box) => {
        const keys = Object.keys(FXLIB).filter((k) => FXLIB[k].group === g && FXLIB[k].draw && shown('fxlib', k)).sort((a, b) => (ORDER.indexOf(a) + 1 || 99) - (ORDER.indexOf(b) + 1 || 99));
        const off = stripOf(box, keys.map((k) => ({ k, label: FXLIB[k].label, el: cv(27, 36), on: fx.pick === k })), {
          onPick: (k) => { fx.pick = k; ghost(k); previewFxSound(k, fx.vol).catch(() => {}); renderCmds(); },
          anim: fxThumbAnim(lib.cachedRecord(P().clips[0]?.mediaId)?.thumb),
        });
        if (fx.pick) ghost(fx.pick);
        return off;
      } },
      { id: 'vol', icon: 'volume', label: 'صوت', slider: S(0, 100, 5, () => Math.round(fx.vol * 100), (v) => { fx.vol = v / 100; }, pct) },
      FXLIB[fx.pick]?.origin ? { id: 'origin', icon: 'tap', label: 'بداية', on: () => document.body.classList.contains('stage-pick'), run: () => {
        const on = !document.body.classList.contains('stage-pick');
        setStagePick(on ? (x, y) => { fx.origin = [x, y]; ghost(fx.pick); setStagePick(null); renderCmds(); } : null);
      }, keep: true } : null,
    ],
  };
}

function myFxStrip(box) {
  const list = app.settings.userFx || [];
  return stripOf(box, list.map((uf) => {
    let el;
    if (uf.gen) {
      el = cv(27, 36);
      const c = el.getContext('2d'); c.fillStyle = '#2b3542'; c.fillRect(0, 0, 54, 72); c.translate(27, 36);
      if (uf.gen.hue || uf.gen.bright) c.filter = `hue-rotate(${uf.gen.hue || 0}deg) brightness(${uf.gen.bright || 1})`;
      const D = uf.gen.dur || FXLIB[uf.gen.base]?.dur || 5;
      drawFx(c, uf.gen.base, 54, 72, D * 0.4, D, { id: uf.gen.base, intensity: uf.gen.I ?? 1, ox: uf.gen.ox, oy: uf.gen.oy });
    } else {
      const rec = lib.cachedRecord(uf.mediaId);
      if (!rec && uf.mediaId) lib.getRecord(uf.mediaId).catch(() => {});
      el = h('img', { src: rec?.thumb || '', alt: '' });
    }
    return { k: 'uf:' + uf.id, label: uf.label, el, on: fx.pick === 'uf:' + uf.id };
  }), { onPick: (k) => { fx.pick = k; renderCmds(); } });
}

// ———— الأدوات ————
// act: أمر فوري. cmds: أوامر صفحة العزل. iso: الطبقة المعزولة.
export const TOOLS = [
  // مقاطع
  { tab: 'clip', id: 'add', icon: 'plus', label: 'إضافة', act: () => window.__addMedia?.() },
  { tab: 'clip', id: 'trim', icon: 'trim', label: 'تشذيب', need: clipNeed((c) => c), iso: isoClip, cmds: trimCmds },
  { tab: 'clip', id: 'split', icon: 'split', label: 'تقسيم', act: doSplit },
  { tab: 'clip', id: 'copy', icon: 'copy', label: 'نسخ', act: doDuplicate },
  { tab: 'clip', id: 'delete', icon: 'delete', label: 'حذف', act: doDelete },
  { tab: 'clip', id: 'speed', icon: 'speed', label: 'سرعة', need: clipNeed((c) => (c.type === 'video' ? c : (toast('للفيديو'), null))), iso: isoClip, cmds: speedCmds },
  { tab: 'clip', id: 'reverse', icon: 'reverse', label: 'عكس', act: doReverse },
  { tab: 'clip', id: 'transition', icon: 'transition', label: 'انتقال', need: () => (P().clips.length > 1 ? true : (toast('مقطعان'), null)), cmds: transitionCmds, onOpen: () => { if (trIndex < 0) trIndex = -1; }, onClose: () => { trIndex = -1; } },
  { tab: 'clip', id: 'freeze', icon: 'freeze', label: 'تجميد', act: doFreeze },
  { tab: 'clip', id: 'framing', icon: 'crop', label: 'تأطير', need: clipNeed((c) => c), iso: isoClip, cmds: framingCmds, framing: true, noAuto: true },
  { tab: 'clip', id: 'aspect', icon: 'aspect', label: 'مقاس', cmds: aspectCmds, noAuto: true },
  { tab: 'clip', id: 'transform', icon: 'rotate', label: 'تدوير', need: clipNeed((c) => c), iso: isoClip, noAuto: true, cmds: () => { const c = clipT(); return c ? [
    { id: 'r90', icon: 'rotate', label: '90°', run: act('تدوير', () => { c.rotate = ((c.rotate || 0) + 90) % 360; }) },
    toggle('fh', 'flip', 'أفقي', () => !!c.flipH, (v) => { c.flipH = v; }),
    toggle('fv', 'flipv', 'رأسي', () => !!c.flipV, (v) => { c.flipV = v; }),
  ] : []; } },
  { tab: 'clip', id: 'adjust', icon: 'adjust', label: 'ضبط', need: clipNeed((c) => c), iso: isoClip, cmds: adjustCmds },
  { tab: 'clip', id: 'filter', icon: 'filter', label: 'فلتر', need: clipNeed((c) => c), iso: isoClip, cmds: filterCmds },
  { tab: 'clip', id: 'clipfx', icon: 'sparkle', label: 'مؤثر', need: clipNeed((c) => c), iso: isoClip, cmds: clipFxCmds },
  { tab: 'clip', id: 'volume', icon: 'volume', label: 'صوت', need: clipNeed((c) => (c.type === 'video' ? c : (toast('بلا صوت'), null))), iso: isoClip, cmds: volumeCmds, noAuto: true },

  // نص
  { tab: 'text', id: 'write', icon: 'text', label: 'كتابة', act: () => window.__textWin?.(selIn('text')) },
  { tab: 'text', id: 'font', icon: 'font', label: 'خط', need: need('text'), iso: isoOf('text'), cmds: textCmds((t) => [
    { id: 'font', icon: 'font', label: 'خط', strip: fontStrip(t) },
    toggle('bold', 'bold', 'عريض', () => !!t.bold, (v) => { t.bold = v; }),
    { id: 'lib', icon: 'library', label: 'خطوطي', run: () => openLibrary('fonts') },
  ]) },
  { tab: 'text', id: 'tsize', icon: 'size', label: 'حجم', need: need('text'), iso: isoOf('text'), cmds: textCmds((t) => [
    { id: 'size', icon: 'size', label: 'حجم', slider: S(3, 25, 0.5, () => t.size * 100, (v) => { t.size = v / 100; }, (v) => String(Math.round(v))) },
  ]) },
  { tab: 'text', id: 'tcolor', icon: 'tcolor', label: 'لون', need: need('text'), iso: isoOf('text'), cmds: textCmds((t) => [
    { id: 'color', icon: 'tcolor', label: 'لون', color: { get: () => t.color, set: (v) => { t.color = v; } } },
  ]) },
  { tab: 'text', id: 'stroke', icon: 'tstroke', label: 'حدود', need: need('text'), iso: isoOf('text'), cmds: textCmds((t) => [
    { id: 'color', icon: 'bucket', label: 'لون', color: { get: () => t.stroke?.color || '#000000', set: (v) => { t.stroke = { width: t.stroke?.width || 0.6, ...(t.stroke || {}), color: v }; } } },
    { id: 'width', icon: 'weight', label: 'سماكة', slider: S(0, 200, 5, () => Math.round((t.stroke?.width || 0) * 100), (v) => { t.stroke = { color: '#000000', ...(t.stroke || {}), width: v / 100 }; }, (v) => String(v)) },
  ]) },
  { tab: 'text', id: 'shadow', icon: 'tshadow', label: 'ظل', need: need('text'), iso: isoOf('text'), noAuto: true, cmds: textCmds((t) => [
    toggle('on', 'tshadow', 'ظل', () => !!t.shadow, (v) => { t.shadow = v; }),
  ]) },
  { tab: 'text', id: 'tbg', icon: 'tbg', label: 'خلفية', need: need('text'), iso: isoOf('text'), noAuto: true, cmds: textCmds((t) => [
    toggle('on', 'tbg', 'خلفية', () => !!t.bg, (v) => { t.bg = v ? { color: '#000000', opacity: 0.55 } : null; }),
    { id: 'color', icon: 'bucket', label: 'لون', disabled: () => !t.bg, color: { get: () => t.bg?.color || '#000000', set: (v) => { if (t.bg) t.bg.color = v; } } },
    { id: 'op', icon: 'opacity', label: 'شفافية', disabled: () => !t.bg, slider: S(10, 100, 5, () => Math.round((t.bg?.opacity ?? 0.55) * 100), (v) => { if (t.bg) t.bg.opacity = v / 100; }, pct) },
  ]) },
  { tab: 'text', id: 'talign', icon: 'talign', label: 'محاذاة', need: need('text'), iso: isoOf('text'), noAuto: true, cmds: textCmds((t) => [
    { id: 'r', icon: 'alignr', label: 'يمين', on: () => t.align === 'right', run: act('محاذاة', () => { t.align = 'right'; }) },
    { id: 'c', icon: 'alignc', label: 'وسط', on: () => t.align === 'center', run: act('محاذاة', () => { t.align = 'center'; }) },
    { id: 'l', icon: 'alignl', label: 'يسار', on: () => t.align === 'left', run: act('محاذاة', () => { t.align = 'left'; }) },
    { id: 'top', icon: 'vtop', label: 'أعلى', run: act('مكان النص', () => { t.y = 0.15; t.x = 0.5; }) },
    { id: 'mid', icon: 'vmid', label: 'منتصف', run: act('مكان النص', () => { t.y = 0.5; t.x = 0.5; }) },
    { id: 'bot', icon: 'vbot', label: 'أسفل', run: act('مكان النص', () => { t.y = 0.8; t.x = 0.5; }) },
    laptop() ? { id: 'tilt', icon: 'tilt', label: 'ميلان', slider: S(-180, 180, 1, () => t.rotation || 0, (v) => { t.rotation = v; }, (v) => v + '°') } : null,
  ]) },
  { tab: 'text', id: 'tin', icon: 'tin', label: 'دخول', need: need('text'), iso: isoOf('text'), cmds: textCmds((t) => [
    { id: 'anim', icon: 'tin', label: 'دخول', strip: textAnim(t, 'animIn', { ...ENTER, ...ANIMS_PRO }, 'in') },
    { id: 'dur', icon: 'clock', label: 'مدة', slider: S(0.1, 2, 0.05, () => t.animDur || 0.4, (v) => { t.animDur = v; }, (v) => v.toFixed(2)) },
  ]) },
  { tab: 'text', id: 'tout', icon: 'tout', label: 'خروج', need: need('text'), iso: isoOf('text'), cmds: textCmds((t) => [
    { id: 'anim', icon: 'tout', label: 'خروج', strip: textAnim(t, 'animOut', EXIT, 'out') },
    { id: 'dur', icon: 'clock', label: 'مدة', slider: S(0.1, 2, 0.05, () => t.animDur || 0.4, (v) => { t.animDur = v; }, (v) => v.toFixed(2)) },
  ]) },
  { tab: 'text', id: 'tloop', icon: 'tloop', label: 'حركة', need: need('text'), iso: isoOf('text'), cmds: textCmds((t) => [
    { id: 'anim', icon: 'tloop', label: 'حركة', strip: textAnim(t, 'animLoop', LOOP, 'loop') },
  ]) },
  { tab: 'text', id: 'ttime', icon: 'clock', label: 'توقيت', need: need('text'), iso: isoOf('text'), noAuto: true, cmds: textCmds((t) => [
    ...timingCmds(() => selIn('text')),
    (() => { const next = P().texts.filter((x) => x.id !== t.id && x.start >= t.start).sort((a, b) => a.start - b.start)[0]; return next ? { id: 'link', icon: 'link', label: 'ربط', run: act('ربط التوقيت', () => { next.start = t.end; if (next.end <= next.start) next.end = next.start + 1; }) } : null; })(),
  ]) },
  { tab: 'text', id: 'lyrics', icon: 'lyrics', label: 'أغنية', act: () => openLyricsPanel() },
  { tab: 'text', id: 'captions', icon: 'captions', label: 'ترجمة', act: () => openCaptionsPanel() },

  // موسيقى
  { tab: 'music', id: 'music', icon: 'music', label: 'إضافة', act: async () => {
    const files = await lib.pickFiles('audio', { multiple: false, preferCopy: app.settings.copyAlways });
    if (!files.length) return;
    try { const r = await lib.importFile(files[0], { copyAlways: app.settings.copyAlways, forceKind: 'audio' }); addAudioItem(r, 'music', head()); } catch (e) { toast(e.message, 4000); }
  } },
  { tab: 'music', id: 'mic', icon: 'mic', label: 'تسجيل', act: () => openMicPanel() },
  { tab: 'music', id: 'sfx', icon: 'sfx', label: 'أصوات', cmds: () => [
    { id: 'lib', icon: 'grid', label: 'أصوات', strip: (box) => stripOf(box, SFX.filter((s) => shown('sfx', s.id)).map((s) => ({ k: s.id, label: s.label, text: s.emoji })), { onPick: async (k) => {
      try { const r = await sfxMedia(k); addAudioItem(r, 'sfx'); const buf = await lib.loadAudio(r.id); if (buf) { const c = new AudioContext(); const s = c.createBufferSource(); s.buffer = buf; s.connect(c.destination); s.start(); } } catch (e) { toast(e.message); }
    } }) },
    { id: 'file', icon: 'fileadd', label: 'ملف', run: async () => {
      const files = await lib.pickFiles('audio', { multiple: false, preferCopy: app.settings.copyAlways });
      if (!files.length) return;
      try { const r = await lib.importFile(files[0], { copyAlways: app.settings.copyAlways, forceKind: 'audio' }); addAudioItem(r, 'sfx'); } catch (e) { toast(e.message, 4000); }
    } },
    { id: 'mylib', icon: 'library', label: 'مكتبة', run: () => openLibrary('sfx') },
  ] },
  { tab: 'music', id: 'atrim', icon: 'cutaudio', label: 'تشذيب', need: need('music'), cmds: audioCmds((a) => {
    const rec = lib.cachedRecord(a.mediaId);
    const D = rec?.duration || a.out;
    return [
      { id: 'range', icon: 'cutaudio', label: 'مدى', strip: (box) => { box.classList.add('trimbox'); box.append(trimmer({ duration: D, a: a.in, b: a.out, peaksDraw: (c) => drawPeaks(c, rec?.peaks || [], 0, 1, '#5AC8FA'), onInput: (x, y) => { a.in = x; a.out = y; live(); }, onEnd: () => commit('قص الصوت') })); } },
      { id: 'fit', icon: 'fitlen', label: 'ملاءمة', run: act('طول الصوت', (p) => { a.out = Math.min(D, a.in + Math.max(0.5, layout(p).duration - a.start)); }) },
      { id: 'at', icon: 'markin', label: 'هنا', run: act('موضع الصوت', () => { a.start = head(); }) },
    ];
  }) },
  { tab: 'music', id: 'alevel', icon: 'gauge', label: 'مستوى', need: need('music'), cmds: audioCmds((a) => [
    { id: 'level', icon: 'gauge', label: 'مستوى', slider: S(0, 200, 5, () => Math.round((a.volume ?? 1) * 100), (v) => { a.volume = v / 100; }, pct) },
  ]) },
  { tab: 'music', id: 'afade', icon: 'fade', label: 'تلاشٍ', need: need('music'), cmds: audioCmds((a) => [
    { id: 'in', icon: 'fadein', label: 'دخول', slider: S(0, 5, 0.1, () => a.fadeIn || 0, (v) => { a.fadeIn = v; }, (v) => v.toFixed(1)) },
    { id: 'out', icon: 'fadeout', label: 'خروج', slider: S(0, 5, 0.1, () => a.fadeOut || 0, (v) => { a.fadeOut = v; }, (v) => v.toFixed(1)) },
  ]) },
  { tab: 'music', id: 'aspeed', icon: 'aspeed', label: 'سرعة', need: need('music'), cmds: audioCmds((a) => [
    { id: 'speed', icon: 'aspeed', label: 'سرعة', slider: S(0.5, 2, 0.05, () => a.speed || 1, (v) => { a.speed = v; }, (v) => v.toFixed(2) + '×') },
  ]) },
  { tab: 'music', id: 'beats', icon: 'beat', label: 'إيقاع', act: () => openBeatsPanel() },
  { tab: 'music', id: 'duck', icon: 'duck', label: 'خفض', noAuto: true, cmds: () => {
    const d = () => (P().duck ||= { enabled: false, level: 0.3 });
    return [
      toggle('on', 'duck', 'خفض', () => !!P().duck?.enabled, (v) => { d().enabled = v; }),
      { id: 'level', icon: 'gauge', label: 'مستوى', slider: S(5, 80, 5, () => Math.round((P().duck?.level ?? 0.3) * 100), (v) => { d().level = v / 100; }, pct) },
    ];
  } },

  // ملصقات
  { tab: 'stickers', id: 'sticker', icon: 'sticker', label: 'ملصق', iso: isoOf('stickers'), cmds: () => [
    { id: 'cartoon', icon: 'smile', label: 'كرتون', strip: stickerStrip('cartoon') },
    { id: 'animated', icon: 'smilemove', label: 'متحركة', strip: stickerStrip('animated') },
    { id: 'emoji', icon: 'emoji', label: 'إيموجي', strip: stickerStrip('emoji') },
    { id: 'bubble', icon: 'bubble', label: 'فقاعة', strip: stickerStrip('bubble') },
    { id: 'shape', icon: 'shapes', label: 'أشكال', strip: stickerStrip('shape') },
    { id: 'mine', icon: 'mystick', label: 'ملصقاتي', strip: stickerStrip('mine') },
    { id: 'file', icon: 'fileadd', label: 'ملف', run: async () => { const r = await importOverlayMedia('image'); if (r) { overlayFromRecord(r); refreshIso(); } } },
    { id: 'lib', icon: 'library', label: 'مكتبة', run: () => openLibrary('stickers') },
  ] },
  { tab: 'stickers', id: 'gif', icon: 'gif', label: 'GIF', act: async () => { const r = await importOverlayMedia('image'); if (r) overlayFromRecord(r); } },
  { tab: 'stickers', id: 'pip', icon: 'pip', label: 'تراكب', iso: isoOf('stickers'), noAuto: true, cmds: () => {
    const o = selIn('stickers');
    const m = isMedia(o) ? o : null;
    return [
      { id: 'video', icon: 'video', label: 'فيديو', run: async () => { const r = await importOverlayMedia('video'); if (r) overlayFromRecord(r, true); } },
      { id: 'image', icon: 'image', label: 'صورة', run: async () => { const r = await importOverlayMedia('image'); if (r) overlayFromRecord(r, true); } },
      m ? toggle('border', 'frame', 'إطار', () => !!m.border, (v) => { m.border = v ? { color: '#ffffff', width: 1, radius: 0.06 } : null; }) : null,
      m ? { id: 'corner', icon: 'corner', label: 'مكان', strip: (box) => stripOf(box, [['tr', 'أعلى يمين', 'ctr'], ['tl', 'أعلى يسار', 'ctl'], ['c', 'وسط', 'vmid'], ['br', 'أسفل يمين', 'cbr'], ['bl', 'أسفل يسار', 'cbl']].map(([k, label, ic]) => ({ k, label, icon: ic })), { onPick: (k) => edit('مكان', () => { const q = { tr: [0.73, 0.22], tl: [0.27, 0.22], c: [0.5, 0.5], br: [0.73, 0.78], bl: [0.27, 0.78] }[k]; m.x = q[0]; m.y = q[1]; m.track = null; }) }) } : null,
      m?.kind === 'video' ? { id: 'srcin', icon: 'markin', label: 'بداية', slider: S(0, Math.max(0.1, (lib.cachedRecord(m.mediaId)?.duration || 1) - 0.2), 0.05, () => m.srcIn || 0, (v) => { m.srcIn = v; }, (v) => fmtTime(v, true)) } : null,
    ];
  } },
  { tab: 'stickers', id: 'chroma', icon: 'chroma', label: 'كروما', need: () => { const o = targetOf('stickers'); if (!isMedia(o)) { toast('صورة أو فيديو'); return null; } return o; }, iso: isoOf('stickers'), noAuto: true, cmds: () => {
    const o = selIn('stickers');
    if (!isMedia(o)) return [];
    const ch = () => (o.chroma ||= { color: '#00d000', tol: 0.3, soft: 0.12 });
    return [
      toggle('on', 'chroma', 'إزالة', () => !!o.chroma, (v) => { o.chroma = v ? { color: '#00d000', tol: 0.3, soft: 0.12 } : null; }),
      { id: 'pick', icon: 'eyedrop', label: 'لون', disabled: () => !o.chroma, run: () => { setStagePick((x, y) => { setStagePick(null); pickColorAt(x, y).then((c) => { if (c) edit('لون الخلفية', () => { ch().color = c; }); }); }); }, keep: true },
      { id: 'tol', icon: 'power', label: 'قوة', disabled: () => !o.chroma, slider: S(5, 80, 1, () => Math.round((o.chroma?.tol ?? 0.3) * 100), (v) => { ch().tol = v / 100; }, (v) => String(v)) },
      { id: 'soft', icon: 'soft', label: 'نعومة', disabled: () => !o.chroma, slider: S(0, 40, 1, () => Math.round((o.chroma?.soft ?? 0.12) * 100), (v) => { ch().soft = v / 100; }, (v) => String(v)) },
      { id: 'full', icon: 'expand', label: 'ملء', run: act('ملء الشاشة', () => { o.x = 0.5; o.y = 0.5; o.size = 1; o.border = null; o.track = null; }) },
    ];
  } },
  { tab: 'stickers', id: 'sop', icon: 'opacity', label: 'شفافية', need: need('stickers'), iso: isoOf('stickers'), cmds: () => { const o = selIn('stickers'); return o ? [
    { id: 'op', icon: 'opacity', label: 'شفافية', slider: S(10, 100, 5, () => Math.round((o.opacity ?? 1) * 100), (v) => { o.opacity = v / 100; }, pct) },
  ] : []; } },
  { tab: 'stickers', id: 'sin', icon: 'sin', label: 'دخول', need: need('stickers'), iso: isoOf('stickers'), cmds: () => { const o = selIn('stickers'); return o ? [
    { id: 'anim', icon: 'sin', label: 'دخول', strip: (box) => stripOf(box, Object.entries(STICKER_IN).map(([k, label]) => ({ k, label, el: cv(32, 32), on: o.animIn === k })), { onPick: (k) => { edit('دخول الملصق', () => { o.animIn = k; }); playRange(o.start, Math.min(o.end, o.start + 1.2)); }, anim: stickerAnimDraw('in') }) },
  ] : []; } },
  { tab: 'stickers', id: 'sout', icon: 'sout', label: 'خروج', need: need('stickers'), iso: isoOf('stickers'), cmds: () => { const o = selIn('stickers'); return o ? [
    { id: 'anim', icon: 'sout', label: 'خروج', strip: (box) => stripOf(box, Object.entries(STICKER_OUT).map(([k, label]) => ({ k, label, el: cv(32, 32), on: o.animOut === k })), { onPick: (k) => { edit('خروج الملصق', () => { o.animOut = k; }); playRange(Math.max(o.start, o.end - 1), o.end + 0.05); }, anim: stickerAnimDraw('out') }) },
  ] : []; } },
  { tab: 'stickers', id: 'track', icon: 'track', label: 'تتبع', need: need('stickers'), iso: isoOf('stickers'), noAuto: true, cmds: () => { const o = selIn('stickers'); return o ? [
    { id: 'go', icon: 'track', label: 'تتبع', run: async () => {
      toast('…', 60000);
      try { const r = await trackOverlay(o.id, (v) => toast(Math.round(Math.min(1, v) * 100) + '%', 60000)); toast(r ? '✓' : '✕'); } catch (e) { toast(e.message); }
    } },
    { id: 'clear', icon: 'delete', label: 'إلغاء', disabled: () => !o.track?.length, run: act('إلغاء التتبع', () => { o.track = null; o.dx = 0; o.dy = 0; }) },
  ] : []; } },
  { tab: 'stickers', id: 'scolor', icon: 'bucket', label: 'لون', need: () => { const o = targetOf('stickers'); if (o?.kind !== 'shape') { toast('شكل أو فقاعة'); return null; } return o; }, iso: isoOf('stickers'), cmds: () => { const o = selIn('stickers'); return o?.kind === 'shape' ? [
    { id: 'color', icon: 'bucket', label: 'لون', color: { get: () => o.color || '#ffffff', set: (v) => { o.color = v; } } },
    ['bubble', 'think', 'burst'].includes(o.content) ? { id: 'text', icon: 'text', label: 'كتابة', run: () => window.__bubbleWin?.(o) } : null,
  ] : []; } },
  { tab: 'stickers', id: 'stransform', icon: 'transform', label: 'تحويل', need: need('stickers'), iso: isoOf('stickers'), noAuto: true, cmds: () => { const o = selIn('stickers'); return o ? [
    toggle('flip', 'flip', 'قلب', () => !!o.flip, (v) => { o.flip = v; }),
    laptop() ? { id: 'size', icon: 'size', label: 'حجم', slider: S(5, 120, 1, () => Math.round(o.size * 100), (v) => { o.size = v / 100; }, pct) } : null,
    laptop() ? { id: 'rot', icon: 'tilt', label: 'دوران', slider: S(-180, 180, 1, () => o.rot || 0, (v) => { o.rot = v; }, (v) => v + '°') } : null,
  ] : []; } },
  { tab: 'stickers', id: 'stime', icon: 'clockst', label: 'توقيت', need: need('stickers'), iso: isoOf('stickers'), noAuto: true, cmds: () => timingCmds(() => selIn('stickers')) },

  // مؤثرات
  fxGroupTool('real', 'flame'),
  fxGroupTool('romance', 'heart'),
  fxGroupTool('fire', 'boom'),
  fxGroupTool('water', 'wave'),
  fxGroupTool('wind', 'wind'),
  fxGroupTool('creatures', 'bat'),
  fxGroupTool('scifi', 'planet'),
  fxGroupTool('fun', 'party'),
  { tab: 'effects', id: 'myfx', icon: 'myfx', label: 'مؤثراتي', onOpen: () => { fx.pick = null; }, onClose: (ok) => { if (ok && fx.pick) addPicked(); fx.pick = null; }, dirty: () => !!fx.pick, cmds: () => {
    const bgs = [['green', 'أخضر', 'bggreen'], ['black', 'أسود', 'bgblack'], ['alpha', 'شفاف', 'bgalpha']];
    return [
      { id: 'mine', icon: 'grid', label: 'مؤثراتي', strip: myFxStrip },
      ...bgs.map(([k, label, ic]) => ({ id: 'bg' + k, icon: ic, label, on: () => (app.settings.fxBg || 'green') === k, run: async () => { app.settings.fxBg = k; await saveSettings(); }, keep: true })),
      { id: 'file', icon: 'fileadd', label: 'ملف', run: async () => {
        const files = await lib.pickFiles('visual', { multiple: false, preferCopy: true });
        if (!files.length) return;
        try {
          const r = await lib.importFile(files[0], { copyAlways: true, role: 'fx' });
          if (r.kind !== 'video') return toast('فيديو');
          (app.settings.userFx ||= []).push({ id: 'uf' + Date.now().toString(36), label: r.name.replace(/\.[^.]+$/, ''), mediaId: r.id, bg: app.settings.fxBg || 'green' });
          await saveSettings();
        } catch (e) { toast(e.message, 4000); }
      } },
      { id: 'del', icon: 'delete', label: 'حذف', disabled: () => !fx.pick, run: async () => {
        const uf = fx.pick && userFx(fx.pick.slice(3));
        if (!uf || !(await confirmBox(`حذف «${uf.label}»؟`, 'احذف'))) return;
        app.settings.userFx = (app.settings.userFx || []).filter((x) => x.id !== uf.id);
        fx.pick = null;
        await saveSettings();
      } },
      { id: 'lib', icon: 'library', label: 'مكتبة', run: () => openLibrary('fx') },
    ];
  } },
  { tab: 'effects', id: 'studio', icon: 'wand', label: 'استوديو', act: () => { location.href = './studio.html'; } },
  { tab: 'effects', id: 'fxblend', icon: 'blend', label: 'مزج', need: need('effects'), noAuto: false, cmds: () => { const o = selIn('effects'); if (!o) return []; const cur = () => { const b = o.blend || (o.kind === 'fx' ? FXLIB[o.content]?.blend : 'normal') || 'normal'; return b === 'source-over' ? 'normal' : b; }; return [
    { id: 'op', icon: 'opacity', label: 'شفافية', slider: S(10, 100, 5, () => Math.round((o.opacity ?? 1) * 100), (v) => { o.opacity = v / 100; }, pct) },
    ...[['normal', 'عادي', 'bnormal'], ['screen', 'شاشة', 'bscreen'], ['lighter', 'إضاءة', 'blighter'], ['multiply', 'تعتيم', 'bmultiply']].map(([k, label, ic]) => ({ id: 'b' + k, icon: ic, label, on: () => cur() === k, run: act('نمط الدمج', () => { o.blend = k; }) })),
  ]; } },
  { tab: 'effects', id: 'fxset', icon: 'power', label: 'شدة', need: need('effects'), cmds: () => { const o = selIn('effects'); if (!o) return []; return [
    o.kind === 'fx' ? { id: 'I', icon: 'power', label: 'شدة', slider: S(20, 250, 5, () => Math.round((o.intensity ?? 1) * 100), (v) => { o.intensity = v / 100; }, pct) } : null,
    (o.kind === 'fx' ? !!FXLIB[o.content]?.sound : true) ? { id: 'vol', icon: 'volume', label: 'صوت', slider: S(0, 100, 5, () => Math.round(fxVol(o) * 100), (v) => { o.vol = v / 100; }, pct) } : null,
    o.kind === 'fx' && FXLIB[o.content]?.origin ? { id: 'origin', icon: 'tap', label: 'بداية', on: () => document.body.classList.contains('stage-pick'), keep: true, run: () => { const on = !document.body.classList.contains('stage-pick'); setStagePick(on ? (x, y) => { edit('نقطة البداية', () => { o.ox = x; o.oy = y; }); setStagePick(null); renderCmds(); } : null); } } : null,
    { id: 'size', icon: 'size', label: 'حجم', slider: S(15, o.kind === 'fx' ? 150 : 300, 1, () => Math.round(o.size * 100), (v) => { o.size = v / 100; }, pct) },
    { id: 'place', icon: 'corner', label: 'مكان', strip: (box) => stripOf(box, [['full', 'كامل', 'expand'], ['top', 'أعلى', 'vtop'], ['bottom', 'أسفل', 'vbot'], ['right', 'يمين', 'alignr'], ['left', 'يسار', 'alignl'], ['center', 'وسط', 'vmid']].map(([k, label, ic]) => ({ k, label, icon: ic })), { onPick: (v) => edit('مكان المؤثر', () => {
      const m = { full: [0.5, 0.5, 1], top: [0.5, 0.25, 0.5], bottom: [0.5, 0.75, 0.5], right: [0.75, 0.5, 0.5], left: [0.25, 0.5, 0.5], center: [0.5, 0.5, 0.55] }[v];
      o.x = m[0]; o.y = m[1]; o.size = o.kind === 'fx' ? m[2] : Math.max(0.3, (o.size || 1) * (v === 'full' ? 1 : 0.5));
    }) }) },
    o.kind === 'video' ? toggle('chroma', 'chroma', 'أخضر', () => !!o.chroma, (v) => { o.chroma = v ? { color: '#00d000', tol: 0.3, soft: 0.12 } : null; }) : null,
  ]; } },
  { tab: 'effects', id: 'fxtime', icon: 'clockfx', label: 'توقيت', need: need('effects'), noAuto: true, cmds: () => timingCmds(() => selIn('effects')) },
];

async function pickColorAt(nx, ny) {
  const c = document.querySelector('#preview');
  try {
    const g = c.getContext('2d');
    const d = g.getImageData(Math.floor(nx * c.width), Math.floor(ny * c.height), 1, 1).data;
    return '#' + [d[0], d[1], d[2]].map((x) => x.toString(16).padStart(2, '0')).join('');
  } catch { return null; }
}

export const toolsOf = (tab) => TOOLS.filter((t) => t.tab === tab);
export const toolById = (id) => TOOLS.find((t) => t.id === id);
export { selIn, fx as fxState, addPicked };
