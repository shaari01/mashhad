// شريط الزمن بأسلوب فيفافيديو (طلب علي 3 ديسمبر 2026) لتبويبات النص والصوت والملصقات والتأثيرات:
// صور الفيديو تمر تحت مؤشر ثابت في الوسط، ونطاق العنصر المحدد مرسوم فوقها بلونه ومعه مقبضان كبيران ‹ ›
// للبداية والنهاية، وسحب النطاق نفسه ينقله. تحت الصور بقية عناصر التبويب شرائط رفيعة تُلمس لتحديدها.
// زر «إضافة»: ينشئ عنصرًا جديدًا، ثم «إضافة» مرة أخرى تبدأ تشغيله من المؤشر، و«إنهاء» تحدد نهايته.
// لا عدادات للبداية والنهاية: الزمن يُحدَّد بالعين على الصور وبالمقبضين.
import { app, on, commit, live, emit } from '../app.js';
import { layout, fmtTime } from '../core/timeline.js';
import * as lib from '../media/library.js';
import { h, $ } from './dom.js';
import { icon } from './icons.js';

const PPS = 40; // بكسل لكل ثانية
let cfg = null;
let built = null;
let pending = null; // عنصر أُنشئ للتو ولم يُحدَّد زمنه بعد {type, id}
let rec = null; // تسجيل جارٍ {it, off}

const T = () => Math.max(0.5, layout(app.project).duration);

export function setLane(c) {
  if (rec) stopRec();
  cfg = c;
  build();
  paint();
}
export const laneCfg = () => cfg;
export const laneState = () => ({ pending: pending?.id || null, rec: rec?.it.id || null });

// يُستدعى عند إنشاء عنصر جديد في التبويب: يصبح «معلّقًا» حتى تُضغط «إضافة»
export function markPending(id) {
  pending = id ? { id } : null;
  paintBtn();
  paintBars();
}

function build() {
  const box = $('#lane');
  if (built?.box === box && built.box.isConnected) return;
  const sc = h('div.ln-scroll', { dir: 'ltr' });
  const track = h('div.ln-track');
  const film = h('div.ln-film');
  const range = h('div.ln-range.hidden', { 'data-testid': 'lane-range' });
  const rows = h('div.ln-rows');
  track.append(film, range, rows);
  sc.append(track);
  const time = h('span.ln-time', { dir: 'ltr' });
  const play = h('button.ib2.ln-play', { type: 'button', 'aria-label': 'تشغيل', 'data-testid': 'lane-play' });
  play.onclick = () => { if (rec) return stopRec(); app.preview.toggle(); };
  const btn = h('button.ln-btn', { type: 'button', 'data-testid': 'lane-btn' });
  btn.onclick = () => onBtn();
  const strip = h('div.ln-strip', {}, sc, h('div.ln-head'), time);
  box.replaceChildren(h('div.ln-top', {}, play, strip), h('div.ln-act', {}, btn));
  built = { box, sc, track, film, range, rows, time, play, btn, pad: 0, last: -1, filmKey: '' };
  sc.addEventListener('scroll', () => {
    if (Math.abs(sc.scrollLeft - built.last) < 1) return;
    built.last = -1;
    if (drag || rec) return;
    if (app.preview.playing) app.preview.pause();
    app.preview.seek(Math.min(T(), Math.max(0, sc.scrollLeft / PPS)));
  }, { passive: true });
  new ResizeObserver(() => sizes()).observe(sc);
  app.preview.onTime((t, playing) => {
    if (!document.body.classList.contains('lane-on')) return;
    syncScroll(t);
    built.time.textContent = fmtTime(t, true);
    const want = playing ? 'pause' : 'play';
    if (built.play.dataset.ic !== want) { built.play.dataset.ic = want; built.play.innerHTML = icon(want, 20); }
  });
  built.play.dataset.ic = 'play'; built.play.innerHTML = icon('play', 20);
  on((w) => { if (w === 'live') { if (!drag) { paintBars(); } return; } if (!drag) paint(); });
}

function sizes() {
  if (!built) return;
  built.pad = Math.round(built.sc.clientWidth / 2);
  built.filmKey = '';
  paint();
}
function syncScroll(t = app.preview.time) {
  const x = t * PPS;
  if (Math.abs(built.sc.scrollLeft - x) > 0.5) { built.last = x; built.sc.scrollLeft = x; }
}

