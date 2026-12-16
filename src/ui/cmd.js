import { oneWord } from './uicons.js';
// نموذج «كلمة» في «مشهد» (التصحيحات الموحّدة §2 و§6 و§8، والرسالة 4 §3):
// - صفحة العزل: تختفي التبويبات والطبقات والأدوات، وتبقى المعاينة، وتحتها صف أوامر الأداة وأداة تحكم واحدة
//   (منزلق رفيع، أو منزلقات اللون الثلاثة، أو شريط اختيار)، ولا تتجاوز منطقة الأدوات 20% من الشاشة.
// - ✕ (تجاهل، مع تأكيد) و✓ (اعتماد) في الشريط العلوي.
// - القائمة السياقية قرب الإصبع: أيقونة + كلمة لكل أمر.
// - اسم الأيقونة بكلمة واحدة في فقاعة عند الضغط المطوّل أو مرور الفأرة.
import { app, live, commit, markPoint, rollbackTo, changedSince, emit } from '../app.js';
import { iso } from '../engine/render.js';
import { h, $, confirmBox } from './dom.js';
import { icon } from './icons.js';

// ———— فقاعة الاسم ————
let tipEl = null, tipTimer = 0;
export function showTip(el, text) {
  hideTip();
  if (!text) return;
  text = oneWord(el, text);
  tipEl = h('div.tipb', { role: 'tooltip' }, text);
  document.body.append(tipEl);
  const r = el.getBoundingClientRect(), tr = tipEl.getBoundingClientRect();
  tipEl.style.left = Math.max(4, Math.min(innerWidth - tr.width - 4, r.left + r.width / 2 - tr.width / 2)) + 'px';
  const above = r.top - tr.height - 6;
  tipEl.style.top = (above > 4 ? above : r.bottom + 6) + 'px';
  tipTimer = setTimeout(hideTip, 1400);
}
export function hideTip() { clearTimeout(tipTimer); tipEl?.remove(); tipEl = null; }

// زر أيقونة: لمسة = الأمر، ضغط مطوّل = الاسم (ولا يُنفَّذ)، والفأرة تعرض الاسم عند المرور
export function ibtn(ic, label, run, { cls = '', testid, size = 20, attrs = {} } = {}) {
  const b = h('button.ib2' + (cls ? '.' + cls.split(' ').filter(Boolean).join('.') : ''), { type: 'button', 'aria-label': label, 'data-testid': testid, ...attrs });
  b.innerHTML = icon(ic, size);
  return withName(b, label, run);
}
export function withName(b, label, run) {
  let timer = 0, long = false, hov = 0;
  b.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    long = false;
    timer = setTimeout(() => { long = true; showTip(b, label); navigator.vibrate?.(8); }, 450);
  });
  const stop = () => clearTimeout(timer);
  b.addEventListener('pointerup', stop);
  b.addEventListener('pointercancel', stop);
  b.addEventListener('pointerleave', () => { stop(); clearTimeout(hov); });
  b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') hov = setTimeout(() => { if (b.isConnected && b.matches(':hover')) showTip(b, label); }, 450); });
  b.addEventListener('contextmenu', (e) => e.preventDefault());
  b.addEventListener('click', (e) => { clearTimeout(hov); hideTip(); if (long) { long = false; e.preventDefault(); return; } run?.(e); });
  return b;
}

