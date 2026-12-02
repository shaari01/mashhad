// واجهتا التابلت واللابتوب (الإصدار 2، المرحلة 5).
// التابلت (مثل Procreate): التبويبات في الأعلى، وأدوات التبويب في عمود جانبي ظاهر دائمًا، ولوحة «الطبقات والخصائص»
//   في الجانب الآخر تُطوى وتُفتح بلمسة، والخط الزمني متعدد المسارات أسفل المعاينة.
// اللابتوب (مثل برامج المونتاج المكتبية): قائمة نصية كاملة، ومكتبة الوسائط، وتبويبات المشاريع المفتوحة، ولوحة الخصائص
//   بقيم رقمية، والطبقات، والتاريخ، والخط الزمني بعرض كامل، وشريط الحالة بأدوات التكبير، والزر الأيمن، واختصارات قابلة للتغيير.
import { app, on, emit, edit, commit, live, select, findSelected, undo, redo, saveNow, loadProject, targetClip } from '../app.js';
import { layout, fmtTime, clipDuration, sourceTime, clamp } from '../core/timeline.js';
import * as E from '../core/edits.js';
import { outputSize } from '../engine/render.js';
import * as db from '../storage/db.js';
import * as lib from '../media/library.js';
import { $, h, toast, sheetId, closeSheet } from './dom.js';
import { icon, hydrateIcons } from './icons.js';
import { TABS, allTools, setTab, currentTab } from './tools.js';
import { uiMode, popMenu, popMenuAt, closeMenu, menuOpen, layerItems, layerTitle, startNew, openFile, showHome, setZoom, zoomBy, fitView, setZoomPct, zoomPct, togglePan } from './shell.js';
import { renderTimeline, tlZoom } from './timeline.js';
import { keyLabel, keyOf, pretty, setKeyHandlers, openKeys, handleKey } from './keys.js';

let hooks = {};
export function setDeskHooks(x) { hooks = { ...hooks, ...x }; }
const runTool = (id) => allTools().find((t) => t.id === id)?.run();
const wide = () => uiMode() !== 'mobile';
const laptop = () => uiMode() === 'laptop';

// ———— حفظ ترتيب اللوحات (العرض، والطيّ) ————
const PREF_KEY = 'mashhad.desk';
let prefs = { panel: 340, media: 210, tlh: 240, closed: {}, sideClosed: false };
try { prefs = { ...prefs, ...JSON.parse(localStorage.getItem(PREF_KEY) || '{}') }; } catch {}
const savePrefs = () => { try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch {} };
function applyPrefs() {
  const r = document.documentElement.style;
  r.setProperty('--panel', prefs.panel + 'px');
  r.setProperty('--media', prefs.media + 'px');
  r.setProperty('--tlh', prefs.tlh + 'px');
  document.body.classList.toggle('side-closed', !!prefs.sideClosed && uiMode() === 'tablet');
}

// ———— نقطتا البداية والنهاية (I و O) ————
function markAt(which) {
  const t = app.preview.time;
  const s = app.selected;
  const o = s && ['text', 'overlay'].includes(s.type) ? findSelected() : null;
  if (o) {
    edit(which === 'in' ? 'بداية عند المؤشر' : 'نهاية عند المؤشر', () => {
      if (which === 'in') { const d = o.end - o.start; o.start = Math.max(0, t); if (o.end <= o.start + 0.2) o.end = o.start + d; }
      else o.end = Math.max(o.start + 0.2, t);
    });
    return toast(which === 'in' ? 'يبدأ العنصر الآن من المؤشر' : 'ينتهي العنصر الآن عند المؤشر');
  }
  const lay = layout(app.project);
  const c = targetClip();
  const it = c && lay.items.find((x) => x.clip.id === c.id);
  if (!it || t <= it.start + 0.05 || t >= it.end - 0.05) return toast('ضع المؤشر داخل المقطع');
  const local = t - it.start;
  const ok = edit(which === 'in' ? 'قص البداية' : 'قص النهاية', (p) => {
    const { clip } = E.findClip(p, c.id);
    if (clip.type === 'image' || clip.type === 'freeze') { clip.duration = which === 'in' ? clipDuration(clip) - local : local; return true; }
    if (clip.reverse) return false;
    const src = sourceTime(clip, local);
    return which === 'in' ? E.trimClip(p, c.id, src, clip.out) : E.trimClip(p, c.id, clip.in, src);
  });
  if (ok === false) return toast('عطّل «عكس» أولًا لقص هذا المقطع بالمؤشر');
  if (which === 'in') app.preview.seek(it.start);
  toast(which === 'in' ? 'قُصّت بداية المقطع عند المؤشر' : 'قُصّت نهاية المقطع عند المؤشر');
}