export function paint() {
  if (!built || !cfg) return;
  built.track.style.width = T() * PPS + built.pad * 2 + 'px';
  paintFilm();
  paintBars();
  paintBtn();
  syncScroll();
  built.time.textContent = fmtTime(app.preview.time, true);
}

function paintFilm() {
  const lay = layout(app.project);
  const key = lay.items.map((it) => it.clip.id + ':' + it.dur.toFixed(2) + ':' + !!lib.cachedRecord(it.clip.mediaId)?.thumb).join('|') + '|' + built.pad;
  if (key === built.filmKey) return;
  built.filmKey = key;
  built.film.style.left = built.pad + 'px';
  built.film.replaceChildren(...lay.items.map((it) => {
    const rec = lib.cachedRecord(it.clip.mediaId);
    return h('div.ln-cell', { style: { width: it.dur * PPS + 'px', backgroundImage: rec?.thumb ? `url(${rec.thumb})` : '' } });
  }));
}

// زر الإجراء: «إضافة» (إنشاء أو بدء التوقيت) أو «إنهاء» أثناء التسجيل
function paintBtn() {
  if (!built) return;
  const b = built.btn;
  const mode = rec ? 'end' : pending && cfg?.items().some((x) => x.id === pending.id) ? 'start' : 'new';
  if (mode !== 'start' && pending && !rec) pending = null;
  b.dataset.mode = mode;
  b.innerHTML = icon(mode === 'end' ? 'stop2' : 'plus', 18);
  b.append(h('span', {}, mode === 'end' ? 'إنهاء' : 'إضافة'));
  b.classList.toggle('go', mode === 'start');
  b.classList.toggle('rec', mode === 'end');
}
function onBtn() {
  if (rec) return stopRec();
  const items = cfg?.items() || [];
  const it = pending && items.find((x) => x.id === pending.id);
  if (it) return startRec(it);
  cfg?.add?.();
}

// «إضافة» الثانية: يبدأ العنصر عند المؤشر، ويُشغَّل الفيديو ونهايته تتبع المؤشر حتى «إنهاء»
export function startRec(it) {
  pending = null;
  const t0 = app.preview.time >= T() - 0.1 ? 0 : app.preview.time;
  const len = it.end - it.start;
  it.start = t0;
  it.end = t0 + 0.1;
  cfg.onDrag?.(it);
  live();
  if (t0 !== app.preview.time) app.preview.seek(t0);
  const off = app.preview.onTime((t, playing) => {
    if (!rec || rec.it !== it) return;
    if (t > it.start) { it.end = Math.max(it.start + 0.1, t); cfg.onDrag?.(it); live(); }
    if (!playing || t >= T() - 0.02) stopRec(len);
  });
  rec = { it, off };
  paintBtn();
  app.preview.play();
}
function stopRec(fallback = 3) {
  if (!rec) return;
  const { it, off } = rec;
  rec = null;
  off?.();
  if (app.preview.playing) app.preview.pause();
  const t = app.preview.time;
  it.end = t > it.start + 0.2 ? t : Math.min(T(), it.start + Math.max(0.5, Math.min(fallback, 3)));
  if (it.end <= it.start) it.end = it.start + 0.5;
  cfg.onDrag?.(it);
  commit('توقيت');
  emit('project');
}

// توزيع العناصر غير المحددة على صفوف رفيعة لا تتداخل
function pack(items) {
  const ends = [];
  const out = [];
  for (const it of items.slice().sort((a, b) => a.start - b.start)) {
    let r = ends.findIndex((e) => e <= it.start + 0.01);
    if (r < 0) { r = ends.length; ends.push(0); }
    ends[r] = it.end;
    out.push([it, r]);
  }
  return { out, n: Math.max(1, ends.length) };
}

