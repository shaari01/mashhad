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

// ———— الشاشة الأم ————
export async function showHome() {
  await saveNow().catch(() => {});
  if (sheetId()) closeSheet();
  document.body.classList.add('at-home');
  $('#home').classList.remove('hidden');
  try { sessionStorage.removeItem('mashhad.editing'); } catch {}
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  app.preview?.pause?.();
  await renderHome();
}

export function openEditor({ fullscreen = true } = {}) {
  document.body.classList.remove('at-home');
  $('#home').classList.add('hidden');
  try { sessionStorage.setItem('mashhad.editing', '1'); } catch {}
  if (history.state?.v !== 'editor') history.pushState({ v: 'editor' }, '');
  // ملء الشاشة على الجوال والتابلت: يُطلب مع أول لمسة داخل المحرر (المتصفح يشترط لمسة من المستخدم،
  // ونافذة اختيار الملفات تستهلك لمسة الفتح)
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

async function renderHome() {
  const box = $('#home-projects');
  box.innerHTML = '';
  const projects = (await db.all('projects')).sort((a, b) => b.updatedAt - a.updatedAt);
  if (!projects.length) box.append(h('div.home-empty', {}, 'لا مشاريع بعد. ابدأ بـ«مشروع جديد».'));
  for (const p of projects) {
    const open = async () => { if (p.id !== app.project.id) await loadProject(p); openEditor(); };
    const card = h('div.pcard', { 'data-project': p.id },
      h('button.pthumb', { 'aria-label': 'افتح ' + p.name, style: { backgroundImage: p.thumb ? `url(${p.thumb})` : '' }, onclick: open }),
      h('button.pmeta', { onclick: open, style: { textAlign: 'start' } }, h('b', {}, p.name), h('small', {}, `${p.clips.length} مقطع · ${fmtTime(projectDuration(p))} · ${new Date(p.updatedAt).toLocaleDateString('ar')}`)));
    const more = h('button.more', { 'aria-label': 'خيارات المشروع', html: icon('more', 18) });
    more.onclick = (e) => {
      e.stopPropagation();
      popMenu(more, [
        ['افتح', 'folder', open],
        ['إعادة تسمية', 'text', async () => {
          const inp = h('input.inp', { value: p.name, dir: 'rtl' });
          modal('إعادة تسمية', h('div', {}, inp, h('div.row', {}, h('button.btn.pri', { onclick: async () => { p.name = inp.value.trim() || p.name; await db.put('projects', p); if (p.id === app.project.id) { app.project.name = p.name; emit('project'); } closeModal(); renderHome(); } }, 'حفظ'))));
          inp.focus();
        }],
        ['نسخة', 'copy', async () => { const c = clone(p); c.id = uid('prj'); c.name = p.name + ' (نسخة)'; c.updatedAt = Date.now(); await db.put('projects', c); renderHome(); }],
        ['حفظ ملف المشروع', 'download', () => { const c = clone(p); delete c.thumb; download(new Blob([JSON.stringify({ mashhad: 1, project: c })], { type: 'application/json' }), (p.name || 'مشروع') + '.mashhad'); }],
        ['حذف', 'delete', async () => {
          if (!(await confirmBox(`حذف المشروع «${p.name}»؟ لا يمكن التراجع عن هذا.`, 'احذف'))) return;
          await db.del('projects', p.id);
          if (p.id === app.project.id) await newProj();
          renderHome();
        }, 'danger'],
      ]);
    };
    card.append(more);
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

// ———— شريط الطبقات: النصوص والملصقات والصور فوق الفيديو ————
const layerName = (type, o) => type === 'text' ? (o.text || 'نص').split('\n')[0].slice(0, 18) : o.kind === 'emoji' ? o.content : o.kind === 'fx' ? (FXLIB[o.content]?.label || 'تأثير') : o.kind === 'cartoon' ? (CARTOONS[o.content]?.label || 'ملصق') : o.label || (o.kind === 'video' ? 'فيديو' : o.kind === 'anim' ? 'متحرك' : 'صورة');
export function renderLayers() {
  const box = $('#layers');
  const p = app.project;
  const list = [
    ...(p.overlays || []).map((o) => ['overlay', o]),
    ...(p.texts || []).filter((t) => !t.lyric).map((t) => ['text', t]),
  ];
  box.classList.toggle('hidden', !list.length);
  box.innerHTML = '';
  for (const [type, o] of list) {
    const sel = app.selected?.type === type && app.selected.id === o.id;
    const chip = h('div.lchip' + (sel ? '.sel' : '') + (o.hidden ? '.off' : ''), { role: 'listitem', 'data-layer': o.id });
    const main = h('button', { type: 'button', style: { display: 'flex', alignItems: 'center', gap: '4px', minWidth: 0 }, onclick: () => { select(type, o.id); seekInto(o); (type === 'text' ? hooks.openText : hooks.openOverlay)?.(o); } });
    main.innerHTML = icon(type === 'text' ? 'text' : o.kind === 'fx' || o.fx ? 'effects' : ['emoji', 'cartoon', 'shape'].includes(o.kind) ? 'sticker' : 'pip', 16).replace('class="ico"', 'class="ico k"');
    main.append(h('span.nm', {}, layerName(type, o)));
    if (o.locked) main.append(h('span.lk', {}, '🔒'));
    const more = h('button.more', { type: 'button', 'aria-label': 'خيارات الطبقة', html: icon('more', 16) });
    more.onclick = () => layerMenu(more, type, o);
    chip.append(main, more);
    box.append(chip);
  }
}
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

// ———— صفحة العزل: الطبقة وحدها وخلفها الباقي بشفافية ————
const isoTarget = () => {
  const s = app.selected;
  if (!s || !['clip', 'text', 'overlay'].includes(s.type) || !findSelected()) return null;
  const o = findSelected();
  if (s.type === 'overlay' && (o.kind === 'fx' || o.fx)) return null; // التأثير يغطي الإطار كله فلا معنى لعزله
  return s;
};
let isoWide = false; // في التابلت واللابتوب العزل اختياري بزر «عزل الطبقة»
function syncIso() {
  const open = !!sheetId();
  const t = open ? isoTarget() : null;
  const want = open && !!t && (uiMode() === 'mobile' || isoWide);
  iso.on = want;
  iso.type = t?.type || null;
  iso.id = t?.id || null;
  document.body.classList.toggle('iso-on', open && (uiMode() === 'mobile' || isoWide));
  $('#iso-toggle').classList.toggle('on', isoWide);
  const row = $('#iso-row');
  row.classList.toggle('hidden', !want);
  if (want && !row.firstChild) {
    row.append(slider('شفافية الباقي', { min: 0, max: 100, step: 5, value: Math.round(iso.alpha * 100), fmt: (v) => v + '%', oninput: (v) => { iso.alpha = v / 100; app.preview.dirty = true; } }));
    hydrateIcons(row);
  }
  if (!open && uiMode() !== 'laptop') resetView();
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
  $('#iso-hand').classList.toggle('on', on);
  $('#iso-select').classList.toggle('on', !on);
}
function installView() {
  const st = $('#stage');
  const ptr = new Map();
  let g = null;
  st.addEventListener('pointerdown', (e) => {
    ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pan = document.body.classList.contains('pan');
    if (ptr.size === 2 && !window.__stageDrag) {
      const [a, b] = [...ptr.values()];
      g = { d0: Math.hypot(a.x - b.x, a.y - b.y), z0: view.z, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, x0: view.x, y0: view.y };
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
      view.z = Math.max(1, Math.min(5, g.z0 * Math.hypot(a.x - b.x, a.y - b.y) / g.d0));
      view.x = g.x0 + (a.x + b.x) / 2 - g.mx;
      view.y = g.y0 + (a.y + b.y) / 2 - g.my;
      applyView();
      e.stopPropagation();
    } else if (g.px != null) {
      view.x = g.x0 + e.clientX - g.px;
      view.y = g.y0 + e.clientY - g.py;
      if (view.z === 1) view.z = 1.0001; // السماح بالتحريك حتى دون تكبير
      applyView();
      e.stopPropagation();
    }
  }, true);
  const up = (e) => { ptr.delete(e.pointerId); if (ptr.size < 2 && g?.d0) g = null; if (!ptr.size) g = null; };
  st.addEventListener('pointerup', up, true);
  st.addEventListener('pointercancel', up, true);
  // Ctrl + عجلة الفأرة للتكبير (اللابتوب)
  st.addEventListener('wheel', (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    setZoom(view.z * (e.deltaY < 0 ? 1.1 : 0.9));
  }, { passive: false });
  $('#iso-zoom').onclick = () => { const i = ZOOMS.findIndex((z) => z >= view.z - 0.01); view.z = ZOOMS[(i + 1) % ZOOMS.length]; if (view.z === 1) { view.x = 0; view.y = 0; } applyView(); };
  $('#iso-hand').onclick = () => setPan(!document.body.classList.contains('pan'));
  $('#iso-select').onclick = () => setPan(false);
  $('#iso-toggle').onclick = () => { isoWide = !isoWide; syncIso(); };
  $('#iso-undo').onclick = () => { const l = undo(); if (l != null) toast('تراجع: ' + (l || '')); };
  $('#iso-redo').onclick = () => { const l = redo(); if (l != null) toast('تقدّم: ' + (l || '')); };
}

// ———— زر الرجوع في أندرويد: يعمل مثل ✕ (مع التأكيد) ————
function installBack() {
  let skip = false;
  document.addEventListener('sheet', (e) => {
    if (e.detail && history.state?.v !== 'sheet') history.pushState({ v: 'sheet' }, '');
    if (!e.detail && history.state?.v === 'sheet') { skip = true; history.back(); }
    syncIso();
  });
  window.addEventListener('popstate', async () => {
    if (skip) { skip = false; return; }
    if (!$('#modal').classList.contains('hidden')) { closeModal(); history.pushState({ v: sheetId() ? 'sheet' : 'editor' }, ''); return; }
    if (sheetId()) {
      const ok = await cancelSheet(true);
      if (!ok && sheetId()) history.pushState({ v: 'sheet' }, '');
      return;
    }
    if (!document.body.classList.contains('at-home')) {
      if (await confirmBox('الخروج إلى الشاشة الأم؟ مشروعك محفوظ.', 'خروج')) showHome();
      else history.pushState({ v: 'editor' }, '');
    }
  });
}

export function installShell() {
  installView();
  installBack();
  $('#home-new').onclick = () => startNew();
  $('#home-open').onclick = () => openFile();
  $('#home-settings').onclick = () => hooks.openSettings?.();
  $('#home-guide').onclick = () => hooks.openGuide?.();
  $('#btn-help').onclick = () => hooks.openGuide?.();
  $('#btn-exit').onclick = async () => { if (await confirmBox('الخروج إلى الشاشة الأم؟ مشروعك محفوظ.', 'خروج')) { if (history.state?.v === 'editor') history.back(); showHome(); } };
  $('#btn-draft').onclick = async () => { await saveNow(); toast('حُفظت المسودة في «مشاريعي»'); if (history.state?.v === 'editor') history.back(); showHome(); };
  on((w) => { if (w !== 'live') renderLayers(); if (w === 'select') syncIso(); });
  applyUI();
}
export { saveSettings };
