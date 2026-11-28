// دليل الأدوات (المبادئ، القسم 6): كل تبويب وتحته أدواته، بصورة الأيقونة ووظيفتها في سطر واحد واختصارها على اللابتوب.
// المحتوى نفسه يُصدَّر ملفي دليل-مشهد.pdf ودليل-مشهد.docx (tools/make-guide.mjs)، فيبقى الدليل والبرنامج متطابقين.
import { TABS, allTools } from '../tools.js';
import { icon } from '../icons.js';
import { h, modal } from '../dom.js';
import { ACTIONS, TOOL_KEYS, keyLabel, openKeys } from '../keys.js';

export const GUIDE_INTRO = 'مشهد برنامج مونتاج فيديو بالعربية يعمل بلا إنترنت على الجوال والتابلت واللابتوب. المشروع نفسه يُفتح في الواجهات الثلاث، ويُحفظ تلقائيًا بعد كل تعديل.';

export const GUIDE_BASICS = [
  ['✓ و✕', 'كل أداة تُفتح بمعاينة حية: ✓ يعتمد التغيير، و✕ يتجاهله ويعيد كل شيء كما كان (مع تأكيد).'],
  ['التلميح', 'اضغط مطوّلًا على أي أداة (أو مرّر الفأرة فوقها في اللابتوب) لترى وصفها في سطر واحد دون تشغيلها.'],
  ['تراجع وتقدّم', 'زرّا ↶ ↷ في الأعلى يعملان في كل مكان، والتراجع بلا حد داخل الجلسة.'],
  ['المنزلقات', 'لا تتغير المنزلقات بلمس المسار أثناء التمرير؛ اسحب المقبض نفسه، أو استعمل − و+، أو المس القيمة واكتب رقمًا.'],
  ['مسودة وحفظ', '«مسودة» يحفظ المشروع ويعود إلى الشاشة الأم، و«حفظ» يصدّر الفيديو MP4.'],
  ['مكتبتي', 'من «مكتبتي» تضيف خطوطك وملصقاتك وتأثيراتك وأصواتك وتحذفها، وتخفي ما لا تستعمله من القوائم.'],
];

export const GUIDE_UIS = [
  ['الجوال', 'مثل VivaVideo: المعاينة في الأعلى، ثم شريط التشغيل، ثم أدوات التبويب، ثم شريط المقاطع (+ للإضافة، و× للحذف، ونقطة الانتقال بين كل مقطعين)، والتبويبات في الأسفل. اختيار مقطع ثم أداة يفتح صفحة العزل للمقطع وحده، ومعها العدسة واليد وشفافية الباقي. زر الرجوع في أندرويد يعمل مثل ✕.'],
  ['التابلت', 'مثل Procreate: التبويبات في الأعلى، وأدوات التبويب في عمود جانبي ظاهر دائمًا، ولوحة «الطبقات والخصائص» في الجانب الآخر تُطوى بزر الطبقات. الخط الزمني متعدد المسارات (فيديو، صوت، نص، ملصقات، تأثيرات) أسفل المعاينة؛ المس مسارًا فارغًا لتضيف إليه. العزل اختياري بزر «عزل الطبقة».'],
  ['اللابتوب', 'مثل برامج المونتاج المكتبية: قائمة نصية كاملة، ومكتبة الوسائط، وتبويبات المشاريع المفتوحة، ولوحة الخصائص بقيم رقمية، والطبقات، والتاريخ (المس أي خطوة لتعود إليها)، والخط الزمني بعرض الشاشة، وشريط الحالة بأدوات التكبير (نسبة تُكتب، وملاءمة، و100%، واليد). الزر الأيمن يفتح الأوامر لما تحت المؤشر، واللوحات تتغير عرضًا وتُطوى ويُحفظ ترتيبها.'],
];

