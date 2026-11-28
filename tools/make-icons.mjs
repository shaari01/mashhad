// توليد أيقونات PNG من SVG بمتصفح Chromium المثبت
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PW_PATH || 'playwright');
import { readFileSync } from 'node:fs';
const svg = readFileSync(new URL('../public/icons/icon.svg', import.meta.url), 'utf8');
const font = readFileSync(new URL('../node_modules/@fontsource/cairo/files/cairo-arabic-700-normal.woff2', import.meta.url)).toString('base64');
const css = `<style>@font-face{font-family:Cairo;font-weight:700;src:url(data:font/woff2;base64,${font})}</style>`;
const b = await chromium.launch();
const p = await b.newPage();
for (const [name, size, pad] of [['icon-192.png', 192, 0], ['icon-512.png', 512, 0], ['icon-maskable-512.png', 512, 0.12]]) {
  await p.setViewportSize({ width: size, height: size });
  await p.setContent(css + `<body style="margin:0;background:#121212;display:grid;place-items:center;width:${size}px;height:${size}px"><div style="width:${size * (1 - pad * 2)}px;height:${size * (1 - pad * 2)}px">${svg.replace('<svg', '<svg width="100%" height="100%"')}</div></body>`);
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: new URL('../public/icons/' + name, import.meta.url).pathname, omitBackground: false });
}
await b.close();
