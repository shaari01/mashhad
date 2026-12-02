// استوديو التأثيرات: من فيديو بإزالة الخلفية، والتوليد، ووصول التأثير إلى «تأثيراتي» في مشهد
import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, openApp, chooseFiles, proj, waitFor, tool } from '../helpers.mjs';

test('استوديو التأثيرات', { timeout: 240000 }, async () => {
  const srv = await startServer(4197);
  const { browser, ctx, page, errors } = await openApp(srv.url);
  try {
    await chooseFiles(page, () => page.click('#btn-empty-add'), ['photo.jpg']);
    await waitFor(page, () => window.__app.project.clips.length === 1);
    const st = await ctx.newPage();
    st.on('pageerror', (e) => errors.push('studio: ' + e.message));
    await st.setViewportSize({ width: 360, height: 800 });
    await st.goto(srv.url + 'studio.html');
    await st.waitForSelector('body[data-ready="1"]');
    // من فيديو: خلفية خضراء تُكتشف وتُزال
    await chooseFiles(st, () => st.getByRole('button', { name: /اختر فيديو التأثير/ }).click(), ['green.mp4']);
    await st.waitForFunction(() => window.__studio.video && window.__studio.key.mode === 'color');
    const col = await st.evaluate(() => window.__studio.key.color);
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(col.slice(i, i + 2), 16));
    assert.ok(g > r + 40 && g > b + 40, 'لون الخلفية أخضر ' + col);
    await st.waitForTimeout(400);
    // في وسط المعاينة شفافية (مربعات الشطرنج) لا أخضر
    const px = await st.evaluate(() => { const c = document.querySelector('#st-cv'); const d = c.getContext('2d').getImageData(8, Math.round(c.height / 2), 1, 1).data; return [...d]; });
    assert.ok(!(px[1] > px[0] + 60), 'أزيلت الخلفية ' + px);
    await st.locator('.st-save .inp').fill('شرر أخضر');
    await st.getByRole('button', { name: /احفظ في تأثيراتي/ }).click();
    await st.waitForTimeout(600);
    // توليد: نار زرقاء من الوصف
    await st.click('#st-tabs [data-tab="gen"]');
    await st.locator('.st-panel .inp').first().fill('نار زرقاء تحرق الشاشة');
    await st.getByRole('button', { name: /اقترح/ }).click();
    const G = await st.evaluate(() => ({ ...window.__studio.gen }));
    assert.equal(G.base, 'burn'); assert.ok(G.hue > 100, 'لون أزرق ' + G.hue);
    await st.locator('.st-save .inp').fill('نار زرقاء');
    await st.getByRole('button', { name: /احفظ في تأثيراتي/ }).click();
    await st.screenshot({ path: 'tests/out/v2p7-studio.png' });
    // في مشهد: يصل التأثيران إلى «تأثيراتي»
    await waitFor(page, () => (window.__app.settings.userFx || []).length === 2);
    await tool(page, 'myfx');
    assert.equal(await page.locator('.sheet [data-userfx]').count(), 2);
    await page.locator('.sheet [data-userfx]').nth(1).locator('.fxt-in').click();
    await page.evaluate(() => window.__app.preview.seek(0.2));
    await page.locator('.sheet .tm-main', { hasText: 'إضافة' }).click();
    await page.waitForTimeout(400);
    await page.locator('.sheet .tm-main', { hasText: 'إنهاء' }).click();
    const o = (await proj(page)).overlays[0];
    assert.equal(o.kind, 'fx'); assert.equal(o.content, 'burn'); assert.ok(o.hue > 100);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    srv.stop();
  }
});