let drag = null;
const ROW = 14;
function paintBars() {
  if (!built || !cfg) return;
  const rows = built.rows;
  rows.style.left = built.pad + 'px';
  const items = cfg.items();
  const sel = cfg.selId?.();
  const multi = app.multiSel;
  const { out, n } = pack(items);
  rows.style.height = n * ROW + 'px';
  built.box.style.setProperty('--rows', Math.min(3, n));
  built.box.style.setProperty('--c', cfg.color);
  rows.replaceChildren();
  for (const [it, r] of out) {
    const isSel = it.id === sel && !multi;
    const bar = h('div.ln-bar' + (isSel ? '.sel' : '') + (multi?.has(it.id) ? '.multi' : '') + (it.hidden ? '.off' : '') + (pending?.id === it.id ? '.pend' : ''), {
      style: { left: it.start * PPS + 'px', width: Math.max(8, (it.end - it.start) * PPS) + 'px', top: r * ROW + 'px', '--c': cfg.color },
      'data-lid': it.id, 'aria-label': cfg.name?.(it) || '',
    });
    const lab = cfg.label?.(it);
    if (lab) bar.append(typeof lab === 'string' ? h('span.ln-lab', { dir: 'rtl' }, lab) : lab);
    bar.addEventListener('pointerdown', (e) => barDown(e, it, bar));
    rows.append(bar);
  }
  // نطاق المحدد فوق صور الفيديو
  const it = !multi && items.find((x) => x.id === sel);
  const rg = built.range;
  rg.classList.toggle('hidden', !it);
  if (!it) return;
  rg.style.left = built.pad + it.start * PPS + 'px';
  rg.style.width = Math.max(4, (it.end - it.start) * PPS) + 'px';
  rg.classList.toggle('rec', rec?.it === it);
  rg.dataset.lid = it.id;
  if (rg._it !== it.id || !rg.firstChild) {
    rg._it = it.id;
    const hs = h('span.ln-h.start', { 'data-testid': 'lane-h-start' }, '‹');
    const he = h('span.ln-h.end', { 'data-testid': 'lane-h-end' }, '›');
    rg.replaceChildren(hs, he);
    hs.onpointerdown = (e) => beginDrag(e, 'start', hs);
    he.onpointerdown = (e) => beginDrag(e, 'end', he);
    rg.onpointerdown = (e) => { if (!e.target.closest('.ln-h')) beginDrag(e, 'move', rg); };
  }
  rg.classList.toggle('locked', !!it.locked);
}

function curItem() { const sel = cfg?.selId?.(); return cfg?.items().find((x) => x.id === sel); }

function beginDrag(e, side, el) {
  const it = curItem();
  if (!it || it.locked || rec) return;
  e.preventDefault(); e.stopPropagation();
  el.setPointerCapture(e.pointerId);
  if (app.preview.playing) app.preview.pause();
  drag = { side, x0: e.clientX, s0: it.start, e0: it.end, moved: false };
  const move = (ev) => {
    const d = (ev.clientX - drag.x0) / PPS;
    if (Math.abs(ev.clientX - drag.x0) > 2) drag.moved = true;
    const len = drag.e0 - drag.s0;
    if (side === 'start') it.start = Math.max(0, Math.min(drag.s0 + d, it.end - 0.2));
    else if (side === 'end') it.end = Math.min(T(), Math.max(drag.e0 + d, it.start + 0.2));
    else { it.start = Math.max(0, Math.min(T() - len, drag.s0 + d)); it.end = it.start + len; }
    cfg.onDrag?.(it);
    live();
    paintBars();
    // المعاينة تعرض الإطار عند الطرف الذي يُسحب
    app.preview.seek(side === 'end' ? Math.max(it.start, it.end - 0.04) : it.start + 0.01);
  };
  const up = () => {
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('pointercancel', up);
    const d = drag; drag = null;
    if (d.moved) { pending = null; commit('توقيت'); } else paintBars();
  };
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
}

function barDown(e, it, bar) {
  const x0 = e.clientX, y0 = e.clientY;
  let long = false, moved = false;
  const timer = setTimeout(() => { long = true; navigator.vibrate?.(15); cfg.onLong?.(it); }, 450);
  const mv = (ev) => { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8) { moved = true; clearTimeout(timer); } };
  const up = () => {
    clearTimeout(timer);
    bar.removeEventListener('pointermove', mv);
    bar.removeEventListener('pointerup', up);
    bar.removeEventListener('pointercancel', cancel);
    if (long || moved) return;
    if (cfg.selId?.() === it.id && !app.multiSel) cfg.onTap?.(it, true);
    else cfg.select?.(it);
  };
  const cancel = () => { clearTimeout(timer); bar.removeEventListener('pointerup', up); bar.removeEventListener('pointermove', mv); };
  bar.addEventListener('pointermove', mv);
  bar.addEventListener('pointerup', up);
  bar.addEventListener('pointercancel', cancel);
}