// ———— منزلق رفيع آمن للمس: لا يتحرك إلا بسحب المقبض نفسه (بالفأرة يعمل النقر على المسار) ————
export function thin({ min, max, step = 0.01, value, fmt = (v) => String(v), oninput, onchange, label = '', grad = null, testid = 'thin' }) {
  min = +min; max = +max; step = +step;
  let v = Math.min(max, Math.max(min, +value || 0));
  const dec = Math.max(0, (String(step).split('.')[1] || '').length);
  const q = (x) => +Math.min(max, Math.max(min, Math.round((x - min) / step) * step + min)).toFixed(dec);
  const fill = h('div.tfill'), knob = h('div.tknob');
  const track = h('div.ttrack', { role: 'slider', tabindex: 0, 'aria-label': label, 'aria-valuemin': min, 'aria-valuemax': max, 'data-testid': testid }, h('div.trail', {}, fill), knob);
  const val = h('span.tval');
  if (grad) { track.classList.add('grad'); track.querySelector('.trail').style.background = grad; }
  const paint = () => {
    const p = max > min ? (v - min) / (max - min) : 0;
    fill.style.width = p * 100 + '%';
    knob.style.right = `calc(${p * 100}% - 8px)`;
    track.setAttribute('aria-valuenow', v);
    val.textContent = fmt(v);
  };
  const set = (x, done) => {
    const nv = q(x);
    if (nv !== v) { v = nv; paint(); oninput?.(v); }
    if (done) onchange?.(v);
  };
  let drag = null;
  track.addEventListener('pointerdown', (e) => {
    const r = track.getBoundingClientRect(), kr = knob.getBoundingClientRect();
    const onKnob = Math.abs(e.clientX - (kr.left + kr.width / 2)) < 24;
    if (!onKnob && e.pointerType !== 'mouse') return;
    e.preventDefault();
    track.setPointerCapture(e.pointerId);
    if (!onKnob) set(min + ((r.right - e.clientX) / r.width) * (max - min));
    drag = { x0: e.clientX, v0: v, w: r.width };
  });
  track.addEventListener('pointermove', (e) => { if (drag) set(drag.v0 + ((drag.x0 - e.clientX) / drag.w) * (max - min)); });
  const end = () => { if (!drag) return; drag = null; onchange?.(v); };
  track.addEventListener('pointerup', end);
  track.addEventListener('pointercancel', end);
  track.addEventListener('keydown', (e) => {
    const d = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowRight' || e.key === 'ArrowDown' ? -1 : 0;
    if (d) { e.preventDefault(); set(v + d * step, true); }
  });
  paint();
  const row = h('div.thin', {}, track, val);
  row._set = (x) => set(x, true);
  row._get = () => v;
  row._paint = (x) => { v = q(x); paint(); };
  track._set = row._set;
  return row;
}

