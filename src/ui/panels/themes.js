// الثيمات (ملف مشهد، القسم 4): قوالب جاهزة تبني فيديو كاملًا من صورك ومقاطعك، و«احفظ مشروعي كثيم».
import { app, edit, newProj } from '../../app.js';
import { BUILTIN_TEMPLATES, applyTemplate, templateFromProject } from '../../core/templates.js';
import { renderMusic, MUSIC } from '../../engine/music.js';
import { encodeWav } from '../../engine/audio.js';
import * as db from '../../storage/db.js';
import * as lib from '../../media/library.js';
import { h, btn, openSheet, refreshSheet, closeSheet, toast, confirmBox } from '../dom.js';
import { sfxMedia } from './sound.js';

async function builtinMusicRec(style, seconds) {
  const { buffer, beats } = await renderMusic(style, seconds);
  const rec = await lib.importBlob(encodeWav(buffer), `موسيقى ${MUSIC[style].label}.wav`, 'audio', { role: 'music' });
  return { rec, beats };
}

// تطبيق ثيم: على مقاطع المشروع الحالي إن وُجدت، وإلا تُختار الصور والمقاطع
export async function runTemplate(tpl, files = null) {
  let recs = [];
  const current = app.project.clips.length && !files;
  if (current) {
    for (const c of app.project.clips) { const r = await lib.getRecord(c.mediaId); if (r) recs.push(r); }
  } else {
    files ||= await lib.pickFiles('visual', { preferCopy: app.settings.copyAlways });
    if (!files.length) return;
    for (const [i, f] of files.entries()) {
      toast(`تجهيز ${i + 1} من ${files.length}…`, 60000);
      try { recs.push(await lib.importFile(f, { copyAlways: app.settings.copyAlways })); } catch (e) { toast(e.message); }
    }
    if (!recs.length) return;
    await newProj(tpl.name + ' — ' + new Date().toLocaleDateString('ar'));
  }
  toast('بناء الفيديو من الثيم…', 60000);
  const est = recs.reduce((a, r) => a + (r.kind === 'image' ? tpl.imageDuration : Math.min(r.duration, (tpl.videoMax || 6))), 0) + 2;
  let musicRec = null, beats = null;
  if (tpl.music?.builtin) ({ rec: musicRec, beats } = await builtinMusicRec(tpl.music.builtin, est));
  else if (tpl.music?.mediaId) { const r = await lib.ensure(tpl.music.mediaId); if (r.ok) musicRec = await lib.getRecord(tpl.music.mediaId); }
  const sfxRecs = new Map();
  for (const id of tpl.sfxOnCuts || []) sfxRecs.set(id, await sfxMedia(id));
  edit('ثيم: ' + tpl.name, (p) => { applyTemplate(p, tpl, recs, { musicRec, beats, sfxRecs }); if (tpl.music?.builtin) p.musicBuiltin = tpl.music.builtin; });
  app.preview.seek(0);
  toast('جاهز! شغّله، وعدّل ما تريد. ✕ يلغي الثيم.');
}

export function openThemes() {
  let user = null;
  db.all('templates').then((u) => { user = u.sort((a, b) => b.createdAt - a.createdAt); refreshSheet(); });
  openSheet('themes', 'الثيمات', (body) => {
    body.append(h('p.hint', {}, app.project.clips.length ? 'اختر ثيمًا فيُطبَّق على مقاطع مشروعك فورًا (انتقالات وفلتر وموسيقى وعنوان). ✕ يلغيه.' : 'اختر ثيمًا ثم اختر صورك ومقاطعك، فيُبنى فيديو كامل.'));
    const grid = h('div.chips', { style: { flexWrap: 'wrap' } });
    for (const t of [...BUILTIN_TEMPLATES, ...(user || [])]) {
      const cell = h('button.chip', { 'data-theme': t.id, style: { minWidth: '88px', minHeight: '70px' }, onclick: () => runTemplate(t) }, h('span', { style: { fontSize: '24px' } }, t.emoji || '⭐'), t.name);
      if (!t.builtin) cell.append(h('span', { role: 'button', 'aria-label': 'حذف الثيم', style: { color: 'var(--bad)', fontSize: '12px' }, onclick: async (e) => { e.stopPropagation(); if (await confirmBox(`حذف الثيم «${t.name}»؟`, 'احذف')) { await db.del('templates', t.id); openThemes(); } } }, 'حذف'));
      grid.append(cell);
    }
    body.append(grid);
  });
}

export function openSaveTheme() {
  if (!app.project.clips.length) return toast('أضف مقاطع ونسّقها أولًا، ثم احفظها كثيم');
  openSheet('savetheme', 'احفظ مشروعي كثيم', (body) => {
    const name = h('input.inp', { value: app.project.name + ' (ثيمي)', dir: 'rtl' });
    body.append(h('p.hint', {}, 'يُحفظ أسلوبك: المقاس، ومدة الصور، والانتقالات، والفلتر، والمؤثرات، والموسيقى، وشكل العنوان.'), name,
      h('div.row', {}, btn('احفظ كثيم', async () => { await db.put('templates', templateFromProject(app.project, name.value.trim())); toast('حُفظ الثيم'); closeSheet(); }, { icon: 'palette', cls: 'pri' })));
  });
}
