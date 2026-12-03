// نموذج «كلمة» في «مشهد»: الشريط العلوي، والإيماءات، والقائمة السياقية، والتحديد المتعدد،
// والشريط الزمني لطبقات كل تبويب، ونافذة النص فوق لوحة المفاتيح، و«تأطير»، و«حفظ باسم».
import { app, on, emit, edit, live, commit, select, undo, redo, findSelected, markPoint, rollbackTo, saveNow } from '../app.js';
import { layout, fmtTime } from '../core/timeline.js';
import * as E from '../core/edits.js';
import { clone, uid } from '../core/project.js';
import { newText } from '../engine/text.js';
import { FXLIB } from '../engine/fxlib.js';
import { CARTOONS } from '../engine/cartoons.js';
import { ensureFont } from '../fonts.js';
import { h, $, toast, modal, closeModal, sheetId, download } from './dom.js';
import { icon, hydrateIcons } from './icons.js';
import { ibtn, ctxMenu, closeCtx, isoOpen, isoTool, isoCmds, pickCmd, okIso, cancelIso, closeIso, refreshIso } from './cmd.js';
import { setLane, paint as paintLane, markPending } from './lane.js';
import { currentTab, onTab, renderToolbar, runTool, setTab } from './tools.js';
import { TABS, layerSets, selIn, isFx, typeOfTab, framingOf, playRange, ghostOff } from './catalog.js';
import { fitView, zoomBy, uiMode, showHome, setShellHooks } from './shell.js';
import { doSplit, doReplace } from './panels/clip.js';
import { addText } from './panels/text.js';

const P = () => app.project;
const ui = () => document.body.dataset.ui || 'mobile';

// ———— إشعار صغير ↶ / ↷ ————
function flash(sym) {
  const el = h('div.gflash', {}, sym);
  $('#stage').append(el);
  setTimeout(() => el.remove(), 650);
}
export function doUndo() { const l = undo(); if (l != null) flash('↶'); }
export function doRedo() { const l = redo(); if (l != null) flash('↷'); }

// ———— الشريط العلوي ————
function installTopbar() {
  $('#btn-play').onclick = () => app.preview.toggle();
  $('#btn-undo').onclick = doUndo;
  $('#btn-redo').onclick = doRedo;
  $('#btn-zoom').onclick = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    ctxMenu(r.left + r.width / 2, r.bottom + 4, [
      { id: 'zin', icon: 'zoomin', label: 'تكبير', key: 'Ctrl +', run: () => zoomBy(1.25) },
      { id: 'zout', icon: 'zoomout', label: 'تصغير', key: 'Ctrl −', run: () => zoomBy(0.8) },
      { id: 'fit', icon: 'fit', label: 'ملاءمة', key: 'Ctrl 0', run: fitView },
    ], { testid: 'zoommenu' });
  };
  $('#btn-replay').onclick = replaySel;
  $('#btn-select').onclick = () => { if (app.multiSel) exitMulti(); else if (app.selected) select(null); };
  $('#iso-ok').onclick = () => okIso();
  $('#iso-x').onclick = () => cancelIso();
  app.preview.onTime((t, playing) => {
    const pb = $('#btn-play');
    const want = playing ? 'pause' : 'play';
    if (pb.dataset.icon !== want) { pb.dataset.icon = want; hydrateIcons(pb.parentElement); }
  });
  const sync = () => { $('#btn-undo').disabled = !app.history.canUndo; $('#btn-redo').disabled = !app.history.canRedo; };
  on(sync);
  sync();
}

// ⟲ إعادة تشغيل المحدد (بدل اليد في برامج الزمن)
function replaySel() {
  const s = app.selected;
  const o = findSelected();
  if (s?.type === 'clip' && o) { const it = layout(P()).items.find((x) => x.clip.id === o.id); if (it) return playRange(it.start, it.end); }
  if (o && s.type === 'audio') { const it = layerSets.music().find((x) => x.id === o.id); if (it) return playRange(it.start, it.end); }
  if (o && o.start != null) return playRange(o.start, o.end);
  const it = layout(P()).items.find((x) => app.preview.time >= x.start && app.preview.time < x.end);
  if (it) playRange(it.start, it.end); else playRange(0, layout(P()).duration);
}

