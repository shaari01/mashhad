// نموذج «كلمة» في «مشهد» (التصحيحات الموحّدة 2026-12-02 + الرسالة 4 البندان 2 و3) على جوال 360×800.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { startServer, openApp, chooseFiles, saveExport, ffprobe, OUT } from './helpers.mjs';

const K = (page, f, a) => page.evaluate(f, a);
const shot = (page, n) => page.screenshot({ path: path.join(OUT, `k-${n}.png`) });

// يغلق صفحة العزل بـ ✕ ويؤكد «تجاهل» إن سُئل
async function closeIso(page, ok = false) {
  await page.click(ok ? '#iso-ok' : '#iso-x');
  await page.waitForTimeout(80);
  if (await page.locator('#modal:not(.hidden) .btn.pri').count()) await page.click('#modal .btn.pri');
  await page.waitForFunction(() => !document.body.classList.contains('iso-page'));
}
// نقر بعدة أصابع على المعاينة عبر أحداث المؤشر
async function fingers(page, n) {
  await K(page, (n) => {
    const st = document.querySelector('#stage'), r = st.getBoundingClientRect();
    const ev = (type, i) => st.dispatchEvent(new PointerEvent(type, { pointerId: 50 + i, pointerType: 'touch', isPrimary: i === 0, bubbles: true, clientX: r.left + 80 + i * 40, clientY: r.top + 200 }));
    for (let i = 0; i < n; i++) ev('pointerdown', i);
    for (let i = 0; i < n; i++) ev('pointerup', i);
  }, n);
}