// ———— قائمة الزر الأيمن حسب ما تحت المؤشر ————
function clipItems(clip) {
  return [
    ['أدوات المقطع', 'scissors', () => { setTab('clip'); hooks.openClip?.(); }],
    ['تقسيم عند المؤشر', 'split', () => runTool('split'), '', keyLabel('split')],
    ['بداية المقطع هنا', 'trim', () => markAt('in'), '', keyLabel('markIn')],
    ['نهاية المقطع هنا', 'trim', () => markAt('out'), '', keyLabel('markOut')],
    '-',
    ['تكرار', 'copy', () => runTool('copy'), '', keyLabel('duplicate')],
    [clip.muted ? 'إعادة الصوت' : 'كتم الصوت', 'mute', () => runTool('mute')],
    ['السرعة', 'speed', () => runTool('speed')],
    ['الانتقال', 'transition', () => runTool('transition')],
    ['استبدال', 'replace', () => runTool('replace')],
    '-',
    ['حذف', 'delete', () => runTool('delete'), 'danger', keyLabel('delete')],
  ];
}
function audioItems(a) {
  return [
    ['ضبط الصوت', 'audioset', () => hooks.openAudio?.(a)],
    ['حذف', 'delete', () => { edit('حذف صوت', (p) => { p.audio = p.audio.filter((x) => x.id !== a.id); }); select(null); }, 'danger', keyLabel('delete')],
  ];
}
function generalItems() {
  return [
    ['إضافة مقاطع وصور', 'add', () => hooks.addMedia?.(), '', keyLabel('add')],
    ['نص جديد', 'text', () => { select(null); runTool('text'); }, '', keyLabel('text')],
    ['ملصق', 'sticker', () => { select(null); runTool('sticker'); }],
    ['تأثير', 'star', () => { select(null); runTool('effects'); }],
    ['موسيقى', 'music', () => runTool('music')],
    '-',
    ['تقسيم عند المؤشر', 'split', () => runTool('split'), '', keyLabel('split')],
    ['ملاءمة الشاشة', 'expand', fitView, '', keyLabel('fit')],
  ];
}
export function contextMenu(e, type, obj) {
  if (!obj) return popMenuAt(e.clientX, e.clientY, generalItems());
  const items = type === 'clip' ? clipItems(obj) : type === 'audio' ? audioItems(obj)
    : [['خصائص العنصر', 'settings', () => (type === 'text' ? hooks.openText : hooks.openOverlay)?.(obj)],
      ['بداية العنصر هنا', 'trim', () => markAt('in'), '', keyLabel('markIn')],
      ['نهاية العنصر هنا', 'trim', () => markAt('out'), '', keyLabel('markOut')], '-',
      ...layerItems(type, obj).filter((x) => x[0] !== 'إضافة')];
  popMenuAt(e.clientX, e.clientY, items);
}

