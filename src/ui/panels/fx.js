// تبويب التأثيرات بأسلوب فيفافيديو (طلب أ. علي، 2026-11-29):
// 1) المكتبة: صف مجموعات صغير، وتحته شريط صور مصغرة متحركة. لمس التأثير يعرضه فورًا على المعاينة كاملة مع صوته.
// 2) ✓ (أو لمس التأثير مرة ثانية) ينقل إلى شاشة التوقيت: «إضافة» ثم «إنهاء»، ثم المقبضان ‹ › للضبط الدقيق، ومنزلق الصوت.
// «تأثيراتي»: ملفات فيديو أ. علي (خلفية خضراء أو سوداء أو شفافة)، ومنها ما يصنعه «استوديو التأثيرات».
import { app, edit, live, commit, select, findSelected, shown, saveSettings } from '../../app.js';
import { newOverlay } from '../../engine/overlays.js';
import { FXLIB, FX_GROUPS, drawFx, fxSeed } from '../../engine/fxlib.js';
import { previewFxSound, stopFxPreview, fxVol } from '../../engine/fxsound.js';
import { outputSize } from '../../engine/render.js';
import * as lib from '../../media/library.js';
import { h, btn, slider, seg, openSheet, refreshSheet, setSheetOk, toast, confirmBox } from '../dom.js';
import { icon } from '../icons.js';
import { timingBar } from '../timing.js';
import { setStagePick } from '../stage.js';

const BLENDS = [['normal', 'عادي'], ['screen', 'شاشة'], ['lighter', 'إضاءة'], ['multiply', 'تعتيم']];
const isFx = (o) => o && (o.kind === 'fx' || o.fx);
const ORDER = ['burn', 'fire', 'wave', 'storm', 'lightning', 'sandstorm', 'smokewall', 'glass', 'batswarm', 'monster', 'bullet', 'petalrain', 'flowers', 'butterflies', 'twinkle', 'kisses', 'flashes', 'fireworks'];
const st = { view: 'lib', group: 'real', pick: null, vol: 0.5, I: 1, origin: null, settings: false };

const fxName = (o) => o.label || (o.kind === 'fx' ? FXLIB[o.content]?.label : '') || 'تأثير';
const userFx = (id) => (app.settings.userFx || []).find((u) => u.id === id);
const pickName = () => (st.pick?.startsWith('uf:') ? userFx(st.pick.slice(3))?.label : FXLIB[st.pick]?.label) || '';

function ghost(k) {
  const fx = FXLIB[k];
  if (!fx?.draw) { app.preview.ghost = null; return; }
  const D = fx.dur || 5;
  const [ox, oy] = fx.origin || [0.5, 0.5];
  app.preview.ghost = newOverlay({ id: 'ghost', seedId: k, kind: 'fx', content: k, start: 0, end: D, size: 1, x: 0.5, y: 0.5, intensity: 1, ox, oy, animIn: 'none', animOut: 'none' });
  app.preview.ghost.t0 = performance.now();
  app.preview.dirty = true;
}
function ghostOff() { if (app.preview.ghost) { app.preview.ghost = null; app.preview.dirty = true; } stopFxPreview(); }

function choose(k) {
  if (st.pick === k) { toTime(); return; }
  st.pick = k;
  if (!k.startsWith('uf:')) { ghost(k); previewFxSound(k, st.vol).catch(() => {}); }
  else toTime();
  document.querySelectorAll('#sheet [data-fx]').forEach((b) => b.classList.toggle('on', b.dataset.fx === k));
}
function toTime() { ghostOff(); st.view = 'time'; st.settings = false; refreshSheet(); }

