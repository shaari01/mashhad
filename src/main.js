// نقطة البداية: تجهيز الواجهة والمعاينة والأدوات والحفظ التلقائي.
import './fonts.js';
import './styles.css';
import { app, on, emit, undo, redo, select, edit, restoreLast, loadSettings, saveNow, saveSettings, targetClip, markPoint, rollbackTo, changedSince } from './app.js';
import { layout, fmtTime } from './core/timeline.js';
import { addClips } from './core/edits.js';
import { Preview } from './engine/preview.js';
import { outputSize } from './engine/render.js';
import * as lib from './media/library.js';
import { $, toast, refreshSheet, okSheet, cancelSheet, sheetId, setSheetHooks } from './ui/dom.js';
import { hydrateIcons } from './ui/icons.js';
import { renderStoryboard, setStoryboardHooks, scrollToSelected } from './ui/storyboard.js';
import { renderTracks, setTrackHooks, updateHeads } from './ui/tracks.js';
import { renderToolbar, toolTab, setTab, runTool, currentTab } from './ui/tools.js';
import { openTrim } from './ui/panels/clip.js';
import { openAudioPanel } from './ui/panels/music.js';
import { openExport } from './ui/panels/export.js';
import { openSettings } from './ui/panels/projects.js';
import { installShell, setShellHooks, showHome, openEditor, applyUI } from './ui/shell.js';
import { installFeatures, setMode } from './features.js';
import { installDesk, setDeskHooks, contextMenu, handleKey, deskStart } from './ui/desk.js';
import { setTimelineHooks } from './ui/timeline.js';
import { addAudioItem } from './ui/panels/music.js';
import { installKModel, deleteSel, duplicateSel, showContext } from './ui/kmodel.js';
import { paint as paintLane } from './ui/lane.js';
import { isoOpen, cancelIso } from './ui/cmd.js';
import { loadUserFonts } from './media/userfonts.js';
import { addMenu } from './ui/addmenu.js';

// ———— إضافة الوسائط ————
export async function addMedia(atIndex = null, kind = 'visual', picked = null) {
  const files = picked || await lib.pickFiles(kind, { preferCopy: app.settings.copyAlways });
  if (!files.length) return;
  const recs = [];
  let i = 0;
  for (const f of files) {
    i++;
    toast(`جارٍ تجهيز ${i} من ${files.length}…`, 60000);
    try { recs.push(await lib.importFile(f, { copyAlways: app.settings.copyAlways })); }
    catch (e) { toast(e.message, 4000); await new Promise((r) => setTimeout(r, 1200)); }
  }
  const unplayable = recs.filter((r) => r.kind === 'video' && !r.playable);
  if (!recs.length) return toast('لم يُضف شيء');
  const sel = app.selected?.type === 'clip' ? app.project.clips.findIndex((c) => c.id === app.selected.id) : -1;
  const at = atIndex ?? (sel >= 0 ? sel + 1 : app.project.clips.length);
  const added = edit('إضافة', (p) => addClips(p, recs, at));
  select('clip', added[0].id);
  const it = layout(app.project).items.find((x) => x.clip.id === added[0].id);
  app.preview.seek(it ? it.start : 0);
  toast(`أُضيف ${added.length} ${added.length === 1 ? 'عنصر' : 'عناصر'}`);
  if (unplayable.length) toast('تنبيه: بعض المقاطع بصيغة قد لا يعرضها هذا المتصفح', 5000);
  setTimeout(scrollToSelected, 50);
}

// ———— المعاينة وحجمها ————
const canvas = $('#preview');
app.preview = new Preview(canvas, () => app.project);

