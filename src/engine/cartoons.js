// ملصقات كرتونية مرسومة بالكود (رسم أصلي لبرنامج مشهد، بلا ملفات خارجية ولا حقوق لأحد).
// كل ملصق دالة ترسمه في مربع ضلعه w حول المركز، و t زمن الملصق بالثواني (للمتحركة).
const INK = '#1d1d1f';
function outline(ctx, w, k = 0.035) { ctx.lineWidth = Math.max(1, w * k); ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; }
function face(ctx, w, cx = 0, cy = 0, s = 1, mood = 'smile') {
  const r = w * 0.05 * s;
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.ellipse(cx - w * 0.11 * s, cy - w * 0.04 * s, r * 0.8, r * 1.1, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx + w * 0.11 * s, cy - w * 0.04 * s, r * 0.8, r * 1.1, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(cx - w * 0.1 * s, cy - w * 0.06 * s, r * 0.3, 0, Math.PI * 2); ctx.arc(cx + w * 0.12 * s, cy - w * 0.06 * s, r * 0.3, 0, Math.PI * 2); ctx.fill();
  outline(ctx, w * s, 0.03);
  ctx.beginPath();
  if (mood === 'laugh') { ctx.fillStyle = '#8a1c1c'; ctx.moveTo(cx - w * 0.13 * s, cy + w * 0.06 * s); ctx.quadraticCurveTo(cx, cy + w * 0.26 * s, cx + w * 0.13 * s, cy + w * 0.06 * s); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  else { ctx.arc(cx, cy + w * 0.03 * s, w * 0.1 * s, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); }
  ctx.fillStyle = 'rgba(255,110,110,.45)';
  ctx.beginPath(); ctx.ellipse(cx - w * 0.2 * s, cy + w * 0.05 * s, w * 0.05 * s, w * 0.03 * s, 0, 0, Math.PI * 2); ctx.ellipse(cx + w * 0.2 * s, cy + w * 0.05 * s, w * 0.05 * s, w * 0.03 * s, 0, 0, Math.PI * 2); ctx.fill();
}
function starPath(ctx, r, ri = 0.48, n = 5) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) { const rr = i % 2 ? r * ri : r; const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2; i ? ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  ctx.closePath();
}
function heartPath(ctx, s) {
  ctx.beginPath();
  ctx.moveTo(0, s * 0.42);
  ctx.bezierCurveTo(-s * 0.62, -s * 0.02, -s * 0.36, -s * 0.52, 0, -s * 0.2);
  ctx.bezierCurveTo(s * 0.36, -s * 0.52, s * 0.62, -s * 0.02, 0, s * 0.42);
  ctx.closePath();
}
const shine = (ctx, x, y, rx, ry) => { ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, -0.5, 0, Math.PI * 2); ctx.fill(); };

