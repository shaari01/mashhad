// تسجيل أدوات المراحل 2 وما بعدها في الشريط السفلي
import { app, on } from './app.js';
import { registerTool, setTab, currentTab } from './ui/tools.js';
import { setStoryboardHooks } from './ui/storyboard.js';
import { installStage } from './ui/stage.js';
import { openTextPanel } from './ui/panels/text.js';
import { openTransitionPanel, betweenButton } from './ui/panels/transition.js';
import { openSpeedPanel, openAspectPanel } from './ui/panels/speed.js';
import { openLyricsPanel, openBeatsPanel } from './ui/panels/lyrics.js';
import { openStickerPanel, openPipPanel } from './ui/panels/stickers.js';
import { openSfxPanel, openMicPanel, doFreeze } from './ui/panels/sound.js';
import { registerDraggable } from './ui/stage.js';
import { overlayBoxes } from './engine/overlays.js';
import { openFilterPanel, openEffectsPanel } from './ui/panels/visual.js';
import { doReverse, doMute, openImagePanel, openAudioSettings, openNarrator, tabFor, openMulti, openDuck } from './ui/panels/quick.js';
import { openTrim, doSplit, doDelete, doDuplicate, doReplace, openTransform, openVolume, doDetach } from './ui/panels/clip.js';
import { openThemes, openSaveTheme } from './ui/panels/themes.js';
import { openFxPanel } from './ui/panels/fx.js';
import { toast } from './ui/dom.js';
import { openLibrary } from './ui/panels/library.js';
import { renderTimeline, setTimelineHooks, updateTimelineHead } from './ui/timeline.js';
import { openCaptionsPanel } from './ui/panels/extras.js';
import { openAudioPanel } from './ui/panels/music.js';
import { hydrateIcons } from './ui/icons.js';
import { $ } from './ui/dom.js';

const selType = () => (app.selected?.type === 'clip' ? app.project.clips.find((c) => c.id === app.selected.id)?.type : null);
function overlayTool(open) {
  if (app.selected?.type !== 'overlay') return toast('اختر ملصقًا أو صورة فوق الفيديو أولًا (المسها في المعاينة أو في شريط الطبقات)');
  open();
}