// ———— القائمة النصية العلوية (اللابتوب) ————
function menus() {
  const tools = allTools();
  const toolMenu = (g) => tools.filter((t) => t.group === g && !t.hidden?.()).map((t) => [t.label, t.icon, () => { setTab(g); t.run(); }, '', toolKey(t.id)]);
  return [
    ['ملف', [
      ['مشروع جديد', 'plus', () => startNew()],
      ['فتح ملف…', 'folder', () => openFile()],
      ['حفظ', 'check', () => saveNow().then(() => toast('حُفظ')), '', keyLabel('save')],
      ['تصدير الفيديو', 'export', () => hooks.openExport?.(), '', keyLabel('export')],
      '-',
      ['الشاشة الأم', 'cards', () => showHome()],
      ['الإعدادات', 'settings', () => hooks.openSettings?.()],
    ]],
    ['تحرير', [
      ['تراجع', 'undo', () => { const l = undo(); if (l != null) toast('تراجع: ' + l); }, '', keyLabel('undo')],
      ['تقدّم', 'redo', () => { const l = redo(); if (l != null) toast('تقدّم: ' + l); }, '', keyLabel('redo')],
      '-',
      ['تقسيم عند المؤشر', 'split', () => runTool('split'), '', keyLabel('split')],
      ['بداية العنصر عند المؤشر', 'trim', () => markAt('in'), '', keyLabel('markIn')],
      ['نهاية العنصر عند المؤشر', 'trim', () => markAt('out'), '', keyLabel('markOut')],
      ['تكرار', 'copy', () => hooks.duplicate?.(), '', keyLabel('duplicate')],
      ['حذف المحدد', 'delete', () => hooks.deleteSel?.(), 'danger', keyLabel('delete')],
      '-',
      ['اختصارات لوحة المفاتيح', 'keyboard', openKeys, '', keyLabel('keys')],
    ]],
    ['عرض', [
      ['تكبير المعاينة', 'plus', () => zoomBy(1.25), '', keyLabel('zoomIn')],
      ['تصغير المعاينة', 'minus', () => zoomBy(0.8), '', keyLabel('zoomOut')],
      ['ملاءمة الشاشة', 'expand', fitView, '', keyLabel('fit')],
      ['100%', 'zoom', () => setZoomPct(100), '', keyLabel('actual')],
      ['اليد (تحريك المعاينة)', 'hand', togglePan],
      '-',
      ['الخط الزمني أو البطاقات', 'timeline', () => $('#btn-mode').click(), '', keyLabel('mode')],
      ['تكبير الخط الزمني', 'plus', () => tlZoom(1.5), '', keyLabel('tlIn')],
      ['تصغير الخط الزمني', 'minus', () => tlZoom(1 / 1.5), '', keyLabel('tlOut')],
      ['ملء الشاشة', 'expand', () => $('#btn-fullscreen').click()],
      '-',
      ['واجهة التابلت', 'layers', () => hooks.setUI?.('tablet')],
      ['واجهة الجوال', 'layers', () => hooks.setUI?.('mobile')],
      ['الواجهة التلقائية', 'layers', () => hooks.setUI?.('auto')],
    ]],
    ...TABS.map((t) => [t.label, toolMenu(t.id)]),
    ['مساعدة', [
      ['دليل الأدوات', 'help', () => hooks.openGuide?.(), '', keyLabel('guide')],
      ['اختصارات لوحة المفاتيح', 'keyboard', openKeys, '', keyLabel('keys')],
    ]],
  ];
}
const TOOLKEY = { split: 'split', delete: 'delete', copy: 'duplicate', add: 'add', text: 'text' };
export const toolKey = (id) => (TOOLKEY[id] ? keyLabel(TOOLKEY[id]) : id === 'trim' ? keyLabel(['markIn', 'markOut']) : '');

function renderMenubar() {
  const bar = $('#menubar');
  bar.innerHTML = '';
  let openIdx = -1;
  menus().forEach(([label, items], i) => {
    const b = h('button.mbar-btn', { type: 'button', 'data-menu': label }, label);
    const show = () => { closeMenu(); openIdx = i; b.classList.add('on'); const m = popMenu(b, items); const close0 = m._close; m._close = () => { close0(); b.classList.remove('on'); if (openIdx === i) openIdx = -1; }; hydrateIcons(m); };
    b.onclick = () => (openIdx === i && menuOpen() ? closeMenu() : show());
    b.onpointerenter = () => { if (menuOpen() && openIdx !== -1 && openIdx !== i) show(); };
    bar.append(b);
  });
  bar.append(h('span.mbar-name', {}, app.project.name || ''));
}

// ———— اللوحة الجانبية: الخصائص، والطبقات، والتاريخ ————
function section(id, title, ic, content, extra = null) {
  const closed = !!prefs.closed[id];
  const sec = h('section.psec' + (closed ? '.closed' : ''), { 'data-sec': id });
  const head = h('button.psec-head', { type: 'button', 'aria-expanded': closed ? 'false' : 'true', onclick: () => { prefs.closed[id] = !prefs.closed[id]; savePrefs(); sec.classList.toggle('closed'); head.setAttribute('aria-expanded', prefs.closed[id] ? 'false' : 'true'); } });
  head.innerHTML = icon(ic, 16);
  head.append(h('span', {}, title));
  sec.append(h('div.psec-bar', {}, head, extra), h('div.psec-body', {}, content));
  return sec;
}

function num(label, value, { min = -1e9, max = 1e9, step = 1, unit = '', onset }) {
  const inp = h('input.pnum', { type: 'number', value: +(+value).toFixed(3), min, max, step, dir: 'ltr', 'aria-label': label });
  inp.addEventListener('change', () => { const v = parseFloat(inp.value); if (isFinite(v)) onset(clamp(v, min, max)); });
  inp.addEventListener('keydown', (e) => e.stopPropagation());
  return h('label.pfield', {}, h('span', {}, label), inp, unit ? h('small', {}, unit) : null);
}