// ———— التبويب: الطبقات المعروضة ————
const LANE = {
  text: { color: '#4CD964', label: (t) => (t.text || '').split('\n')[0].slice(0, 16), name: (t) => t.text },
  stickers: { color: '#FF8A3D', label: (o) => (o.kind === 'emoji' ? o.content : null), name: (o) => (o.kind === 'cartoon' ? CARTOONS[o.content]?.label : o.kind) },
  effects: { color: '#F5C542', label: null, name: (o) => o.label || FXLIB[o.content]?.label || '' },
  music: { color: '#5AC8FA', label: (a) => { const s = h('span.ln-ic'); s.innerHTML = icon(a.raw.kind === 'voice' ? 'mic' : a.raw.kind === 'sfx' ? 'sfx' : 'music', 12); return s; }, name: (a) => a.raw.kind },
};
function applyTab(tab = currentTab()) {
  const lane = tab !== 'clip';
  document.body.classList.toggle('lane-on', lane);
  document.body.dataset.tab = tab;
  document.documentElement.style.setProperty('--prog', TABS.find((t) => t.id === tab)?.color || '#F7A55C');
  if (!lane) return;
  const type = typeOfTab(tab);
  const L = LANE[tab];
  setLane({
    color: L.color, label: L.label, name: L.name,
    items: () => layerSets[tab](),
    selId: () => (app.selected?.type === type ? app.selected.id : null),
    select: (it) => {
      if (app.multiSel) return toggleMulti(it.id);
      select(type, it.id);
      const t = app.preview.time;
      if (t < it.start || t >= it.end) app.preview.seek(it.start + Math.min(0.3, (it.end - it.start) / 2));
    },
    onLong: (it) => (app.multiSel ? toggleMulti(it.id) : enterMulti(type, it.id)),
    onTap: (it) => { if (tab === 'text') window.__textWin?.(it); },
    add: () => {
      if (tab === 'text') return openTextWin(null);
      if (tab === 'stickers') return runTool('sticker');
      if (tab === 'effects') return runTool(lastFx || 'fx_real');
      if (tab === 'music') { const before = ids('music'); return Promise.resolve(runTool('music')).then(() => newOf('music', before)); }
    },
  });
}
let lastFx = null;
const ids = (tab) => new Set((layerSets[tab]?.() || []).map((x) => x.id));
function newOf(tab, before) {
  const nu = (layerSets[tab]?.() || []).filter((x) => !before.has(x.id));
  if (nu.length) { const it = nu[nu.length - 1]; select(typeOfTab(tab), it.id); markPending(it.id); }
}
// كل عنصر جديد يُنشأ من أداة (ملصق، تأثير…) يصبح «معلّقًا»: «إضافة» تبدأ توقيته من المؤشر
let isoBefore = null;
document.addEventListener('iso', (e) => {
  const tab = currentTab();
  if (e.detail) { isoBefore = tab !== 'clip' ? { tab, ids: ids(tab) } : null; if (String(e.detail).startsWith('fx_')) lastFx = e.detail; return; }
  const b = isoBefore;
  isoBefore = null;
  // بعد ✕ يُسترجع المشروع بعد الإغلاق مباشرة، فننتظر لحظة
  if (b && b.tab === tab) setTimeout(() => newOf(tab, b.ids), 0);
});

