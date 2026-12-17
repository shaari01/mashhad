// غلاف البرنامج (الإصدار 2): الشاشة الأم، واختيار الواجهة حسب الجهاز، وصفحة العزل بأدواتها
// (عدسة، يد، تحديد، شفافية الباقي)، وشريط الطبقات بقائمة ⋮، وزر الرجوع في أندرويد، وملء الشاشة.
import { app, on, emit, edit, select, undo, redo, saveNow, loadProject, newProj, saveSettings, findSelected } from '../app.js';
import { clone, uid } from '../core/project.js';
import { projectDuration, fmtTime } from '../core/timeline.js';
import { iso } from '../engine/render.js';
import { FXLIB } from '../engine/fxlib.js';
import { CARTOONS } from '../engine/cartoons.js';
import * as db from '../storage/db.js';
import * as lib from '../media/library.js';
import { $, h, toast, modal, closeModal, confirmBox, slider, sheetId, closeSheet, cancelSheet, download } from './dom.js';
import { icon, hydrateIcons } from './icons.js';
import { renderToolbar } from './tools.js';

let hooks = { addMedia: null, openText: null, openOverlay: null, openGuide: null, openSettings: null };
export function setShellHooks(x) { hooks = { ...hooks, ...x }; }

// ———— الواجهة حسب الجهاز (المبادئ، القسمان 1 و7) ————
export function detectUI() {
  const pref = app.settings.ui || 'auto';
  if (pref !== 'auto') return pref;
  const w = window.innerWidth, hgt = window.innerHeight;
  const coarse = matchMedia('(pointer: coarse)').matches;
  const fine = matchMedia('(pointer: fine)').matches;
  if (w < 600 || (coarse && Math.min(w, hgt) < 600)) return 'mobile';
  if (w >= 1200 && fine && !coarse) return 'laptop';
  return 'tablet';
}
export const uiMode = () => document.body.dataset.ui || 'mobile';
export function applyUI() {
  const m = detectUI();
  const b = document.body;
  if (b.dataset.ui === m) return;
  b.dataset.ui = m;
  b.classList.remove('ui-mobile', 'ui-tablet', 'ui-laptop', 'ui-wide');
  b.classList.add('ui-' + m);
  if (m !== 'mobile') b.classList.add('ui-wide');
  // التبويبات: أسفل الشاشة في الجوال، وفي الشريط العلوي في التابلت واللابتوب
  if (m === 'mobile') $('#app').append($('#tabs')); else $('#tabs-slot').append($('#tabs'));
  syncIso();
  document.dispatchEvent(new CustomEvent('uichange', { detail: m }));
}
window.addEventListener('resize', () => applyUI());

// ———— البيت (التصحيحات الموحّدة §5): الشاشة الأولى هي قائمة البيت نفسها ————
export async function showHome() {
  await saveNow().catch(() => {});
  if (sheetId()) closeSheet();
  document.body.classList.add('at-home');
  $('#home').classList.remove('hidden');
  try { sessionStorage.removeItem('mashhad.editing'); } catch {}
  app.preview?.pause?.();
  await renderHome();
}
export function hideHome() {
  document.body.classList.remove('at-home');
  $('#home').classList.add('hidden');
}

export function openEditor({ fullscreen = true } = {}) {
  hideHome();
  try { sessionStorage.setItem('mashhad.editing', '1'); } catch {}
  if (history.state?.v !== 'editor') history.pushState({ v: 'editor' }, '');
  // ملء الشاشة على الجوال والتابلت: يُطلب مع أول لمسة داخل المحرر
  wantFS = fullscreen && uiMode() !== 'laptop';
  emit('project');
  renderToolbar();
}

let wantFS = false;
document.addEventListener('pointerup', () => {
  if (!wantFS || document.body.classList.contains('at-home')) return;
  wantFS = false;
  if (!document.fullscreenElement) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
}, true);

