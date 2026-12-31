// Los 4,000 m² vistos desde arriba, a línea fina: el dibujo se traza solo cuando la tarjeta llega a la pantalla.
// Sigue la disposición real del santuario (la foto del plano 360), simplificada.
import { t } from './lang.js?v=15';

const NS = 'http://www.w3.org/2000/svg';
const W = 1200, H = 880;
const C = { deep: '#05616D', teal: '#0C858A', green: '#07877E', brown: '#B96609', gold: '#D2981C', copper: '#E99E59' };
let seed = 7;
const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * (seed / 2147483647); };
const f = (n) => n.toFixed(1);

/** Contorno cerrado y suave que pasa por los puntos. */
const loop = (p) => { const m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; let d = `M${m(p[p.length - 1], p[0]).map(f)}`; p.forEach((q, i) => { d += `Q${q.map(f)} ${m(q, p[(i + 1) % p.length]).map(f)}`; }); return `${d}Z`; };
const blob = (x, y, rx, ry, n = 9, w = 0.12) => loop(Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, k = 1 + rnd(-w, w); return [x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k]; }));
const ring = (x, y, r) => `M${f(x + r)} ${f(y)}A${f(r)} ${f(r)} 0 1 1 ${f(x + r)} ${f(y - 0.1)}Z`;
/** Copa de árbol: un borde de ondas y dos trazos de follaje. */
function crown(x, y, r) {
  const n = Math.round(7 + r / 5); let d = '';
  for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, b = a - Math.PI / n, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; d += i ? `Q${f(x + Math.cos(b) * r * 1.32)} ${f(y + Math.sin(b) * r * 1.32)} ${f(px)} ${f(py)}` : `M${f(px)} ${f(py)}`; }
  const s = rnd(0, 6);
  for (const k of [0.62, 0.32]) d += `M${f(x + Math.cos(s) * r * k)} ${f(y + Math.sin(s) * r * k)}A${f(r * k)} ${f(r * k)} 0 0 1 ${f(x + Math.cos(s + 2.1) * r * k)} ${f(y + Math.sin(s + 2.1) * r * k)}`;
  return d;
}
/** Palma: hojas que salen del centro, cada una con su curva. */
function palm(x, y, r) {
  const n = 9, s = rnd(0, 1); let d = '';
  for (let i = 0; i < n; i++) { const a = s + (i / n) * Math.PI * 2, e = [x + Math.cos(a) * r, y + Math.sin(a) * r]; for (const k of [0.24, -0.14]) d += `M${f(x)} ${f(y)}Q${f(x + Math.cos(a + k) * r * 0.62)} ${f(y + Math.sin(a + k) * r * 0.62)} ${f(e[0])} ${f(e[1])}`; }
  return d;
}
/** Techo de teja: contorno, cumbrera y canales. */
function roof(x, y, w, h) {
  const l = x - w / 2, u = y - h / 2, wide = w >= h; let d = `M${l} ${u}h${w}v${h}h${-w}Z`;
  d += wide ? `M${l} ${y}h${w}` : `M${x} ${u}v${h}`;
  const n = Math.round((wide ? w : h) / 13);
  for (let i = 1; i < n; i++) { const k = (i / n) * (wide ? w : h); d += wide ? `M${f(l + k)} ${u + 5}V${f(y - 5)}M${f(l + k)} ${f(y + 5)}V${u + h - 5}` : `M${l + 5} ${f(u + k)}H${f(x - 5)}M${f(x + 5)} ${f(u + k)}H${l + w - 5}`; }
  return d;
}
const waves = (x, y, w, h, rows) => Array.from({ length: rows }, (_, i) => { const yy = y - h / 2 + (h * (i + 1)) / (rows + 1), a = x - w / 2 + rnd(8, w * 0.3), n = Math.max(2, Math.round((w * 0.55) / 22)); return `M${f(a)} ${f(yy)}` + Array.from({ length: n }, () => 'q5.500 -5 11 0t11 0'.replace('5.500', '5.5')).join(''); }).join('');
const lilies = (x, y, w, h, n) => Array.from({ length: n }, () => { const a = x + rnd(-w, w) / 2, b = y + rnd(-h, h) / 2, r = rnd(4, 8); return `M${f(a)} ${f(b)}L${f(a + r)} ${f(b - 1)}A${f(r)} ${f(r)} 0 1 1 ${f(a + r * 0.6)} ${f(b - r * 0.8)}Z`; }).join('');

