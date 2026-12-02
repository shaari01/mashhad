// الإصدار 2، المرحلة 2: حركات دخول النص وخروجه وأثناء ظهوره كما في ملف مشهد، وخطوط كلمة
import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, openApp, chooseFiles, proj, waitFor, tool } from '../helpers.mjs';

test('حركات النص: دخول وخروج وأثناء الظهور', { timeout: 200000 }, async () => {
  const srv = await startServer(4192);
  const { browser, page, errors } = await openApp(srv.url);
  try {
    await chooseFiles(page, () => page.click('#btn-empty-add'), ['photo.jpg']);
    await waitFor(page, () => window.__app.project.clips.length === 1);
    await tool(page, 'text');
    await page.getByRole('button', { name: 'نص جديد' }).click();
    await page.locator('.sheet .seg button', { hasText: 'الحركة' }).click();
    const labels = async (k) => page.locator(`.sheet [data-anim="${k}"] .chip`).allTextContents();
    const ins = await labels('in'), outs = await labels('out'), loops = await labels('loop');
    for (const l of ['حرفًا حرفًا', 'كلمة كلمة', 'طيران من الجانب', 'سقوط وارتداد', 'تكبير مفاجئ', 'انفجار حروف', 'مسح بضوء', 'دخول بتموج', 'زجاج مكسور', 'دخان']) assert.ok(ins.includes(l), 'دخول: ' + l);
    for (const l of ['تلاشٍ', 'تطاير الحروف', 'ذوبان', 'احتراق', 'تصغير', 'خروج من الجانب']) assert.ok(outs.includes(l), 'خروج: ' + l);
    for (const l of ['نبض', 'اهتزاز', 'لمعان يمر', 'توهج']) assert.ok(loops.includes(l), 'أثناء: ' + l);
    assert.ok(!ins.includes('دوران'), 'الإضافات للابتوب فقط');
    await page.locator('.sheet [data-anim="in"] .chip', { hasText: 'انفجار حروف' }).click();
    await page.locator('.sheet [data-anim="out"] .chip', { hasText: 'احتراق' }).click();
    await page.locator('.sheet [data-anim="loop"] .chip', { hasText: 'نبض' }).click();
    const t = (await proj(page)).texts[0];
    assert.equal(t.animIn, 'burst'); assert.equal(t.animOut, 'burn'); assert.equal(t.animLoop, 'pulse');
    // المعاينة تختلف بين منتصف الحركة ونهايتها (الحروف متناثرة ثم مجتمعة)
    const snap = (T) => page.evaluate(async (T) => { const a = window.__app; a.preview.pause?.(); a.preview.seek(T); a.preview.dirty = true; await new Promise((r) => setTimeout(r, 400)); return document.querySelector('#preview').toDataURL(); }, T);
    const mid = await snap(t.start + (t.animDur || 0.4) * 0.4), full = await snap(t.start + 1.2), again = await snap(t.start + 1.2);
    assert.notEqual(mid, full, 'الحركة ظاهرة');
    assert.equal(full, again, 'الرسم ثابت لنفس اللحظة (يطابق التصدير)');
    await page.click('#sheet-close');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    srv.stop();
  }
});

test('خطوط كلمة: ثلث وديواني وكوفي مربع، واللطيفة مخفية حتى تُختار', { timeout: 120000 }, async () => {
  const { startServer: ss, openApp: oa } = await import('./helpers.mjs');
  const srv = await ss(4198);
  const { browser, page, errors } = await oa(srv.url);
  try {
    const ok = await page.evaluate(async () => {
      const r = {};
      for (const f of ['Layla Thuluth', 'Layla Diwani', 'Satare Kufic']) { await document.fonts.load(`40px "${f}"`, 'بسم'); r[f] = document.fonts.check(`40px "${f}"`, 'بسم'); }
      return r;
    });
    assert.deepEqual(Object.values(ok), [true, true, true]);
    await page.evaluate(() => { document.querySelector('[data-tab="text"]').click(); document.querySelector('[data-tool="text"]').click(); });
    await page.getByRole('button', { name: 'نص جديد' }).click();
    const names = await page.locator('.sheet .chip small').allTextContents();
    for (const n of ['ثلث', 'ديواني', 'كوفي مربع']) assert.ok(names.includes(n), n);
    assert.ok(!names.includes('المسيري') && !names.includes('جمهورية'), 'اللطيفة مخفية');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    srv.stop();
  }
});