// ———— التحديد المتعدد (§9): ضغط مطوّل على مصغّرة طبقة، ثم لمس طبقات أخرى ————
export function enterMulti(type, id) {
  if (isoOpen()) closeIso(true);
  app.multiType = type;
  app.multiSel = new Set(id ? [id] : []);
  if (type === 'clip') app.multi = app.multiSel;
  select(null);
  renderMulti();
  document.dispatchEvent(new CustomEvent('multi'));
}
function toggleMulti(id) {
  if (!app.multiSel) return;
  app.multiSel.has(id) ? app.multiSel.delete(id) : app.multiSel.add(id);
  renderMulti();
  document.dispatchEvent(new CustomEvent('multi'));
  emit('live');
}
export function exitMulti() {
  if (!app.multiSel) return;
  app.multiSel = null; app.multiType = null; app.multi = null;
  document.body.classList.remove('multi-on');
  renderToolbar();
  document.dispatchEvent(new CustomEvent('multi'));
  emit('select');
}
const multiList = () => {
  const t = app.multiType;
  const ids = app.multiSel;
  if (t === 'clip') return P().clips.filter((c) => ids.has(c.id));
  if (t === 'audio') return P().audio.filter((a) => ids.has(a.id));
  return (t === 'text' ? P().texts : P().overlays).filter((x) => ids.has(x.id));
};
function multiCmds() {
  const t = app.multiType;
  const key = { clip: 'clips', text: 'texts', overlay: 'overlays', audio: 'audio' }[t];
  const all = () => { const tab = currentTab(); const list = t === 'clip' ? P().clips : t === 'audio' ? P().audio : layerSets[tab](); list.forEach((x) => app.multiSel.add(x.id)); renderMulti(); document.dispatchEvent(new CustomEvent('multi')); emit('live'); };
  const del = () => { const ids = new Set(app.multiSel); edit('حذف المحدد', (p) => { if (t === 'clip') ids.forEach((id) => E.removeClip(p, id)); else p[key] = p[key].filter((x) => !ids.has(x.id)); }); exitMulti(); };
  const dup = () => { const ids = new Set(app.multiSel); edit('نسخ المحدد', (p) => { if (t === 'clip') [...ids].forEach((id) => E.duplicateClip(p, id)); else p[key].filter((x) => ids.has(x.id)).forEach((x) => { const c = clone(x); c.id = uid(t === 'text' ? 'txt' : t === 'audio' ? 'aud' : 'ov'); p[key].push(c); }); }); };
  const each = (label, fn) => () => edit(label, () => multiList().forEach(fn));
  const align = (label, fn) => each(label, fn);
  const cmds = [
    ['close', 'خروج', exitMulti],
    ['selectall', 'الكل', all],
    ['copy', 'نسخ', dup],
    ['delete', 'حذف', del],
  ];
  if (t === 'clip') cmds.push(
    ['mute', 'كتم', each('كتم المحدد', (c) => { if (c.type === 'video') c.muted = true; })],
    ['volume', 'صوت', each('صوت المحدد', (c) => { c.muted = false; })],
    ['transition', 'انتقال', () => edit('انتقال للمحدد', (p) => p.clips.forEach((c, i) => { if (app.multiSel.has(c.id) && i < p.clips.length - 1) c.transition = { type: 'fade', dur: 0.6 }; }))]);
  else {
    cmds.push(['eyeoff', 'إخفاء', each('إخفاء', (x) => { x.hidden = !x.hidden; })]);
    if (t === 'text' || t === 'overlay') cmds.push(
      ['alignr', 'يمين', align('محاذاة', (x) => { x.x = Math.max(...multiList().map((y) => y.x)); })],
      ['alignc', 'وسط', align('محاذاة', (x) => { x.x = 0.5; })],
      ['alignl', 'يسار', align('محاذاة', (x) => { x.x = Math.min(...multiList().map((y) => y.x)); })],
      ['vtop', 'أعلى', align('محاذاة', (x) => { x.y = Math.min(...multiList().map((y) => y.y)); })],
      ['vbot', 'أسفل', align('محاذاة', (x) => { x.y = Math.max(...multiList().map((y) => y.y)); })],
      ['distribute', 'توزيع', () => { const l = multiList().sort((a, b) => a.y - b.y); if (l.length < 3) return; const a = l[0].y, b = l[l.length - 1].y; edit('توزيع', () => l.forEach((x, i) => { x.y = a + ((b - a) * i) / (l.length - 1); })); }],
      ['clock', 'توقيت', () => { const l = multiList(); if (!l.length) return; const s = Math.min(...l.map((x) => x.start)), e = Math.max(...l.map((x) => x.end)); edit('توقيت موحد', () => l.forEach((x) => { x.start = s; x.end = e; })); }]);
    if (t === 'text') cmds.push(['merge', 'دمج', () => {
      const l = multiList().sort((a, b) => a.y - b.y);
      if (l.length < 2) return;
      const ids = new Set(l.slice(1).map((x) => x.id));
      edit('دمج النصوص', (p) => { const first = p.texts.find((x) => x.id === l[0].id); first.text = l.map((x) => x.text).join('\n'); first.start = Math.min(...l.map((x) => x.start)); first.end = Math.max(...l.map((x) => x.end)); p.texts = p.texts.filter((x) => !ids.has(x.id)); });
      const id = l[0].id; exitMulti(); select('text', id);
    }]);
  }
  return cmds;
}
function renderMulti() {
  if (!app.multiSel) return;
  document.body.classList.add('multi-on');
  const bar = $('#toolbar');
  bar.replaceChildren(h('span.mcount', {}, String(app.multiSel.size)), ...multiCmds().map(([ic, label, run]) => ibtn(ic, label, run, { cls: 'tool', testid: 'multi-' + ic })));
  paintLane();
}

