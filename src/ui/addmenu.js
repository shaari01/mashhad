// قائمة الإضافة: ثلاث أيقونات فقط — ملف، استوديو (المعرض)، مكتبتي
import { app } from '../app.js';
import * as lib from '../media/library.js';
import { h } from './dom.js';
import { icon } from './icons.js';
import { openLibrary } from './panels/library.js';

let cur = null;
export function addMenu(anchor, { onFiles = (f) => window.__addMedia?.(null, 'visual', f) } = {}) {
  cur?._close();
  const m = h('div.popmenu.add-menu', { role: 'menu', 'data-testid': 'add-menu' });
  const close = () => { m.remove(); if (cur === m) cur = null; document.removeEventListener('pointerdown', outside, true); };
  const outside = (e) => { if (!m.contains(e.target)) close(); };
  const b = (ic, label, id, fn) => { const x = h('button', { type: 'button', role: 'menuitem', 'aria-label': label, title: label, 'data-testid': id, onclick: () => { close(); fn(); } }); x.innerHTML = icon(ic, 22); return x; };
  m.append(
    b('folder', 'ملف', 'add-file', async () => { const f = await lib.pickFiles('visual', { preferCopy: app.settings.copyAlways }); if (f.length) onFiles(f); }),
    b('studio', 'استوديو', 'add-studio', async () => { const f = await lib.pickFiles('visual', { preferCopy: true }); if (f.length) onFiles(f); }),
    b('library', 'مكتبتي', 'add-lib', () => openLibrary('media')));
  document.body.append(m);
  cur = m; m._close = close;
  const r = anchor.getBoundingClientRect();
  const mw = m.offsetWidth, mh = m.offsetHeight;
  m.style.left = Math.max(8, Math.min(window.innerWidth - mw - 8, r.left + r.width / 2 - mw / 2)) + 'px';
  m.style.top = (r.bottom + mh + 8 < window.innerHeight ? r.bottom + 4 : Math.max(8, r.top - mh - 4)) + 'px';
  setTimeout(() => document.addEventListener('pointerdown', outside, true), 0);
  return m;
}