// تأثير من «تأثيراتي»: فيديو مع طريقة إزالة خلفيته (من الاستوديو أو الإضافة السريعة)
async function newUserFxOverlay(uf, t) {
  const rec = lib.cachedRecord(uf.mediaId) || (await lib.getRecord(uf.mediaId));
  const { w, h: hh } = outputSize(app.project.aspect, 100);
  const k = uf.key || { mode: uf.bg === 'green' ? 'color' : uf.bg === 'black' ? 'black' : 'none', color: '#00d000', tol: 0.3, soft: 0.12 };
  const a = uf.in || 0, b = uf.out || rec?.duration || 4;
  return newOverlay({ kind: 'video', fx: true, label: uf.label, mediaId: uf.mediaId, size: w / Math.min(w, hh), start: t, end: t + Math.min(b - a, 15), srcIn: a, vol: uf.vol ?? st.vol,
    blend: 'normal', chroma: k.mode === 'color' ? { color: k.color, tol: k.tol ?? 0.3, soft: k.soft ?? 0.12 } : null,
    luma: k.mode === 'black' || k.mode === 'white' ? { mode: k.mode, th: k.th ?? 0.06, soft: k.lsoft ?? 0.5 } : null, animIn: 'none', animOut: 'none' });
}
// تأثير مولَّد في الاستوديو: تأثير أساسي بإعدادات خاصة (الشدة والسرعة واللون والسطوع ونقطة البداية)
function genOverlay(uf, t) {
  const g = uf.gen, f = FXLIB[g.base];
  if (!f) return null;
  return newOverlay({ kind: 'fx', content: g.base, label: uf.label, size: 1, x: 0.5, y: 0.5, intensity: g.I ?? 1, speed: g.speed ?? 1, hue: g.hue || 0, bright: g.bright ?? 1, ox: g.ox ?? f.origin?.[0] ?? 0.5, oy: g.oy ?? f.origin?.[1] ?? 0.5, vol: g.vol ?? st.vol, start: t, end: t + (g.dur || f.dur || 5), animIn: 'none', animOut: 'none' });
}

export function openFxPanel(initial) {
  const cur = app.selected?.type === 'overlay' ? findSelected() : null;
  if (app.selected && !isFx(cur)) select(null);
  if (isFx(cur)) { st.view = 'time'; st.pick = cur.kind === 'fx' ? cur.content : st.pick; }
  else st.view = 'lib';
  if (initial === 'mine') { st.view = 'lib'; st.group = 'mine'; select(null); }
  openSheet('effects', 'تأثيرات', (body) => {
    setSheetOk(() => { if (st.view === 'lib' && st.pick) { toTime(); return true; } return false; });
    body.classList.add('fxp');
    const off = st.view === 'lib' ? libView(body) : timeView(body);
    return () => { off?.(); ghostOff(); setStagePick(null); };
  });
}