test('نموذج كلمة: البيت، الأيقونات، التبويبات، العزل، الإيماءات، النص، الألوان، التحديد المتعدد، التأطير، التصدير', { timeout: 300000 }, async () => {
  const srv = await startServer(4181);
  const { browser, page, errors } = await openApp(srv.url, { home: true });
  try {
    await page.setViewportSize({ width: 360, height: 800 });
    // 1) أول شاشة هي قائمة البيت
    assert.ok(await page.isVisible('#home'), 'البيت أول شاشة');
    const rows = await page.$$eval('.hmrow', (b) => b.map((x) => x.dataset.home));
    assert.deepEqual(rows, ['new', 'open', 'save', 'saveas', 'settings', 'exit']);
    await shot(page, 'home');
    await K(page, () => window.__openEditor());
    await chooseFiles(page, () => K(page, () => { window.__addMedia(); }), ['clipB.mp4', 'photo.jpg', 'clipA.webm']);
    await page.waitForFunction(() => window.__app.project.clips.length === 3, null, { timeout: 30000 });
    await page.waitForTimeout(800);

    // 2) أيقونات فقط: ≤ 36px، والأيقونة ≤ 20px، ولا كلمات تحتها
    const bad = await K(page, () => [...document.querySelectorAll('#topbar .ib2, #toolbar .ib2, #tabs .ib2')].filter((b) => b.offsetParent).map((b) => {
      const r = b.getBoundingClientRect(), s = b.querySelector('svg')?.getBoundingClientRect();
      return { id: b.id || b.dataset.tool || b.dataset.tab, w: r.width, h: r.height, sw: s?.width || 0, text: b.innerText.trim() };
    }).filter((x) => x.text || x.sw > 20 || x.w > 36 && !x.id?.match(/^(clip|text|music|stickers|effects)$/) || x.h > 44));
    assert.deepEqual(bad, [], 'كل الأزرار أيقونات صغيرة بلا كلمات');
    // الترتيب من الأسفل: التبويبات، الطبقات، الأدوات، شاشة العمل
    const y = await K(page, () => Object.fromEntries(['#tabs', '#workspace', '#toolbar', '#stage'].map((s) => [s, document.querySelector(s).getBoundingClientRect().top])));
    assert.ok(y['#tabs'] > y['#workspace'] && y['#workspace'] > y['#toolbar'] && y['#toolbar'] > y['#stage'], 'ترتيب الجوال');

    // 3) كل تبويب: صورة، وكل أداة تفتح صفحة العزل ومنطقتها ≤ 20٪
    const tabs = await page.$$eval('#tabs [data-tab]', (b) => b.map((x) => x.dataset.tab));
    assert.deepEqual(tabs.sort(), ['clip', 'effects', 'music', 'stickers', 'text']);
    // عناصر لكل تبويب حتى تعمل أدواته
    await K(page, () => window.__kmodel.setTab('text'));
    await K(page, () => window.__kmodel.runTool('write'));
    await page.fill('[data-testid=textwin-input]', 'نص أول');
    await page.click('[data-testid=textwin-ok]');
    await K(page, () => { window.__kmodel.setTab('stickers'); window.__kmodel.runTool('sticker'); });
    await page.click('.isostrip .sti');
    await closeIso(page, true);
    let maxIso = 0, opened = 0;
    const skip = new Set(['add', 'write', 'lyrics', 'captions', 'music', 'mic', 'beats', 'gif', 'studio', 'split', 'copy', 'delete', 'reverse', 'freeze']);
    for (const t of ['clip', 'text', 'music', 'stickers', 'effects']) {
      await page.click(`#tabs [data-tab="${t}"]`);
      await page.waitForTimeout(300);
      if (t !== 'clip') assert.ok(await page.isVisible('#lane'), 'خط زمني واحد في ' + t);
      else assert.ok(await page.isVisible('#storyboard'), 'بطاقات المقاطع');
      await shot(page, 'tab-' + t);
      const tools = await page.$$eval('#toolbar [data-tool]', (b) => b.map((x) => x.dataset.tool));
      assert.equal(new Set(await page.$$eval('#toolbar [data-tool] svg', (s) => s.map((x) => x.innerHTML))).size, tools.length, 'أيقونة مختلفة لكل أداة في ' + t);
      for (const id of tools) {
        if (skip.has(id)) continue;
        if (t === 'music' && !(await K(page, () => window.__app.project.audio.length))) continue;
        await K(page, (id) => window.__kmodel.runTool(id), id);
        await page.waitForTimeout(120);
        if (!(await K(page, () => document.body.classList.contains('iso-page')))) continue;
        opened++;
        const hgt = await K(page, () => document.querySelector('#iso').getBoundingClientRect().height);
        maxIso = Math.max(maxIso, hgt);
        assert.ok(hgt <= 160.5, `منطقة الأداة ${id} = ${hgt}px`);
        assert.ok(!(await page.isVisible('#tabs')) && !(await page.isVisible('#toolbar')), 'العزل يخفي التبويبات والأدوات');
        if (['adjust', 'transition', 'tcolor', 'tin', 'sticker', 'fx_real'].includes(id)) await shot(page, 'iso-' + id);
        await closeIso(page);
      }
    }
    assert.ok(opened >= 35, 'فُتحت صفحات عزل: ' + opened);
    console.log('iso pages', opened, 'max height', maxIso);

    // 3ب) طلب 3 ديسمبر: مساحة العمل ثابتة، و«إضافة» ثم «إضافة/إنهاء» على شريط الزمن، والمقبضان
    const hs = [];
    for (const t of ['clip', 'text', 'stickers']) { await page.click(`#tabs [data-tab="${t}"]`); await page.waitForTimeout(150); hs.push(await K(page, () => Math.round(document.querySelector('#stage').getBoundingClientRect().height))); }
    await K(page, () => window.__kmodel.runTool('font'));
    hs.push(await K(page, () => Math.round(document.querySelector('#stage').getBoundingClientRect().height)));
    await closeIso(page);
    assert.equal(new Set(hs).size, 1, 'المعاينة بالحجم نفسه في كل تبويب وأداة: ' + hs);
    await page.click('#tabs [data-tab="text"]');
    await K(page, () => window.__app.preview.seek(0.5));
    await page.click('[data-testid=lane-btn]');
    await page.fill('[data-testid=textwin-input]', 'بالمقبضين');
    await page.click('[data-testid=textwin-ok]');
    assert.equal(await page.getAttribute('[data-testid=lane-btn]', 'data-mode'), 'start');
    await page.click('[data-testid=lane-btn]');
    assert.equal(await page.getAttribute('[data-testid=lane-btn]', 'data-mode'), 'end');
    await page.waitForTimeout(1200);
    await page.click('[data-testid=lane-btn]');
    const tt = await K(page, () => window.__app.project.texts.find((t) => t.text === 'بالمقبضين'));
    assert.ok(Math.abs(tt.start - 0.5) < 0.05 && tt.end - tt.start > 0.7, 'من المؤشر حتى «إنهاء»: ' + tt.start + '→' + tt.end);
    const hb = await page.locator('[data-testid=lane-h-end]').boundingBox();
    await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2); await page.mouse.down();
    await page.mouse.move(hb.x + 60, hb.y + hb.height / 2, { steps: 4 }); await page.mouse.up();
    const t2 = await K(page, () => window.__app.project.texts.find((t) => t.text === 'بالمقبضين'));
    assert.ok(t2.end > tt.end + 1, 'المقبض يمد النهاية');
    await page.waitForTimeout(400);
    console.log('handles', JSON.stringify(await K(page, () => ({ sel: window.__app.selected, t: window.__app.preview.time, d: [...document.querySelectorAll('.sh')].map((b) => b.style.display) }))));
    assert.ok(await page.isVisible('[data-testid=sh-x]') && await page.isVisible('[data-testid=sh-rs]') && await page.isVisible('[data-testid=sh-ed]'), 'مقابض النص على المعاينة');
    await shot(page, 'lane-text');

    // 4) القائمة السياقية: ضغط مطوّل على المعاينة
    await page.click('#tabs [data-tab="clip"]');
    await K(page, () => { const st = document.querySelector('#stage'), r = st.getBoundingClientRect(); st.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 9, pointerType: 'touch', bubbles: true, clientX: r.left + 120, clientY: r.top + 200 })); });
    await page.waitForSelector('[data-testid=ctxmenu]', { timeout: 2000 });
    await K(page, () => document.querySelector('#stage').dispatchEvent(new PointerEvent('pointerup', { pointerId: 9, pointerType: 'touch', bubbles: true })));
    const items = await page.$$eval('[data-testid=ctxmenu] .cmi', (b) => b.map((x) => x.innerText.trim()));
    assert.ok(items.every((s) => s && !s.includes(' ')), 'كلمة واحدة لكل أمر: ' + items.join('،'));
    await shot(page, 'ctx');
    await page.mouse.click(5, 790);

    // 5) الإيماءات: إصبعان = تراجع، ثلاثة = تقدّم
    const n0 = await K(page, () => window.__app.project.texts.length);
    await K(page, () => window.__kmodel.setTab('text'));
    await K(page, () => window.__kmodel.runTool('write'));
    await page.fill('[data-testid=textwin-input]', 'للتراجع');
    await page.click('[data-testid=textwin-ok]');
    assert.equal(await K(page, () => window.__app.project.texts.length), n0 + 1);
    await fingers(page, 2);
    await page.waitForFunction((n) => window.__app.project.texts.length === n, n0);
    assert.ok(await page.locator('.gflash').count(), 'وميض ↶');
    await fingers(page, 3);
    await page.waitForFunction((n) => window.__app.project.texts.length === n, n0 + 1);

    // 6) نافذة النص فوق لوحة المفاتيح، تكبر حتى 4 أسطر
    await K(page, () => window.__kmodel.runTool('write'));
    const tw = await K(page, () => { const r = document.querySelector('.textwin').getBoundingClientRect(); return { b: r.bottom, h: innerHeight }; });
    assert.ok(Math.abs(tw.b - tw.h) < 2, 'ملتصقة بأسفل الشاشة (فوق لوحة المفاتيح)');
    await page.fill('[data-testid=textwin-input]', 'سطر\nسطر\nسطر\nسطر\nسطر\nسطر');
    const ta = await K(page, () => { const t = document.querySelector('.twta'); return { h: t.clientHeight, lh: parseFloat(getComputedStyle(t).lineHeight) }; });
    assert.ok(ta.h <= ta.lh * 4 + 16, 'أقصى 4 أسطر');
    await shot(page, 'textwin');
    await page.click('[data-testid=textwin-cancel]');

    // 7) اللون: ثلاثة منزلقات رفيعة تلوّن حيًا
    await K(page, () => { const t = window.__app.project.texts[0]; window.__kmodel.runTool('tcolor'); return t.id; });
    await page.waitForSelector('[data-testid=hsl]');
    assert.equal(await page.locator('[data-testid=hsl] .ttrack').count(), 3);
    const c0 = await K(page, () => window.__app.project.texts.find((x) => x.id === window.__app.selected.id).color);
    await K(page, () => { const k = document.querySelector('[data-testid=hsl-l]'); k._set ? k._set(40) : 0; });
    await K(page, () => { const k = document.querySelector('[data-testid=hsl-s]'); k._set(90); });
    await K(page, () => { const k = document.querySelector('[data-testid=hsl-h]'); k._set(200); });
    const c1 = await K(page, () => window.__app.project.texts.find((x) => x.id === window.__app.selected.id).color);
    assert.notEqual(c0, c1, 'تغيّر اللون حيًا');
    await page.click('[data-testid=hsl-swatch]');
    assert.equal(await page.locator('[data-testid=hsl-hex]').count(), 0, 'المربع لا يفتح شيئًا في الجوال');
    await closeIso(page, true);

    // 8) التحديد المتعدد بالضغط المطوّل على بطاقة المقطع
    await page.click('#tabs [data-tab="clip"]');
    const ids = await K(page, () => window.__app.project.clips.map((c) => c.id));
    await K(page, (ids) => { document.dispatchEvent(new CustomEvent('cardlong', { detail: ids[0] })); document.dispatchEvent(new CustomEvent('cardlong', { detail: ids[1] })); }, ids);
    assert.equal(await page.innerText('.mcount'), '2');
    await shot(page, 'multi');
    await page.click('[data-testid=multi-delete]');
    assert.equal(await K(page, () => window.__app.project.clips.length), 1);
    await fingers(page, 2);
    await page.waitForFunction(() => window.__app.project.clips.length === 3);

    // 9) التأطير: ملء، إعادة
    await K(page, (id) => { window.__kmodel.setTab('clip'); }, ids[0]);
    await page.click('#storyboard .card[data-index="0"]');
    await K(page, () => window.__kmodel.runTool('framing'));
    await page.click('[data-testid=cmd-fill]');
    assert.equal(await K(page, () => window.__app.project.clips[0].fit), 'cover', 'ملء');
    await page.click('[data-testid=cmd-zoom]');
    await K(page, () => document.querySelector('[data-testid=iso-slider]')._set(2));
    const fr = await K(page, () => window.__app.project.clips[0].framing);
    assert.equal(fr.s, 2, 'تكبير داخل الإطار: ' + JSON.stringify(fr));
    assert.equal(await K(page, () => window.__framing), ids[0], 'إيماءات التأطير مفعّلة');
    await shot(page, 'framing');
    await page.click('[data-testid=cmd-reset]');
    assert.equal(await K(page, () => window.__app.project.clips[0].framing.s), 1);
    await closeIso(page, true);

    // 10) حفظ باسم: MP4
    await K(page, () => window.__kmodel.saveAs());
    await page.fill('[data-testid=saveas-name]', 'تجربة');
    await page.click('.fmtchips [data-fmt="mp4"]');
    await page.click('[data-testid=saveas-go]');
    await page.getByText('صدّر الفيديو MP4').click();
    await page.waitForSelector('.verdict', { timeout: 150000 });
    const info = ffprobe(await saveExport(page, 'k1.mp4'));
    assert.ok(info.streams.find((s) => s.codec_type === 'video'), 'فيديو');

    assert.deepEqual(await K(page, () => [...(window.__missingIcons || [])]), [], 'لا أيقونة ناقصة');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); srv.stop(); }
});