export function drawPlot(svg) {
  if (!svg) return;
  const add = (tag, attrs, parent = svg) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return parent.appendChild(n); };
  const defs = add('defs', {});
  const wash = add('radialGradient', { id: 'plot-w', cx: 0.5, cy: 0.45, r: 0.75 }, defs);
  [['0', '#FEFAF3'], ['0.62', '#FDF3E2'], ['1', '#CDE7E5']].forEach(([o, c]) => add('stop', { offset: o, 'stop-color': c }, wash));
  add('rect', { width: W, height: H, fill: 'url(#plot-w)' });
  const fills = add('g', { class: 'plot__fills' }), lines = add('g', { class: 'plot__lines', fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  const fill = (d, color, o = 1) => add('path', { d, fill: color, opacity: o }, fills);
  const line = (d, color, w = 2) => add('path', { d, stroke: color, 'stroke-width': w, pathLength: 1 }, lines);

  // El recinto y el prado
  const yard = 'M64 96Q60 58 100 56L1096 40Q1146 40 1148 90L1160 792Q1160 838 1112 840L96 846Q50 846 50 800Z';
  fill(yard, '#CDE7E5', 0.55); line(yard, C.deep, 3); line(yard.replace('M64 96', 'M72 102'), C.deep, 1);
  const lawn = blob(300, 440, 190, 150, 11, 0.1); fill(lawn, '#F6EAD2', 0.95); line(lawn, C.gold, 1.6);
  // Senderos
  for (const d of ['M96 470C180 440 220 520 330 560S470 690 620 640S820 640 1000 650', 'M330 560C360 470 340 380 430 370S640 400 700 400S800 380 860 400', 'M620 640C610 560 600 470 640 410', 'M210 300C250 380 230 440 210 490']) {
    fill('M0 0', 'none'); add('path', { d, fill: 'none', stroke: '#FBE7C5', 'stroke-width': 24, 'stroke-linecap': 'round' }, fills);
    line(d, C.gold, 1.4); add('path', { d, fill: 'none', stroke: C.gold, 'stroke-width': 9, 'stroke-dasharray': '3 11', opacity: 0.55 }, fills);
  }
  // Techos
  const roofs = [[540, 168, 178, 74], [690, 104, 118, 62], [1008, 100, 176, 72], [1112, 236, 62, 132], [512, 760, 150, 78], [690, 762, 150, 84], [900, 768, 150, 84], [1066, 758, 112, 88], [1112, 610, 62, 136]];
  roofs.forEach(([x, y, w, h]) => { fill(`M${x - w / 2} ${y - h / 2}h${w}v${h}h${-w}Z`, '#F4CFAC'); line(roof(x, y, w, h), C.brown, 1.5); });
  // Alberca y jacuzzi
  const pool = 'M446 268h170q14 0 14 14v74q0 14-14 14h-196q-14 0-14-14v-48q0-14 14-14h12q14 0 14-14Z';
  fill(pool, '#86C2C5'); line(pool, C.deep, 3); line(waves(520, 322, 190, 80, 4), C.teal, 1.6);
  fill(ring(356, 308, 30), '#86C2C5'); line(ring(356, 308, 30) + ring(356, 308, 21) + ring(356, 308, 9), C.deep, 2);
  for (let i = 0; i < 5; i++) line(`M${444 + i * 34} 392h18v30h-18Zm0 9h18`, C.brown, 1.4);
  // Arroyo y aviario
  const stream = blob(872, 196, 158, 30, 12, 0.24); fill(stream, '#CDDFE2'); line(stream, C.deep, 2.2); line(waves(872, 196, 250, 36, 2), C.teal, 1.4);
  // Estanques de nenúfares, con su puente
  for (const x of [724, 836]) { const p = `M${x - 48} 430h96v132h-96Z`; fill(p, '#86C2C5'); line(p, C.deep, 2.4); line(lilies(x, 496, 74, 108, 11), C.green, 1.4); }
  fill('M772 418h16v156h-16Z', '#E9CC8E'); line('M772 418h16v156h-16ZM772 440h16M772 462h16M772 484h16M772 506h16M772 528h16M772 550h16', C.brown, 1.6);
  // Fogata con sus sillas y los órganos detrás
  fill(ring(982, 480, 70), '#FBE7C5'); line(ring(982, 480, 24) + ring(982, 480, 15), C.brown, 2.4);
  line('M982 470c-9 8-9 16 0 20c9-4 9-12 0-20Z', C.copper, 2.4);
  for (let i = 0; i < 13; i++) { const a = -1.95 + (i / 12) * 3.9, x = 982 + Math.cos(a) * 56, y = 480 + Math.sin(a) * 56; line(`M${f(x + Math.cos(a + 1.57) * 6)} ${f(y + Math.sin(a + 1.57) * 6)}L${f(x + Math.cos(a - 1.57) * 6)} ${f(y + Math.sin(a - 1.57) * 6)}L${f(x + Math.cos(a - 0.5) * 12)} ${f(y + Math.sin(a - 0.5) * 12)}L${f(x + Math.cos(a + 0.5) * 12)} ${f(y + Math.sin(a + 0.5) * 12)}Z`, C.brown, 1.5); }
  line(Array.from({ length: 17 }, (_, i) => { const a = -1.9 + (i / 16) * 3.8; return ring(982 + Math.cos(a) * 84, 480 + Math.sin(a) * 84, 5); }).join(''), C.green, 1.5);
  // Temazcal
  fill(ring(140, 470, 38), '#FEFAF3'); line(ring(140, 470, 38) + ring(140, 470, 27) + ring(140, 470, 14), C.deep, 2.2);
  line('M174 458l22 4v16l-22 4', C.deep, 2.2);
  // Fuente de loto
  fill(ring(330, 606, 44), '#86C2C5'); line(ring(330, 606, 44) + ring(330, 606, 11) + Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * 6.283; return `M${f(330 + Math.cos(a) * 11)} ${f(606 + Math.sin(a) * 11)}Q${f(330 + Math.cos(a + 0.35) * 24)} ${f(606 + Math.sin(a + 0.35) * 24)} ${f(330 + Math.cos(a) * 32)} ${f(606 + Math.sin(a) * 32)}Q${f(330 + Math.cos(a - 0.35) * 24)} ${f(606 + Math.sin(a - 0.35) * 24)} ${f(330 + Math.cos(a) * 11)} ${f(606 + Math.sin(a) * 11)}`; }).join(''), C.deep, 1.8);

  // Árboles y palmas: llenan lo que queda libre, sin encimarse con nada
  const taken = [...roofs.map(([x, y, w, h]) => [x - w / 2 - 8, y - h / 2 - 8, x + w / 2 + 8, y + h / 2 + 8]), [316, 252, 646, 432], [664, 410, 1080, 592], [90, 420, 212, 520], [276, 552, 384, 660], [706, 158, 1036, 236], [180, 330, 420, 520],
    // sitio de los rótulos
    [80, 526, 250, 572], [420, 214, 640, 262], [664, 594, 900, 640], [906, 384, 1080, 400], [170, 180, 420, 262]];
  const trees = [];
  for (let i = 0; i < 2600 && trees.length < 120; i++) {
    const r = trees.length < 34 ? rnd(24, 36) : rnd(11, 21), x = rnd(84, 1132), y = rnd(76, 818);
    if (taken.some(([a, b, c, d]) => x + r > a && x - r < c && y + r > b && y - r < d) || trees.some((q) => Math.hypot(q[0] - x, q[1] - y) < (q[2] + r) * 0.98)) continue;
    trees.push([x, y, r]);
  }
  trees.forEach(([x, y, r], i) => { const p = i % 4 === 1; fill(p ? ring(x, y, r * 0.8) : ring(x, y, r * 1.06), i % 3 ? '#82B0B6' : '#CDE7E5', p ? 0.35 : 0.5); line(p ? palm(x, y, r * 1.1) : crown(x, y, r), i % 5 === 2 ? C.teal : C.green, 1.5); });

  const names = add('g', { class: 'plot__names' });
  for (const [x, y, en, es, a = 'middle'] of [[150, 560, 'Temazcal', 'Temazcal'], [528, 250, 'Pool', 'Alberca'], [780, 626, 'Lily ponds', 'Estanques'], [992, 632, 'Fire pit', 'Fogata'], [290, 234, 'Gardens', 'Jardines']]) add('text', { x, y, 'text-anchor': a }, names).textContent = t(en, es);
}

/** Primero la línea, de un lado a otro del terreno; después el color y los nombres. */
export function animatePlot(tl, row) {
  const paths = [...row.querySelectorAll('.plot__lines path')];
  tl.fromTo(paths, { strokeDasharray: 1, strokeDashoffset: 1 }, { strokeDashoffset: 0, autoRound: false, duration: 0.42, ease: 'power1.inOut', stagger: { amount: 0.62 }, clearProps: 'strokeDasharray,strokeDashoffset' }, 0)
    .from(row.querySelector('.plot__fills'), { opacity: 0, duration: 0.7, ease: 'power1.inOut' }, 0.35)
    .from(row.querySelectorAll('.plot__names text'), { opacity: 0, y: 14, duration: 0.24, stagger: 0.05, ease: 'power2.out' }, 0.85);
}