function propsContent() {
  const box = h('div.props');
  const s = app.selected;
  const o = findSelected();
  if (!o) {
    const { w, h: hh } = outputSize(app.project.aspect, 1080);
    box.append(h('p.hint', {}, 'اختر مقطعًا أو طبقة لترى خصائصها بالأرقام.'),
      h('div.pgrid', {}, h('span', {}, 'المقاس'), h('b', { dir: 'ltr' }, `${w}×${hh} (${app.project.aspect})`),
        h('span', {}, 'المدة'), h('b', { dir: 'ltr' }, fmtTime(layout(app.project).duration, true)),
        h('span', {}, 'المقاطع'), h('b', {}, String(app.project.clips.length)),
        h('span', {}, 'الطبقات'), h('b', {}, String((app.project.texts || []).length + (app.project.overlays || []).length))));
    return box;
  }
  const set = (label, fn) => edit(label, () => fn());
  if (s.type === 'clip') {
    const it = layout(app.project).items.find((x) => x.clip.id === o.id);
    const rec = lib.cachedRecord(o.mediaId);
    box.append(h('div.ptitle', {}, rec?.name || 'مقطع'),
      h('div.pgrid', {}, h('span', {}, 'يبدأ عند'), h('b', { dir: 'ltr' }, fmtTime(it?.start || 0, true)), h('span', {}, 'المدة'), h('b', { dir: 'ltr' }, fmtTime(clipDuration(o), true))),
      h('div.pfields', {},
        o.type === 'video' ? num('بداية المصدر', o.in, { min: 0, max: o.out - 0.1, step: 0.05, unit: 'ث', onset: (v) => set('قص البداية', () => { o.in = v; }) }) : num('المدة', o.duration, { min: 0.1, max: 600, step: 0.1, unit: 'ث', onset: (v) => set('المدة', () => { o.duration = v; }) }),
        o.type === 'video' ? num('نهاية المصدر', o.out, { min: o.in + 0.1, max: o.srcDuration ?? o.out, step: 0.05, unit: 'ث', onset: (v) => set('قص النهاية', () => { o.out = v; }) }) : null,
        num('السرعة', o.speed || 1, { min: 0.25, max: 4, step: 0.05, unit: '×', onset: (v) => set('السرعة', () => { o.speed = v; }) }),
        num('الصوت', Math.round((o.volume ?? 1) * 100), { min: 0, max: 200, step: 5, unit: '%', onset: (v) => set('مستوى الصوت', () => { o.volume = v / 100; }) }),
        num('الاستدارة', o.rotate || 0, { min: -360, max: 360, step: 90, unit: '°', onset: (v) => set('استدارة', () => { o.rotate = v; }) })));
  } else if (s.type === 'text' || s.type === 'overlay') {
    const rotKey = s.type === 'text' ? 'rotation' : 'rot';
    box.append(h('div.ptitle', {}, layerTitle(s.type, o)),
      h('div.pfields', {},
        num('الموضع س', Math.round((o.x ?? 0.5) * 100), { min: 0, max: 100, unit: '%', onset: (v) => set('الموضع', () => { o.x = v / 100; }) }),
        num('الموضع ص', Math.round((o.y ?? 0.5) * 100), { min: 0, max: 100, unit: '%', onset: (v) => set('الموضع', () => { o.y = v / 100; }) }),
        num('الحجم', Math.round((o.size ?? 0.1) * 100), { min: 1, max: 300, unit: '%', onset: (v) => set('الحجم', () => { o.size = v / 100; }) }),
        num('الزاوية', o[rotKey] || 0, { min: -360, max: 360, unit: '°', onset: (v) => set('الزاوية', () => { o[rotKey] = v; }) }),
        num('الشفافية', Math.round((o.opacity ?? 1) * 100), { min: 0, max: 100, step: 5, unit: '%', onset: (v) => set('الشفافية', () => { o.opacity = v / 100; }) }),
        num('يظهر عند', o.start, { min: 0, max: 36000, step: 0.05, unit: 'ث', onset: (v) => set('التوقيت', () => { const d = o.end - o.start; o.start = v; o.end = v + d; }) }),
        num('المدة', o.end - o.start, { min: 0.2, max: 36000, step: 0.05, unit: 'ث', onset: (v) => set('المدة', () => { o.end = o.start + v; }) })));
  } else if (s.type === 'audio') {
    box.append(h('div.ptitle', {}, lib.cachedRecord(o.mediaId)?.name || 'صوت'),
      h('div.pfields', {},
        num('يبدأ عند', o.start, { min: 0, max: 36000, step: 0.05, unit: 'ث', onset: (v) => set('توقيت الصوت', () => { o.start = v; }) }),
        num('المستوى', Math.round((o.volume ?? 1) * 100), { min: 0, max: 200, step: 5, unit: '%', onset: (v) => set('مستوى الصوت', () => { o.volume = v / 100; }) })));
  }
  box.append(h('div.row', {}, h('button.btn', { type: 'button', onclick: () => openSelectedTools() }, 'كل أدوات العنصر')));
  return box;
}
function openSelectedTools() {
  const s = app.selected, o = findSelected();
  if (!o) return;
  if (s.type === 'clip') { setTab('clip'); hooks.openClip?.(); }
  else if (s.type === 'text') hooks.openText?.(o);
  else if (s.type === 'overlay') hooks.openOverlay?.(o);
  else if (s.type === 'audio') hooks.openAudio?.(o);
}

