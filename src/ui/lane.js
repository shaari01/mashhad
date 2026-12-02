// «قاعدة مشهد الأساسية» (التصحيحات الموحّدة §12): في تبويبات النص والموسيقى والملصقات والمؤثرات
// تعرض المعاينة الفيديو كاملًا، وتحتها شريط زمني واحد للفيديو كله بمؤشر ثابت في الوسط،
// وتحته طبقات هذا التبويب فقط، كل طبقة شريط ملوّن في مكانها من الزمن.
// اللمس يحدد الطبقة، والمقبضان ‹ › يحددان مدتها، وسحب الطبقة المحددة ينقلها في الزمن،
// والضغط المطوّل يبدأ «التحديد المتعدد». تمرير الشريط يحرّك المؤشر.
import { app, on, commit, live } from '../app.js';
import { layout, fmtTime } from '../core/timeline.js';
import * as lib from '../media/library.js';
import { h, $ } from './dom.js';
import { icon } from './icons.js';

const PPS = 40; // بكسل لكل ثانية
let cfg = null;
let built = null;

const T = () => Math.max(0.5, layout(app.project).duration);

export function setLane(c) {
  cfg = c;
  build();
  paint();
}
export const laneCfg = () => cfg;

function build() {
  const box = $('#lane');
  if (built?.box === box && built.box.isConnected) return;
  const sc = h('div.ln-scroll', { dir: 'ltr' });
  const track = h('div.ln-track');
  const film = h('div.ln-film');
  const rows = h('div.ln-rows');
  track.append(film, rows);
  sc.append(track);
  const time = h('span.ln-time', { dir: 'ltr' });
  box.replaceChildren(sc, h('div.ln-head'), time);
  built = { box, sc, track, film, rows, time, pad: 0, last: -1, filmKey: '' };
  sc.addEventListener('scroll', () => {
    if (Math.abs(sc.scrollLeft - built.last) < 1) return;
    built.last = -1;
    if (drag) return;
    if (app.preview.playing) app.preview.pause();
    app.preview.seek(Math.min(T(), Math.max(0, sc.scrollLeft / PPS)));
  }, { passive: true });
  new ResizeObserver(() => sizes()).observe(sc);
  app.preview.onTime((t) => { if (!document.body.classList.contains('lane-on')) return; syncScroll(t); built.time.textContent = fmtTime(t, true); });
  on((w) => { if (w === 'live') { if (!drag) paintBars(); return; } if (!drag) paint(); });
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

// توزيع الطبقات على صفوف لا تتداخل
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
function paintBars() {
  if (!built || !cfg) return;
  const rows = built.rows;
  rows.style.left = built.pad + 'px';
  const items = cfg.items();
  const { out, n } = pack(items);
  rows.style.height = n * 22 + 'px';
  built.box.style.setProperty('--rows', Math.min(3, n));
  const sel = cfg.selId?.();
  const multi = app.multiSel;
  rows.replaceChildren();
  for (const [it, r] of out) {
    const isSel = it.id === sel && !multi;
    const bar = h('div.ln-bar' + (isSel ? '.sel' : '') + (multi?.has(it.id) ? '.multi' : '') + (it.hidden ? '.off' : ''), {
      style: { left: it.start * PPS + 'px', width: Math.max(10, (it.end - it.start) * PPS) + 'px', top: r * 22 + 'px', '--c': cfg.color },
      'data-lid': it.id, 'aria-label': cfg.name?.(it) || '',
    });
    const lab = cfg.label?.(it);
    if (lab) bar.append(typeof lab === 'string' ? h('span.ln-lab', { dir: 'rtl' }, lab) : lab);
    if (it.locked) bar.insertAdjacentHTML('beforeend', icon('lock', 10));
    if (isSel && !it.locked) {
      for (const side of ['start', 'end']) {
        const hd = h('span.ln-h.' + side, {}, side === 'start' ? '‹' : '›');
        hd.addEventListener('pointerdown', (e) => beginDrag(e, it, side, hd));
        bar.append(hd);
      }
    }
    bar.addEventListener('pointerdown', (e) => barDown(e, it, bar, isSel));
    rows.append(bar);
  }
}

function beginDrag(e, it, side, el) {
  e.preventDefault(); e.stopPropagation();
  el.setPointerCapture(e.pointerId);
  drag = { it, side, x0: e.clientX, s0: it.start, e0: it.end, moved: false };
  const move = (ev) => {
    const d = (ev.clientX - drag.x0) / PPS;
    if (Math.abs(ev.clientX - drag.x0) > 2) drag.moved = true;
    const len = drag.e0 - drag.s0;
    if (side === 'start') it.start = Math.max(0, Math.min(drag.s0 + d, it.end - 0.2));
    else if (side === 'end') it.end = Math.min(T() + 30, Math.max(drag.e0 + d, it.start + 0.2));
    else { it.start = Math.max(0, drag.s0 + d); it.end = it.start + len; }
    cfg.onDrag?.(it);
    live();
    paintBars();
  };
  const up = () => {
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('pointercancel', up);
    const d = drag; drag = null;
    if (d.moved) { commit('توقيت'); app.preview.seek(side === 'end' ? it.end - 0.05 : it.start + 0.01); }
    else paintBars();
  };
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
}

function barDown(e, it, bar, isSel) {
  if (e.target.closest('.ln-h')) return;
  const x0 = e.clientX, y0 = e.clientY;
  let long = false, moved = false;
  const timer = setTimeout(() => { long = true; navigator.vibrate?.(15); cfg.onLong?.(it); }, 450);
  if (isSel && !it.locked && !app.multiSel) {
    // الطبقة المحددة تُسحب في الزمن
    e.preventDefault();
    clearTimeout(timer);
    beginDrag(e, it, 'move', bar);
    const tapUp = (ev) => { bar.removeEventListener('pointerup', tapUp); if (Math.abs(ev.clientX - x0) < 4) cfg.onTap?.(it, true); };
    bar.addEventListener('pointerup', tapUp);
    return;
  }
  const mv = (ev) => { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8) { moved = true; clearTimeout(timer); } };
  const up = () => {
    clearTimeout(timer);
    bar.removeEventListener('pointermove', mv);
    bar.removeEventListener('pointerup', up);
    bar.removeEventListener('pointercancel', cancel);
    if (!long && !moved) cfg.select?.(it);
  };
  const cancel = () => { clearTimeout(timer); bar.removeEventListener('pointerup', up); bar.removeEventListener('pointermove', mv); };
  bar.addEventListener('pointermove', mv);
  bar.addEventListener('pointerup', up);
  bar.addEventListener('pointercancel', cancel);
}
