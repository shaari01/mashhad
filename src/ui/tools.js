// التبويبات السفلية وصف أدوات التبويب (التصحيحات الموحّدة §2 و§6): أيقونات فقط بلا كلمات،
// والاسم بكلمة واحدة عند الضغط المطوّل. الأداة تفتح صفحة العزل بأوامرها، أو تنفّذ أمرها مباشرة.
import { h, $ } from './dom.js';
import { icon } from './icons.js';
import { withName, openIso } from './cmd.js';
import { TABS, TOOLS, toolsOf } from './catalog.js';

export { TABS };
const OLD = { video: 'clip', image: 'clip', audio: 'music', themes: 'clip' };
let tab = 'clip';
try { tab = localStorage.getItem('mashhad.tab') || 'clip'; } catch {}
tab = OLD[tab] || tab;
if (!TABS.some((t) => t.id === tab)) tab = 'clip';

const listeners = new Set();
export const onTab = (fn) => (listeners.add(fn), () => listeners.delete(fn));

// للتوافق مع واجهة اللابتوب: كل أداة لها run ومجموعة
export const allTools = () => TOOLS.map((t) => ({ ...t, group: t.tab, run: () => runTool(t) }));
export const toolTab = (id) => TOOLS.find((t) => t.id === id)?.tab;
export const currentTab = () => tab;
export function registerTool() {}

export function runTool(t) {
  if (typeof t === 'string') t = TOOLS.find((x) => x.id === t);
  if (!t) return;
  if (t.tab && t.tab !== tab) setTab(t.tab);
  if (t.act) return t.act();
  if (t.need && !t.need()) return;
  t.onOpen?.();
  openIso(t);
}

export function setTab(id, render = true) {
  id = OLD[id] || id;
  if (!TABS.some((t) => t.id === id) || id === tab) return;
  tab = id;
  try { localStorage.setItem('mashhad.tab', id); } catch {}
  for (const f of listeners) f(id);
  if (render) renderToolbar();
}

export function renderToolbar() {
  const bar = $('#toolbar');
  bar.replaceChildren();
  for (const t of toolsOf(tab)) {
    const b = h('button.ib2.tool', { type: 'button', 'data-tool': t.id, 'aria-label': t.label });
    b.innerHTML = icon(t.icon, 20);
    bar.append(withName(b, t.label, () => runTool(t)));
  }
  bar.scrollLeft = 0;
  const tb = $('#tabs');
  tb.replaceChildren();
  for (const g of TABS) {
    const b = h('button.ib2.tab' + (g.id === tab ? '.on' : ''), { type: 'button', 'data-tab': g.id, 'aria-label': g.label, 'aria-pressed': g.id === tab ? 'true' : 'false' });
    b.innerHTML = icon(g.icon, 20);
    tb.append(withName(b, g.label, () => setTab(g.id)));
  }
}