const PINS = 'mashhad.pinnedProjects';
function getPins() { try { return JSON.parse(localStorage.getItem(PINS) || '[]'); } catch { return []; } }
function setPins(a) { try { localStorage.setItem(PINS, JSON.stringify(a)); } catch {} }

async function renderHome() {
  const rows = $('#home-rows');
  const row = (ic, label, run, id) => { const b = h('button.hmrow', { type: 'button', 'data-home': id }, h('span', {}, label)); b.insertAdjacentHTML('afterbegin', icon(ic, 20)); b.onclick = run; return b; };
  rows.replaceChildren(
    row('newdoc', 'جديد', () => startNew(), 'new'),
    row('folder', 'فتح', () => openFile(), 'open'),
    row('save', 'حفظ', async () => { await saveNow(); toast('حُفظ'); }, 'save'),
    row('saveas', 'حفظ باسم', () => hooks.saveAs?.(), 'saveas'),
    row('settings', 'إعدادات', () => hooks.openSettings?.(), 'settings'),
    row('logout', 'إنهاء', async () => { await saveNow(); toast('حُفظ'); setTimeout(() => window.close(), 300); }, 'exit'));
  $('#home-close').classList.toggle('hidden', !app.project.clips.length);
  const box = $('#home-projects');
  box.innerHTML = '';
  const pins = getPins();
  const projects = (await db.all('projects')).sort((a, b) => (pins.includes(b.id) - pins.includes(a.id)) || b.updatedAt - a.updatedAt);
  for (const p of projects) {
    const open = async () => { if (p.id !== app.project.id) await loadProject(p); openEditor(); };
    const card = h('div.pcard' + (p.id === app.project.id ? '.on' : ''), { 'data-project': p.id },
      h('button.pthumb', { 'aria-label': p.name, style: { backgroundImage: p.thumb ? `url(${p.thumb})` : '' }, onclick: open }),
      h('button.pmeta', { onclick: open }, h('b', {}, p.name), h('small', {}, fmtTime(projectDuration(p)))));
    const pinned = getPins().includes(p.id);
    const act = (ic, label, cls, fn) => { const b = h('button.pc-act.' + cls, { type: 'button', 'aria-label': label, title: label, 'data-testid': cls }); b.innerHTML = icon(ic, 18); b.onclick = (e) => { e.stopPropagation(); fn(); }; return b; };
    card.classList.toggle('pinned', pinned);
    const acts = h('div.pc-acts', {},
      act('pin', pinned ? 'إلغاء التثبيت' : 'تثبيت', 'pc-pin', () => { const s = getPins().filter((x) => x !== p.id); if (!pinned) s.unshift(p.id); setPins(s); renderHome(); }),
      act('open', 'فتح', 'pc-open', open),
      act('trash', 'حذف', 'pc-del', async () => {
        if (!(await confirmBox(`حذف «${p.name}»؟`, 'احذف'))) return;
        await db.del('projects', p.id);
        setPins(getPins().filter((x) => x !== p.id));
        if (p.id === app.project.id) await newProj();
        renderHome();
      }));
    acts.querySelector('.pc-pin').classList.toggle('on', pinned);
    card.append(acts);
    box.append(card);
  }
}

export async function startNew() {
  // مثل VivaVideo: «مشروع جديد» يفتح المعرض لاختيار المقاطع والصور أولًا
  const files = await lib.pickFiles('visual', { preferCopy: app.settings.copyAlways });
  if (!files.length) return;
  await newProj();
  openEditor();
  await hooks.addMedia?.(null, 'visual', files);
}

export async function openFile() {
  const files = await lib.pickFiles('open', { preferCopy: app.settings.copyAlways });
  if (!files.length) return;
  const proj = files.find((f) => /\.(mashhad|json)$/i.test(f.file.name));
  if (proj) {
    try {
      const j = JSON.parse(await proj.file.text());
      const p = j.project || j;
      if (!Array.isArray(p.clips)) throw new Error();
      p.id = uid('prj'); p.updatedAt = Date.now();
      await db.put('projects', p);
      await loadProject(p);
      openEditor();
      toast('فُتح المشروع. إن كانت ملفاته على جهاز آخر فاستبدلها من «استبدال».', 4000);
    } catch { toast('هذا الملف ليس مشروع مشهد'); }
    return;
  }
  await newProj();
  openEditor();
  await hooks.addMedia?.(null, 'visual', files);
}

