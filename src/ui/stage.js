// السحب على المعاينة: تحريك النصوص والملصقات بالإصبع أو الفأرة، وتكبيرها بإصبعين أو بعجلة الفأرة.
import { app, select, live, commit, edit, findSelected } from '../app.js';
import { icon } from './icons.js';
import { hitBoxes } from '../engine/text.js';
import { $ } from './dom.js';

const providers = []; // {type, boxes: () => Map(id->box), get: id => obj, onSelect}
export function registerDraggable(p) { providers.push(p); }

registerDraggable({ type: 'text', boxes: () => hitBoxes, get: (id) => app.project.texts.find((t) => t.id === id), sizeKey: 'size', rotKey: 'rotation' });

function hit(nx, ny) {
  // الأحدث فوق، والمحدد أولًا
  const sel = app.selected;
  for (const p of providers) {
    if (sel?.type === p.type) { const b = p.boxes().get(sel.id); if (b && inside(b, nx, ny)) return { p, id: sel.id }; }
  }
  for (const p of [...providers].reverse()) {
    for (const [id, b] of [...p.boxes()].reverse()) {
      if (!inside(b, nx, ny)) continue;
      if (p.get(id)?.kind === 'fx') continue; // طبقات التأثير تُختار من شريط الطبقات لا باللمس
      return { p, id };
    }
  }
  return null;
}
const inside = (b, x, y) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
export const stageDragging = () => !!window.__stageDrag;
// وضع «حدّد نقطة»: لمسة على المعاينة تعطي موضعها (مثل نقطة بداية النار) بدل التحديد والسحب
let pickFn = null;
export function setStagePick(fn) { pickFn = fn; document.body.classList.toggle('stage-pick', !!fn); }

export function installStage({ onOpen } = {}) {
  const cv = $('#preview');
  const pointers = new Map();
  let drag = null;
  cv.addEventListener('pointerdown', (e) => {
    const r = cv.getBoundingClientRect();
    const nx = (e.clientX - r.left) / r.width, ny = (e.clientY - r.top) / r.height;
    if (pickFn) { e.preventDefault(); pickFn(Math.max(0, Math.min(1, nx)), Math.max(0, Math.min(1, ny))); return; }
    if (window.__framing) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2 && drag) { // تكبير بإصبعين
      const [a, b] = [...pointers.values()];
      drag.pinch0 = Math.hypot(a.x - b.x, a.y - b.y);
      drag.size0 = drag.obj[drag.p.sizeKey];
      drag.ang0 = Math.atan2(b.y - a.y, b.x - a.x);
      drag.rot0 = drag.obj[drag.p.rotKey] || 0;
      return;
    }
    const hh = hit(nx, ny);
    if (!hh) { if (!app.preview.playing && app.selected && ['text', 'overlay'].includes(app.selected.type)) select(null); return; }
    const obj = hh.p.get(hh.id);
    if (!obj) return;
    if (obj.locked) { if (!(app.selected?.type === hh.p.type && app.selected.id === hh.id)) select(hh.p.type, hh.id); return; }
    cv.setPointerCapture(e.pointerId);
    if (!(app.selected?.type === hh.p.type && app.selected.id === hh.id)) { select(hh.p.type, hh.id); onOpen?.(hh.p.type, obj); }
    drag = { p: hh.p, obj, sx: nx, sy: ny, ox: obj.x, oy: obj.y, odx: obj.dx || 0, ody: obj.dy || 0, moved: false };
    window.__stageDrag = true;
    e.preventDefault();
  });
  cv.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!drag) return;
    if (pointers.size >= 2 && drag.pinch0) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      drag.obj[drag.p.sizeKey] = Math.max(0.02, Math.min(1.5, drag.size0 * (d / drag.pinch0)));
      // إصبعان على العنصر: تحجيم وتدوير معًا
      if (drag.p.rotKey) {
        let r = drag.rot0 + ((Math.atan2(b.y - a.y, b.x - a.x) - drag.ang0) * 180) / Math.PI;
        r = ((r + 180) % 360 + 360) % 360 - 180;
        if (Math.abs(r) < 3) r = 0;
        drag.obj[drag.p.rotKey] = Math.round(r);
      }
      drag.moved = true;
      live();
      return;
    }
    const r = cv.getBoundingClientRect();
    const nx = (e.clientX - r.left) / r.width, ny = (e.clientY - r.top) / r.height;
    if (drag.obj.track?.length) {
      // ملصق متتبَّع: السحب يزيح الملصق عن النقطة المتتبَّعة
      drag.obj.dx = drag.odx + nx - drag.sx;
      drag.obj.dy = drag.ody + ny - drag.sy;
    } else {
      drag.obj.x = Math.max(0, Math.min(1, drag.ox + nx - drag.sx));
      drag.obj.y = Math.max(0, Math.min(1, drag.oy + ny - drag.sy));
      // التصاق بالمنتصف
      if (Math.abs(drag.obj.x - 0.5) < 0.02) drag.obj.x = 0.5;
    }
    drag.moved = true;
    live();
  });
  const up = (e) => {
    pointers.delete(e.pointerId);
    if (drag && pointers.size === 0) { if (drag.moved) commit('تحريك'); drag = null; window.__stageDrag = false; }
  };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', (e) => {
    const s = app.selected;
    const p = providers.find((x) => x.type === s?.type);
    const obj = p && findSelected();
    if (!obj || obj.locked || e.ctrlKey) return;
    e.preventDefault();
    obj[p.sizeKey] = Math.max(0.02, Math.min(1.5, obj[p.sizeKey] * (e.deltaY < 0 ? 1.06 : 0.94)));
    live();
    clearTimeout(cv._wt); cv._wt = setTimeout(() => commit('تكبير'), 400);
  }, { passive: false });

  const hd = installHandles(cv);
  // إطار حول العنصر المحدد، ومقابضه: ✕ حذف، ✎ كتابة، ↔ تكبير وتدوير بإصبع واحد
  app.preview.extraDraw = (ctx, W, H) => {
    const s = app.selected;
    const p = providers.find((x) => x.type === s?.type);
    const b = p?.boxes().get(s.id);
    hd.place(b && !window.__framing ? b : null, p, s);
    if (!b) return;
    ctx.save();
    ctx.strokeStyle = '#F7A55C';
    ctx.lineWidth = Math.max(2, W / 200);
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(b.x * W, b.y * H, b.w * W, b.h * H);
    ctx.restore();
  };
}