// ———— اللون: ثلاثة منزلقات رفيعة (الصبغة، الإشباع، الدرجة) تتلون حيًا، ومربع اللون (HEX في اللابتوب فقط) ————
export function hexToHsl(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  const n = m ? parseInt(m[1], 16) : 0xffffff;
  const r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  let hh = 0, s = 0;
  if (mx !== mn) {
    const d = mx - mn;
    s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    hh = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    hh *= 60;
  }
  return { h: Math.round(hh), s: Math.round(s * 100), l: Math.round(l * 100) };
}
export function hslToHex({ h: hh, s, l }) {
  s /= 100; l /= 100;
  const k = (n) => (n + hh / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))));
  return '#' + [f(0), f(8), f(4)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
export function hslPicker(value, { oninput, onchange } = {}) {
  const c = hexToHsl(value);
  const sw = h('button.hswatch', { type: 'button', 'aria-label': 'اللون', 'data-testid': 'hsl-swatch' });
  const emit = (done) => { const hex = hslToHex(c); sw.style.background = hex; paintGrad(); (done ? onchange : oninput)?.(hex); };
  const H = thin({ min: 0, max: 360, step: 1, value: c.h, fmt: () => '', label: 'اللون', testid: 'hsl-h', oninput: (v) => { c.h = v; emit(); }, onchange: () => emit(true) });
  const S = thin({ min: 0, max: 100, step: 1, value: c.s, fmt: () => '', label: 'الإشباع', testid: 'hsl-s', oninput: (v) => { c.s = v; emit(); }, onchange: () => emit(true) });
  // الدرجة من الفاتح (يمين) إلى القاتم: قيمة المنزلق = 100 − الإضاءة، لتطابق ألوان المسار
  const L = thin({ min: 0, max: 100, step: 1, value: 100 - c.l, fmt: () => '', label: 'الدرجة', testid: 'hsl-l', oninput: (v) => { c.l = 100 - v; emit(); }, onchange: () => emit(true) });
  // المنزلقات من اليمين إلى اليسار: القيمة الصغرى يمينًا
  const rail = (row, css) => { const r = row.querySelector('.trail'); row.querySelector('.ttrack').classList.add('grad'); r.style.background = css; };
  function paintGrad() {
    const hues = Array.from({ length: 7 }, (_, i) => `hsl(${i * 60} 100% 50%)`).join(',');
    rail(H, `linear-gradient(to left, ${hues})`);
    rail(S, `linear-gradient(to left, hsl(${c.h} 0% ${c.l}%), hsl(${c.h} 100% ${c.l}%))`);
    rail(L, `linear-gradient(to left, hsl(${c.h} ${c.s}% 100%), hsl(${c.h} ${c.s}% 50%), hsl(${c.h} ${c.s}% 0%))`);
  }
  sw.style.background = hslToHex(c);
  paintGrad();
  sw.onclick = () => {
    if (document.body.dataset.ui !== 'laptop') return; // في الجوال لا يفتح شيئًا
    const inp = h('input.hexin', { value: hslToHex(c), dir: 'ltr', maxlength: 7, 'data-testid': 'hsl-hex' });
    sw.replaceWith(inp);
    inp.focus(); inp.select();
    const fin = () => {
      if (!inp.isConnected) return;
      inp.replaceWith(sw);
      if (/^#?[0-9a-f]{6}$/i.test(inp.value.trim())) {
        Object.assign(c, hexToHsl(inp.value.trim()));
        H._paint(c.h); S._paint(c.s); L._paint(100 - c.l);
        emit(true);
      }
    };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') fin(); if (e.key === 'Escape') inp.replaceWith(sw); });
    inp.addEventListener('blur', fin);
  };
  return h('div.hsl', { 'data-testid': 'hsl' }, h('div.hsl-rows', {}, H, S, L), sw);
}

// ———— صفحة العزل ————
// tool: { id, icon, label, cmds: () => [cmd], iso?: () => {type,id} | null, onClose?, onOk? }
// cmd: { id, icon, label, run?, on?, slider?: {min,max,step,get,set,fmt}, color?: {get,set}, strip?: (box) => cleanup, keep?: true }
let cur = null;
export const isoTool = () => cur?.tool || null;
export const isoOpen = () => !!cur;

export function openIso(tool) {
  if (cur) closeIso(true);
  const el = $('#iso');
  const ctl = h('div.isoctl');
  const row = h('div.isocmds', { role: 'toolbar', 'aria-label': tool.label, 'data-testid': 'isocmds' });
  el.replaceChildren(ctl, row);
  cur = { tool, el, ctl, row, mark: markPoint(), pick: -1, cleanup: null, cmds: [] };
  document.body.classList.add('iso-page');
  el.classList.remove('hidden');
  syncTarget();
  renderCmds();
  // أول أداة تحكم تُفتح مباشرة
  const first = cur.cmds.findIndex((c) => c.slider || c.color || c.strip);
  if (first >= 0 && !tool.noAuto) pickCmd(first);
  document.dispatchEvent(new CustomEvent('iso', { detail: tool.id }));
  app.preview.dirty = true;
}

function syncTarget() {
  const t = cur?.tool.iso?.();
  iso.on = !!t;
  iso.type = t?.type || null;
  iso.id = t?.id || null;
  if (app.preview) app.preview.dirty = true;
}

function cmdList() {
  const list = (cur.tool.cmds?.() || []).filter(Boolean);
  if (cur.tool.iso?.()) list.push({ id: 'isoalpha', icon: 'layers', label: 'الباقي', slider: { min: 0, max: 100, step: 5, get: () => Math.round(iso.alpha * 100), set: (v) => { iso.alpha = v / 100; app.preview.dirty = true; }, fmt: (v) => v + '%', nohist: true } });
  return list;
}

export function renderCmds() {
  if (!cur) return;
  const keepId = cur.cmds[cur.pick]?.id;
  cur.cmds = cmdList();
  cur.row.replaceChildren();
  cur.cmds.forEach((c, i) => {
    const b = ibtn(c.icon, c.label, () => pickCmd(i), { cls: 'cmd' + (c.on?.() ? ' on' : '') + (c.disabled?.() ? ' dis' : ''), testid: 'cmd-' + c.id });
    cur.row.append(b);
  });
  if (keepId) { const j = cur.cmds.findIndex((c) => c.id === keepId); cur.pick = j; markPick(); }
}
function markPick() { if (!cur) return; [...cur.row.children].forEach((b, i) => b.classList.toggle('sel', i === cur.pick)); }

export async function pickCmd(i) {
  if (!cur) return;
  const c = cur.cmds[i];
  if (!c) return;
  if (c.disabled?.()) return;
  if (c.run) {
    await c.run();
    if (!cur) return;
    renderCmds();
    if (c.slider || c.color || c.strip) showControl(i);
    else if (!c.keep && cur.pick >= 0 && cur.cmds[cur.pick]) showControl(cur.pick, true);
    return;
  }
  if (c.slider || c.color || c.strip) showControl(i);
}

export function showControl(i, refresh = false) {
  if (!cur) return;
  const c = cur.cmds[i];
  cur.cleanup?.();
  cur.cleanup = null;
  cur.ctl.replaceChildren();
  cur.pick = c ? i : -1;
  markPick();
  if (!c) return;
  if (c.slider) {
    const s = c.slider;
    let began = false;
    cur.ctl.append(thin({
      min: s.min, max: s.max, step: s.step || 1, value: s.get(), fmt: s.fmt || ((v) => String(Math.round(v))), label: c.label, testid: 'iso-slider',
      oninput: (v) => { s.set(v); began = true; if (!s.nohist) live(); },
      onchange: () => { if (began && !s.nohist) commit(c.label); began = false; },
    }));
  } else if (c.color) {
    cur.ctl.append(hslPicker(c.color.get(), {
      oninput: (hex) => { c.color.set(hex); live(); },
      onchange: (hex) => { c.color.set(hex); commit(c.label); },
    }));
  } else if (c.strip) {
    const box = h('div.isostrip', { 'data-testid': 'iso-strip' });
    cur.ctl.append(box);
    cur.cleanup = c.strip(box) || null;
  }
  if (!refresh) app.preview.dirty = true;
}

export function refreshIso() {
  if (!cur) return;
  syncTarget();
  renderCmds();
  if (cur.pick >= 0) showControl(cur.pick, true);
}

export function closeIso(accept = true) {
  if (!cur) return;
  const c = cur;
  cur = null;
  c.cleanup?.();
  c.tool.onClose?.(accept);
  c.el.classList.add('hidden');
  c.el.replaceChildren();
  document.body.classList.remove('iso-page');
  iso.on = false; iso.type = null; iso.id = null;
  if (app.preview) app.preview.dirty = true;
  document.dispatchEvent(new CustomEvent('iso', { detail: null }));
  emit('select');
}
export function okIso() {
  if (!cur) return;
  if (cur.tool.onOk?.() === true) return; // الأداة تنقل إلى خطوة تالية
  closeIso(true);
}
let asking = false;
export async function cancelIso() {
  if (!cur || asking) return false;
  const m = cur.mark;
  if (changedSince(m) || cur.tool.dirty?.()) {
    asking = true;
    const ok = await confirmBox('تجاهل؟', 'تجاهل');
    asking = false;
    if (!ok || !cur || cur.mark !== m) return false;
  }
  closeIso(false);
  rollbackTo(m);
  return true;
}
export const isoCmds = () => (cur ? cur.cmds : []);

// ———— القائمة السياقية: قرب الإصبع، صغيرة، أيقونة + كلمة، وعلى اللابتوب الاختصار بجانبها ————
let menu = null;
export function ctxMenu(x, y, items, { testid = 'ctxmenu' } = {}) {
  closeCtx();
  const laptop = document.body.dataset.ui === 'laptop';
  const m = h('div.ctxm', { role: 'menu', 'data-testid': testid });
  for (const it of items.filter(Boolean)) {
    if (it === '-') { m.append(h('hr')); continue; }
    const b = h('button.cmi' + (it.danger ? '.danger' : '') + (it.on ? '.on' : ''), { type: 'button', role: 'menuitem', disabled: it.disabled, 'data-cmi': it.id || '', onclick: () => { closeCtx(); it.run(); } });
    b.innerHTML = icon(it.icon, 18);
    b.append(h('span', {}, it.label));
    if (laptop && it.key) b.append(h('kbd', {}, it.key));
    m.append(b);
  }
  document.body.append(m);
  const r = m.getBoundingClientRect();
  m.style.left = Math.max(6, Math.min(x - r.width / 2, innerWidth - r.width - 6)) + 'px';
  const up = y - r.height - 14;
  m.style.top = Math.max(6, Math.min(up > 48 ? up : y + 14, innerHeight - r.height - 6)) + 'px';
  menu = m;
  setTimeout(() => document.addEventListener('pointerdown', outside, true), 0);
  return m;
}
function outside(e) { if (menu && !menu.contains(e.target)) closeCtx(); }
export function closeCtx() { menu?.remove(); menu = null; document.removeEventListener('pointerdown', outside, true); }
export const ctxOpen = () => !!menu;