// ———— الحافظة والقائمة السياقية ————
let clip = null;
function copySel() {
  const s = app.selected, o = findSelected();
  if (!s || !o) return;
  clip = { type: s.type, data: clone(o) };
  flash('⧉');
}
function pasteClip() {
  if (!clip) return;
  const t = app.preview.time;
  const c = clone(clip.data);
  if (clip.type === 'clip') {
    const sel = app.selected?.type === 'clip' ? P().clips.findIndex((x) => x.id === app.selected.id) : P().clips.length - 1;
    c.id = uid('clip');
    edit('لصق', (p) => p.clips.splice(sel + 1, 0, c));
    select('clip', c.id);
    return;
  }
  const key = { text: 'texts', overlay: 'overlays', audio: 'audio' }[clip.type];
  c.id = uid(clip.type === 'text' ? 'txt' : clip.type === 'audio' ? 'aud' : 'ov');
  if (clip.type === 'audio') c.start = t;
  else { const d = c.end - c.start; c.start = t; c.end = t + d; }
  edit('لصق', (p) => p[key].push(c));
  select(clip.type, c.id);
}
export function deleteSel() {
  const s = app.selected;
  if (!s) return;
  if (s.type === 'clip') { edit('حذف', (p) => E.removeClip(p, s.id)); select(null); return; }
  const key = { text: 'texts', overlay: 'overlays', audio: 'audio' }[s.type];
  edit('حذف', (p) => { p[key] = p[key].filter((x) => x.id !== s.id); });
  select(null);
}
export function duplicateSel() {
  const s = app.selected, o = findSelected();
  if (!s || !o) return;
  if (s.type === 'clip') { const n = edit('تكرار', (p) => E.duplicateClip(p, s.id)); if (n) select('clip', n.id); return; }
  const key = { text: 'texts', overlay: 'overlays', audio: 'audio' }[s.type];
  const c = clone(o); c.id = uid(s.type === 'text' ? 'txt' : s.type === 'audio' ? 'aud' : 'ov');
  if (c.x != null) { c.x = Math.min(1, c.x + 0.04); c.y = Math.min(1, c.y + 0.04); }
  edit('تكرار', (p) => p[key].push(c));
  select(s.type, c.id);
}
function mainMenuItems() {
  const s = app.selected, o = findSelected();
  const tab = currentTab();
  const items = [
    { id: 'all', icon: 'selectall', label: 'الكل', key: 'Ctrl+A', run: () => enterMultiAll(tab) },
    { id: 'copy', icon: 'copy', label: 'نسخ', key: 'Ctrl+C', disabled: !o, run: copySel },
    { id: 'paste', icon: 'paste', label: 'لصق', key: 'Ctrl+V', disabled: !clip, run: pasteClip },
    { id: 'delete', icon: 'delete', label: 'حذف', key: 'Delete', disabled: !o, danger: true, run: deleteSel },
  ];
  if (o) {
    items.push('-', { id: 'dup', icon: 'duplicate', label: 'تكرار', key: 'Ctrl+D', run: duplicateSel });
    if (s.type === 'clip') items.push({ id: 'split', icon: 'split', label: 'تقسيم', key: 'S', run: doSplit }, { id: 'replace', icon: 'replace', label: 'استبدال', run: doReplace });
    else {
      const key = { text: 'texts', overlay: 'overlays', audio: 'audio' }[s.type];
      const find = (p) => p[key].find((x) => x.id === o.id);
      items.push(
        { id: 'hide', icon: o.hidden ? 'eye' : 'eyeoff', label: o.hidden ? 'إظهار' : 'إخفاء', run: () => edit('إخفاء', (p) => { const x = find(p); x.hidden = !x.hidden; }) },
        { id: 'lock', icon: o.locked ? 'unlock' : 'lock', label: o.locked ? 'فتح' : 'قفل', run: () => edit('قفل', (p) => { const x = find(p); x.locked = !x.locked; }) });
      if (s.type !== 'audio') {
        const move = (d) => edit('ترتيب', (p) => { const a = p[key], i = a.findIndex((x) => x.id === o.id), j = d === 'top' ? a.length - 1 : d === 'bottom' ? 0 : i + d; if (i < 0 || j < 0 || j >= a.length || i === j) return; const [x] = a.splice(i, 1); a.splice(j, 0, x); });
        items.push({ id: 'full', icon: 'expand', label: 'كامل', run: () => edit('طوال الفيديو', (p) => { const x = find(p); x.start = 0; x.end = layout(p).duration; }) });
        items.push({ id: 'up', icon: 'up', label: 'للأمام', run: () => move(1) }, { id: 'down', icon: 'down', label: 'للخلف', run: () => move(-1) }, { id: 'top', icon: 'totop', label: 'الأعلى', run: () => move('top') }, { id: 'bottom', icon: 'tobottom', label: 'الأسفل', run: () => move('bottom') });
      }
    }
    items.push({ id: 'replay', icon: 'replay', label: 'إعادة', run: replaySel });
  }
  return items;
}
function enterMultiAll(tab) {
  const type = typeOfTab(tab);
  enterMulti(type, null);
  const list = type === 'clip' ? P().clips : type === 'audio' ? P().audio : layerSets[tab]();
  list.forEach((x) => app.multiSel.add(x.id));
  renderMulti();
  document.dispatchEvent(new CustomEvent('multi'));
}
export function showContext(x, y) {
  if (document.body.classList.contains('at-home')) return;
  if (isoOpen()) {
    const cmds = isoCmds();
    ctxMenu(x, y, cmds.map((c, i) => ({ id: c.id, icon: c.icon, label: c.label, on: c.on?.(), disabled: c.disabled?.(), run: () => pickCmd(i) })), { testid: 'ctxmenu' });
    return;
  }
  ctxMenu(x, y, mainMenuItems(), { testid: 'ctxmenu' });
}

