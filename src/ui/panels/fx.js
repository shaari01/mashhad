// تبويب التأثيرات: مكتبة التأثيرات الواقعية مقسمة إلى مجموعات، و«تأثيراتي» من ملفات أ. علي.
// كل تأثير طبقة فوق المقطع لها توقيت وحجم وموضع وشفافية ونمط دمج.
import { app, edit, live, commit, select, findSelected, shown, saveSettings } from '../../app.js';
import { layout, fmtTime } from '../../core/timeline.js';
import { newOverlay } from '../../engine/overlays.js';
import { FXLIB, FX_GROUPS, drawFx } from '../../engine/fxlib.js';
import { outputSize } from '../../engine/render.js';
import * as lib from '../../media/library.js';
import { h, btn, slider, seg, openSheet, refreshSheet, toast, confirmBox } from '../dom.js';

const BLENDS = [['normal', 'عادي'], ['screen', 'شاشة (نار وضوء)'], ['lighter', 'إضاءة'], ['multiply', 'تعتيم']];
const isFx = (o) => o && (o.kind === 'fx' || o.fx);

function addFxOverlay(o) {
  const t0 = app.preview.time;
  const T = Math.max(layout(app.project).duration, t0 + 0.5);
  const ov = newOverlay({ start: t0, end: Math.min(T, t0 + (o.dur || 4)), x: 0.5, y: 0.5, animIn: 'fade', animOut: 'fade', ...o });
  delete ov.dur;
  edit('إضافة تأثير', (p) => p.overlays.push(ov));
  select('overlay', ov.id);
  return ov;
}

export async function addUserFx(uf) {
  const r = await lib.ensure(uf.mediaId);
  if (!r.ok) return toast('ملف التأثير غير متاح على هذا الجهاز');
  const rec = await lib.getRecord(uf.mediaId);
  const { w, h } = outputSize(app.project.aspect, 100);
  addFxOverlay({ kind: 'video', fx: true, label: uf.label, mediaId: uf.mediaId, size: w / Math.min(w, h), dur: Math.min(rec?.duration || 4, 8), blend: uf.bg === 'black' ? 'screen' : 'normal', chroma: uf.bg === 'green' ? { color: '#00d000', tol: 0.3, soft: 0.12 } : null, animIn: 'none', animOut: 'none' });
}

