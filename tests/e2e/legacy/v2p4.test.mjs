// الإصدار 2، المرحلة 4: مكتبة التأثيرات الواقعية و«تأثيراتي»
import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, openApp, chooseFiles, proj, waitFor, tool } from '../helpers.mjs';

test('مكتبة التأثيرات وتأثيراتي', { timeout: 240000 }, async () => {
  const srv = await startServer(4194);
  const { browser, page, errors } = await openApp(srv.url);
  try {
    await chooseFiles(page, () => page.click('#btn-empty-add'), ['photo.jpg']);
    await waitFor(page, () => window.__app.project.clips.length === 1);
    await page.evaluate(() => window.__app.preview.seek(0.2));
    await tool(page, 'effects');
    // المجموعات كلها
    for (const g of ['واقعية', 'رومانسية', 'انفجار ونار', 'ماء', 'رياح وغبار', 'مخلوقات', 'خيال علمي', 'مرح']) {
      assert.ok(await page.locator('.sheet .fxcat', { hasText: g }).count() >= 1, 'مجموعة ' + g);
    }
    // كل تأثيرات طلب أ. علي موجودة
    for (const k of ['burn', 'fire', 'wave', 'storm', 'lightning', 'sandstorm', 'smokewall', 'glass', 'batswarm', 'monster', 'bullet']) assert.equal(await page.locator(`.sheet [data-fx="${k}"]`).count(), 1, k);
    // لمس التأثير يعرضه فورًا على المعاينة دون إضافته
    await page.locator('.sheet [data-fx="burn"]').click();
    assert.equal((await proj(page)).overlays.length, 0);
    assert.ok(await page.evaluate(() => !!window.__app.preview.ghost), 'معاينة فورية');
    // ✓ ينقل إلى شاشة التوقيت، و«إضافة» تبدأ التشغيل، و«إنهاء» تحدد النهاية
    await page.click('#sheet-close');
    await page.locator('.sheet .tm-main', { hasText: 'إضافة' }).waitFor();
    await page.evaluate(() => window.__app.preview.seek(0.4));
    await page.locator('.sheet .tm-main').click();
    await waitFor(page, () => window.__app.preview.playing && window.__app.preview.time > 1.4);
    await page.locator('.sheet .tm-main', { hasText: 'إنهاء' }).click();
    let p = await proj(page);
    assert.equal(p.overlays.length, 1);
    const o = p.overlays[0];
    assert.equal(o.kind, 'fx'); assert.equal(o.content, 'burn');
    assert.ok(Math.abs(o.start - 0.4) < 0.05, 'البداية ' + o.start);
    assert.ok(o.end > 1.3 && o.end < 2.6, 'النهاية ' + o.end);
    // المقبض › يمدّ النهاية
    const hd = page.locator('.sheet .tm-range.sel .tm-h.end');
    const bb = await hd.boundingBox();
    await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.mouse.down();
    await page.mouse.move(bb.x + bb.width / 2 + 20, bb.y + bb.height / 2, { steps: 4 }); await page.mouse.up();
    const end2 = (await proj(page)).overlays[0].end;
    assert.ok(end2 > o.end + 0.2 || end2 >= 2.99, 'مدّ النهاية ' + end2);
    // الصوت ونقطة البداية والشدة
    await page.locator('.sheet .srange[aria-label="الصوت"]').evaluate((el) => el._set(0.8));
    await page.locator('.sheet button', { hasText: 'حدّد نقطة البداية' }).click();
    const cb = await page.locator('#preview').boundingBox();
    await page.mouse.click(cb.x + cb.width * 0.2, cb.y + cb.height * 0.3);
    await page.locator('.sheet .fx-head .btn[title="ضبط التأثير"]').click();
    await page.locator('.sheet .srange[aria-label="الشدة"]').evaluate((el) => el._set(1.6));
    p = await proj(page);
    assert.ok(Math.abs(p.overlays[0].vol - 0.8) < 0.01);
    assert.ok(Math.abs(p.overlays[0].ox - 0.2) < 0.03 && Math.abs(p.overlays[0].oy - 0.3) < 0.03, 'نقطة البداية');
    assert.ok(Math.abs(p.overlays[0].intensity - 1.6) < 0.01);
    // صوت التأثير في خطة الصوت ومولَّد فعلًا
    const snd = await page.evaluate(() => window.__fxSoundCheck());
    assert.ok(snd.inPlan && snd.peak > 0.05, 'صوت مسموع ' + JSON.stringify(snd));
    // تأثير ثانٍ من مجموعة أخرى عبر المكتبة
    await page.locator('.sheet .fx-head .btn', { hasText: 'المكتبة' }).click();
    await page.locator('.sheet .fxcat', { hasText: /^رومانسية$/ }).click();
    await page.locator('.sheet [data-fx="fireworks"]').click();
    await page.locator('.sheet [data-fx="fireworks"]').click();
    await page.evaluate(() => window.__app.preview.seek(0.1));
    await page.locator('.sheet .tm-main', { hasText: 'إضافة' }).click();
    await page.waitForTimeout(600);
    await page.locator('.sheet .tm-main', { hasText: 'إنهاء' }).click();
    await page.click('#sheet-close');
    assert.equal((await proj(page)).overlays.length, 2);
    const snap = (T) => page.evaluate(async (T) => { const a = window.__app; a.preview.seek(T); a.preview.dirty = true; await new Promise((r) => setTimeout(r, 350)); return document.querySelector('#preview').toDataURL(); }, T);
    assert.notEqual(await snap(1.0), await snap(1.5), 'التأثير يتحرك');
    // تأثيراتي: ملف فيديو بخلفية خضراء
    await tool(page, 'myfx');
    await chooseFiles(page, () => page.getByRole('button', { name: /أضف تأثيرًا من ملفاتي/ }).click(), ['green.mp4']);
    await page.locator('.sheet [data-userfx]').first().waitFor();
    await page.locator('.sheet [data-userfx] .fxt-in').first().click();
    await page.evaluate(() => window.__app.preview.seek(1.2));
    await page.locator('.sheet .tm-main', { hasText: 'إضافة' }).click();
    await page.waitForTimeout(500);
    await page.locator('.sheet .tm-main', { hasText: 'إنهاء' }).click();
    await waitFor(page, () => window.__app.project.overlays.length === 3 && window.__app.project.overlays[2].chroma);
    p = await proj(page);
    const uf = p.overlays[2];
    assert.equal(uf.kind, 'video');
    assert.ok(uf.fx && uf.chroma, 'خلفية خضراء مزالة');
    await page.screenshot({ path: 'tests/out/v2p4.png' });
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    srv.stop();
  }
});
