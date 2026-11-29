// شاشة التوقيت مثل فيفافيديو (طلب أ. علي): شريط صور مصغرة يتحرك تحت مؤشر ثابت في الوسط.
// «إضافة» يبدأ العنصر عند المؤشر ويشغّل الفيديو فيمتد شريطه الملون مع التشغيل، و«إنهاء» يحدد نهايته.
// بعدها يُضبط بالمقبضين ‹ ›، ويصير الزر «حذف» حين يقف المؤشر داخل العنصر المحدد.
// يُستعمل للتأثيرات والملصقات والصور والنصوص.
import { app, on, commit, live } from '../app.js';
import { layout, fmtTime } from '../core/timeline.js';
import * as lib from '../media/library.js';
import { h } from './dom.js';
import { icon } from './icons.js';

const PPS = 48; // بكسل لكل ثانية

// التسجيل مستقل عن اللوحة: قد تُرسم اللوحة من جديد (عند تحديد العنصر) والتسجيل مستمر
let REC = null;
let recHooked = false;
const Tdur = () => Math.max(0.1, layout(app.project).duration);
function finishRec() {
  if (!REC) return;
  const it = REC;
  REC = null;
  if (app.preview.playing) app.preview.pause();
  it.end = Math.min(Tdur(), Math.max(it.start + 0.2, app.preview.time));
  commit('توقيت');
}
function hookRec() {
  if (recHooked) return;
  recHooked = true;
  app.preview.onTime((t, playing) => {
    if (!REC) return;
    if (!playing || t >= Tdur() - 0.02) return finishRec();
    // إن تجاوز التسجيل المدة الطبيعية نمدّ العنصر حتى يبقى ظاهرًا
    if (REC.end < t + 0.3) { REC.end = Math.min(Tdur(), t + 2); app.preview.dirty = true; }
  });
}