// ———— الإيماءات (§4) ————
function installGestures() {
  const st = $('#stage');
  const pts = new Map();
  let g = null, lp = 0;
  st.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 1) {
      g = { t0: performance.now(), max: 1, moved: false, start: new Map(pts) };
      clearTimeout(lp);
      const x = e.clientX, y = e.clientY;
      lp = setTimeout(() => { if (g && !g.moved && g.max === 1 && pts.size === 1 && app.settings.gestures !== false) { g.long = true; navigator.vibrate?.(12); showContext(x, y); } }, 520);
    } else if (g) {
      g.max = Math.max(g.max, pts.size);
      g.start.set(e.pointerId, { x: e.clientX, y: e.clientY });
      clearTimeout(lp);
    }
  }, true);
  st.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId) || !g) return;
    const s = g.start.get(e.pointerId);
    if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > 12) { g.moved = true; clearTimeout(lp); }
  }, true);
  const up = (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (pts.size || !g) return;
    clearTimeout(lp);
    const d = performance.now() - g.t0;
    const n = g.max, ok = !g.moved && d < 300 && app.settings.gestures !== false;
    g = null;
    if (ok && n === 2) doUndo();
    else if (ok && n === 3) doRedo();
  };
  st.addEventListener('pointerup', up, true);
  st.addEventListener('pointercancel', (e) => { pts.delete(e.pointerId); if (!pts.size) { g = null; clearTimeout(lp); } }, true);
  // الزر الأيمن في اللابتوب
  st.addEventListener('contextmenu', (e) => { e.preventDefault(); if (uiMode() === 'laptop' || e.pointerType === 'mouse' || !('ontouchstart' in window)) showContext(e.clientX, e.clientY); });
}