export function installFeatures({ addMedia } = {}) {
  const T = (group, order, id, icon, label, run, desc) => registerTool({ id, icon, label, run, order, group, desc });
  // تحرير المقطع (مقص) — بترتيب شريط VivaVideo
  T('clip', 0, 'add', 'add', 'إضافة', () => addMedia?.(), 'أضف مقاطع وصورًا من المعرض بعد المقطع المختار');
  T('clip', 1, 'trim', 'trim', 'تشذيب', () => openTrim(), 'قص بداية المقطع ونهايته');
  T('clip', 2, 'split', 'split', 'تقسيم', doSplit, 'قسّم المقطع إلى جزأين عند المؤشر');
  T('clip', 3, 'cutmid', 'cutmid', 'حذف جزء', () => openTrim('cut'), 'احذف جزءًا من وسط المقطع');
  T('clip', 4, 'copy', 'copy', 'إنشاء نسخة', doDuplicate, 'كرّر المقطع المختار بعده مباشرة');
  T('clip', 5, 'speed', 'speed', 'السرعة', openSpeedPanel, 'سرعة المقطع من 0.25× إلى 4×، ومنحنى سرعة');
  T('clip', 6, 'reverse', 'reverse', 'عكس', doReverse, 'اعرض المقطع من نهايته إلى بدايته');
  T('clip', 7, 'mute', 'mute', 'كتم الصوت', doMute, 'اكتم صوت المقطع أو أعده');
  T('clip', 8, 'volume', 'volume', 'مستوى الصوت', openVolume, 'ارفع صوت المقطع أو اخفضه');
  T('clip', 9, 'detach', 'detach', 'فصل الصوت', doDetach, 'انقل صوت المقطع إلى مسار مستقل');
  T('clip', 10, 'transform', 'rotate', 'استدارة', openTransform, 'تدوير المقطع وقلبه أفقيًا وعموديًا');
  T('clip', 11, 'transition', 'transition', 'الانتقال', () => openTransitionPanel(), 'الانتقال بين هذا المقطع والتالي');
  T('clip', 12, 'freeze', 'freeze', 'تجميد إطار', doFreeze, 'ثبّت الإطار الحالي صورةً لثوانٍ');
  T('clip', 13, 'aspect', 'aspect', 'تحجيم وخلفية', openAspectPanel, 'مقاس الفيديو (9:16، 16:9، 1:1، 4:5) والخلفية');
  T('clip', 14, 'adjust', 'adjust', 'ضبط الصورة', () => (selType() === 'image' ? openImagePanel() : openFilterPanel('adjust')), 'السطوع والتباين والتشبع والحرارة، وتوحيد الألوان');
  T('clip', 15, 'replace', 'replace', 'استبدال', doReplace, 'بدّل ملف المقطع مع الحفاظ على تعديلاته');
  T('clip', 16, 'multi', 'multi', 'اختيار', openMulti, 'اختر عدة مقاطع لتعديلها معًا');
  T('clip', 17, 'delete', 'delete', 'حذف', doDelete, 'احذف المقطع المختار');
  // موسيقى (نوتة)
  T('music', 0, 'music', 'music', 'أضف موسيقى', () => openAudioPanel(null, 'music'), 'موسيقى أو أغنية من جهازك');
  T('music', 1, 'voice', 'mic', 'الصوت', openNarrator, 'سجّل بصوتك أو أضف تسجيلًا من ملفاتك');
  T('music', 2, 'sfx', 'sfx', 'مؤثرات صوتية', openSfxPanel, 'مكتبة صغيرة من المؤثرات، وأصواتك');
  T('music', 3, 'audioset', 'audioset', 'ضبط الصوت', openAudioSettings, 'المستوى والقص والتلاشي ومطابقة طول الفيديو');
  T('music', 4, 'duck', 'duck', 'خفض تلقائي', openDuck, 'اخفض الموسيقى تلقائيًا عند الكلام');
  T('music', 5, 'beats', 'beat', 'الإيقاع', openBeatsPanel, 'علامات الإيقاع والتصاق القطعات بها');
  // نص (T)
  T('text', 0, 'text', 'text', 'إضافة نص', openTextPanel, 'نص بخط ولون وحركة دخول وخروج وتوقيت');
  T('text', 1, 'lyrics', 'lyrics', 'كلمات أغنية', openLyricsPanel, 'الصق الكلمات ووقّتها بالنقر، مع الكاراوكي');
  T('text', 2, 'captions', 'captions', 'ترجمة الكلام', openCaptionsPanel, 'حوّل الكلام إلى نص (اختياري، بخدمة خارجية)');
  T('text', 3, 'fonts', 'library', 'الخطوط', () => openLibrary('fonts'), 'خطوط كلمة، وأضف خطوطك أو احذفها');
  // ملصقات
  T('stickers', 0, 'sticker', 'sticker', 'ملصق', openStickerPanel, 'ملصقات وإيموجي وصور متحركة GIF');
  T('stickers', 1, 'mystickers', 'imgadd', 'ملصقاتي', () => openLibrary('stickers'), 'أضف ملصقاتك (PNG وGIF) أو احذفها');
  T('stickers', 2, 'pip', 'pip', 'فوق الفيديو', openPipPanel, 'صورة أو فيديو فوق الفيديو');
  T('stickers', 3, 'chroma', 'chroma', 'شاشة خضراء', () => overlayTool(openPipPanel), 'إزالة الخلفية الخضراء من فيديو فوق الفيديو');
  T('stickers', 4, 'track', 'track', 'تتبع الحركة', () => overlayTool(openStickerPanel), 'اجعل الملصق يلحق شخصًا أو شيئًا');
  // تأثيرات
  T('effects', 0, 'effects', 'effects', 'تأثيرات', () => openFxPanel(), 'تأثيرات واقعية بقصة وصوت (نار تحرق الشاشة، موجة، رعد وبرق، زجاج يتحطم…) ورومانسية؛ المس للمعاينة ثم «إضافة» و«إنهاء» لتحديد وقتها');
  T('effects', 1, 'myfx', 'imgadd', 'تأثيراتي', () => openFxPanel('mine'), 'تأثيراتك من ملفات الفيديو أو من «استوديو التأثيرات»، مع إزالة الخلفية');
  T('effects', 2, 'filter', 'filter', 'فلاتر', () => openFilterPanel('filter'), 'تصوير نهاري وليلي وفلاتر قليلة مختارة');
  T('effects', 3, 'clipfx', 'wand', 'مؤثرات المقطع', openEffectsPanel, 'اهتزاز ووميض وفيلم قديم وتوهج على المقطع نفسه');
  T('effects', 4, 'fxlib', 'library', 'مكتبتي', () => openLibrary('fx'), 'أظهر التأثيرات والفلاتر أو أخفها، واحذف ما أضفته');
  // الثيمات
  T('themes', 0, 'themes', 'palette', 'الثيمات', openThemes, 'قوالب: تذكاري هادئ، مضحك سريع، مناسبة، رومانسي');
  T('themes', 1, 'savetheme', 'template', 'احفظ كثيم', openSaveTheme, 'احفظ أسلوب مشروعك ثيمًا تعيد استخدامه');
  // عند تحديد عنصر تظهر مجموعته
  on((w) => { if (w === 'select') { const t = tabFor(app.selected); if (t && t !== currentTab()) setTab(t); } });
  installTimelineMode();
  registerDraggable({ type: 'overlay', boxes: () => overlayBoxes, get: (id) => app.project.overlays.find((o) => o.id === id), sizeKey: 'size' });
  setStoryboardHooks({ between: betweenButton });
  installStage({ onOpen: (type, obj) => { if (type === 'text') openTextPanel(); if (type === 'overlay') (obj.kind === 'fx' || obj.fx ? openFxPanel : ['video', 'image', 'anim'].includes(obj.kind) && obj.border ? openPipPanel : openStickerPanel)(); } });
  on((w) => { if (w === 'select' && app.preview) app.preview.dirty = true; });
  document.fonts?.addEventListener?.('loadingdone', () => { if (app.preview) app.preview.dirty = true; });
}