// cfg: { color, items(), selId(), select(it), label(it), add(t) -> عنصر جديد في المشروع (بلا commit),
//        remove(it), canAdd(), natural(it) مدة العنصر أثناء التسجيل, addLabel }
export function timingBar(cfg) {
  const T = () => Math.max(0.1, layout(app.project).duration);
  const strip = h('div.tm-strip', { dir: 'ltr' });
  const track = h('div.tm-track');
  const film = h('div.tm-film');
  const ranges = h('div.tm-ranges');
  track.append(film, ranges);
  strip.append(track);
  const tlabel = h('span.tm-time');
  const playB = h('button.ib.sm.tm-play', { type: 'button', 'aria-label': 'تشغيل', onclick: () => app.preview.toggle() });
  const main = h('button.btn.tm-main', { type: 'button' });
  const chips = h('div.chips.tm-chips');
  const el = h('div.tm', { style: { '--c': cfg.color || '#F5C542' } },
    h('div.tm-row', {}, playB, h('div.tm-box', {}, strip, h('div.tm-head'), tlabel)),
    h('div.tm-act', {}, main), chips);

  hookRec();
  let drag = null;
  let pad = 0, lastSet = -1, filmKey = '';

  const sel = () => cfg.items().find((x) => x.id === cfg.selId()) || null;

  function paintFilm() {
    const lay = layout(app.project);
    const key = lay.items.map((it) => it.clip.id + ':' + it.dur.toFixed(2)).join('|') + '|' + pad;
    if (key === filmKey) return;
    filmKey = key;
    film.innerHTML = '';
    film.style.left = pad + 'px';
    for (const it of lay.items) {
      const rec = lib.cachedRecord(it.clip.mediaId);
      film.append(h('div.tm-cell', { style: { width: it.dur * PPS + 'px', backgroundImage: rec?.thumb ? `url(${rec.thumb})` : '' } }));
    }
  }
  function paintRanges() {
    const s = cfg.selId(), t = app.preview.time;
    ranges.innerHTML = '';
    ranges.style.left = pad + 'px';
    for (const it of cfg.items()) {
      const end = it === REC ? Math.max(it.start + 0.05, t) : it.end;
      const r = h('div.tm-range' + (it.id === s ? '.sel' : '') + (it === REC ? '.rec' : ''), {
        style: { left: it.start * PPS + 'px', width: Math.max(4, (end - it.start) * PPS) + 'px' },
        onclick: (e) => { if (!e.target.closest('.tm-h')) cfg.select(it); },
      });
      if (it.id === s && it !== REC) {
        for (const side of ['start', 'end']) {
          const hd = h('span.tm-h.' + side, { 'aria-label': side === 'start' ? 'بداية' : 'نهاية' }, side === 'start' ? '‹' : '›');
          hd.addEventListener('pointerdown', (e) => {
            e.preventDefault(); e.stopPropagation();
            hd.setPointerCapture(e.pointerId);
            drag = { it, side, x0: e.clientX, v0: it[side] };
          });
          hd.addEventListener('pointermove', (e) => {
            if (!drag) return;
            const v = drag.v0 + (e.clientX - drag.x0) / PPS;
            if (drag.side === 'start') drag.it.start = Math.max(0, Math.min(v, drag.it.end - 0.2));
            else drag.it.end = Math.min(T(), Math.max(v, drag.it.start + 0.2));
            app.preview.dirty = true;
            paintRanges();
          });
          const up = () => { if (!drag) return; const d = drag; drag = null; commit('توقيت'); app.preview.seek(d.side === 'start' ? d.it.start + 0.01 : d.it.end - 0.05); };
          hd.addEventListener('pointerup', up);
          hd.addEventListener('pointercancel', up);
          r.append(hd);
        }
      }
      ranges.append(r);
    }
  }
  function paintMain() {
    const t = app.preview.time, s = sel();
    main.className = 'btn tm-main';
    if (REC) { main.textContent = 'إنهاء'; main.classList.add('rec'); main.disabled = false; }
    else if (s && t >= s.start - 0.01 && t <= s.end + 0.01) { main.textContent = 'حذف'; main.classList.add('danger'); main.disabled = false; }
    else { main.textContent = cfg.addLabel || 'إضافة'; main.classList.add('pri'); main.disabled = !cfg.canAdd(); }
    playB.innerHTML = icon(app.preview.playing ? 'pause' : 'play', 18);
    tlabel.textContent = fmtTime(t, true);
  }
  function paintChips() {
    chips.innerHTML = '';
    const list = cfg.items().slice().sort((a, b) => a.start - b.start);
    if (!list.length) return;
    chips.append(h('small.tm-lbl', {}, 'مضافة'));
    for (const it of list) chips.append(h('button.chip' + (it.id === cfg.selId() ? '.on' : ''), { type: 'button', 'data-tmid': it.id, onclick: () => { cfg.select(it); app.preview.seek(it.start + 0.01); } }, cfg.label(it), h('small', {}, fmtTime(it.start))));
  }
  function syncScroll() {
    const x = app.preview.time * PPS;
    if (Math.abs(strip.scrollLeft - x) > 0.5) { lastSet = x; strip.scrollLeft = x; }
  }
  function layoutSizes() {
    pad = Math.round(strip.clientWidth / 2);
    track.style.width = T() * PPS + pad * 2 + 'px';
    filmKey = '';
    paintFilm(); paintRanges(); syncScroll();
  }
  function paintAll() { paintFilm(); paintRanges(); paintMain(); paintChips(); }

  strip.addEventListener('scroll', () => {
    if (Math.abs(strip.scrollLeft - lastSet) < 1) return;
    lastSet = -1;
    if (REC) return;
    if (app.preview.playing) app.preview.pause();
    app.preview.seek(Math.min(T(), strip.scrollLeft / PPS));
  }, { passive: true });

  function finish() { finishRec(); paintAll(); }
  main.addEventListener('click', () => {
    const t = app.preview.time, s = sel();
    if (REC) return finish();
    if (s && t >= s.start - 0.01 && t <= s.end + 0.01) { cfg.remove(s); paintAll(); return; }
    if (!cfg.canAdd()) return;
    const start = t >= T() - 0.1 ? 0 : t;
    if (start !== t) app.preview.seek(0);
    const it = cfg.add(start);
    if (!it) return;
    it.start = start;
    it.end = Math.min(T(), start + Math.max(0.5, cfg.natural?.(it) || 3));
    REC = it;
    live();
    app.preview.play();
    paintAll();
  });

  const offT = app.preview.onTime(() => {
    syncScroll();
    paintMain();
    if (REC) paintRanges();
  });
  const offP = on((what) => { if (what !== 'live' && !drag) { track.style.width = T() * PPS + pad * 2 + 'px'; paintAll(); } });
  const ro = new ResizeObserver(() => layoutSizes());
  ro.observe(strip);
  paintAll();
  requestAnimationFrame(layoutSizes);
  return { el, cleanup: () => { offT(); offP(); ro.disconnect(); }, finish, recording: () => !!REC };
}