// ———— «تأطير»: إصبع يسحب المقطع داخل الإطار، وإصبعان يكبّرانه ويديرانه ————
function installFraming() {
  const st = $('#stage');
  const pts = new Map();
  let g = null;
  const clipNow = () => P().clips.find((c) => c.id === window.__framing);
  const frame = () => $('#preview').getBoundingClientRect();
  const start = () => {
    const c = clipNow(); if (!c) return;
    const f = framingOf(c);
    const v = [...pts.values()];
    g = { f0: { ...f }, v0: v.map((p) => ({ ...p })), n: v.length };
    if (v.length >= 2) { g.d0 = Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y); g.a0 = Math.atan2(v[1].y - v[0].y, v[1].x - v[0].x); g.m0 = { x: (v[0].x + v[1].x) / 2, y: (v[0].y + v[1].y) / 2 }; }
  };
  st.addEventListener('pointerdown', (e) => {
    if (!window.__framing) return;
    e.stopPropagation(); e.preventDefault();
    st.setPointerCapture?.(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    start();
  }, true);
  st.addEventListener('pointermove', (e) => {
    if (!window.__framing || !pts.has(e.pointerId) || !g) return;
    e.stopPropagation();
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const c = clipNow(); if (!c) return;
    const f = framingOf(c), r = frame(), v = [...pts.values()];
    if (v.length >= 2 && g.d0) {
      const d = Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y);
      f.s = Math.max(1, Math.min(4, g.f0.s * d / g.d0));
      let rr = g.f0.r + ((Math.atan2(v[1].y - v[0].y, v[1].x - v[0].x) - g.a0) * 180) / Math.PI;
      rr = Math.max(-45, Math.min(45, rr));
      f.r = Math.abs(rr) < 1.5 ? 0 : Math.round(rr * 2) / 2;
      const m = { x: (v[0].x + v[1].x) / 2, y: (v[0].y + v[1].y) / 2 };
      f.x = g.f0.x + (m.x - g.m0.x) / r.width;
      f.y = g.f0.y + (m.y - g.m0.y) / r.height;
    } else {
      f.x = g.f0.x + (v[0].x - g.v0[0].x) / r.width;
      f.y = g.f0.y + (v[0].y - g.v0[0].y) / r.height;
    }
    const lim = (f.s - 1) / 2 + 0.5;
    f.x = Math.max(-lim, Math.min(lim, f.x));
    f.y = Math.max(-lim, Math.min(lim, f.y));
    live();
  }, true);
  const up = (e) => {
    if (!window.__framing || !pts.has(e.pointerId)) return;
    e.stopPropagation();
    pts.delete(e.pointerId);
    if (pts.size) start(); else { g = null; commit('تأطير'); refreshIso(); }
  };
  st.addEventListener('pointerup', up, true);
  st.addEventListener('pointercancel', up, true);
  document.addEventListener('iso', () => {
    const t = isoTool();
    window.__framing = t?.framing ? app.selected?.id || null : null;
    document.body.classList.toggle('framing', !!window.__framing);
  });
}

// ———— نافذة النص (الرسالة 4، §2): ملتصقة بأعلى لوحة المفاتيح، بالخط المختار، ✓ و✕ أسفلها ————
let tw = null;
function keyboardHeight() {
  const vk = navigator.virtualKeyboard?.boundingRect?.height || 0;
  const vv = window.visualViewport;
  const byVV = vv ? Math.max(0, innerHeight - vv.height - vv.offsetTop) : 0;
  return Math.max(vk, byVV);
}
export function openTextWin(target, { field = 'text', font = null, isNew = false } = {}) {
  closeTextWin();
  if (isoOpen()) closeIso(true);
  let t = target;
  const mark = markPoint();
  if (!t) {
    t = newText({ text: '', start: app.preview.time, end: Math.min(Math.max(layout(P()).duration, app.preview.time + 0.5), app.preview.time + 3) });
    P().texts.push(t);
    select('text', t.id);
    isNew = true;
    live();
  }
  const ta = h('textarea.twta', { dir: 'rtl', rows: 1, spellcheck: false, 'aria-label': 'النص', enterkeyhint: 'enter', 'data-testid': 'textwin-input' });
  ta.value = t[field] || '';
  const grow = () => {
    ta.style.height = 'auto';
    const cs = getComputedStyle(ta);
    const lh = parseFloat(cs.lineHeight) || 30;
    const pad = (parseFloat(cs.paddingTop) || 0) * 2;
    ta.style.height = `${Math.min(ta.scrollHeight, lh * 4 + pad)}px`;
  };
  ta.addEventListener('input', () => { t[field] = ta.value; live(); grow(); });
  const ok = () => {
    closeTextWin();
    if (field === 'text' && !ta.value.trim()) { edit('حذف النص', (p) => { p.texts = p.texts.filter((x) => x.id !== t.id); }); select(null); return; }
    commit(isNew ? 'إضافة نص' : 'تعديل النص');
    if (isNew && field === 'text') markPending(t.id);
  };
  const no = () => { closeTextWin(); if (isNew) { P().texts = P().texts.filter((x) => x.id !== t.id); select(null); live(); } rollbackTo(mark); emit('project'); };
  const el = h('div.textwin', { role: 'dialog', 'aria-label': 'النص', 'data-testid': 'textwin' }, ta,
    h('div.twbar', {}, ibtn('close', 'إلغاء', no, { cls: 'twno', testid: 'textwin-cancel' }), h('span.tb-sp'), ibtn('check', 'تم', ok, { cls: 'twok', testid: 'textwin-ok' })));
  const place = () => { el.style.bottom = `${keyboardHeight()}px`; };
  const vv = window.visualViewport;
  vv?.addEventListener('resize', place);
  vv?.addEventListener('scroll', place);
  navigator.virtualKeyboard?.addEventListener?.('geometrychange', place);
  document.body.append(el);
  document.body.classList.add('textwin-open');
  tw = { el, ok, no, off: () => { vv?.removeEventListener('resize', place); vv?.removeEventListener('scroll', place); navigator.virtualKeyboard?.removeEventListener?.('geometrychange', place); } };
  place();
  const fam = font || t.font || 'Cairo';
  ta.style.fontFamily = `"${fam}", Cairo, sans-serif`;
  ta.style.fontWeight = t.bold ? 700 : 400;
  ensureFont(fam).then(grow).catch(() => {});
  grow();
  ta.focus();
  ta.setSelectionRange(ta.value.length, ta.value.length);
}
export function closeTextWin() {
  if (!tw) return;
  const c = tw; tw = null;
  c.off();
  c.el.querySelector('textarea')?.blur();
  c.el.remove();
  document.body.classList.remove('textwin-open');
}

