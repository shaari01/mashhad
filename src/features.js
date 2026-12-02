// ربط الأدوات بالمعاينة وبطاقات المقاطع، ووضع الخط الزمني متعدد المسارات (التابلت واللابتوب).
import { app, on, select } from './app.js';
import { setTab, currentTab, runTool } from './ui/tools.js';
import { setStoryboardHooks } from './ui/storyboard.js';
import { installStage, registerDraggable } from './ui/stage.js';
import { overlayBoxes } from './engine/overlays.js';
import { renderTimeline, setTimelineHooks, updateTimelineHead } from './ui/timeline.js';
import { hydrateIcons } from './ui/icons.js';
import { betweenButton } from './ui/panels/transition.js';
import { setTransitionIndex, isFx } from './ui/catalog.js';
import { $ } from './ui/dom.js';

// التبويب المناسب للعنصر المحدد
export const tabFor = (s) => {
  if (!s) return null;
  if (s.type === 'text') return 'text';
  if (s.type === 'audio') return 'music';
  if (s.type === 'overlay') return isFx(app.project.overlays.find((o) => o.id === s.id)) ? 'effects' : 'stickers';
  if (s.type === 'clip') return 'clip';
  return null;
};

export function installFeatures() {
  on((w) => { if (w === 'select') { const t = tabFor(app.selected); if (t && t !== currentTab()) setTab(t); } });
  installTimelineMode();
  registerDraggable({ type: 'overlay', boxes: () => overlayBoxes, get: (id) => app.project.overlays.find((o) => o.id === id), sizeKey: 'size', rotKey: 'rot' });
  setStoryboardHooks({ between: (i) => { const b = betweenButton(i); b.onclick = (e) => { e.stopPropagation(); setTransitionIndex(i); select('clip', app.project.clips[i].id); runTool('transition'); }; return b; } });
  installStage({ onOpen: () => {} });
  on((w) => { if (w === 'select' && app.preview) app.preview.dirty = true; });
  document.fonts?.addEventListener?.('loadingdone', () => { if (app.preview) app.preview.dirty = true; });
}

// وضع الخط الزمني المتقدم (التابلت واللابتوب): زر يبدّل بين البطاقات والمسارات
export let setMode = () => {};
function installTimelineMode() {
  const btn = $('#btn-mode');
  const isTl = () => app.mode === 'timeline';
  const apply = () => {
    const wide = document.body.dataset.ui && document.body.dataset.ui !== 'mobile';
    const tl = isTl() && wide;
    document.body.classList.toggle('tl-mode', tl);
    $('#timeline').classList.toggle('hidden', !tl);
    btn.dataset.icon = isTl() ? 'cards' : 'timeline';
    btn.setAttribute('aria-pressed', isTl() ? 'true' : 'false');
    hydrateIcons(btn.parentElement);
    if (tl) renderTimeline();
  };
  btn.onclick = () => { app.mode = isTl() ? 'cards' : 'timeline'; try { localStorage.setItem('mashhad.mode.' + (document.body.dataset.ui || 'mobile'), app.mode); } catch {} apply(); };
  setMode = (m) => { app.mode = m; apply(); };
  try { app.mode = localStorage.getItem('mashhad.mode.' + (document.body.dataset.ui || 'mobile')) || 'cards'; } catch { app.mode = 'cards'; }
  document.addEventListener('uichange', (e) => { try { app.mode = localStorage.getItem('mashhad.mode.' + e.detail) || (e.detail === 'mobile' ? 'cards' : app.mode); } catch {} apply(); });
  setTimelineHooks({
    open: (type, obj) => {
      if (type === 'text') { setTab('text'); }
      else if (type === 'overlay') setTab(isFx(obj) ? 'effects' : 'stickers');
      else if (type === 'audio') setTab('music');
    },
  });
  on((w) => { if (isTl() && w !== 'live') renderTimeline(); });
  document.addEventListener('playhead', (e) => { if (isTl()) updateTimelineHead(e.detail); });
  apply();
}
