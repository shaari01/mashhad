// الإصدار 2، المرحلة 5: واجهة اللابتوب الكاملة وواجهة التابلت الكاملة
import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, openApp, chromium, chooseFiles, proj, waitFor, tool } from '../helpers.mjs';

test('واجهة اللابتوب: القائمة، والمكتبة، والخصائص الرقمية، والتاريخ، والزر الأيمن، والاختصارات', { timeout: 300000 }, async () => {
  const srv = await startServer(4195);
  const { browser, page, errors } = await openApp(srv.url, { mobile: false });
  try {
    assert.equal(await page.evaluate(() => document.body.dataset.ui), 'laptop');
    for (const s of ['#menubar', '#media', '#side', '#statusbar', '#ptabs', '#timeline']) assert.ok(await page.locator(s).isVisible(), s);
    // القائمة النصية بكل الأوامر، مع اختصاراتها
    for (const m of ['ملف', 'تحرير', 'عرض', 'تحرير المقطع', 'موسيقى', 'نص', 'ملصقات', 'تأثيرات', 'الثيمات', 'مساعدة']) assert.equal(await page.locator(`#menubar .mbar-btn[data-menu="${m}"]`).count(), 1, 'قائمة ' + m);
    await page.click('#menubar .mbar-btn[data-menu="تحرير"]');
    const split = page.locator('.popmenu button', { hasText: 'تقسيم عند المؤشر' });
    assert.equal((await split.locator('kbd').textContent()).trim(), 'S');
    await page.keyboard.press('Escape');
    await page.mouse.click(700, 300);
    // الإضافة ثم مكتبة الوسائط
    await chooseFiles(page, () => page.click('#btn-empty-add'), ['clipB.mp4', 'photo.jpg']);
    await waitFor(page, () => window.__app.project.clips.length === 2, null, 30000);
    await waitFor(page, () => document.querySelectorAll('#media-list .mitem').length >= 2);
    await page.locator('#media-list .mitem').last().click();
    await waitFor(page, () => window.__app.project.clips.length === 3);
    assert.equal(await page.locator('#ptabs .ptab.on').count(), 1, 'تبويب المشروع المفتوح');
    // الخط الزمني: اختيار المقطع الأول، ثم الخصائص بالأرقام
    await page.locator('#timeline .tl-row[data-lane="video"] .tl-item').first().click();
    const speed = page.locator('#side .pfield', { hasText: 'السرعة' }).locator('input');
    await speed.fill('2');
    await speed.press('Enter');
    await waitFor(page, () => window.__app.project.clips[0].speed === 2);
    // التاريخ: الرجوع خطوة بالنقر على السطر السابق
    const rows = page.locator('#side .hist .hrow:not(.future)');
    const n = await rows.count();
    assert.ok(n >= 3, 'سجل التاريخ');
    await rows.nth(n - 2).click();
    await waitFor(page, () => window.__app.project.clips[0].speed === 1);
    assert.ok(await page.locator('#side .hist .hrow.future').count() >= 1, 'الخطوة الملغاة تظهر باهتة');
    // I و O: قص بداية المقطع ونهايته عند المؤشر
    await page.evaluate(() => window.__app.preview.seek(0.6));
    await page.locator('#timeline .tl-row[data-lane="video"] .tl-item').first().click({ position: { x: 30, y: 10 } });
    await page.evaluate(() => { window.__app.selected = { type: 'clip', id: window.__app.project.clips[0].id }; window.__app.preview.seek(0.6); });
    await page.keyboard.press('i');
    let p = await proj(page);
    assert.ok(Math.abs(p.clips[0].in - 0.6) < 0.08, 'I قص البداية: ' + p.clips[0].in);
    await page.evaluate(() => window.__app.preview.seek(0.5));
    await page.keyboard.press('o');
    p = await proj(page);
    assert.ok(Math.abs(p.clips[0].out - p.clips[0].in - 0.5) < 0.08, 'O قص النهاية');
    // Ctrl+D يكرر، وDelete يحذف
    await page.keyboard.press('Control+d');
    await waitFor(page, () => window.__app.project.clips.length === 4);
    await page.keyboard.press('Delete');
    await waitFor(page, () => window.__app.project.clips.length === 3);
    // الزر الأيمن على مقطع في الخط الزمني
    await page.locator('#timeline .tl-row[data-lane="video"] .tl-item').nth(1).click({ button: 'right' });
    assert.ok(await page.locator('.popmenu button', { hasText: 'تقسيم عند المؤشر' }).isVisible(), 'قائمة الزر الأيمن');
    await page.keyboard.press('Escape');
    await page.mouse.click(5, 740);
    // تغيير اختصار: التقسيم بحرف K
    await page.click('#menubar .mbar-btn[data-menu="مساعدة"]');
    await page.locator('.popmenu button', { hasText: 'اختصارات لوحة المفاتيح' }).click();
    await page.locator('#modal [data-key="split"]').click();
    await page.keyboard.press('k');
    assert.equal(await page.evaluate(() => window.__app.settings.keys.split), 'k');
    await page.click('#modal-close');
    await page.evaluate(() => { const a = window.__app; a.selected = null; a.preview.seek(0.25); });
    await page.keyboard.press('k');
    await waitFor(page, () => window.__app.project.clips.length === 4);
    // أدوات التكبير في شريط الحالة
    await page.locator('#statusbar .st-btn', { hasText: '100%' }).click();
    assert.equal(await page.locator('#st-zoom').inputValue(), '100');
    await page.locator('#st-zoom').fill('50');
    await page.locator('#st-zoom').press('Enter');
    assert.equal(await page.locator('#st-zoom').inputValue(), '50');
    await page.locator('#statusbar .st-btn', { hasText: 'ملاءمة' }).click();
    // نص: يظهر في الطبقات وتُضبط خصائصه بالأرقام
    await page.locator('#timeline .tl-row[data-lane="text"] .tl-addlane').click();
    await page.getByRole('button', { name: 'نص جديد' }).click();
    await page.click('#sheet-close');
    assert.equal(await page.locator('#side .prow').count(), 1);
    await page.locator('#side .prow .prow-main').click();
    const xf = page.locator('#side .pfield', { hasText: 'الموضع س' }).locator('input');
    await xf.fill('25');
    await xf.press('Enter');
    await waitFor(page, () => Math.abs(window.__app.project.texts[0].x - 0.25) < 0.001);
    // مسار التأثيرات يفتح مكتبة التأثيرات
    await page.locator('#timeline .tl-row[data-lane="fx"] .tl-addlane').click();
    assert.ok(await page.locator('.sheet [data-fx="fire"]').isVisible());
    await page.locator('.sheet [data-fx="fire"]').click();
    await page.click('#sheet-close'); // ✓ ينقل إلى شاشة التوقيت
    await page.evaluate(() => window.__app.preview.seek(0.2));
    await page.locator('.sheet .tm-main', { hasText: 'إضافة' }).click();
    await page.waitForTimeout(500);
    await page.locator('.sheet .tm-main', { hasText: 'إنهاء' }).click();
    await page.click('#sheet-close');
    assert.equal(await page.locator('#timeline .tl-row[data-lane="fx"] .tl-item').count(), 1);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.screenshot({ path: 'tests/out/v2p5-laptop.png' });
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    srv.stop();
  }
});