function layersContent() {
  const p = app.project;
  const list = h('div.plist', { role: 'list' });
  const rows = [
    ...[...(p.texts || [])].filter((t) => !t.lyric).reverse().map((t) => ['text', t]),
    ...[...(p.overlays || [])].reverse().map((o) => ['overlay', o]),
    ...(p.audio || []).map((a) => ['audio', a]),
  ];
  if (!rows.length) list.append(h('p.hint', {}, 'لا طبقات بعد. أضف نصًا أو ملصقًا أو تأثيرًا أو موسيقى.'));
  for (const [type, o] of rows) {
    const sel = app.selected?.type === type && app.selected.id === o.id;
    const ic = type === 'text' ? 'text' : type === 'audio' ? (o.kind === 'voice' ? 'mic' : o.kind === 'sfx' ? 'sfx' : 'music') : o.kind === 'fx' || o.fx ? 'star' : ['emoji', 'cartoon', 'shape'].includes(o.kind) ? 'sticker' : 'pip';
    const name = type === 'audio' ? lib.cachedRecord(o.mediaId)?.name || 'صوت' : layerTitle(type, o);
    const row = h('div.prow' + (sel ? '.sel' : '') + (o.hidden ? '.off' : ''), { role: 'listitem', 'data-layer': o.id });
    const main = h('button.prow-main', { type: 'button', onclick: () => { select(type, o.id); if (o.start != null && (app.preview.time < o.start || (o.end != null && app.preview.time >= o.end))) app.preview.seek(o.start + 0.05); } });
    main.addEventListener('dblclick', () => openSelectedTools());
    main.innerHTML = icon(ic, 16);
    main.append(h('span.nm', {}, name), h('small', { dir: 'ltr' }, fmtTime(o.start || 0)));
    row.append(main);
    if (type !== 'audio') {
      const key = type === 'text' ? 'texts' : 'overlays';
      row.append(
        h('button.ib.xs', { type: 'button', 'aria-label': o.hidden ? 'إظهار' : 'إخفاء', html: icon(o.hidden ? 'eyeoff' : 'eye', 16), onclick: () => edit(o.hidden ? 'إظهار' : 'إخفاء', (pp) => { const x = pp[key].find((y) => y.id === o.id); x.hidden = !x.hidden; }) }),
        h('button.ib.xs', { type: 'button', 'aria-label': o.locked ? 'فتح القفل' : 'قفل', html: icon(o.locked ? 'lock' : 'unlock', 16), onclick: () => edit(o.locked ? 'فتح القفل' : 'قفل', (pp) => { const x = pp[key].find((y) => y.id === o.id); x.locked = !x.locked; }) }));
    }
    const more = h('button.ib.xs', { type: 'button', 'aria-label': 'خيارات الطبقة', html: icon('more', 16) });
    more.onclick = () => { const m = popMenu(more, type === 'audio' ? audioItems(o) : layerItems(type, o)); hydrateIcons(m); };
    row.append(more);
    row.addEventListener('contextmenu', (e) => { e.preventDefault(); select(type, o.id); contextMenu(e, type, o); });
    list.append(row);
  }
  return list;
}

function historyContent() {
  const hs = app.history;
  const list = h('div.plist.hist', { role: 'list' });
  const done = hs.undoStack.map((e, i) => [e.label || 'تعديل', i]);
  const n = done.length;
  list.append(h('button.hrow' + (n === 0 ? '.cur' : ''), { type: 'button', onclick: () => { for (let k = 0; k < n; k++) undo(); } }, 'فتح المشروع'));
  // كل عنصر في المكدس يحمل اسم التعديل الذي جاء بعده
  done.forEach(([label], i) => {
    const steps = n - 1 - i;
    list.append(h('button.hrow' + (i === n - 1 ? '.cur' : ''), { type: 'button', 'data-hist': i, onclick: () => { for (let k = 0; k < steps; k++) undo(); } }, label));
  });
  [...hs.redoStack].reverse().forEach((e, j) => {
    list.append(h('button.hrow.future', { type: 'button', onclick: () => { for (let k = 0; k <= j; k++) redo(); } }, e.label || 'تعديل'));
  });
  setTimeout(() => list.querySelector('.cur')?.scrollIntoView({ block: 'nearest' }), 0);
  return list;
}

