// الإصدار 2، المرحلة 6: دليل الأدوات داخل البرنامج، وملفا PDF وDOCX
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { startServer, openApp, ROOT } from '../helpers.mjs';

test('دليل الأدوات: كل تبويب وأدواته بالأيقونة والوصف والاختصار، والبحث، وتنزيل PDF وDOCX', { timeout: 120000 }, async () => {
  for (const f of ['دليل-مشهد.pdf', 'دليل-مشهد.docx']) assert.ok(existsSync(path.join(ROOT, f)) && statSync(path.join(ROOT, f)).size > 20000, f + ' في المستودع');
  const srv = await startServer(4197);
  const { browser, page, errors } = await openApp(srv.url, { mobile: false });
  try {
    await page.click('#btn-help');
    const g = page.locator('#modal .guide');
    for (const t of ['clip', 'music', 'text', 'stickers', 'effects', 'themes']) assert.equal(await g.locator(`section[data-gtab="${t}"]`).count(), 1, 'قسم ' + t);
    const n = await page.evaluate(() => window.__guide().then((G) => G.data.reduce((a, t) => a + t.tools.length, 0)));
    assert.equal(await g.locator('.grow[data-gtool]').count(), n, 'كل الأدوات');
    assert.equal(await g.locator('.grow[data-gtool] .gico svg').count(), n, 'أيقونة لكل أداة');
    assert.equal((await g.locator('.grow[data-gtool="split"] kbd').textContent()).trim(), 'S');
    await g.locator('.gsearch').fill('تقسيم');
    assert.ok(await g.locator('.grow[data-gtool="split"]').isVisible());
    assert.ok(await g.locator('.grow[data-gtool="music"]').isHidden(), 'البحث يخفي غيرها');
    for (const f of ['دليل-مشهد.pdf', 'دليل-مشهد.docx']) {
      const href = await g.locator(`a[download="${f}"]`).getAttribute('href');
      const st = await page.evaluate((u) => fetch(u).then((r) => r.status), href);
      assert.equal(st, 200, 'تنزيل ' + f);
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    srv.stop();
  }
});