// ———— المكتبة ————
function libView(body) {
  const cats = h('div.fx-cats', { role: 'tablist' });
  for (const [g, label] of [...Object.entries(FX_GROUPS), ['mine', 'تأثيراتي']]) {
    cats.append(h('button.fxcat' + (st.group === g ? '.on' : ''), { type: 'button', 'data-group': g, onclick: () => { st.group = g; refreshSheet(); } }, label));
  }
  body.append(cats);
  if (st.group === 'mine') { myFx(body); return null; }
  const strip = h('div.fx-strip');
  const cells = [];
  const keys = Object.keys(FXLIB).filter((k) => FXLIB[k].group === st.group && FXLIB[k].draw && shown('fxlib', k));
  keys.sort((a, b) => (ORDER.indexOf(a) + 1 || 99) - (ORDER.indexOf(b) + 1 || 99));
  for (const k of keys) {
    const cv = h('canvas', { width: 54, height: 72 });
    cells.push([cv, k]);
    strip.append(h('button.fxt' + (st.pick === k ? '.on' : ''), { type: 'button', 'data-fx': k, title: FXLIB[k].label, onclick: () => choose(k) }, cv, h('span', {}, FXLIB[k].label), FXLIB[k].sound ? h('i.snd', { html: icon('volume', 10) }) : null));
  }
  body.append(strip);
  const added = app.project.overlays.filter(isFx);
  if (added.length) {
    body.append(h('div.chips.tm-chips', {}, h('small.tm-lbl', {}, 'مضافة'), ...added.sort((a, b) => a.start - b.start).map((o) => h('button.chip', { type: 'button', onclick: () => { select('overlay', o.id); st.pick = o.kind === 'fx' ? o.content : null; app.preview.seek(o.start + 0.01); toTime(); } }, fxName(o)))));
  }
  body.append(h('p.hint.fx-hint', {}, st.pick ? 'تُعرض المعاينة الآن. اضغط ✓ أو المس التأثير مرة ثانية لتحديد وقت ظهوره.' : 'المس التأثير لتراه على الفيديو بصوته.'));
  // صور مصغرة متحركة
  let raf = 0;
  const bg = new Image();
  const rec = lib.cachedRecord(app.project.clips[0]?.mediaId);
  if (rec?.thumb) bg.src = rec.thumb;
  const t0 = performance.now();
  const loop = () => {
    for (const [cv, k] of cells) {
      const g = cv.getContext('2d');
      const D = FXLIB[k].dur || 5, t = ((performance.now() - t0) / 1000 + 0.4 * D) % D;
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      if (bg.complete && bg.naturalWidth) g.drawImage(bg, 0, 0, 54, 72); else { g.fillStyle = '#2b3542'; g.fillRect(0, 0, 54, 72); }
      g.translate(27, 36);
      const bl = FXLIB[k].blend;
      if (bl && bl !== 'source-over') g.globalCompositeOperation = bl;
      const [ox, oy] = FXLIB[k].origin || [0.5, 0.5];
      drawFx(g, k, 54, 72, t, D, { id: k, intensity: 0.9, ox, oy });
    }
    raf = setTimeout(() => requestAnimationFrame(loop), 70);
  };
  loop();
  if (st.pick && !st.pick.startsWith('uf:') && FXLIB[st.pick]) ghost(st.pick);
  return () => clearTimeout(raf);
}

function myFx(body) {
  const list = app.settings.userFx || [];
  let bg = 'green';
  const strip = h('div.fx-strip');
  for (const uf of list) {
    const rec = lib.cachedRecord(uf.mediaId);
    if (!rec && uf.mediaId) lib.getRecord(uf.mediaId).then((r) => { if (r) refreshSheet(); });
    strip.append(h('div.fxt.mine', { 'data-userfx': uf.id },
      h('button.fxt-in', { type: 'button', 'data-fx': 'uf:' + uf.id, onclick: () => choose('uf:' + uf.id) }, uf.gen ? genThumb(uf.gen) : h('div.thumb', { style: { backgroundImage: rec?.thumb ? `url(${rec.thumb})` : '' } }), h('span', {}, uf.label)),
      h('button.fxt-x', { type: 'button', 'aria-label': 'حذف ' + uf.label, html: icon('close', 12), onclick: async () => {
        if (!(await confirmBox(`حذف «${uf.label}» من تأثيراتي؟`, 'احذف'))) return;
        app.settings.userFx = list.filter((x) => x.id !== uf.id);
        await saveSettings();
        refreshSheet();
      } })));
  }
  body.append(strip);
  if (!list.length) body.append(h('p.hint', {}, 'لا تأثيرات لك بعد. أضف فيديو تأثير، أو اصنعه في «استوديو التأثيرات».'));
  body.append(h('div.row', {}, h('label', {}, 'خلفية الملف'), seg([['green', 'خضراء'], ['black', 'سوداء'], ['alpha', 'شفافة']], bg, (v) => { bg = v; })),
    h('div.row', {}, btn('أضف تأثيرًا من ملفاتي', async () => {
      const files = await lib.pickFiles('visual', { multiple: false, preferCopy: true });
      if (!files.length) return;
      try {
        const rec = await lib.importFile(files[0], { copyAlways: true, role: 'fx' });
        if (rec.kind !== 'video') return toast('اختر ملف فيديو');
        (app.settings.userFx ||= []).push({ id: 'uf' + Date.now().toString(36), label: rec.name.replace(/\.[^.]+$/, ''), mediaId: rec.id, bg });
        await saveSettings();
        toast('أُضيف إلى «تأثيراتي»');
        refreshSheet();
      } catch (e) { toast(e.message, 4000); }
    }, { icon: 'plus', cls: 'pri' }), h('a.btn', { href: './studio.html', target: '_blank', rel: 'noopener', html: icon('wand', 18) + '<span>استوديو التأثيرات</span>' })));
}