export const CARTOONS = {
  // ———— ثابتة ————
  sun: { label: 'شمس', draw(ctx, w) {
    ctx.fillStyle = '#FFB300'; outline(ctx, w);
    for (let i = 0; i < 12; i++) { ctx.save(); ctx.rotate((i / 12) * Math.PI * 2); ctx.beginPath(); ctx.moveTo(-w * 0.05, -w * 0.3); ctx.lineTo(0, -w * 0.47); ctx.lineTo(w * 0.05, -w * 0.3); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); }
    ctx.fillStyle = '#FFD54F'; ctx.beginPath(); ctx.arc(0, 0, w * 0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    face(ctx, w * 0.9);
  } },
  cloud: { label: 'سحابة', draw(ctx, w) {
    ctx.fillStyle = '#fff'; outline(ctx, w);
    ctx.beginPath(); ctx.arc(-w * 0.2, w * 0.05, w * 0.17, Math.PI * 0.5, Math.PI * 1.5); ctx.arc(-w * 0.05, -w * 0.1, w * 0.2, Math.PI, Math.PI * 1.85); ctx.arc(w * 0.2, -w * 0.01, w * 0.18, Math.PI * 1.3, Math.PI * 0.5); ctx.closePath(); ctx.fill(); ctx.stroke();
    face(ctx, w * 0.8, 0, w * 0.04);
  } },
  heartface: { label: 'قلب', draw(ctx, w) {
    ctx.fillStyle = '#FF3D6E'; outline(ctx, w); heartPath(ctx, w); ctx.fill(); ctx.stroke();
    shine(ctx, -w * 0.2, -w * 0.16, w * 0.07, w * 0.04); face(ctx, w * 0.7, 0, w * 0.02);
  } },
  starface: { label: 'نجمة', draw(ctx, w) {
    ctx.fillStyle = '#FFD600'; outline(ctx, w); starPath(ctx, w * 0.47); ctx.fill(); ctx.stroke();
    face(ctx, w * 0.75, 0, w * 0.04);
  } },
  cat: { label: 'قطة', draw(ctx, w) {
    outline(ctx, w); ctx.fillStyle = '#FF9F43';
    ctx.beginPath(); ctx.moveTo(-w * 0.32, -w * 0.05); ctx.lineTo(-w * 0.3, -w * 0.42); ctx.lineTo(-w * 0.08, -w * 0.25); ctx.lineTo(w * 0.08, -w * 0.25); ctx.lineTo(w * 0.3, -w * 0.42); ctx.lineTo(w * 0.32, -w * 0.05);
    ctx.ellipse(0, w * 0.05, w * 0.36, w * 0.3, 0, 0, Math.PI); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#FFD1A6'; ctx.beginPath(); ctx.ellipse(0, w * 0.14, w * 0.13, w * 0.09, 0, 0, Math.PI * 2); ctx.fill();
    face(ctx, w * 0.85, 0, w * 0.02);
    ctx.beginPath(); for (const s of [-1, 1]) for (const d of [-0.03, 0.03]) { ctx.moveTo(s * w * 0.18, w * 0.1 + d * w); ctx.lineTo(s * w * 0.42, w * 0.07 + d * w * 2); } ctx.stroke();
  } },
  crown: { label: 'تاج', draw(ctx, w) {
    outline(ctx, w); ctx.fillStyle = '#FFC107';
    ctx.beginPath(); ctx.moveTo(-w * 0.42, w * 0.25); ctx.lineTo(-w * 0.45, -w * 0.2); ctx.lineTo(-w * 0.2, w * 0.02); ctx.lineTo(0, -w * 0.32); ctx.lineTo(w * 0.2, w * 0.02); ctx.lineTo(w * 0.45, -w * 0.2); ctx.lineTo(w * 0.42, w * 0.25); ctx.closePath(); ctx.fill(); ctx.stroke();
    for (const [x, c] of [[-0.22, '#E53935'], [0, '#1E88E5'], [0.22, '#43A047']]) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x * w, w * 0.13, w * 0.05, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    shine(ctx, -w * 0.28, -w * 0.02, w * 0.05, w * 0.02);
  } },
  balloon: { label: 'بالون', draw(ctx, w) {
    outline(ctx, w, 0.025); ctx.beginPath(); ctx.moveTo(0, w * 0.2); ctx.bezierCurveTo(w * 0.08, w * 0.3, -w * 0.08, w * 0.38, w * 0.02, w * 0.48); ctx.stroke();
    outline(ctx, w); ctx.fillStyle = '#E53935'; ctx.beginPath(); ctx.ellipse(0, -w * 0.1, w * 0.26, w * 0.31, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-w * 0.04, w * 0.23); ctx.lineTo(w * 0.04, w * 0.23); ctx.lineTo(0, w * 0.19); ctx.closePath(); ctx.fill(); ctx.stroke();
    shine(ctx, -w * 0.1, -w * 0.24, w * 0.06, w * 0.1);
  } },
  dallah: { label: 'دلّة قهوة', draw(ctx, w) {
    outline(ctx, w); ctx.fillStyle = '#E0A030';
    ctx.beginPath(); ctx.moveTo(-w * 0.18, w * 0.4); ctx.lineTo(w * 0.18, w * 0.4); ctx.quadraticCurveTo(w * 0.26, w * 0.05, w * 0.1, -w * 0.08); ctx.lineTo(w * 0.07, -w * 0.25); ctx.lineTo(-w * 0.07, -w * 0.25); ctx.lineTo(-w * 0.1, -w * 0.08); ctx.quadraticCurveTo(-w * 0.26, w * 0.05, -w * 0.18, w * 0.4); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-w * 0.12, -w * 0.25); ctx.quadraticCurveTo(0, -w * 0.45, w * 0.12, -w * 0.25); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -w * 0.42, w * 0.03, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(w * 0.17, w * 0.15); ctx.quadraticCurveTo(w * 0.32, w * 0.05, w * 0.46, -w * 0.25); ctx.lineTo(w * 0.42, -w * 0.27); ctx.quadraticCurveTo(w * 0.3, -w * 0.05, w * 0.12, w * 0.0); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-w * 0.16, w * 0.2); ctx.quadraticCurveTo(-w * 0.42, w * 0.05, -w * 0.12, -w * 0.12); ctx.stroke();
    shine(ctx, -w * 0.08, w * 0.15, w * 0.03, w * 0.1);
  } },
  rose: { label: 'وردة', draw(ctx, w) {
    outline(ctx, w, 0.03); ctx.strokeStyle = '#2E7D32'; ctx.lineWidth = w * 0.04; ctx.beginPath(); ctx.moveTo(0, w * 0.05); ctx.quadraticCurveTo(w * 0.05, w * 0.3, 0, w * 0.48); ctx.stroke();
    outline(ctx, w); ctx.fillStyle = '#43A047'; ctx.beginPath(); ctx.ellipse(w * 0.1, w * 0.3, w * 0.1, w * 0.04, -0.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#D81B60';
    for (let i = 0; i < 5; i++) { ctx.save(); ctx.rotate((i / 5) * Math.PI * 2); ctx.beginPath(); ctx.ellipse(0, -w * 0.13, w * 0.11, w * 0.14, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore(); }
    ctx.fillStyle = '#AD1457'; ctx.beginPath(); ctx.arc(0, 0, w * 0.09, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } },
  crescent: { label: 'هلال', draw(ctx, w) {
    outline(ctx, w); ctx.fillStyle = '#FFE082';
    ctx.beginPath(); ctx.arc(0, 0, w * 0.4, Math.PI * 0.35, Math.PI * 1.65); ctx.arc(w * 0.15, -w * 0.05, w * 0.33, Math.PI * 1.45, Math.PI * 0.55, true); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.save(); ctx.translate(w * 0.25, -w * 0.05); ctx.fillStyle = '#FFD600'; starPath(ctx, w * 0.12); ctx.fill(); ctx.stroke(); ctx.restore();
  } },
  cool: { label: 'نظارة', draw(ctx, w) {
    outline(ctx, w); ctx.fillStyle = '#212121';
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.roundRect(s > 0 ? w * 0.04 : -w * 0.44, -w * 0.12, w * 0.4, w * 0.24, w * 0.1); ctx.fill(); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(-w * 0.04, -w * 0.06); ctx.quadraticCurveTo(0, -w * 0.1, w * 0.04, -w * 0.06); ctx.stroke();
    shine(ctx, -w * 0.3, -w * 0.05, w * 0.06, w * 0.025); shine(ctx, w * 0.18, -w * 0.05, w * 0.06, w * 0.025);
  } },
  partyhat: { label: 'قبعة احتفال', draw(ctx, w) {
    outline(ctx, w); ctx.fillStyle = '#7E57C2';
    ctx.beginPath(); ctx.moveTo(-w * 0.28, w * 0.36); ctx.lineTo(0, -w * 0.36); ctx.lineTo(w * 0.28, w * 0.36); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.save(); ctx.clip(); ctx.strokeStyle = '#FFD54F'; ctx.lineWidth = w * 0.06; for (let i = -2; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-w * 0.4, i * w * 0.18); ctx.lineTo(w * 0.4, i * w * 0.18 - w * 0.2); ctx.stroke(); } ctx.restore();
    outline(ctx, w); ctx.beginPath(); ctx.moveTo(-w * 0.28, w * 0.36); ctx.lineTo(0, -w * 0.36); ctx.lineTo(w * 0.28, w * 0.36); ctx.closePath(); ctx.stroke();
    ctx.fillStyle = '#FF7043'; ctx.beginPath(); ctx.arc(0, -w * 0.38, w * 0.06, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } },
  // ———— متحركة ————
  beatheart: { label: 'قلب ينبض', anim: true, draw(ctx, w, t) {
    const s = 1 + 0.12 * Math.pow(Math.abs(Math.sin(t * Math.PI * 1.6)), 6);
    ctx.scale(s, s); CARTOONS.heartface.draw(ctx, w);
  } },
  spinstar: { label: 'نجمة تدور', anim: true, draw(ctx, w, t) {
    ctx.rotate(t * 2.2); ctx.fillStyle = '#FFD600'; outline(ctx, w); starPath(ctx, w * 0.45); ctx.fill(); ctx.stroke(); shine(ctx, -w * 0.08, -w * 0.12, w * 0.06, w * 0.03);
  } },
  wave: { label: 'يد تلوّح', anim: true, draw(ctx, w, t) {
    ctx.translate(0, w * 0.35); ctx.rotate(Math.sin(t * 9) * 0.35); ctx.translate(0, -w * 0.35);
    outline(ctx, w); ctx.fillStyle = '#FFCC80';
    ctx.beginPath(); ctx.roundRect(-w * 0.2, -w * 0.05, w * 0.4, w * 0.4, w * 0.12); ctx.fill(); ctx.stroke();
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.roundRect(-w * 0.2 + i * w * 0.1, -w * (0.38 - Math.abs(i - 1.5) * 0.04), w * 0.09, w * 0.4, w * 0.045); ctx.fill(); ctx.stroke(); }
    ctx.save(); ctx.translate(w * 0.2, w * 0.12); ctx.rotate(-0.7); ctx.beginPath(); ctx.roundRect(-w * 0.045, -w * 0.18, w * 0.09, w * 0.22, w * 0.045); ctx.fill(); ctx.stroke(); ctx.restore();
  } },
  lol: { label: 'وجه يضحك', anim: true, draw(ctx, w, t) {
    ctx.rotate(Math.sin(t * 18) * 0.08); ctx.translate(0, Math.abs(Math.sin(t * 9)) * -w * 0.04);
    outline(ctx, w); ctx.fillStyle = '#FFCA28'; ctx.beginPath(); ctx.arc(0, 0, w * 0.42, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    face(ctx, w * 1.3, 0, -w * 0.02, 1, 'laugh');
    ctx.fillStyle = '#4FC3F7'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * w * 0.3, -w * 0.02 + ((t * 0.8) % 1) * w * 0.15, w * 0.04, w * 0.06, 0, 0, Math.PI * 2); ctx.fill(); }
  } },
  balloons: { label: 'بالونات تطير', anim: true, draw(ctx, w, t) {
    const cols = ['#E53935', '#1E88E5', '#FDD835'];
    cols.forEach((c, i) => {
      ctx.save();
      ctx.translate((i - 1) * w * 0.25 + Math.sin(t * 2 + i) * w * 0.04, w * 0.1 - ((t * 0.25 + i * 0.3) % 1) * w * 0.25);
      ctx.scale(0.55, 0.55);
      outline(ctx, w); ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(0, -w * 0.1, w * 0.26, w * 0.31, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, w * 0.21); ctx.bezierCurveTo(w * 0.08, w * 0.35, -w * 0.08, w * 0.45, 0, w * 0.6); ctx.stroke();
      shine(ctx, -w * 0.1, -w * 0.24, w * 0.06, w * 0.1);
      ctx.restore();
    });
  } },
  fireworks: { label: 'ألعاب نارية', anim: true, draw(ctx, w, t) {
    const cols = ['#FF5252', '#FFD740', '#69F0AE', '#40C4FF', '#E040FB'];
    for (let b = 0; b < 3; b++) {
      const ph = ((t * 0.7 + b / 3) % 1);
      const cx = [-0.2, 0.15, 0.02][b] * w, cy = [-0.15, -0.05, 0.18][b] * w;
      const r = w * 0.28 * Math.sqrt(ph);
      ctx.globalAlpha = Math.max(0, 1 - ph);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.fillStyle = cols[(i + b) % cols.length];
        ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r + ph * ph * w * 0.05, w * 0.022 * (1 - ph * 0.5), 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  } },
  bang: { label: 'تعجب يقفز', anim: true, draw(ctx, w, t) {
    const j = Math.abs(Math.sin(t * 6)); ctx.translate(0, -j * w * 0.1); ctx.scale(1 + (1 - j) * 0.08, 1 - (1 - j) * 0.08);
    outline(ctx, w); ctx.fillStyle = '#FF1744';
    ctx.beginPath(); ctx.moveTo(-w * 0.1, -w * 0.42); ctx.lineTo(w * 0.1, -w * 0.42); ctx.lineTo(w * 0.05, w * 0.15); ctx.lineTo(-w * 0.05, w * 0.15); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, w * 0.32, w * 0.08, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } },
  pointer: { label: 'سهم يشير', anim: true, draw(ctx, w, t) {
    ctx.translate(Math.sin(t * 7) * w * 0.07, 0);
    outline(ctx, w); ctx.fillStyle = '#FFEA00';
    ctx.beginPath(); ctx.moveTo(-w * 0.45, -w * 0.1); ctx.lineTo(w * 0.05, -w * 0.1); ctx.lineTo(w * 0.05, -w * 0.25); ctx.lineTo(w * 0.45, 0); ctx.lineTo(w * 0.05, w * 0.25); ctx.lineTo(w * 0.05, w * 0.1); ctx.lineTo(-w * 0.45, w * 0.1); ctx.closePath(); ctx.fill(); ctx.stroke();
  } },
  sparkles: { label: 'لمعات', anim: true, draw(ctx, w, t) {
    for (let i = 0; i < 5; i++) {
      const ph = (t * 1.3 + i * 0.37) % 1, s = Math.sin(ph * Math.PI);
      ctx.save(); ctx.translate([-0.25, 0.2, 0, -0.1, 0.3][i] * w, [-0.2, -0.25, 0.05, 0.28, 0.2][i] * w); ctx.rotate(ph); ctx.scale(s, s);
      ctx.fillStyle = i % 2 ? '#FFF59D' : '#FFFFFF';
      ctx.beginPath(); for (let k = 0; k < 8; k++) { const r = k % 2 ? w * 0.03 : w * 0.12; const a = (k / 8) * Math.PI * 2; k ? ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) : ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  } },
};

export function drawCartoon(ctx, key, w, t = 0) {
  const c = CARTOONS[key];
  if (!c) return;
  ctx.save();
  c.draw(ctx, w, t);
  ctx.restore();
}