export function openFxPanel(initial = 'fire') {
  const cur = app.selected?.type === 'overlay' ? findSelected() : null;
  if (cur && !isFx(cur)) select(null);
  if (initial === 'mine' && isFx(cur)) select(null);
  let group = initial;
  openSheet('effects', 'تأثيرات', (body) => {
    const sel = app.selected?.type === 'overlay' ? findSelected() : null;
    if (isFx(sel)) return fxEditor(body, sel);
    body.append(seg([...Object.entries(FX_GROUPS), ['mine', 'تأثيراتي']], group, (v) => { group = v; refreshSheet(); }));
    if (group === 'mine') return myFx(body);
    const grid = h('div.chips', { style: { flexWrap: 'wrap' } });
    const cells = [];
    for (const [k, fx] of Object.entries(FXLIB)) {
      if (fx.group !== group || !shown('fxlib', k)) continue;
      if (fx.needsFile) {
        grid.append(h('button.chip', { 'data-fx': k, style: { minWidth: '96px' }, onclick: () => { group = 'mine'; refreshSheet(); toast('هذا التأثير يحتاج ملف فيديو مرخّصًا: أضفه من «تأثيراتي»', 4000); } }, h('span', { style: { fontSize: '22px' } }, '🎞️'), fx.label, h('small', { style: { color: 'var(--dim)' } }, 'يحتاج ملفًا')));
        continue;
      }
      const cv = h('canvas', { width: 72, height: 72 });
      cells.push([cv, k]);
      grid.append(h('button.chip', { 'data-fx': k, style: { minWidth: '84px' }, onclick: () => addFxOverlay({ kind: 'fx', content: k, size: 1, intensity: 1 }) }, cv, fx.label));
    }
    body.append(grid, h('p.hint', {}, 'كل تأثير طبقة فوق المقطع: المسه لإضافته عند المؤشر، ثم اضبط توقيته وحجمه وشدته.'));
    let raf = 0;
    const t0 = performance.now();
    const loop = () => {
      const t = (performance.now() - t0) / 1000 + 0.6;
      for (const [cv, k] of cells) {
        const g = cv.getContext('2d');
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.fillStyle = '#26323d'; g.fillRect(0, 0, 72, 72);
        g.translate(36, 36);
        drawFx(g, k, 72, 72, t, 4, { id: k, intensity: 0.8 });
      }
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  });
}

function myFx(body) {
  const list = app.settings.userFx || [];
  let bg = 'green';
  body.append(h('p.hint', {}, 'أضف تأثيرًا مسجَّلًا (فيديو بخلفية خضراء، أو بخلفية سوداء للنار والضوء، أو WebM شفاف). يُحفظ في مكتبتك.'),
    h('div.row', {}, h('label', {}, 'الخلفية'), seg([['green', 'خضراء'], ['black', 'سوداء'], ['alpha', 'شفافة']], bg, (v) => { bg = v; })),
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
    }, { icon: 'plus', cls: 'pri' })));
  if (!list.length) body.append(h('p.hint', {}, 'لا تأثيرات لك بعد.'));
  for (const uf of list) {
    const rec = lib.cachedRecord(uf.mediaId);
    body.append(h('div.list-item', { 'data-userfx': uf.id },
      h('div.thumb', { style: { backgroundImage: rec?.thumb ? `url(${rec.thumb})` : '' } }),
      h('div.meta', {}, h('b', {}, uf.label), h('small', {}, { green: 'خلفية خضراء', black: 'خلفية سوداء', alpha: 'شفاف' }[uf.bg] || '')),
      btn('أضف', () => addUserFx(uf), { cls: 'pri' }),
      btn('', async () => {
        if (!(await confirmBox(`حذف «${uf.label}» من تأثيراتي؟`, 'احذف'))) return;
        app.settings.userFx = list.filter((x) => x.id !== uf.id);
        await saveSettings();
        refreshSheet();
      }, { icon: 'delete', cls: 'danger' })));
  }
}

function fxEditor(body, o) {
  const name = o.kind === 'fx' ? FXLIB[o.content]?.label : o.label || 'تأثيري';
  body.append(h('div.row', {}, btn('تأثير آخر', () => { select(null); refreshSheet(); }, { icon: 'plus' }), h('b', {}, name)));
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
  const T = Math.max(0.5, layout(app.project).duration);
  body.append(slider('يظهر عند', { min: 0, max: T, step: 0.05, value: o.start, fmt: (v) => fmtTime(v, true), oninput: (v) => { const d = o.end - o.start; o.start = v; o.end = v + d; live(); }, onchange: () => commit('توقيت التأثير') }));
  body.append(slider('المدة', { min: 0.3, max: Math.max(1, T), step: 0.05, value: o.end - o.start, fmt: (v) => v.toFixed(1) + ' ث', oninput: (v) => { o.end = o.start + v; live(); }, onchange: () => commit('مدة التأثير') }));
  body.append(h('div.row', {},
    btn('يبدأ من المؤشر', () => edit('توقيت', () => { const d = o.end - o.start; o.start = app.preview.time; o.end = o.start + d; })),
    btn('حتى نهاية الفيديو', () => edit('توقيت', () => { o.end = T; })),
    btn('حذف', () => { edit('حذف تأثير', (p) => { p.overlays = p.overlays.filter((x) => x.id !== o.id); }); select(null); refreshSheet(); }, { icon: 'delete', cls: 'danger' })));
  body.append(h('p.hint', {}, 'التأثير لا يُختار بلمس المعاينة حتى لا يغطي ما تحته؛ اختره من شريط الطبقات. ويمكن سحبه على المعاينة وهو مختار.'));
}
