// التبويبات الرئيسية بأسلوب VivaVideo (ملف مشهد، القسم 3)، وفوقها شريط أدوات التبويب المختار.
// كل أداة: أيقونة صغيرة واسم قصير، وتلميح بسطر واحد عند الضغط المطوّل (لمس) أو مرور الفأرة.
import { h, $, toast } from './dom.js';
import { icon } from './icons.js';

export const TABS = [
  { id: 'clip', icon: 'scissors', label: 'تحرير المقطع', desc: 'قص المقاطع وتقسيمها وسرعتها وانتقالاتها' },
  { id: 'music', icon: 'music', label: 'موسيقى', desc: 'الموسيقى والصوت والمؤثرات الصوتية والإيقاع' },
  { id: 'text', icon: 'tletter', label: 'نص', desc: 'الكتابة وحركاتها وكلمات الأغاني والترجمة' },
  { id: 'stickers', icon: 'sticker2', label: 'ملصقات', desc: 'الملصقات والصور المتحركة والصورة فوق الفيديو' },
  { id: 'effects', icon: 'star', label: 'تأثيرات', desc: 'المؤثرات المرئية والفلاتر' },
  { id: 'themes', icon: 'palette', label: 'الثيمات', desc: 'قوالب جاهزة، وحفظ مشروعك كثيم' },
];
const OLD = { video: 'clip', image: 'clip', audio: 'music' };
const tools = [];
let tab = 'clip';
try { tab = localStorage.getItem('mashhad.tab') || 'clip'; } catch {}
tab = OLD[tab] || tab;
if (!TABS.some((t) => t.id === tab)) tab = 'clip';

export function registerTool(t) {
  const i = tools.findIndex((x) => x.id === t.id);
  if (i >= 0) tools[i] = t; else tools.push(t);
  tools.sort((a, b) => (a.order ?? 100) - (b.order ?? 100));
}
export const allTools = () => tools.slice();
export const toolTab = (id) => tools.find((t) => t.id === id)?.group;
export const currentTab = () => tab;
export function setTab(id, render = true) {
  id = OLD[id] || id;
  if (!TABS.some((t) => t.id === id) || id === tab) return;
  tab = id;
  try { localStorage.setItem('mashhad.tab', id); } catch {}
  if (render) renderToolbar();
}

// تلميح: الضغط المطوّل باللمس يعرض وصف الأداة ولا يشغّلها، والفأرة تعرضه عند المرور (title)
export function withTip(el, text, run) {
  el.title = text;
  let timer = 0, long = false;
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    long = false;
    timer = setTimeout(() => { long = true; toast(text, 2600); navigator.vibrate?.(10); }, 500);
  });
  const stop = () => clearTimeout(timer);
  el.addEventListener('pointerup', stop);
  el.addEventListener('pointercancel', stop);
  el.addEventListener('pointerleave', stop);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.addEventListener('click', (e) => { if (long) { long = false; e.preventDefault(); return; } run(e); });
  return el;
}

let lastActive = null;
export function renderToolbar(activeId = lastActive) {
  lastActive = activeId;
  const bar = $('#toolbar');
  bar.innerHTML = '';
  for (const t of tools) {
    if (t.group !== tab || t.hidden?.()) continue;
    const b = h('button.tool' + (activeId === t.id ? '.on' : ''), { type: 'button', 'data-tool': t.id, 'aria-label': t.label });
    b.innerHTML = icon(t.icon, 22);
    b.append(h('span', {}, t.label));
    bar.append(withTip(b, t.desc || t.label, () => t.run()));
  }
  bar.scrollLeft = 0;
  bar.scrollTop = 0;
  const tb = $('#tabs');
  tb.innerHTML = '';
  for (const g of TABS) {
    const b = h('button.tab' + (g.id === tab ? '.on' : ''), { type: 'button', 'data-tab': g.id, 'aria-label': g.label, 'aria-pressed': g.id === tab ? 'true' : 'false' });
    b.innerHTML = icon(g.icon, 22);
    b.append(h('span', {}, g.label));
    tb.append(withTip(b, g.desc, () => setTab(g.id)));
  }
}