// ———— قائمة منبثقة صغيرة (⋮) ————
let menuEl = null;
// عنصر القائمة: [الاسم، الأيقونة، الأمر، صنف اختياري، اختصار اختياري]، و'-' فاصل
export function popMenu(anchor, items) {
  menuEl?.remove();
  const m = h('div.popmenu', { role: 'menu' });
  for (const it of items) {
    if (it === '-') { m.append(h('hr.msep')); continue; }
    const [label, ic, fn, cls, key] = it;
    const b = h('button' + (cls ? '.' + cls : ''), { type: 'button', role: 'menuitem', onclick: () => { close(); fn(); } });
    b.innerHTML = icon(ic, 18);
    b.append(h('span', {}, label));
    if (key) b.append(h('kbd.mk', {}, key));
    m.append(b);
  }
  document.body.append(m);
  menuEl = m;
  const r = anchor.getBoundingClientRect();
  const mw = m.offsetWidth, mh = m.offsetHeight;
  m.style.left = Math.max(8, Math.min(window.innerWidth - mw - 8, r.left)) + 'px';
  m.style.top = (r.bottom + mh + 8 < window.innerHeight ? r.bottom + 4 : Math.max(8, r.top - mh - 4)) + 'px';
  const close = () => { m.remove(); if (menuEl === m) menuEl = null; document.removeEventListener('pointerdown', outside, true); };
  const outside = (e) => { if (!m.contains(e.target) && !e.target.closest?.('.mbar-btn')) close(); };
  m._close = close;
  setTimeout(() => document.addEventListener('pointerdown', outside, true), 0);
  return m;
}
export const closeMenu = () => menuEl?._close?.();
export const menuOpen = () => !!menuEl;
// قائمة الزر الأيمن عند موضع المؤشر
export const popMenuAt = (x, y, items) => popMenu({ getBoundingClientRect: () => ({ left: x, right: x, top: y, bottom: y }) }, items);

// ———— أسماء الطبقات وأوامرها (قائمة الزر الأيمن في اللابتوب) ————
const layerName = (type, o) => type === 'text' ? (o.text || 'نص').split('\n')[0].slice(0, 18) : o.kind === 'emoji' ? o.content : o.kind === 'fx' ? (FXLIB[o.content]?.label || 'تأثير') : o.kind === 'cartoon' ? (CARTOONS[o.content]?.label || 'ملصق') : o.label || (o.kind === 'video' ? 'فيديو' : o.kind === 'anim' ? 'متحرك' : 'صورة');
export function renderLayers() {}
function seekInto(o) {
  const t = app.preview.time;
  if (t < o.start || t >= o.end) app.preview.seek(o.start + Math.min(0.3, (o.end - o.start) / 2));
}
function layerMenu(anchor, type, o) { popMenu(anchor, layerItems(type, o)); }
export function layerItems(type, o) {
  const key = type === 'text' ? 'texts' : 'overlays';
  const find = (p) => p[key].find((x) => x.id === o.id);
  const move = (d) => edit(d > 0 ? 'تقديم للأمام' : 'إرجاع للخلف', (p) => {
    const a = p[key], i = a.findIndex((x) => x.id === o.id), j = i + d;
    if (i < 0 || j < 0 || j >= a.length) return;
    [a[i], a[j]] = [a[j], a[i]];
  });
  return [
    ['إضافة', 'plus', () => (type === 'text' ? hooks.openText?.(null, true) : hooks.openOverlay?.(null, true))],
    ['تكرار', 'copy', () => { const n = edit('تكرار طبقة', (p) => { const c = clone(find(p)); c.id = uid(type === 'text' ? 'txt' : 'ov'); c.x = Math.min(1, (c.x ?? 0.5) + 0.04); c.y = Math.min(1, (c.y ?? 0.5) + 0.04); p[key].push(c); return c; }); select(type, n.id); }],
    [o.hidden ? 'إظهار' : 'إخفاء', o.hidden ? 'eye' : 'eyeoff', () => edit(o.hidden ? 'إظهار' : 'إخفاء', (p) => { const x = find(p); x.hidden = !x.hidden; })],
    [o.locked ? 'فتح القفل' : 'قفل', o.locked ? 'unlock' : 'lock', () => edit(o.locked ? 'فتح القفل' : 'قفل', (p) => { const x = find(p); x.locked = !x.locked; })],
    ['تقديم للأمام', 'up', () => move(1)],
    ['إرجاع للخلف', 'down', () => move(-1)],
    ['حذف', 'delete', () => { edit('حذف طبقة', (p) => { p[key] = p[key].filter((x) => x.id !== o.id); }); if (app.selected?.id === o.id) select(null); if (sheetId()) closeSheet(); toast('حُذفت الطبقة (يمكنك التراجع)'); }, 'danger', 'Delete'],
  ];
}
export const layerTitle = layerName;

