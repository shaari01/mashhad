// توليد «دليل-مشهد» بصيغتي PDF وDOCX من محتوى الدليل داخل البرنامج نفسه (المبادئ، القسم 6).
// التشغيل: PW_PATH=/opt/node-tools/node_modules/playwright node tools/make-guide.mjs
// الناتج: دليل-مشهد.pdf ودليل-مشهد.docx في جذر المستودع، ونسخة منهما في public/guide/ للتنزيل من داخل البرنامج.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
const { chromium } = createRequire(import.meta.url)(process.env.PW_PATH || 'playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TMP = path.join(tmpdir(), 'mashhad-guide');
rmSync(TMP, { recursive: true, force: true });
mkdirSync(path.join(TMP, 'icons'), { recursive: true });
const PDF = path.join(ROOT, 'دليل-مشهد.pdf');
const DOCX = path.join(ROOT, 'دليل-مشهد.docx');

const srv = await createServer({ root: ROOT, server: { port: 5191 }, logLevel: 'error' });
await srv.listen();
const b = await chromium.launch();
try {
  // 1) المحتوى من البرنامج (واجهة اللابتوب حتى تظهر الاختصارات)
  const page = await b.newPage({ viewport: { width: 1366, height: 768 } });
  await page.goto('http://localhost:5191/?editor');
  await page.waitForSelector('body[data-ready="1"]');
  const G = await page.evaluate(() => window.__guide());
  writeFileSync(path.join(TMP, 'guide.json'), JSON.stringify(G));

  // 2) صور الأيقونات (PNG) لملف DOCX
  const ip = await b.newPage({ viewport: { width: 96, height: 96 }, deviceScaleFactor: 1 });
  for (const [name, svg] of Object.entries(G.icons)) {
    await ip.setContent(`<body style="margin:0;background:#fff;display:grid;place-items:center;width:96px;height:96px;color:#B4581A">${svg.replace(/width="48" height="48"/, 'width="80" height="80"')}</body>`);
    await ip.screenshot({ path: path.join(TMP, 'icons', name + '.png') });
  }

  // 3) PDF
  const font = (w) => readFileSync(path.join(ROOT, `node_modules/@fontsource/cairo/files/cairo-arabic-${w}-normal.woff2`)).toString('base64');
  const fontL = (w) => readFileSync(path.join(ROOT, `node_modules/@fontsource/cairo/files/cairo-latin-${w}-normal.woff2`)).toString('base64');
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const today = new Date().toLocaleDateString('ar', { year: 'numeric', month: 'long', day: 'numeric' });
  const rows = (list) => list.map(([k, d]) => `<tr><th>${esc(k)}</th><td>${esc(d)}</td></tr>`).join('');
  const html = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><style>
    @font-face{font-family:Cairo;font-weight:400;src:url(data:font/woff2;base64,${font(400)})}
    @font-face{font-family:Cairo;font-weight:700;src:url(data:font/woff2;base64,${font(700)})}
    @font-face{font-family:CairoL;font-weight:400;src:url(data:font/woff2;base64,${fontL(400)})}
    @font-face{font-family:CairoL;font-weight:700;src:url(data:font/woff2;base64,${fontL(700)})}
    body{font-family:Cairo,CairoL,sans-serif;color:#1d1d1d;font-size:11pt;line-height:1.55;margin:0}
    .cover{display:flex;align-items:center;gap:16px;border-bottom:3px solid #F7A55C;padding-bottom:10px;margin-bottom:12px}
    .logo{width:58px;height:58px;border-radius:14px;background:#121212;color:#F7A55C;font-size:36px;font-weight:700;display:grid;place-items:center}
    h1{margin:0;font-size:24pt} .sub{color:#666;font-size:10pt}
    h2{color:#B4581A;font-size:15pt;margin:18px 0 4px;display:flex;align-items:center;gap:8px;break-after:avoid}
    h2 svg{width:22px;height:22px;color:#B4581A}
    p.d{margin:0 0 6px;color:#555}
    .sec{break-inside:avoid}
    table{width:100%;border-collapse:collapse;margin-bottom:6px}
    tr{break-inside:avoid} td,th{border-bottom:1px solid #e3e3e3;padding:5px 6px;text-align:right;vertical-align:middle}
    th{white-space:nowrap;font-weight:700;width:1%}
    td.i{width:30px} td.i svg{width:22px;height:22px;color:#B4581A;display:block}
    td.k{direction:ltr;text-align:left;white-space:nowrap;color:#444;font-size:9.5pt;width:1%}
    kbd{direction:ltr;unicode-bidi:isolate;font-family:CairoL,Cairo,monospace;background:#f2f2f2;border:1px solid #ddd;border-radius:4px;padding:0 5px}
  </style></head><body>
  <div class="cover"><div class="logo">م</div><div><h1>دليل مشهد</h1><div class="sub">دليل الأدوات · ${esc(today)}</div></div></div>
  <p>${esc(G.intro)}</p>
  <h2>الأساسيات</h2><table>${rows(G.basics)}</table>
  ${G.data.map((t) => `<div class="${t.tools.length <= 10 ? 'sec' : ''}"><h2>${G.icons[t.icon]}${esc(t.label)}</h2><p class="d">${esc(t.desc)}</p><table>${t.tools.map((x) => `<tr><td class="i">${G.icons[x.icon]}</td><th>${esc(x.label)}</th><td>${esc(x.desc)}</td><td class="k">${x.key ? x.key.split(' / ').map((k) => `<kbd>${esc(k)}</kbd>`).join(' ') : ''}</td></tr>`).join('')}</table></div>`).join('')}
  <h2>الواجهات الثلاث</h2><table>${rows(G.uis)}</table>
  <h2>اختصارات لوحة المفاتيح (اللابتوب)</h2><p class="d">تُغيَّر من: مساعدة ← اختصارات لوحة المفاتيح.</p>
  <table>${G.keys.map(([k, d]) => `<tr><td class="k"><kbd>${esc(k)}</kbd></td><td>${esc(d)}</td></tr>`).join('')}</table>
  </body></html>`;
  const pp = await b.newPage();
  await pp.setContent(html);
  await pp.evaluate(() => document.fonts.ready);
  await pp.pdf({ path: PDF, format: 'A4', printBackground: true, margin: { top: '16mm', bottom: '16mm', left: '14mm', right: '14mm' },
    displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: '<div style="font-size:8px;width:100%;text-align:center;color:#888"><span class="pageNumber"></span> / <span class="totalPages"></span></div>' });
} finally {
  await b.close();
  await srv.close();
}

// 4) DOCX (python-docx)
execFileSync('python3', ['-I', path.join(ROOT, 'tools/make-guide-docx.py'), TMP, DOCX], { stdio: 'inherit' });
mkdirSync(path.join(ROOT, 'public/guide'), { recursive: true });
copyFileSync(PDF, path.join(ROOT, 'public/guide/دليل-مشهد.pdf'));
copyFileSync(DOCX, path.join(ROOT, 'public/guide/دليل-مشهد.docx'));
console.log('تم:', PDF, DOCX);
