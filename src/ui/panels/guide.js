// دليل الأدوات (المبادئ، القسم 6): كل تبويب وتحته أدواته، بصورة الأيقونة ووظيفتها في سطر واحد واختصارها على اللابتوب.
import { TABS, allTools } from '../tools.js';
import { icon } from '../icons.js';
import { h, modal } from '../dom.js';

export const SHORTCUTS = {
  split: 'S', delete: 'Delete', copy: 'Ctrl+D', trim: 'I / O',
};
export const GENERAL_KEYS = [
  ['مسافة', 'تشغيل وإيقاف'], ['← →', 'إطار بإطار (مع Shift: ثانية)'], ['Ctrl+Z', 'تراجع'], ['Ctrl+Y', 'تقدّم'],
  ['Ctrl+S', 'حفظ'], ['Esc', 'تجاهل (✕)'], ['Enter', 'اعتماد (✓)'], ['Ctrl+عجلة الفأرة', 'تكبير المعاينة'],
];

export function guideData() {
  const tools = allTools();
  return TABS.map((t) => ({ ...t, tools: tools.filter((x) => x.group === t.id).map((x) => ({ id: x.id, icon: x.icon, label: x.label, desc: x.desc || '', key: SHORTCUTS[x.id] || '' })) }));
}

export function openGuide() {
  const body = h('div.guide');
  body.append(h('p.hint', {}, 'اضغط مطوّلًا على أي أداة (أو مرّر الفأرة فوقها) لترى وصفها. ✓ يعتمد التغيير و✕ يتجاهله.'));
  for (const t of guideData()) {
    const sec = h('section', {}, h('h3', { html: icon(t.icon, 18) + ' ' + t.label, style: { display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--acc)' } }), h('p.hint', {}, t.desc));
    for (const x of t.tools) {
      sec.append(h('div.grow', { style: { display: 'flex', alignItems: 'center', gap: '10px', padding: '5px 0', borderBottom: '1px solid var(--line)' } },
        h('span', { html: icon(x.icon, 22), style: { color: 'var(--ico)' } }),
        h('b', { style: { minWidth: '92px', fontSize: '14px' } }, x.label),
        h('span', { style: { flex: '1', fontSize: '13px', color: 'var(--dim)' } }, x.desc),
        x.key ? h('kbd', { style: { fontSize: '11px', direction: 'ltr' } }, x.key) : null));
    }
    body.append(sec);
  }
  body.append(h('h3', {}, 'اختصارات عامة (اللابتوب)'));
  for (const [k, d] of GENERAL_KEYS) body.append(h('div', { style: { display: 'flex', gap: '10px', fontSize: '13px', padding: '3px 0' } }, h('kbd', { style: { minWidth: '110px', direction: 'ltr', textAlign: 'right' } }, k), h('span', {}, d)));
  modal('دليل الأدوات', body);
}