// مقابض العنصر المحدد على المعاينة (مثل فيفافيديو)
function installHandles(cv) {
  const ov = $('#stage-overlay');
  const mk = (cls, ic, label) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'sh ' + cls; b.setAttribute('aria-label', label); b.dataset.testid = cls;
    b.innerHTML = icon(ic, 14);
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    ov.append(b);
    return b;
  };
  const x = mk('sh-x', 'close', 'حذف');
  const ed = mk('sh-ed', 'text', 'كتابة');
  const rs = mk('sh-rs', 'transform', 'تكبير');
  let cur = null;
  const hide = () => { for (const b of [x, ed, rs]) b.style.display = 'none'; };
  hide();
  x.onclick = () => {
    const s = app.selected; if (!s) return;
    const key = s.type === 'text' ? 'texts' : 'overlays';
    edit('حذف', (pr) => { pr[key] = pr[key].filter((o) => o.id !== s.id); });
    select(null);
  };
  ed.onclick = () => { const o = findSelected(); if (!o) return; if (app.selected.type === 'text') window.__textWin?.(o); else window.__bubbleWin?.(o); };
  rs.addEventListener('pointerdown', (e) => {
    const o = findSelected();
    if (!o || !cur || o.locked) return;
    e.preventDefault();
    rs.setPointerCapture(e.pointerId);
    const r = cv.getBoundingClientRect();
    const b = cur.b;
    const cx = r.left + (b.x + b.w / 2) * r.width, cy = r.top + (b.y + b.h / 2) * r.height;
    const d0 = Math.hypot(e.clientX - cx, e.clientY - cy) || 1, a0 = Math.atan2(e.clientY - cy, e.clientX - cx);
    const s0 = o[cur.p.sizeKey], r0 = o[cur.p.rotKey] || 0, p = cur.p;
    const mv = (ev) => {
      const d = Math.hypot(ev.clientX - cx, ev.clientY - cy);
      o[p.sizeKey] = Math.max(0.02, Math.min(1.5, s0 * d / d0));
      if (p.rotKey) {
        let rr = r0 + ((Math.atan2(ev.clientY - cy, ev.clientX - cx) - a0) * 180) / Math.PI;
        rr = ((rr + 180) % 360 + 360) % 360 - 180;
        if (Math.abs(rr) < 3) rr = 0;
        o[p.rotKey] = Math.round(rr);
      }
      live();
    };
    const up = () => { rs.removeEventListener('pointermove', mv); rs.removeEventListener('pointerup', up); rs.removeEventListener('pointercancel', up); commit('تكبير'); };
    rs.addEventListener('pointermove', mv);
    rs.addEventListener('pointerup', up);
    rs.addEventListener('pointercancel', up);
  });
  return {
    place(b, p, s) {
      cur = b ? { b, p } : null;
      if (!b || app.preview.playing) return hide();
      const L = cv.offsetLeft, T = cv.offsetTop, W = cv.offsetWidth, H = cv.offsetHeight;
      const at = (el, nx, ny) => { el.style.display = 'grid'; el.style.left = L + nx * W + 'px'; el.style.top = T + ny * H + 'px'; };
      at(x, b.x + b.w, b.y);
      at(rs, b.x + b.w, b.y + b.h);
      const o = findSelected();
      if (s.type === 'text' || (o?.kind === 'shape' && ['bubble', 'think', 'burst'].includes(o.content))) at(ed, b.x, b.y); else ed.style.display = 'none';
    },
  };
}
