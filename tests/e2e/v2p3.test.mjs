// الإصدار 2، المرحلة 3: الملصقات الكرتونية والمتحركة، وحركات دخول الملصق وخروجه
import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, openApp, chooseFiles, proj, waitFor, tool } from './helpers.mjs';

test('ملصقات كرتونية ومتحركة', { timeout: 200000 }, async () => {
  const srv = await startServer(4193);
  const { browser, page, errors } = await openApp(srv.url);
  try {
    await chooseFiles(page, () => page.click('#btn-empty-add'), ['photo.jpg']);
    await waitFor(page, () => window.__app.project.clips.length === 1);
    await page.evaluate(() => window.__app.preview.seek(0.2));
    await tool(page, 'sticker');
    assert.ok(await page.locator('.sheet [data-cartoon]').count() >= 12, 'مكتبة كرتونية صغيرة');
    await page.locator('.sheet [data-cartoon="dallah"]').click();
    let p = await proj(page);
    assert.equal(p.overlays[0].kind, 'cartoon');
    assert.equal(p.overlays[0].content, 'dallah');
    // حركة الدخول والخروج
    await page.locator('.sheet .chip[data-k="drop"]').first().click();
    await page.locator('.sheet .chips').nth(1).locator('.chip[data-k="fly"]').click();
    p = await proj(page);
    assert.equal(p.overlays[0].animIn, 'drop');
    assert.equal(p.overlays[0].animOut, 'fly');
    // ملصق متحرك: يتغير رسمه مع الزمن
    await page.locator('.sheet button', { hasText: 'ملصق آخر' }).click();
    await page.locator('.sheet .seg button', { hasText: 'متحركة' }).click();
    assert.ok(await page.locator('.sheet [data-cartoon]').count() >= 6);
    await page.locator('.sheet [data-cartoon="spinstar"]').click();
    await page.click('#sheet-close');
    assert.equal(await page.locator('#layers .lchip').count(), 2, 'الملصقان في شريط الطبقات');
    const snap = (T) => page.evaluate(async (T) => { const a = window.__app; a.preview.seek(T); a.preview.dirty = true; await new Promise((r) => setTimeout(r, 350)); return document.querySelector('#preview').toDataURL(); }, T);
    assert.notEqual(await snap(1.0), await snap(1.4), 'الملصق المتحرك يتحرك');
    await page.screenshot({ path: 'tests/out/v2p3.png' });
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    srv.stop();
  }
});