test('واجهة التابلت: لوحة تُطوى، والخط الزمني متعدد المسارات، واللوحة في الجانب', { timeout: 200000 }, async () => {
  const srv = await startServer(4196);
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 800, height: 1280 }, isMobile: true, hasTouch: true, locale: 'ar' });
    await ctx.addInitScript(() => { window.showOpenFilePicker = undefined; });
    const { page, errors } = await openApp(srv.url, { context: ctx });
    assert.equal(await page.evaluate(() => document.body.dataset.ui), 'tablet');
    await chooseFiles(page, () => page.click('#btn-empty-add'), ['clipB.mp4', 'photo.jpg']);
    await waitFor(page, () => window.__app.project.clips.length === 2, null, 30000);
    assert.ok(await page.locator('#timeline').isVisible());
    assert.equal(await page.locator('#timeline .tl-row[data-lane]').count(), 5, 'خمسة مسارات');
    assert.ok(await page.locator('#menubar').isHidden() && await page.locator('#media').isHidden(), 'لا قائمة نصية في التابلت');
    // اللوحة تُطوى وتُفتح بلمسة
    assert.ok(await page.locator('#side').isVisible());
    await page.click('#btn-panel');
    assert.ok(await page.locator('#side').isHidden(), 'اللوحة مطوية');
    // فتح أداة يُظهر لوحتها في الجانب حتى لو كانت مطوية
    await page.locator('#timeline .tl-row[data-lane="video"] .tl-item').first().tap();
    await tool(page, 'speed');
    assert.ok(await page.locator('#side .sheet').isVisible(), 'لوحة الأداة في الجانب');
    assert.ok(await page.locator('#toolbar').isVisible() && await page.locator('#tabs').isVisible(), 'الأدوات والتبويبات ظاهرة');
    await page.click('#sheet-close');
    await page.click('#btn-panel');
    assert.ok(await page.locator('#side').isVisible());
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.screenshot({ path: 'tests/out/v2p5-tablet.png' });
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    srv.stop();
  }
});