export function renderSide() {
  if (!wide()) return;
  const box = $('#side-sections');
  if (!box) return;
  const st = box.scrollTop;
  box.innerHTML = '';
  const open = !!sheetId();
  if (laptop()) {
    if (!open) box.append(section('props', 'الخصائص', 'settings', propsContent()));
    box.append(section('layers', 'الطبقات', 'layers', layersContent()));
    box.append(section('history', 'التاريخ', 'undo', historyContent()));
  } else if (!open) {
    box.append(section('props', 'الخصائص', 'settings', propsContent()));
    box.append(section('layers', 'الطبقات', 'layers', layersContent()));
  }
  hydrateIcons(box);
  box.scrollTop = st;
}

// ———— مكتبة الوسائط (اللابتوب) ————
async function renderMedia() {
  if (!laptop()) return;
  const box = $('#media-list');
  const recs = (await lib.allRecords()).filter((r) => r.role !== 'fx' && ['video', 'image', 'audio', 'anim'].includes(r.kind));
  const used = new Set(lib.mediaIdsOf(app.project));
  box.innerHTML = '';
  if (!recs.length) box.append(h('p.hint', {}, 'لا وسائط بعد. استورد مقاطع وصورًا وأصواتًا.'));
  for (const r of recs) {
    const add = async () => {
      if (r.kind === 'audio') { await hooks.addAudio?.(r); return; }
      const sel = app.selected?.type === 'clip' ? app.project.clips.findIndex((c) => c.id === app.selected.id) : -1;
      const added = edit('إضافة من المكتبة', (p) => E.addClips(p, [r], sel >= 0 ? sel + 1 : p.clips.length));
      select('clip', added[0].id);
      toast('أُضيف «' + r.name + '»');
    };
    const el = h('button.mitem' + (used.has(r.id) ? '.used' : ''), { type: 'button', 'data-media': r.id, title: r.name + ' (المس للإضافة)', onclick: add },
      h('div.mthumb', { style: { backgroundImage: r.thumb ? `url(${r.thumb})` : '' } }, r.kind === 'audio' ? h('span', { html: icon('music', 22) }) : null, r.duration ? h('small', { dir: 'ltr' }, fmtTime(r.duration)) : null),
      h('span.mname', {}, r.name));
    box.append(el);
  }
  hydrateIcons(box);
}

// ———— تبويبات المشاريع المفتوحة (اللابتوب) ————
let openTabs = [];
try { openTabs = JSON.parse(sessionStorage.getItem('mashhad.ptabs') || '[]'); } catch {}
const saveTabs = () => { try { sessionStorage.setItem('mashhad.ptabs', JSON.stringify(openTabs)); } catch {} };
let started = false; // لا نسجّل المشروع المؤقت قبل استعادة آخر مشروع
export function deskStart() { started = true; renderAll(); }
function trackProject() {
  if (!started) return;
  const p = app.project;
  const t = openTabs.find((x) => x.id === p.id);
  if (t) { if (t.name !== p.name) { t.name = p.name; saveTabs(); } } else { openTabs.push({ id: p.id, name: p.name }); saveTabs(); }
}
async function switchTo(id) {
  if (id === app.project.id) return;
  await saveNow().catch(() => {});
  const p = await db.get('projects', id);
  if (!p) { openTabs = openTabs.filter((x) => x.id !== id); saveTabs(); return renderPtabs(); }
  if (sheetId()) closeSheet();
  await loadProject(p);
}
function renderPtabs() {
  if (!laptop()) return;
  trackProject();
  const bar = $('#ptabs');
  bar.innerHTML = '';
  for (const t of openTabs) {
    const cur = t.id === app.project.id;
    const el = h('div.ptab' + (cur ? '.on' : ''), { 'data-ptab': t.id },
      h('button.ptab-name', { type: 'button', onclick: () => switchTo(t.id) }, t.name || 'مشروع'),
      h('button.ptab-x', { type: 'button', 'aria-label': 'إغلاق تبويب ' + t.name, html: icon('close', 14), onclick: async () => {
        openTabs = openTabs.filter((x) => x.id !== t.id); saveTabs();
        if (cur) { if (openTabs.length) await switchTo(openTabs[openTabs.length - 1].id); else return showHome(); }
        renderPtabs();
      } }));
    bar.append(el);
  }
  bar.append(h('button.ptab-add', { type: 'button', 'aria-label': 'مشروع جديد', title: 'مشروع جديد', html: icon('plus', 16), onclick: () => startNew() }));
  hydrateIcons(bar);
}