function fitCanvas() {
  const stage = $('#stage');
  const r = stage.getBoundingClientRect();
  const { w: aw, h: ah } = outputSize(app.project.aspect, 1000);
  const s = Math.min((r.width - 12) / aw, (r.height - 12) / ah);
  const cssW = Math.max(40, Math.floor(aw * s)), cssH = Math.max(40, Math.floor(ah * s));
  canvas.style.width = cssW + 'px';
  canvas.style.height = cssH + 'px';
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  // دقة المعاينة محدودة بـ 720 للحفاظ على سلاسة الجوال
  const short = Math.min(720, Math.round(Math.min(cssW, cssH) * dpr));
  const o = outputSize(app.project.aspect, Math.max(160, short));
  app.preview.resize(o.w, o.h);
  stage.style.setProperty('--cw', cssW + 'px');
}
new ResizeObserver(fitCanvas).observe($('#stage'));

// ———— الشريط الزمني للتشغيل ————
const scrub = $('#scrub');
let scrubbing = false;
scrub.addEventListener('input', () => { scrubbing = true; app.preview.seek((scrub.value / 1000) * app.preview.duration); });
scrub.addEventListener('change', () => { scrubbing = false; });
app.preview.onTime((t, playing) => {
  const D = app.preview.duration;
  if (!scrubbing) scrub.value = D > 0 ? Math.round((t / D) * 1000) : 0;
  $('#time').textContent = fmtTime(t, true);
  const pb = $('#btn-play');
  const want = playing ? 'pause' : 'play';
  if (pb.dataset.icon !== want) { pb.dataset.icon = want; pb.setAttribute('aria-label', playing ? 'إيقاف مؤقت' : 'تشغيل'); hydrateIcons(pb.parentElement); }
  updateHeads(t);
  document.dispatchEvent(new CustomEvent('playhead', { detail: t }));
});

// ———— أزرار ثابتة ————
$('#btn-empty-add').onclick = (e) => addMenu(e.currentTarget);
$('#sheet-close').onclick = () => okSheet();
$('#sheet-cancel').onclick = () => cancelSheet(true);
setSheetHooks({ mark: markPoint, rollback: rollbackTo, changed: changedSince });
$('#modal-close').onclick = () => { $('#modal').classList.add('hidden'); };
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') $('#modal-close').click(); });

setStoryboardHooks({ onAdd: (el) => (el ? addMenu(el) : addMedia()), onOpen: () => openTrim(), onDelete: (id) => { select('clip', id); doDelete(); } });
setTrackHooks({ openAudio: (a, kind) => openAudioPanel(a, kind) });

// ———— إعادة الرسم عند التغيير ————
function renderAll() {
  renderStoryboard();
  renderTracks();
  const empty = !app.project.clips.length;
  $('#empty-hint').classList.toggle('hidden', !empty);
  $('#total').textContent = fmtTime(layout(app.project).duration, true);
  $('#btn-undo').disabled = !app.history.canUndo;
  $('#btn-redo').disabled = !app.history.canRedo;
  paintLane();
  fitCanvas();
}
on((what) => {
  if (what === 'live') { $('#total').textContent = fmtTime(layout(app.project).duration, true); renderTracks(); return; }
  renderAll();
  if (what === 'project' && sheetId()) refreshSheet();
  if (what === 'select' && sheetId() && !['lyrics', 'beats', 'mic', 'captions', 'library', 'export', 'settings'].includes(sheetId())) refreshSheet();
});
lib.onMediaChange(() => renderStoryboard());

// ———— لوحة المفاتيح: Esc وEnter ثابتان، وبقية الاختصارات من keys.js وتُغيَّر من «اختصارات لوحة المفاتيح» ————
document.addEventListener('keydown', (e) => {
  if (e.target.matches('input, textarea, select, [contenteditable]') && e.target.type !== 'range') return;
  if (document.body.classList.contains('at-home')) return;
  const k = e.key.toLowerCase();
  if (k === 'escape') return sheetId() ? cancelSheet(true) : isoOpen() ? cancelIso() : undefined;
  if (k === 'enter' && sheetId() && !e.target.matches('textarea, button')) return okSheet();
  if (!$('#modal').classList.contains('hidden')) return;
  handleKey(e);
});

// ———— التثبيت والحفظ ————
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); window.__installPrompt = e; });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveNow().catch(() => {}); });
window.addEventListener('pagehide', () => saveNow().catch(() => {}));