function syncIso() {
  if (!sheetId() && uiMode() !== 'laptop' && !document.body.classList.contains('iso-page')) resetView();
  if (app.preview) app.preview.dirty = true;
}

// ———— العدسة واليد: تكبير المعاينة وتحريكها دون تعديل ————
const view = { z: 1, x: 0, y: 0 };
const ZOOMS = [1, 1.5, 2, 3];
function applyView() {
  const st = $('#stage');
  if (Math.abs(view.z - 1) < 0.001) { view.z = 1; view.x = 0; view.y = 0; }
  if (view.z < 1) { view.x = 0; view.y = 0; }
  st.style.setProperty('--z', view.z);
  st.style.setProperty('--px', view.x + 'px');
  st.style.setProperty('--py', view.y + 'px');
  const b = $('#zoom-badge');
  b.textContent = Math.round(view.z * 100) + '%';
  b.classList.toggle('hidden', view.z === 1);
  document.dispatchEvent(new CustomEvent('viewzoom', { detail: zoomPct() }));
}
// نسبة التكبير الحقيقية: عرض المعاينة على الشاشة ÷ عرض الفيديو المصدَّر (1080 للضلع الأقصر)
const outW = () => { const a = (app.project.aspect || '9:16').split(':').map(Number); const k = 1080 / Math.min(a[0], a[1]); return a[0] * k; };
export const zoomPct = () => Math.round((($('#preview').clientWidth || 1) * view.z / outW()) * 100);
export function setZoom(z) { view.z = Math.max(0.25, Math.min(8, z)); applyView(); }
export const zoomBy = (f) => setZoom(view.z * f);
export const fitView = () => { view.x = 0; view.y = 0; setZoom(1); };
export const setZoomPct = (pct) => setZoom((pct / 100) * outW() / ($('#preview').clientWidth || 1));
export const togglePan = () => setPan(!document.body.classList.contains('pan'));
export function resetView() { view.z = 1; applyView(); setPan(false); }
function setPan(on) {
  document.body.classList.toggle('pan', on);
}
export const viewZ = () => view.z;
function installView() {
  const st = $('#stage');
  const ptr = new Map();
  let g = null;
  st.addEventListener('pointerdown', (e) => {
    ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pan = document.body.classList.contains('pan');
    if (ptr.size === 2 && !window.__stageDrag && !window.__framing) {
      const [a, b] = [...ptr.values()];
      g = { d0: Math.hypot(a.x - b.x, a.y - b.y), z0: view.z, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, x0: view.x, y0: view.y, t0: performance.now(), r: 1 };
      e.stopPropagation();
    } else if (pan && ptr.size === 1) {
      g = { px: e.clientX, py: e.clientY, x0: view.x, y0: view.y };
      st.setPointerCapture?.(e.pointerId);
      e.stopPropagation();
      e.preventDefault();
    }
  }, true);
  st.addEventListener('pointermove', (e) => {
    if (!ptr.has(e.pointerId)) return;
    ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!g) return;
    if (g.d0 && ptr.size >= 2) {
      const [a, b] = [...ptr.values()];
      g.r = Math.hypot(a.x - b.x, a.y - b.y) / g.d0;
      view.z = Math.max(0.5, Math.min(5, g.z0 * g.r));
      view.x = g.x0 + (a.x + b.x) / 2 - g.mx;
      view.y = g.y0 + (a.y + b.y) / 2 - g.my;
      applyView();
      e.stopPropagation();
    } else if (g.px != null) {
      view.x = g.x0 + e.clientX - g.px;
      view.y = g.y0 + e.clientY - g.py;
      if (view.z === 1) view.z = 1.0001;
      applyView();
      e.stopPropagation();
    }
  }, true);
  const up = (e) => {
    ptr.delete(e.pointerId);
    // قرصة سريعة (حركة خاطفة ثم رفع) ترجع مساحة العمل إلى الوضع الملائم
    if (g?.d0 && performance.now() - g.t0 < 300 && Math.abs(g.r - 1) > 0.12) { fitView(); g = null; return; }
    if (ptr.size < 2 && g?.d0) { if (view.z < 1) fitView(); g = null; }
    if (!ptr.size) g = null;
  };
  st.addEventListener('pointerup', up, true);
  st.addEventListener('pointercancel', up, true);
  st.addEventListener('wheel', (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    setZoom(view.z * (e.deltaY < 0 ? 1.1 : 0.9));
  }, { passive: false });
}