function genThumb(g) {
  const cv = h('canvas', { width: 54, height: 72 });
  const c = cv.getContext('2d');
  c.fillStyle = '#2b3542'; c.fillRect(0, 0, 54, 72);
  c.translate(27, 36);
  if (g.hue || g.bright) c.filter = `hue-rotate(${g.hue || 0}deg) brightness(${g.bright || 1})`;
  const D = g.dur || FXLIB[g.base]?.dur || 5;
  drawFx(c, g.base, 54, 72, D * 0.4, D, { id: g.base, intensity: g.I ?? 1, ox: g.ox, oy: g.oy });
  return cv;
}

// ———— شاشة التوقيت والضبط ————
function timeView(body) {
  const items = () => app.project.overlays.filter(isFx);
  const selId = () => (app.selected?.type === 'overlay' && items().some((o) => o.id === app.selected.id) ? app.selected.id : null);
  const sel = () => items().find((o) => o.id === selId()) || null;
  const name = h('b.fx-name', {}, pickName() || (sel() ? fxName(sel()) : ''));
  const target = () => sel() || null;
  const fxOf = () => { const s = target(); return s?.kind === 'fx' ? FXLIB[s.content] : !s && st.pick && !st.pick.startsWith('uf:') ? FXLIB[st.pick] : null; };
  body.append(h('div.row.fx-head', {},
    btn('المكتبة', () => { st.view = 'lib'; select(null); refreshSheet(); }, { icon: 'library', cls: 'sm' }),
    name,
    btn('', () => { st.settings = !st.settings; refreshSheet(); }, { icon: 'adjust', cls: 'sm' + (st.settings ? ' on' : ''), title: 'ضبط التأثير' })));
  const s0 = target();
  const hasSound = s0 ? (s0.kind === 'fx' ? !!FXLIB[s0.content]?.sound : true) : !!fxOf()?.sound || st.pick?.startsWith('uf:');
  if (hasSound) {
    body.append(slider('الصوت', { min: 0, max: 1, step: 0.05, value: s0 ? fxVol(s0) : st.vol, fmt: (v) => Math.round(v * 100) + '%', oninput: (v) => { const s = target(); if (s) { s.vol = v; live(); } else st.vol = v; }, onchange: () => { if (target()) commit('صوت التأثير'); } }));
  }
  const fx = fxOf();
  if (fx?.origin) {
    const pb = btn('حدّد نقطة البداية', () => {
      const on = !document.body.classList.contains('stage-pick');
      pb.classList.toggle('on', on);
      setStagePick(on ? (x, y) => {
        const s = target();
        if (s) edit('نقطة البداية', () => { s.ox = x; s.oy = y; });
        else st.origin = [x, y];
        toast('حُدّدت نقطة البداية');
        setStagePick(null); pb.classList.remove('on');
      } : null);
      if (on) toast('المس المعاينة حيث يبدأ التأثير');
    }, { icon: 'tap', cls: 'sm' });
    body.append(h('div.row', {}, pb, h('small.hint', {}, 'مثل موضع بداية النار أو الرصاصة أو الصاعقة')));
  }
  const tb = timingBar({
    color: '#F5C542',
    items,
    selId,
    select: (it) => { select('overlay', it.id); if (it.kind === 'fx') st.pick = it.content; name.textContent = fxName(it); },
    label: fxName,
    canAdd: () => !!st.pick,
    natural: (it) => (it.label && it.kind === 'fx' ? it.end - it.start : it.kind === 'fx' ? FXLIB[it.content]?.dur || 5 : it.end - it.start),
    add: (t) => {
      if (!st.pick) return null;
      let o;
      if (st.pick.startsWith('uf:') && userFx(st.pick.slice(3))?.gen) {
        o = genOverlay(userFx(st.pick.slice(3)), t);
        if (!o) return null;
      } else if (st.pick.startsWith('uf:')) {
        const uf = userFx(st.pick.slice(3));
        if (!uf) return null;
        o = newOverlay({ kind: 'video', fx: true, label: uf.label, mediaId: uf.mediaId, size: 1, start: t, end: t + 4, vol: st.vol, animIn: 'none', animOut: 'none' });
        newUserFxOverlay(uf, t).then((full) => { Object.assign(o, { ...full, id: o.id, start: o.start, end: o.end }); live(); });
      } else {
        const f = FXLIB[st.pick];
        const [ox, oy] = st.origin || f.origin || [0.5, 0.5];
        o = newOverlay({ kind: 'fx', content: st.pick, size: 1, x: 0.5, y: 0.5, intensity: st.I, vol: st.vol, ox, oy, start: t, end: t + (f.dur || 5), animIn: f.dur ? 'none' : 'fade', animOut: f.dur ? 'none' : 'fade' });
      }
      app.project.overlays.push(o);
      select('overlay', o.id);
      return o;
    },
    remove: (it) => { edit('حذف تأثير', (p) => { p.overlays = p.overlays.filter((x) => x.id !== it.id); }); select(null); },
  });
  body.append(tb.el);
  if (st.settings) fxSettings(body, target());
  else body.append(h('p.hint.fx-hint', {}, 'اضغط «إضافة» عند بداية التأثير فيبدأ التشغيل، ثم «إنهاء» عند نهايته. اسحب ‹ › للضبط.'));
  return tb.cleanup;
}