// ———— شريط الحالة (اللابتوب) ————
function renderStatus() {
  if (!laptop()) return;
  const sb = $('#statusbar');
  const { w, h: hh } = outputSize(app.project.aspect, 1080);
  const o = findSelected();
  $('#st-info').textContent = `${w}×${hh} · ${app.project.aspect} · ${app.project.clips.length} مقطع · ${fmtTime(layout(app.project).duration, true)}` + (o ? ' · المحدد: ' + (app.selected.type === 'clip' ? lib.cachedRecord(o.mediaId)?.name || 'مقطع' : app.selected.type === 'audio' ? 'صوت' : layerTitle(app.selected.type, o)) : '');
  const zi = $('#st-zoom');
  if (document.activeElement !== zi) zi.value = zoomPct();
  sb.dataset.ready = '1';
}

function buildDom() {
  const appEl = $('#app');
  // القائمة النصية
  appEl.prepend(h('nav.menubar', { id: 'menubar', 'aria-label': 'القائمة' }));
  // تبويبات المشاريع
  $('#stage').before(h('div.ptabs', { id: 'ptabs', 'aria-label': 'المشاريع المفتوحة' }));
  // مكتبة الوسائط
  appEl.append(h('aside.media', { id: 'media', 'aria-label': 'مكتبة الوسائط' },
    h('div.psec-bar', {}, h('b', {}, 'الوسائط'), h('button.btn.sm', { type: 'button', id: 'media-import', onclick: async () => {
      const files = await lib.pickFiles('visual', { preferCopy: app.settings.copyAlways });
      for (const f of files) { try { await lib.importFile(f, { copyAlways: app.settings.copyAlways }); } catch (e) { toast(e.message, 4000); } }
      renderMedia();
    } }, '+ استيراد')),
    h('div.media-list', { id: 'media-list' }),
    h('div.resizer.rz-media', { 'data-rz': 'media' })));
  // اللوحة الجانبية: لوحة الأداة المفتوحة (الخصائص الكاملة) ثم الأقسام
  const side = h('aside.side', { id: 'side', 'aria-label': 'الطبقات والخصائص' },
    h('div.side-sections', { id: 'side-sections' }),
    h('div.resizer.rz-panel', { 'data-rz': 'panel' }));
  appEl.append(side);
  // شريط الحالة
  const zin = h('input.st-zoom', { id: 'st-zoom', type: 'number', min: 5, max: 2000, step: 5, dir: 'ltr', 'aria-label': 'نسبة التكبير' });
  zin.addEventListener('change', () => { const v = parseFloat(zin.value); if (isFinite(v) && v > 0) setZoomPct(v); });
  zin.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') zin.blur(); });
  appEl.append(h('footer.statusbar', { id: 'statusbar' },
    h('button.ib.xs', { type: 'button', 'aria-label': 'تصغير المعاينة', html: icon('minus', 16), onclick: () => zoomBy(0.8) }),
    h('label.st-z', {}, zin, '%'),
    h('button.ib.xs', { type: 'button', 'aria-label': 'تكبير المعاينة', html: icon('plus', 16), onclick: () => zoomBy(1.25) }),
    h('button.st-btn', { type: 'button', onclick: fitView }, 'ملاءمة'),
    h('button.st-btn', { type: 'button', onclick: () => setZoomPct(100) }, '100%'),
    h('button.ib.xs', { type: 'button', id: 'st-hand', 'aria-label': 'اليد: تحريك المعاينة', html: icon('hand', 16), onclick: togglePan }),
    h('span.st-info', { id: 'st-info' }),
    h('button.st-btn', { type: 'button', onclick: openKeys }, 'الاختصارات')));
  // مقبض ارتفاع الخط الزمني
  $('#workspace').prepend(h('div.resizer.rz-tl', { 'data-rz': 'tlh' }));
  // زر طيّ اللوحة (التابلت)
  const pb = h('button.ib.tablet-only', { id: 'btn-panel', type: 'button', 'aria-label': 'لوحة الطبقات والخصائص', 'data-icon': 'layers', onclick: () => { prefs.sideClosed = !prefs.sideClosed; savePrefs(); applyPrefs(); pb.classList.toggle('on', !prefs.sideClosed); } });
  pb.classList.toggle('on', !prefs.sideClosed);
  $('#btn-mode').before(pb);
  hydrateIcons(appEl);
  installResizers();
}