// ———— زر الرجوع في أندرويد: يعمل مثل ✕ (مع التأكيد) ————
function installBack() {
  let skip = false;
  const onLayer = (e) => {
    if (e.detail && history.state?.v !== 'sheet') history.pushState({ v: 'sheet' }, '');
    if (!e.detail && !sheetId() && !document.body.classList.contains('iso-page') && history.state?.v === 'sheet') { skip = true; history.back(); }
    syncIso();
  };
  document.addEventListener('sheet', onLayer);
  document.addEventListener('iso', onLayer);
  window.addEventListener('popstate', async () => {
    if (skip) { skip = false; return; }
    if (!$('#modal').classList.contains('hidden')) { closeModal(); history.pushState({ v: sheetId() ? 'sheet' : 'editor' }, ''); return; }
    if (sheetId()) {
      const ok = await cancelSheet(true);
      if (!ok && sheetId()) history.pushState({ v: 'sheet' }, '');
      return;
    }
    if (document.body.classList.contains('iso-page')) {
      const ok = await hooks.cancelIso?.();
      if (!ok && document.body.classList.contains('iso-page')) history.pushState({ v: 'sheet' }, '');
      return;
    }
    if (!document.body.classList.contains('at-home')) { history.pushState({ v: 'editor' }, ''); showHome(); }
  });
}

export function installShell() {
  installView();
  installBack();
  // قائمة البيت مثل «لقطة»: جديد، فتح، حفظ، حفظ باسم، الإعدادات، إنهاء (يحفظ ويعود للشاشة الأولى)
  $('#btn-home').onclick = (e) => popMenu(e.currentTarget, [
    ['جديد', 'newdoc', () => startNew()],
    ['فتح', 'folder', () => openFile()],
    ['حفظ', 'save', async () => { await saveNow(); toast('حُفظ'); }],
    ['حفظ باسم', 'saveas', () => hooks.saveAs?.()],
    ['الإعدادات', 'settings', () => hooks.openSettings?.()],
    ['إنهاء', 'logout', async () => { await saveNow(); showHome(); }],
  ]);
  $('#home-close').onclick = () => openEditor({ fullscreen: false });
  applyUI();
}
export { saveSettings };
