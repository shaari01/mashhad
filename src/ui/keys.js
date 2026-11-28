// اختصارات لوحة المفاتيح (واجهة اللابتوب): لكل أمر اختصار، ويمكن تغييره من «اختصارات لوحة المفاتيح».
// الحروف تُقرأ من موضع المفتاح (e.code) فتعمل مع لوحة المفاتيح العربية والإنجليزية معًا.
import { app, saveSettings } from '../app.js';
import { h, modal, toast } from './dom.js';

export const ACTIONS = [
  ['play', 'تشغيل وإيقاف', 'space'],
  ['split', 'تقسيم عند المؤشر', 's'],
  ['delete', 'حذف المحدد', 'delete'],
  ['duplicate', 'تكرار المحدد', 'ctrl+d'],
  ['markIn', 'بداية العنصر عند المؤشر', 'i'],
  ['markOut', 'نهاية العنصر عند المؤشر', 'o'],
  ['next', 'إطار للأمام', 'arrowleft'],
  ['prev', 'إطار للخلف', 'arrowright'],
  ['next1', 'ثانية للأمام', 'shift+arrowleft'],
  ['prev1', 'ثانية للخلف', 'shift+arrowright'],
  ['start', 'إلى البداية', 'home'],
  ['end', 'إلى النهاية', 'end'],
  ['undo', 'تراجع', 'ctrl+z'],
  ['redo', 'تقدّم', 'ctrl+y'],
  ['save', 'حفظ', 'ctrl+s'],
  ['export', 'تصدير الفيديو', 'ctrl+e'],
  ['add', 'إضافة مقاطع وصور', 'ctrl+o'],
  ['text', 'نص جديد', 't'],
  ['mode', 'الخط الزمني أو البطاقات', 'shift+t'],
  ['zoomIn', 'تكبير المعاينة', 'ctrl+='],
  ['zoomOut', 'تصغير المعاينة', 'ctrl+-'],
  ['fit', 'ملاءمة الشاشة', 'ctrl+0'],
  ['actual', 'المعاينة بحجمها الحقيقي (100%)', 'ctrl+1'],
  ['tlIn', 'تكبير الخط الزمني', '='],
  ['tlOut', 'تصغير الخط الزمني', '-'],
  ['guide', 'دليل الأدوات', 'f1'],
  ['keys', 'اختصارات لوحة المفاتيح', 'ctrl+/'],
];
const NAMES = Object.fromEntries(ACTIONS.map(([id, label]) => [id, label]));
const DEFAULTS = Object.fromEntries(ACTIONS.map(([id, , k]) => [id, k]));
// أداة ← أمر، لعرض الاختصار في دليل الأدوات وفي القوائم
export const TOOL_KEYS = { split: 'split', delete: 'delete', copy: 'duplicate', add: 'add', text: 'text', trim: ['markIn', 'markOut'] };

let handlers = {};
export function setKeyHandlers(x) { handlers = { ...handlers, ...x }; }
export const keyOf = (id) => (app.settings.keys || {})[id] ?? DEFAULTS[id] ?? '';

const CODES = { Equal: '=', Minus: '-', Slash: '/', Backslash: '\\', Comma: ',', Period: '.', Semicolon: ';', BracketLeft: '[', BracketRight: ']', NumpadAdd: '=', NumpadSubtract: '-' };
export function comboOf(e) {
  let k;
  if (/^Key[A-Z]$/.test(e.code)) k = e.code.slice(3).toLowerCase();
  else if (/^Digit\d$/.test(e.code)) k = e.code.slice(5);
  else if (CODES[e.code]) k = CODES[e.code];
  else if (e.key === ' ') k = 'space';
  else k = (e.key || '').toLowerCase();
  if (['control', 'shift', 'alt', 'meta'].includes(k)) return '';
  return [(e.ctrlKey || e.metaKey) && 'ctrl', e.altKey && 'alt', e.shiftKey && 'shift', k].filter(Boolean).join('+');
}
const PRETTY = { space: 'مسافة', arrowleft: '←', arrowright: '→', arrowup: '↑', arrowdown: '↓', delete: 'Delete', home: 'Home', end: 'End', ctrl: 'Ctrl', shift: 'Shift', alt: 'Alt' };
export const pretty = (c) => (c || '').split('+').map((p) => PRETTY[p] || (p.length === 1 ? p.toUpperCase() : p.toUpperCase())).join('+');
export const keyLabel = (id) => (Array.isArray(id) ? id.map((x) => pretty(keyOf(x))).join(' / ') : pretty(keyOf(id)));

// يُرجع true إن نفّذ أمرًا
export function handleKey(e) {
  const c = comboOf(e);
  if (!c) return false;
  const id = ACTIONS.find(([a]) => keyOf(a) === c)?.[0];
  if (!id || !handlers[id]) return false;
  e.preventDefault();
  handlers[id]();
  return true;
}

export function openKeys() {
  const body = h('div');
  const draw = () => {
    body.innerHTML = '';
    body.append(h('p.hint', {}, 'المس «تغيير» ثم اضغط الاختصار الجديد. يُحفظ تلقائيًا.'));
    for (const [id, label] of ACTIONS) {
      const kbd = h('kbd', { style: { minWidth: '96px', direction: 'ltr', textAlign: 'center' } }, pretty(keyOf(id)) || '—');
      const ch = h('button.btn', { type: 'button', 'data-key': id, onclick: () => {
        kbd.textContent = '…';
        const onkey = async (ev) => {
          ev.preventDefault(); ev.stopPropagation();
          if (ev.key === 'Escape') { document.removeEventListener('keydown', onkey, true); return draw(); }
          const c = comboOf(ev);
          if (!c) return;
          document.removeEventListener('keydown', onkey, true);
          const keys = (app.settings.keys ||= {});
          const other = ACTIONS.find(([a]) => a !== id && keyOf(a) === c);
          if (other) { keys[other[0]] = ''; toast(`أُزيل الاختصار من «${NAMES[other[0]]}»`); }
          keys[id] = c;
          await saveSettings();
          draw();
        };
        document.addEventListener('keydown', onkey, true);
      } }, 'تغيير');
      body.append(h('div.krow', {}, h('span', { style: { flex: 1 } }, label), kbd, ch));
    }
    body.append(h('div.row', {}, h('button.btn', { type: 'button', onclick: async () => { app.settings.keys = {}; await saveSettings(); draw(); toast('أُعيدت الاختصارات الافتراضية'); } }, 'استعادة الافتراضي')));
  };
  draw();
  modal('اختصارات لوحة المفاتيح', body);
}