// الاختصارات تُقرأ من keys.js فتتبع ما غيّره المستخدم
export const GENERAL_KEYS = () => [...ACTIONS.map(([id, label]) => [keyLabel(id), label]), ['Esc', 'تجاهل (✕)'], ['Enter', 'اعتماد (✓)'], ['Ctrl+عجلة الفأرة', 'تكبير المعاينة'], ['الزر الأيمن', 'قائمة الأوامر لما تحت المؤشر']].filter(([k]) => k);

export function guideData() {
  const tools = allTools();
  return TABS.map((t) => ({ ...t, tools: tools.filter((x) => x.group === t.id).map((x) => ({ id: x.id, icon: x.icon, label: x.label, desc: x.desc || '', key: TOOL_KEYS[x.id] ? keyLabel(TOOL_KEYS[x.id]) : '' })) }));
}

export function openGuide() {
  const body = h('div.guide');
  const data = guideData();
  const q = h('input.inp.gsearch', { type: 'search', placeholder: 'ابحث عن أداة…', 'aria-label': 'ابحث في الدليل', dir: 'rtl' });
  const nav = h('div.chips.gnav', {}, ...data.map((t) => h('button.chip', { type: 'button', onclick: () => body.querySelector(`[data-gtab="${t.id}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }), html: icon(t.icon, 16) + ' ' + t.label })),
    h('button.chip', { type: 'button', onclick: () => body.querySelector('[data-gtab="keys"]')?.scrollIntoView({ block: 'start', behavior: 'smooth' }) }, 'الاختصارات'));
  body.append(h('p.hint', {}, GUIDE_INTRO), q, nav,
    h('div.row.gdl', {}, h('a.btn', { href: './guide/دليل-مشهد.pdf', download: 'دليل-مشهد.pdf' }, 'تنزيل الدليل PDF'), h('a.btn', { href: './guide/دليل-مشهد.docx', download: 'دليل-مشهد.docx' }, 'تنزيل الدليل DOCX')));
  const basics = h('section', { 'data-gtab': 'basics' }, h('h3.gh', {}, 'الأساسيات'));
  for (const [k, d] of GUIDE_BASICS) basics.append(h('div.grow', {}, h('b.gname', {}, k), h('span.gdesc', {}, d)));
  body.append(basics);
  for (const t of data) {
    const sec = h('section', { 'data-gtab': t.id }, h('h3.gh', { html: icon(t.icon, 18) + ' ' + t.label }), h('p.hint', {}, t.desc));
    for (const x of t.tools) {
      sec.append(h('div.grow', { 'data-gtool': x.id, 'data-q': (x.label + ' ' + x.desc).toLowerCase() },
        h('span.gico', { html: icon(x.icon, 22) }),
        h('b.gname', {}, x.label),
        h('span.gdesc', {}, x.desc),
        x.key ? h('kbd', { dir: 'ltr' }, x.key) : null));
    }
    body.append(sec);
  }
  const uis = h('section', { 'data-gtab': 'uis' }, h('h3.gh', {}, 'الواجهات الثلاث'));
  for (const [k, d] of GUIDE_UIS) uis.append(h('div.grow', {}, h('b.gname', {}, k), h('span.gdesc', {}, d)));
  body.append(uis);
  const keys = h('section', { 'data-gtab': 'keys' }, h('h3.gh', {}, 'اختصارات لوحة المفاتيح'), h('div.row', {}, h('button.btn', { type: 'button', onclick: openKeys }, 'غيّر الاختصارات')));
  for (const [k, d] of GENERAL_KEYS()) keys.append(h('div.grow', { 'data-q': d.toLowerCase() }, h('kbd.gkey', { dir: 'ltr' }, k), h('span.gdesc', {}, d)));
  body.append(keys);
  q.addEventListener('input', () => {
    const v = q.value.trim().toLowerCase();
    body.querySelectorAll('.grow[data-q]').forEach((r) => r.classList.toggle('hidden', !!v && !r.dataset.q.includes(v)));
    body.querySelectorAll('section').forEach((s) => s.classList.toggle('hidden', !!v && !s.querySelector('.grow[data-q]:not(.hidden)')));
  });
  modal('دليل الأدوات', body);
}