// وضع الخط الزمني المتقدم: زر في الأعلى يبدّل بين البطاقات والمسارات
export let setMode = () => {};
function installTimelineMode() {
  const btn = $('#btn-mode');
  const isTl = () => app.mode === 'timeline';
  const apply = () => {
    $('#storyboard').classList.toggle('hidden', isTl());
    $('#tracks').classList.toggle('hidden', isTl());
    $('#timeline').classList.toggle('hidden', !isTl());
    btn.dataset.icon = isTl() ? 'cards' : 'timeline';
    btn.setAttribute('aria-pressed', isTl() ? 'true' : 'false');
    hydrateIcons(btn.parentElement);
    if (isTl()) renderTimeline();
  };
  // الاختيار يُحفظ لكل واجهة: البطاقات أصلًا في الجوال، والخط الزمني متعدد المسارات في التابلت واللابتوب
  btn.onclick = () => { app.mode = isTl() ? 'cards' : 'timeline'; try { localStorage.setItem('mashhad.mode.' + (document.body.dataset.ui || 'mobile'), app.mode); } catch {} apply(); };
  setMode = (m) => { app.mode = m; apply(); };
  try { app.mode = localStorage.getItem('mashhad.mode.mobile') || localStorage.getItem('maqta.mode') || 'cards'; } catch { app.mode = 'cards'; }
  setTimelineHooks({
    open: (type, obj) => {
      if (type === 'text') openTextPanel();
      else if (type === 'overlay') (obj.kind === 'fx' || obj.fx ? openFxPanel : ['video', 'image', 'anim'].includes(obj.kind) && obj.border ? openPipPanel : openStickerPanel)();
      else if (type === 'audio') openAudioPanel(obj, obj.kind || 'music');
    },
  });
  on((w) => { if (isTl() && w !== 'live') renderTimeline(); });
  document.addEventListener('playhead', (e) => { if (isTl()) updateTimelineHead(e.detail); });
  apply();
}
