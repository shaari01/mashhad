// الإصدار 2، المرحلة 1: الشاشة الأم، وواجهة الجوال مثل VivaVideo، وصفحة العزل، والتكيّف مع التابلت واللابتوب
import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, chromium, chooseFiles, proj, waitFor, tool } from '../helpers.mjs';

const SIZES = [['جوال', 360, 800, true, 'mobile'], ['تابلت', 800, 1280, true, 'tablet'], ['لابتوب', 1366, 768, false, 'laptop']];

test('الإصدار 2 — المرحلة 1 بالمقاسات الثلاثة', { timeout: 400000 }, async () => {
  const srv = await startServer(4190);
  const browser = await chromium.launch();
  try {
    for (const [name, w, hh, touch, ui] of SIZES) {
      const ctx = await browser.newContext({ viewport: { width: w, height: hh }, isMobile: touch, hasTouch: touch, locale: 'ar' });
      await ctx.addInitScript(() => { window.showOpenFilePicker = undefined; });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(srv.url);
      await page.waitForSelector('body[data-ready="1"]');
      // الشاشة الأم أولًا، بالاسم الجديد
      assert.ok(await page.locator('#home').isVisible(), name + ': الشاشة الأم');
      assert.equal(await page.title(), 'مشهد');
      assert.equal(await page.evaluate(() => document.body.dataset.ui), ui, name + ': الواجهة');
      assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--acc').trim().toUpperCase()), '#F7A55C');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, name + ': لا تمدد أفقي');
      // مشروع جديد: يفتح المعرض ثم المحرر
      await chooseFiles(page, () => page.click('#home-new'), ['clipB.mp4', 'moving.mp4', 'photo.jpg']);
      await waitFor(page, () => window.__app.project.clips.length === 3, null, 30000);
      assert.ok(await page.locator('#home').isHidden());
      assert.equal(await page.locator('#tabs .tab').count(), 6);
      // الأيقونات صغيرة
      const tb = await page.locator('#toolbar .tool').first().boundingBox();
      assert.ok(tb.height <= 60 && tb.width <= 90, name + ': أيقونات صغيرة ' + JSON.stringify(tb));
      // ترتيب الجوال: الأدوات فوق شريط المقاطع، وهو فوق التبويبات
      if (ui === 'mobile') {
        const y = async (s) => (await page.locator(s).boundingBox()).y;
        assert.ok(await y('#toolbar') < await y('#storyboard') && await y('#storyboard') < await y('#tabs'), 'ترتيب VivaVideo');
      } else {
        const t = await page.locator('#tabs').boundingBox();
        assert.ok(t.y < 60, name + ': التبويبات في الأعلى');
      }
      // التابلت واللابتوب: الخط الزمني متعدد المسارات ظاهر أسفل المعاينة بمساراته الخمسة، ثم نعود إلى البطاقات
      if (ui !== 'mobile') {
        assert.ok(await page.locator('#timeline').isVisible(), name + ': الخط الزمني ظاهر');
        for (const l of ['video', 'music', 'text', 'sticker', 'fx']) assert.equal(await page.locator(`#timeline .tl-row[data-lane="${l}"]`).count(), 1, name + ': مسار ' + l);
        assert.ok(await page.locator('#side').isVisible(), name + ': لوحة الطبقات والخصائص');
        await page.click('#btn-mode');
      }
      // × يحذف المقطع، والنقطة بين المقطعين للانتقال
      assert.equal(await page.locator('#storyboard .tbtn').count(), 2);
      await page.locator('#storyboard .cx').last().click();
      assert.equal((await proj(page)).clips.length, 2);
      await page.click('#btn-undo');
      assert.equal((await proj(page)).clips.length, 3);
      // صفحة العزل: على الجوال تختفي التبويبات والأدوات، وفي الأعلى ✕ ✓ والعدسة واليد
      await page.locator('#storyboard .card').first().click();
      await tool(page, 'speed');
      assert.ok(await page.locator('#sheet-close').isVisible());
      if (ui === 'mobile') {
        assert.ok(await page.locator('#tabs').isHidden() && await page.locator('#toolbar').isHidden() && await page.locator('#storyboard').isHidden(), 'العزل يخفي الباقي');
        assert.ok(await page.locator('#iso-zoom').isVisible() && await page.locator('#iso-hand').isVisible());
        assert.ok(await page.locator('#iso-row').isVisible(), 'شفافية الباقي');
        await page.click('#iso-zoom');
        assert.equal(await page.locator('#zoom-badge').textContent(), '150%');
      } else {
        assert.ok(await page.locator('#toolbar').isVisible(), name + ': الأدوات ظاهرة مع اللوحة');
        await page.click('#iso-toggle');
        assert.ok(await page.locator('#iso-row').isVisible(), name + ': العزل اختياري بزر');
      }
      await page.locator('.sheet .srange[aria-label="السرعة"]').evaluate((el) => el._set(2));
      // زر الرجوع = ✕ مع التأكيد
      await page.goBack();
      await page.locator('#modal .btn.pri').click();
      await waitFor(page, () => !document.querySelector('#sheet') || document.querySelector('#sheet').classList.contains('hidden'));
      assert.equal((await proj(page)).clips[0].speed, 1, 'الرجوع ألغى التغيير');
      await page.screenshot({ path: `tests/out/v2p1-${ui}.png` });
      // شريط الطبقات: نص ثم إخفاؤه وقفله من ⋮
      await tool(page, 'text');
      await page.getByRole('button', { name: 'نص جديد' }).click();
      await page.click('#sheet-close');
      // الجوال: شريط الطبقات أفقي فوق المقاطع؛ التابلت واللابتوب: قائمة الطبقات في اللوحة الجانبية
      const L = ui === 'mobile' ? '#layers .lchip' : '#side .prow';
      const M = ui === 'mobile' ? '.more' : 'button[aria-label="خيارات الطبقة"]';
      assert.ok(await page.locator(L).count() === 1);
      await page.locator(L).first().locator(M).click();
      await page.locator('.popmenu button', { hasText: 'قفل' }).click();
      assert.equal((await proj(page)).texts[0].locked, true);
      await page.locator(L).first().locator(M).click();
      await page.locator('.popmenu button', { hasText: 'إخفاء' }).click();
      assert.equal((await proj(page)).texts[0].hidden, true);
      // اختيار متعدد ثم كتم
      await tool(page, 'multi');
      await page.locator('.sheet .row .btn', { hasText: 'الكل' }).click();
      await page.locator('.sheet .row .btn', { hasText: 'كتم' }).click();
      await page.click('#sheet-close');
      assert.ok((await proj(page)).clips.filter((c) => c.type === 'video').every((c) => c.muted));
      // مسودة: العودة للشاشة الأم والمشروع في «مشاريعي»
      await page.click('#btn-draft');
      await page.waitForSelector('#home:not(.hidden)');
      assert.ok(await page.locator('#home-projects .pcard').count() >= 1);
      assert.deepEqual(errors, []);
      await ctx.close();
    }
  } finally {
    await browser.close();
    srv.stop();
  }
});

test('الثيمات تُطبَّق على مقاطع المشروع، و✕ يلغيها', { timeout: 200000 }, async () => {
  const srv = await startServer(4191);
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true });
    await ctx.addInitScript(() => { window.showOpenFilePicker = undefined; });
    const page = await ctx.newPage();
    await page.goto(srv.url + '?editor=1');
    await page.waitForSelector('body[data-ready="1"]');
    await chooseFiles(page, () => page.click('#btn-empty-add'), ['photo.jpg', 'clipB.mp4']);
    await waitFor(page, () => window.__app.project.clips.length === 2);
    await tool(page, 'themes');
    await page.locator('.sheet [data-theme="romantic"]').click();
    await waitFor(page, () => window.__app.project.texts.some((t) => t.text === 'أنت وأنا'), null, 60000);
    assert.equal((await proj(page)).clips.length, 2);
    await page.click('#sheet-cancel');
    await page.locator('#modal .btn.pri').click();
    await waitFor(page, () => !window.__app.project.texts.length);
    await ctx.close();
  } finally {
    await browser.close();
    srv.stop();
  }
});