function installResizers() {
  for (const el of document.querySelectorAll('.resizer')) {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      const k = el.dataset.rz, x0 = e.clientX, y0 = e.clientY, v0 = prefs[k];
      const mv = (ev) => {
        // الواجهة من اليمين إلى اليسار: اللوحة الجانبية على اليسار، والمكتبة يمين المعاينة
        if (k === 'panel') prefs.panel = clamp(v0 + (ev.clientX - x0), 260, 560);
        else if (k === 'media') prefs.media = clamp(v0 - (ev.clientX - x0), 150, 400);
        else prefs.tlh = clamp(v0 - (ev.clientY - y0), 120, Math.round(window.innerHeight * 0.6));
        applyPrefs();
      };
      const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); savePrefs(); };
      el.addEventListener('pointermove', mv);
      el.addEventListener('pointerup', up);
    });
  }
}

// نقل لوحة الأداة إلى اللوحة الجانبية في التابلت واللابتوب، وإعادتها في الجوال
function placeSheet() {
  const sh = $('#sheet');
  if (wide()) { if (sh.parentElement.id !== 'side') $('#side').prepend(sh); }
  else if (sh.parentElement.id !== 'app') $('#tabs').before(sh);
}

let modeBefore = null;
function syncUI() {
  placeSheet();
  applyPrefs();
  // الخط الزمني متعدد المسارات هو الأصل في التابلت واللابتوب، والبطاقات في الجوال (ويُحفظ الاختيار لكل واجهة)
  const m = uiMode();
  let want = null;
  try { want = localStorage.getItem('mashhad.mode.' + m); } catch {}
  want ||= m === 'mobile' ? 'cards' : 'timeline';
  if (modeBefore !== m) { modeBefore = m; if (app.mode !== want) hooks.setMode?.(want); }
  renderAll();
}
function renderAll() {
  if (!wide()) return;
  renderSide();
  if (laptop()) { renderMenubar(); renderPtabs(); renderStatus(); renderMedia(); }
}

export function installDesk() {
  buildDom();
  setKeyHandlers({
    play: () => app.preview.toggle(),
    split: () => runTool('split'),
    delete: () => hooks.deleteSel?.(),
    duplicate: () => hooks.duplicate?.(),
    markIn: () => markAt('in'),
    markOut: () => markAt('out'),
    next: () => app.preview.seek(app.preview.time + 1 / 30),
    prev: () => app.preview.seek(Math.max(0, app.preview.time - 1 / 30)),
    next1: () => app.preview.seek(app.preview.time + 1),
    prev1: () => app.preview.seek(Math.max(0, app.preview.time - 1)),
    start: () => app.preview.seek(0),
    end: () => app.preview.seek(Math.max(0, layout(app.project).duration - 0.01)),
    undo: () => $('#btn-undo').click(),
    redo: () => $('#btn-redo').click(),
    save: () => saveNow().then(() => toast('حُفظ')),
    export: () => hooks.openExport?.(),
    add: () => hooks.addMedia?.(),
    text: () => { select(null); setTab('text'); runTool('text'); },
    mode: () => $('#btn-mode').click(),
    zoomIn: () => zoomBy(1.25),
    zoomOut: () => zoomBy(0.8),
    fit: fitView,
    actual: () => setZoomPct(100),
    tlIn: () => tlZoom(1.5),
    tlOut: () => tlZoom(1 / 1.5),
    guide: () => hooks.openGuide?.(),
    keys: openKeys,
  });
  document.addEventListener('uichange', syncUI);
  document.addEventListener('sheet', () => { renderSide(); });
  document.addEventListener('viewzoom', () => renderStatus());
  document.addEventListener('pan', () => {});
  on((w) => {
    if (w === 'live') { if (laptop()) renderStatus(); return; }
    renderSide();
    if (laptop()) { renderPtabs(); renderStatus(); renderMenubar(); if (w === 'project') renderMedia(); }
  });
  lib.onMediaChange(() => { if (laptop()) renderMedia(); });
  // الزر الأيمن على المعاينة والبطاقات
  $('#stage').addEventListener('contextmenu', (e) => { e.preventDefault(); const o = findSelected(); contextMenu(e, o ? app.selected.type : null, o); });
  $('#storyboard').addEventListener('contextmenu', (e) => {
    const card = e.target.closest('.card[data-id]');
    if (!card) return;
    e.preventDefault();
    select('clip', card.dataset.id);
    contextMenu(e, 'clip', app.project.clips.find((c) => c.id === card.dataset.id));
  });
  syncUI();
}
export { markAt, handleKey, keyOf, pretty };