// ———— حفظ باسم: الاسم والصيغة ————
export function saveAs() {
  const name = h('input.inp', { value: P().name, dir: 'rtl', 'aria-label': 'الاسم', 'data-testid': 'saveas-name' });
  let fmt = 'mp4';
  const fmts = [['mp4', 'MP4'], ['png', 'PNG'], ['mashhad', 'مشروع']];
  const chips = h('div.chips.fmtchips', {}, ...fmts.map(([k, l]) => h('button.chip' + (k === fmt ? '.on' : ''), { type: 'button', 'data-fmt': k, onclick: (e) => { fmt = k; chips.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === e.currentTarget)); } }, l)));
  const go = h('button.btn.pri', { type: 'button', 'data-testid': 'saveas-go', onclick: async () => {
    const n = name.value.trim() || P().name;
    if (n !== P().name) edit('الاسم', (p) => { p.name = n; });
    await saveNow();
    closeModal();
    if (fmt === 'mp4') { const m = await import('./panels/export.js'); m.openExport(); }
    else if (fmt === 'png') { $('#preview').toBlob((b) => b && download(b, n + '.png'), 'image/png'); }
    else { const c = clone(P()); delete c.thumb; download(new Blob([JSON.stringify({ mashhad: 1, project: c })], { type: 'application/json' }), n + '.mashhad'); }
  } }, 'حفظ');
  modal('حفظ باسم', h('div', {}, name, chips, h('div.row', {}, go)));
}

export function installKModel() {
  installTopbar();
  installGestures();
  installFraming();
  setShellHooks({ saveAs, cancelIso });
  onTab((t) => {
    if (isoOpen()) closeIso(true);
    exitMulti();
    const s = app.selected;
    if (s && typeOfTab(t) !== s.type) select(null);
    applyTab(t);
  });
  applyTab();
  on((w) => { if (w === 'select' && app.multiSel) renderMulti(); if ((w === 'project' || w === 'select') && isoOpen()) refreshIso(); });
  document.addEventListener('iso', (e) => { if (!e.detail) { ghostOff(); renderToolbar(); if (app.multiSel) renderMulti(); } });
  window.__textWin = (t) => openTextWin(t || null);
  window.__bubbleWin = (o) => openTextWin(o, { field: 'text', font: 'Cairo' });
  window.__kmodel = { enterMulti, exitMulti, showContext, openTextWin, doUndo, doRedo, saveAs, runTool, setTab };
  // صف الطبقات للمقاطع: ضغط مطوّل على البطاقة = تحديد متعدد
  document.addEventListener('cardlong', (e) => { if (app.multiSel) toggleMulti(e.detail); else enterMulti('clip', e.detail); });
}