// ———— البدء ————
(async () => {
  hydrateIcons();
  window.__addMedia = (...a) => addMedia(...a);
  window.__addMenu = (el) => addMenu(el && el !== document.body ? el : $('#stage'));
  installFeatures();
  await loadSettings();
  // استوديو التأثيرات (صفحة أخرى) يرسل إشعارًا حين يحفظ تأثيرًا، فيظهر فورًا في «تأثيراتي»
  try { new BroadcastChannel('mashhad').onmessage = async (e) => { if (e.data === 'userfx') { await loadSettings(); toast('وصل تأثير جديد من الاستوديو إلى «تأثيراتي»'); } }; } catch (e) {}
  setShellHooks({ addMedia, openSettings });
  installShell();
  installKModel();
  setDeskHooks({
    addMedia: () => addMedia(),
    openExport, openSettings, openGuide: () => window.open('./guide/دليل-مشهد.pdf', '_blank'),
    openClip: () => { setTab('clip'); runTool('trim'); },
    openText: (o) => { setTab('text'); if (o) select('text', o.id); runTool('font'); },
    openOverlay: (o) => { if (o) select('overlay', o.id); },
    openAudio: (a) => { setTab('music'); if (a) select('audio', a.id); runTool('alevel'); },
    addAudio: (rec) => { addAudioItem(rec, 'music', app.preview.time); },
    deleteSel, duplicate: duplicateSel, setMode,
    setUI: async (v) => { app.settings.ui = v; await saveSettings(); applyUI(); },
  });
  setTimelineHooks({
    context: (e, type, obj) => { if (obj) select(type, obj.id); showContext(e.clientX, e.clientY); },
    addLane: (lane) => {
      const go = (tab, tool, clear = true) => { setTab(tab); if (clear) select(null); runTool(tool); };
      ({ video: () => addMedia(), music: () => go('music', 'music', false), sfx: () => go('music', 'sfx', false), voice: () => go('music', 'mic', false), text: () => go('text', 'write'), sticker: () => go('stickers', 'sticker'), fx: () => go('effects', 'fx_real') })[lane]?.();
    },
  });
  installDesk();
  window.__applyUI = applyUI;
  renderToolbar();
  loadUserFonts().catch(() => {});
  await lib.requestPersistence();
  await restoreLast();
  renderAll();
  deskStart();
  // استعادة بعد إغلاق مفاجئ أو إعادة تحميل أثناء العمل: يعود المحرر مباشرة، وإلا فالشاشة الأم
  let editing = false;
  try { editing = sessionStorage.getItem('mashhad.editing') === '1'; } catch {}
  if (editing || new URLSearchParams(location.search).has('editor')) openEditor({ fullscreen: false }); else await showHome();
  window.__openEditor = () => openEditor({ fullscreen: false });
  window.__showHome = showHome;
  window.__app = app; // للاختبارات الآلية
  window.__fxSoundCheck = async () => {
    const [{ buildAudioPlan }, fs] = await Promise.all([import('./engine/audioplan.js'), import('./engine/fxsound.js')]);
    const seg = buildAudioPlan(app.project).segs.find((s) => s.mediaId?.startsWith('fxs:'));
    if (!seg) return { inPlan: false };
    const b = await fs.renderFxSound(seg.mediaId);
    let peak = 0; const d = b.getChannelData(0); for (let i = 0; i < d.length; i += 7) peak = Math.max(peak, Math.abs(d[i]));
    return { inPlan: true, peak, dur: b.duration };
  };
  window.__lib = lib;
  window.__toolTab = toolTab;
  window.__guide = async () => { const g = await import('./ui/panels/guide.js'); const ic = await import('./ui/icons.js'); return { data: g.guideData(), basics: g.GUIDE_BASICS, uis: g.GUIDE_UIS, keys: g.GENERAL_KEYS(), intro: g.GUIDE_INTRO, icons: Object.fromEntries(g.guideData().flatMap((t) => [t, ...t.tools]).map((x) => [x.icon, ic.icon(x.icon, 48)])) }; };
  document.body.dataset.ready = '1';
})();
