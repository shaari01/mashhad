// الإصدار 2، المرحلة 4: مكتبة التأثيرات الواقعية و«تأثيراتي»
import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, openApp, chooseFiles, proj, waitFor, tool } from './helpers.mjs';

test('مكتبة التأثيرات وتأثيراتي', { timeout: 240000 }, async () => {
  const srv = await startServer(4194);
  const { browser, page, errors } = await openApp(srv.url);
  try {
    await chooseFiles(page, () => page.click('#btn-empty-add'), ['photo.jpg']);
    await waitFor(page, () => window.__app.project.clips.length === 1);
    await page.evaluate(() => window.__app.preview.seek(0.2));
    await tool(page, 'effects');
    // المجموعات كلها
    for (const g of ['انفجار ونار', 'ماء', 'رياح وغبار', 'مخلوقات', 'خيال علمي', 'مرح', 'رومانسي']) {
      assert.ok(await page.locator('.sheet .seg button', { hasText: g }).count() >= 1, 'مجموعة ' + g);
    }
    await page.locator('.sheet [data-fx="fire"]').click();
    let p = await proj(page);
    assert.equal(p.overlays[0].kind, 'fx');
    assert.equal(p.overlays[0].content, 'fire');
    // المحرّر: الشدة والدمج والمكان
    await page.locator('.sheet .srange[aria-label="الشدة"]').evaluate((el) => el._set(1.6));
    await page.locator('.sheet .seg button', { hasText: 'إضاءة' }).click();
    await page.locator('.sheet .seg button', { hasText: 'أسفل' }).click();
    p = await proj(page);
    assert.ok(Math.abs(p.overlays[0].intensity - 1.6) < 0.01);
    assert.equal(p.overlays[0].blend, 'lighter');
    assert.equal(p.overlays[0].y, 0.75);
    // تأثير ثانٍ من مجموعة أخرى
    await page.locator('.sheet button', { hasText: 'تأثير آخر' }).click();
    await page.locator('.sheet .seg button', { hasText: /^ماء$/ }).click();
    await page.locator('.sheet [data-fx="rain"]').click();
    await page.click('#sheet-close');
    assert.equal((await proj(page)).overlays.length, 2);
    const snap = (T) => page.evaluate(async (T) => { const a = window.__app; a.preview.seek(T); a.preview.dirty = true; await new Promise((r) => setTimeout(r, 350)); return document.querySelector('#preview').toDataURL(); }, T);
    assert.notEqual(await snap(1.0), await snap(1.5), 'التأثير يتحرك');
    // تأثيراتي: ملف فيديو بخلفية خضراء
    await tool(page, 'myfx');
    await chooseFiles(page, () => page.getByRole('button', { name: /أضف تأثيرًا من ملفاتي/ }).click(), ['green.mp4']);
    await page.locator('.sheet [data-userfx]').first().waitFor();
    await page.locator('.sheet [data-userfx] .btn.pri').first().click();
    await waitFor(page, () => window.__app.project.overlays.length === 3);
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