function fxSettings(body, o) {
  if (!o) { body.append(h('p.hint', {}, 'أضف التأثير أولًا، أو المسه في «مضافة» لضبطه.')); return; }
  if (o.kind === 'fx') body.append(slider('الشدة', { min: 0.2, max: 2.5, step: 0.05, value: o.intensity ?? 1, fmt: (v) => Math.round(v * 100) + '%', oninput: (v) => { o.intensity = v; live(); }, onchange: () => commit('شدة التأثير') }));
  body.append(h('div.row', {}, h('label', {}, 'المكان'), seg([['full', 'كامل'], ['top', 'أعلى'], ['bottom', 'أسفل'], ['right', 'يمين'], ['left', 'يسار'], ['center', 'وسط']], '', (v) => edit('مكان التأثير', () => {
    const m = { full: [0.5, 0.5, 1], top: [0.5, 0.25, 0.5], bottom: [0.5, 0.75, 0.5], right: [0.75, 0.5, 0.5], left: [0.25, 0.5, 0.5], center: [0.5, 0.5, 0.55] }[v];
    o.x = m[0]; o.y = m[1]; o.size = o.kind === 'fx' ? m[2] : Math.max(0.3, (o.size || 1) * (v === 'full' ? 1 : 0.5));
  }))));
  body.append(slider('الحجم', { min: 0.15, max: o.kind === 'fx' ? 1.5 : 3, step: 0.01, value: o.size, fmt: (v) => Math.round(v * 100) + '%', oninput: (v) => { o.size = v; live(); }, onchange: () => commit('حجم التأثير') }));
  body.append(slider('الشفافية', { min: 0.1, max: 1, step: 0.05, value: o.opacity ?? 1, fmt: (v) => Math.round(v * 100) + '%', oninput: (v) => { o.opacity = v; live(); }, onchange: () => commit('شفافية التأثير') }));
  const curBlend = o.blend || (o.kind === 'fx' ? FXLIB[o.content]?.blend : 'normal') || 'normal';
  body.append(h('div.row', {}, h('label', {}, 'الدمج'), seg(BLENDS, curBlend === 'source-over' ? 'normal' : curBlend, (v) => edit('نمط الدمج', () => { o.blend = v; }))));
  if (o.kind === 'video') body.append(h('div.row', {}, btn(o.chroma ? 'الخلفية الخضراء مُزالة' : 'أزل الخلفية الخضراء', () => edit('الشاشة الخضراء', () => { o.chroma = o.chroma ? null : { color: '#00d000', tol: 0.3, soft: 0.12 }; }), { icon: 'chroma', cls: o.chroma ? 'on' : '' })));
}

export { fxSeed };
