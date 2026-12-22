// Los tres datos del santuario como ilustraciones: una aldea de nueve casitas, el plano del
// jardín y el mapa con el relieve y la ruta reales desde la Ciudad de México.
// Se dibujan aquí por piezas (cada pieza es un elemento) y el scroll las va armando.
import { BANDS, BORDERS, ROADS, ROUTE, HERE } from './mapdata.js';

const { gsap } = window;
const NS = 'http://www.w3.org/2000/svg';
const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];
const h = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return parent ? parent.appendChild(n) : n; };
/** Grupo fijo que coloca una pieza; lo que se anima va dentro, con su origen en (0,0). */
const at = (parent, x, y, s = 1, r = 0) => h('g', { transform: `translate(${x} ${y}) rotate(${r}) scale(${s})` }, parent);
const grad = (defs, id, y1, y2, stops) => { const g = h('linearGradient', { id, gradientUnits: 'userSpaceOnUse', x1: 0, y1, x2: 0, y2 }, defs); stops.forEach(([o, c]) => h('stop', { offset: o, 'stop-color': c }, g)); };
/** Azar con semilla: el mismo dibujo en cada carga. */
const rng = (seed) => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// ───────────── 9 habitaciones: una aldea de casitas ─────────────
const ELEMENT = ['#2F6B72', '#B5512C', '#8C6A2E']; // agua, fuego y tierra: marco de la puerta y guardapolvo
const WALL = ['#F6E8CE', '#EFD8B2', '#F8EEDB'];
const CLOTH = ['#FFFDF5', '#2F6B72', '#C8683A', '#E9C46A'];
const SKIN = ['#C98B5E', '#8D5A3B', '#E0AC7E'];

function cabin(parent, cx, base, s, i) {
  const g = h('g', { class: 'cabin' }, at(parent, cx, base, s));
  const c = ELEMENT[i % 3];
  h('path', { d: 'M-44 0h88l-16 9h-96z', fill: '#3F5F3A', opacity: 0.22 }, g); // sombra: el sol está a la derecha
  // muro de adobe, con su lado en sombra y el guardapolvo de color
  h('rect', { x: -38, y: -56, width: 76, height: 52, fill: WALL[i % 3] }, g);
  h('rect', { x: -38, y: -56, width: 19, height: 52, fill: '#7A5B3A', opacity: 0.09 }, g);
  h('path', { d: 'M-30-44h5M-27-40.5h4M25-25h5M-7-50h4M30-47h3', stroke: '#C9A77A', 'stroke-width': 0.9, opacity: 0.8 }, g);
  h('rect', { x: -38, y: -18, width: 76, height: 14, fill: c }, g);
  h('rect', { x: -38, y: -19.4, width: 76, height: 1.5, fill: '#fff', opacity: 0.4 }, g);
  h('rect', { x: -41, y: -5, width: 82, height: 6, rx: 1, fill: '#A79F8C' }, g);
  h('path', { d: 'M-30-5v6M-13-5v6M5-5v6M23-5v6M-41-2h82', stroke: '#8C8473', 'stroke-width': 0.7, opacity: 0.8 }, g);
  // techo de teja con alero y canes de madera
  h('rect', { x: -38, y: -56, width: 76, height: 7, fill: '#3B2A1C', opacity: 0.18 }, g);
  for (let x = -32; x <= 32; x += 16) h('rect', { x: x - 1.6, y: -54, width: 3.2, height: 4.5, fill: '#5A3B26' }, g);
  h('path', { d: 'M-55-53-31-93H31L55-53Z', fill: 'url(#v-tiles)', stroke: '#8E3F22', 'stroke-width': 1.6, 'stroke-linejoin': 'round' }, g);
  h('path', { d: 'M-31-93 31-93 55-53 40-53Z', fill: '#fff', opacity: 0.1 }, g);
  h('path', { d: 'M-33-93.5H33', stroke: '#8E3F22', 'stroke-width': 4.4, 'stroke-linecap': 'round' }, g);
  h('path', { d: 'M-56-53H56', stroke: '#6E3018', 'stroke-width': 3.2, 'stroke-linecap': 'round' }, g);
  // ventanas con marco, cruceta y repisa
  [-32, 18].forEach((x, k) => {
    h('rect', { x, y: -47, width: 14, height: 17, rx: 1.2, fill: '#59493A' }, g);
    h('rect', { class: 'cabin__glow', x, y: -47, width: 14, height: 17, rx: 1.2, fill: '#FBDD8E' }, g);
    h('path', { d: `M${x + 7}-47v17M${x}-39h14`, stroke: '#6A4429', 'stroke-width': 1 }, g);
    h('rect', { x, y: -47, width: 14, height: 17, rx: 1.2, fill: 'none', stroke: '#6A4429', 'stroke-width': 1.5 }, g);
    h('rect', { x: x - 1.5, y: -30, width: 17, height: 2.4, rx: 0.6, fill: '#8A6038' }, g);
    if (k) { // jardinera con flores
      h('rect', { x: x - 0.5, y: -27.6, width: 15, height: 3.4, rx: 0.8, fill: '#B5552F' }, g);
      [2, 7, 12].forEach((dx, f) => h('circle', { cx: x + dx, cy: -28.6, r: 1.9, fill: f % 2 ? '#F6B3BE' : '#C2377A' }, g));
    }
  });
  // puerta de madera en arco, con marco de color y escalón
  h('path', { d: 'M-13-4V-30a13 13 0 0 1 26 0V-4Z', fill: c }, g);
  h('path', { d: 'M-9.6-4V-29.6a9.6 9.6 0 0 1 19.2 0V-4Z', fill: '#7A4E2D' }, g);
  h('path', { d: 'M-4.8-37.6V-4M0-39.2V-4M4.8-37.6V-4', stroke: '#5A3B26', 'stroke-width': 0.8 }, g);
  h('circle', { cx: 6.2, cy: -19, r: 1.2, fill: '#E8C46A' }, g);
  h('rect', { x: -16, y: -4.6, width: 32, height: 5.6, rx: 1, fill: '#CFC7B2' }, g);
  // macetas de barro con agave
  [-45, 45].forEach((x) => {
    h('path', { d: `M${x}-7l-6-10M${x}-7v-12M${x}-7l6-10M${x}-7l-9-5M${x}-7l9-5`, stroke: '#4E8F5A', 'stroke-width': 2, 'stroke-linecap': 'round' }, g);
    h('path', { d: `M${x - 4.5} 1l-1.2-8h11.4l-1.2 8Z`, fill: '#B5552F' }, g);
    h('rect', { x: x - 6.2, y: -8, width: 12.4, height: 2.2, rx: 0.8, fill: '#C8683A' }, g);
  });
  // dos huéspedes por casita
  [-25, 25].forEach((px, k) => {
    const n = i * 2 + k, p = h('g', { class: 'guest' }, at(g, px, 5));
    h('ellipse', { cx: -4, cy: 0.5, rx: 8, ry: 1.9, fill: '#3F5F3A', opacity: 0.28 }, p);
    h('path', { d: 'M-5.6 0V-12a5.6 5.6 0 0 1 11.2 0V0Z', fill: CLOTH[n % 4] }, p);
    h('path', { d: 'M-5.6-6h11.2', stroke: '#000', 'stroke-width': 0.8, opacity: 0.12 }, p);
    h('circle', { cy: -21.4, r: 4.5, fill: SKIN[n % 3] }, p);
    h('path', { d: 'M-4.5-21.8a4.5 4.5 0 0 1 9 0q-4.5-2.6-9 0Z', fill: '#2B1D14' }, p);
  });
}

function buildRooms(svg) {
  const defs = h('defs', {}, svg), R = rng(11);
  grad(defs, 'v-sky', 0, 230, [[0, '#F5DAA6'], [0.6, '#FAEBCB'], [1, '#FCF4E2']]);
  const halo = h('radialGradient', { id: 'v-halo' }, defs);
  [[0, '#FBD98A', 0.7], [0.45, '#FBD98A', 0.28], [1, '#FBD98A', 0]].forEach(([o, c, op]) => h('stop', { offset: o, 'stop-color': c, 'stop-opacity': op }, halo));
  const tiles = h('pattern', { id: 'v-tiles', width: 8, height: 10, patternUnits: 'userSpaceOnUse' }, defs);
  h('rect', { width: 8, height: 10, fill: '#C4643B' }, tiles);
  h('path', { d: 'M0 0Q4 4.6 8 0M-4 5Q0 9.6 4 5M4 5Q8 9.6 12 5', fill: 'none', stroke: '#9A4526', 'stroke-width': 1 }, tiles);
  h('path', { d: 'M0 1.2Q4 5.8 8 1.2M-4 6.2Q0 10.8 4 6.2M4 6.2Q8 10.8 12 6.2', fill: 'none', stroke: '#DC8256', 'stroke-width': 0.6, opacity: 0.7 }, tiles);

  h('rect', { width: 600, height: 440, fill: 'url(#v-sky)' }, svg);
  const sun = h('g', { class: 'v-sun' }, svg);
  h('circle', { cx: 468, cy: 96, r: 96, fill: 'url(#v-halo)' }, sun);
  h('circle', { cx: 468, cy: 96, r: 38, fill: '#FBD98A' }, sun);
  h('circle', { cx: 468, cy: 96, r: 38, fill: 'none', stroke: '#FFF6DC', 'stroke-width': 2.4, opacity: 0.8 }, sun);
  [[112, 74, 1], [318, 44, 0.7], [566, 168, 0.62]].forEach(([x, y, s]) => {
    const g = h('g', { class: 'v-cloud', fill: '#fff', opacity: 0.8 }, at(svg, x, y, s));
    [[0, 0, 15], [18, 4, 11], [-18, 5, 10], [6, -7, 11], [-34, 8, 6], [33, 8, 6]].forEach(([cx, cy, r]) => h('circle', { cx, cy, r }, g));
    h('rect', { x: -38, y: 4, width: 76, height: 11, rx: 5.5 }, g);
  });
  [[214, 84, 1.1], [240, 70, 0.9], [262, 90, 0.8]].forEach(([x, y, s]) => h('path', { class: 'bird', d: 'M-8-2Q-4-8 0 0 4-8 8-2', fill: 'none', stroke: '#6A4429', 'stroke-width': 1.5, 'stroke-linecap': 'round' }, at(svg, x, y, s)));

  // Sierras lejanas (los riscos del Tepozteco) y lomas.
  h('path', { class: 'v-hill', d: 'M0 170 22 152 40 154 58 130 84 134 100 114 128 120 150 102 176 122 204 126 226 106 250 112 268 134 300 140 326 122 348 126 372 102 398 108 418 90 446 98 470 124 500 128 524 110 548 114 570 98 600 106V270H0Z', fill: '#DCE1C6' }, svg);
  h('path', { class: 'v-hill', d: 'M58 130 84 134 100 114 106 150ZM226 106 250 112 268 134 240 150ZM418 90 446 98 470 124 436 140ZM548 114 570 98 600 106V140Z', fill: '#C9D2B2', opacity: 0.7 }, svg);
  h('path', { class: 'v-hill', d: 'M0 190C60 164 110 172 170 184S300 154 380 172 520 176 600 154V270H0Z', fill: '#C8D7AB' }, svg);
  [['M0 216C100 204 200 210 300 216S500 204 600 214', 216, '#C3D79C', '#B3CB8B'],
    ['M0 300C110 290 230 296 330 302S510 292 600 300', 300, '#B7CF8E', '#A7C17E'],
    ['M0 398C120 388 240 394 340 400S520 390 600 396', 398, '#ABC582', '#97B56F']].forEach(([top, y, c1, c2], k) => {
    grad(defs, `v-t${k}`, y - 12, y + 110, [[0, c1], [1, c2]]);
    h('path', { class: 'v-hill', d: `${top}V440H0Z`, fill: `url(#v-t${k})` }, svg);
    h('path', { class: 'v-hill', d: top, fill: 'none', stroke: '#DDE9B9', 'stroke-width': 2, opacity: 0.75 }, svg);
  });
  // Hierba y florecitas.
  const tufts = h('g', { class: 'v-tuft' }, svg);
  for (let k = 0; k < 60; k++) {
    const x = R() * 600, y = 222 + R() * 212, s = 0.5 + (y - 200) / 420;
    if (R() < 0.72) h('path', { d: 'M-3 0q1-5-1-7M0 0v-8M3 0q-1-5 1-7', fill: 'none', stroke: '#7FA35F', 'stroke-width': 1.1, 'stroke-linecap': 'round', opacity: 0.75 }, at(tufts, x, y, s));
    else h('circle', { cx: x, cy: y, r: 1.4 * s, fill: R() < 0.5 ? '#FFF6E0' : '#F4C542' }, tufts);
  }

  // Sendero de arena en perspectiva: se revela con una máscara que el scroll va trazando.
  const line = 'M255 452C250 400 300 372 345 345S410 300 388 262 372 232 382 214';
  const mask = h('mask', { id: 'v-reveal', maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: 600, height: 440 }, defs);
  const guide = h('path', { class: 'draw v-path', pathLength: 1, d: line, fill: 'none', stroke: '#fff', 'stroke-width': 64, 'stroke-linecap': 'round' }, mask);
  const path = h('g', { mask: 'url(#v-reveal)' }, svg), len = guide.getTotalLength(), L = [], Rt = [], stones = [];
  for (let k = 0; k <= 40; k++) {
    const d = (len * k) / 40, p = guide.getPointAtLength(d), q = guide.getPointAtLength(Math.min(len, d + 1)), o = guide.getPointAtLength(Math.max(0, d - 1));
    const m = Math.hypot(q.x - o.x, q.y - o.y) || 1, nx = -(q.y - o.y) / m, ny = (q.x - o.x) / m, w = 13 - 9.5 * (k / 40);
    L.push(`${(p.x + nx * w).toFixed(1)} ${(p.y + ny * w).toFixed(1)}`);
    Rt.unshift(`${(p.x - nx * w).toFixed(1)} ${(p.y - ny * w).toFixed(1)}`);
    if (k % 3 === 1) stones.push([p.x + nx * (w + 2) * (k % 2 ? 1 : -1), p.y + ny * (w + 2) * (k % 2 ? 1 : -1), 1 - 0.6 * (k / 40)]);
  }
  h('path', { d: `M${L.join('L')}L${Rt.join('L')}Z`, fill: '#EDE2BE', stroke: '#D5C795', 'stroke-width': 1.4, 'stroke-linejoin': 'round' }, path);
  h('path', { d: line, fill: 'none', stroke: '#E0D3A6', 'stroke-width': 2, 'stroke-dasharray': '3 9', 'stroke-linecap': 'round' }, path);
  stones.forEach(([x, y, s]) => h('ellipse', { cx: x, cy: y, rx: 3.6 * s, ry: 2.2 * s, fill: '#B9B19C' }, path));

  const palm = (x, y, s) => {
    const g = h('g', { class: 'grow' }, at(svg, x, y, s));
    h('path', { d: 'M-4 0h10l-18 7h-14z', fill: '#3F5F3A', opacity: 0.2 }, g);
    h('path', { d: 'M0 0C-4-22 5-46-1-68', fill: 'none', stroke: '#8A6B45', 'stroke-width': 6, 'stroke-linecap': 'round' }, g);
    h('path', { d: 'M0-4C-4-24 5-46-1-66', fill: 'none', stroke: '#5E4529', 'stroke-width': 6, 'stroke-dasharray': '1.2 6', opacity: 0.55 }, g);
    [[-84, '#2F7550'], [-50, '#3F8A58'], [-16, '#2F7550'], [20, '#3F8A58']].forEach(([r, fill]) => [1, -1].forEach((m) => {
      const f = h('g', { transform: `translate(-1 -68) scale(${m} 1) rotate(${r})` }, g);
      h('path', { d: 'M0 0Q20-17 46 4 21-6 0 0Z', fill }, f);
      h('path', { d: 'M0 0Q20-13 45 3.5', fill: 'none', stroke: '#8FC08A', 'stroke-width': 0.8, opacity: 0.8 }, f);
    }));
    h('circle', { cx: -4, cy: -65, r: 2.8, fill: '#5E4529' }, g);
    h('circle', { cx: 2.5, cy: -64, r: 2.8, fill: '#6E5334' }, g);
  };
  const bush = (x, y, s, k) => {
    const g = h('g', { class: 'grow' }, at(svg, x, y, s));
    h('path', { d: 'M-24 0C-29-15-13-24-4-17 0-30 17-28 17-15 29-15 28 0 24 0Z', fill: k % 2 ? '#3F7F52' : '#4E8F5A' }, g);
    h('path', { d: 'M-17-4C-19-13-9-17-3-12 1-20 12-18 12-10', fill: 'none', stroke: '#8FC08A', 'stroke-width': 1.4, 'stroke-linecap': 'round', opacity: 0.7 }, g);
    if (k % 3 === 0) [[-12, -10], [-2, -18], [8, -12], [15, -5], [-18, -3]].forEach(([cx, cy]) => h('circle', { cx, cy, r: 2.1, fill: '#C2377A' }, g));
  };
  const nopal = (x, y, s) => {
    const g = h('g', { class: 'grow' }, at(svg, x, y, s));
    [[0, -11, 7.5, 11, 0], [-9, -25, 5.5, 8, -24], [8, -27, 6, 8.5, 20]].forEach(([cx, cy, rx, ry, r]) => {
      h('ellipse', { cx, cy, rx, ry, fill: '#5C9A5E', stroke: '#3F7F48', 'stroke-width': 0.9, transform: `rotate(${r} ${cx} ${cy})` }, g);
      h('circle', { cx: cx + (r ? r / 6 : 0), cy: cy - ry - 0.5, r: 2, fill: '#D4442E' }, g);
    });
  };
  const agave = (x, y, s) => {
    const g = h('g', { class: 'grow' }, at(svg, x, y, s));
    [-72, -48, -24, 0, 24, 48, 72].forEach((r) => h('path', { d: 'M0 0C-2.6-9-1.4-19 0-25 1.4-19 2.6-9 0 0Z', fill: r % 48 ? '#6FA58B' : '#5B947A', stroke: '#3F7F64', 'stroke-width': 0.6, transform: `rotate(${r})` }, g));
  };
  const dog = (x, y, s) => {
    const g = h('g', { class: 'grow' }, at(svg, x, y, s));
    h('ellipse', { cx: -3, cy: 0.6, rx: 12, ry: 2.2, fill: '#3F5F3A', opacity: 0.25 }, g);
    h('path', { d: 'M-9-5q-5-3-4-8', fill: 'none', stroke: '#A8703F', 'stroke-width': 2, 'stroke-linecap': 'round' }, g);
    h('ellipse', { cy: -5, rx: 9.5, ry: 5, fill: '#B9824E' }, g);
    h('circle', { cx: 9, cy: -9.5, r: 4.4, fill: '#B9824E' }, g);
    h('path', { d: 'M6.5-13.5l-1.5 5 4-2Z', fill: '#7A4E2D' }, g);
    h('circle', { cx: 13, cy: -9, r: 1, fill: '#2B1D14' }, g);
  };

  // De atrás hacia adelante: tres terrazas de tres casitas, cada una con su vegetación.
  const rows = [[226, 0.66, [135, 300, 462]], [310, 0.82, [82, 252, 520]], [410, 1, [122, 402, 540]]];
  const palms = [[[40, 0.6], [232, 0.55], [546, 0.6]], [[170, 0.8], [438, 0.72]], [[30, 1], [222, 0.9]]];
  const bushes = [[[195, 0.7], [524, 0.7], [76, 0.6]], [[150, 0.9], [592, 0.9]], [[186, 1], [470, 1], [598, 1]]];
  let n = 0;
  rows.forEach(([base, s, xs], r) => {
    palms[r].forEach(([x, ps]) => palm(x, base + 2, ps));
    bushes[r].forEach(([x, bs], k) => bush(x, base + 4, bs, k + r));
    if (r === 1) nopal(332, base + 5, 0.9);
    xs.forEach((cx) => cabin(svg, cx, base, s, n++));
    if (r === 2) { agave(300, base + 14, 1); dog(330, base + 8, 1); }
  });
  // Hojas en primer plano, para dar profundidad.
  [[20, 458, 0.92, [-30, 4, 34]], [606, 464, 0.78, [-22, 4, 28]]].forEach(([x, y, s, rs]) => rs.forEach((r, k) => {
    const g = h('g', { class: 'v-fg' }, at(svg, x, y, s, r));
    h('path', { d: 'M0 0C-17-30-8-72 14-98 28-66 24-26 0 0Z', fill: k === 1 ? '#2F6F52' : '#245A42' }, g);
    h('path', { d: 'M0 0C0-36 6-68 14-98', fill: 'none', stroke: '#6FAE86', 'stroke-width': 1.2, opacity: 0.8 }, g);
  }));
}

// ───────────── 4,000 m² de jardines: plano a color ─────────────
function buildGarden(svg) {
  const defs = h('defs', {}, svg), R = rng(5);
  const pop = (x, y, s = 1, r = 0) => h('g', { class: 'pop', 'data-x': x }, at(svg, x, y, s, r));
  const water = h('radialGradient', { id: 'g-water' }, defs);
  [[0, '#3E8E98'], [0.6, '#52A3AA'], [1, '#6DB7B8']].forEach(([o, c]) => h('stop', { offset: o, 'stop-color': c }, water));
  const inPond = (x, y, pad = 0) => Math.hypot((x - 194) / (72 + pad), (y - 168) / (56 + pad)) < 1 || Math.hypot((x - 446) / (66 + pad), (y - 254) / (50 + pad)) < 1;

  // Césped: manchas, franjas de siega y matitas de hierba.
  ['M20 70C40 30 120 30 160 60S190 130 130 140 10 120 20 70Z', 'M250 110C280 70 400 80 420 120S380 190 320 180 230 150 250 110Z', 'M440 300C480 270 590 290 600 340S540 400 480 390 410 330 440 300Z',
    'M100 280C150 250 290 270 300 320S240 380 170 370 60 310 100 280Z', 'M370 40C400 20 490 30 500 60S450 100 410 96 350 60 370 40Z'].forEach((d) => h('path', { class: 'g-lawn', d, fill: '#B1CA88' }, svg));
  const tufts = h('g', { class: 'g-lawn' }, svg);
  for (let k = 0; k < 90; k++) {
    const x = R() * 600, y = R() * 440;
    if (inPond(x, y, 10)) continue;
    h('path', { d: 'M-2.5 0q1-4-1-6M0 0v-7M2.5 0q-1-4 1-6', fill: 'none', stroke: '#8DB06A', 'stroke-width': 1, 'stroke-linecap': 'round', opacity: 0.8 }, at(tufts, x, y, 0.6 + R() * 0.5));
  }

  // Sendero de arena con losas: se revela con una máscara que el scroll va trazando.
  const walk = 'M70 452C90 380 190 350 262 300S330 220 350 170 420 90 470-12';
  const mask = h('mask', { id: 'g-reveal', maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: 600, height: 440 }, defs);
  h('path', { class: 'draw g-path', pathLength: 1, d: walk, fill: 'none', stroke: '#fff', 'stroke-width': 30, 'stroke-linecap': 'round' }, mask);
  const pathG = h('g', { mask: 'url(#g-reveal)', fill: 'none', 'stroke-linecap': 'round' }, svg);
  h('path', { d: walk, stroke: '#CDBF8E', 'stroke-width': 17 }, pathG);
  h('path', { d: walk, stroke: '#EFE4C0', 'stroke-width': 14 }, pathG);
  h('path', { d: walk, stroke: '#DCCFA2', 'stroke-width': 8, 'stroke-dasharray': '10 7' }, pathG);
  h('path', { d: walk, stroke: '#F6EED2', 'stroke-width': 5.5, 'stroke-dasharray': '10 7' }, pathG);

  // Arroyo: orilla de arena, agua con fondo más oscuro y destellos.
  const stream = 'M-12 96C50 92 95 122 150 160S250 198 300 214 390 242 440 252 540 286 612 246';
  h('path', { class: 'draw g-stream', pathLength: 1, d: stream, fill: 'none', stroke: '#D9CC9C', 'stroke-width': 25, 'stroke-linecap': 'round' }, svg);
  const flow = h('path', { class: 'draw g-stream', pathLength: 1, d: stream, fill: 'none', stroke: '#5AA9AE', 'stroke-width': 16, 'stroke-linecap': 'round' }, svg);
  h('path', { class: 'draw g-stream', pathLength: 1, d: stream, fill: 'none', stroke: '#3F919A', 'stroke-width': 7, 'stroke-linecap': 'round', opacity: 0.7 }, svg);
  const ponds = ['M124 166C120 128 170 110 216 122 262 134 272 182 246 208 218 234 156 230 134 204 126 194 125 180 124 166Z',
    'M382 250C384 216 430 202 472 212 508 222 516 264 492 286 462 310 410 304 391 282 384 273 381 262 382 250Z'].map((d) => {
    h('path', { class: 'g-pond', d, fill: '#D9CC9C', stroke: '#C9BB86', 'stroke-width': 9, 'stroke-linejoin': 'round' }, svg);
    return h('path', { class: 'g-pond', d, fill: 'url(#g-water)' }, svg);
  });
  h('path', { class: 'g-glint', d: stream, fill: 'none', stroke: '#D5F0EC', 'stroke-width': 1.5, 'stroke-dasharray': '9 17', 'stroke-linecap': 'round' }, svg);
  [[194, 168, 40, 24], [194, 168, 22, 12], [446, 256, 34, 20], [446, 256, 17, 9]].forEach(([cx, cy, rx, ry]) => h('ellipse', { class: 'g-glint', cx, cy, rx, ry, fill: 'none', stroke: '#fff', 'stroke-width': 1.1, opacity: 0.4 }, svg));

  // Piedras en las orillas del arroyo y alrededor de los estanques.
  const rock = (x, y, r, a) => { const g = pop(x, y, 1, a); h('ellipse', { cx: 1, cy: 1.4, rx: r * 1.25, ry: r, fill: '#3F5F3A', opacity: 0.22 }, g); h('ellipse', { rx: r * 1.25, ry: r, fill: r > 3.6 ? '#A9A698' : '#BDBAAB' }, g); h('ellipse', { cx: -r * 0.3, cy: -r * 0.3, rx: r * 0.55, ry: r * 0.4, fill: '#fff', opacity: 0.3 }, g); };
  const fl = flow.getTotalLength();
  for (let d = 10; d < fl; d += 15 + R() * 12) {
    const p = flow.getPointAtLength(d), q = flow.getPointAtLength(d + 1), side = R() < 0.5 ? -1 : 1, off = 12 + R() * 2.5;
    const x = p.x - (q.y - p.y) * off * side, y = p.y + (q.x - p.x) * off * side;
    if (!inPond(x, y, 12)) rock(x, y, 2.4 + R() * 2.2, R() * 180);
  }
  ponds.forEach((pond) => { const pl = pond.getTotalLength(); for (let d = R() * 12; d < pl; d += 17 + R() * 16) { const p = pond.getPointAtLength(d); rock(p.x, p.y, 3 + R() * 2.6, R() * 180); } });

  // Cascada: escalón de roca, espuma y la figura de piedra que la vigila.
  const fall = pop(131, 150, 1, 38);
  h('rect', { x: -12, y: -5, width: 24, height: 9, rx: 3, fill: '#8F8D80' }, fall);
  h('path', { d: 'M-8 5v7M-3 5v9M2 5v8M7 5v6', stroke: '#fff', 'stroke-width': 2, 'stroke-linecap': 'round', opacity: 0.9 }, fall);
  h('path', { d: 'M-10 14q5 4 10 0t10 0', fill: 'none', stroke: '#fff', 'stroke-width': 1.5, 'stroke-linecap': 'round', opacity: 0.8 }, fall);
  const idol = pop(98, 122);
  h('rect', { x: -12, y: 7, width: 24, height: 6, rx: 1.5, fill: '#77756A' }, idol);
  h('rect', { x: -9, y: -13, width: 18, height: 21, rx: 3, fill: '#9A988A', stroke: '#6F6D62', 'stroke-width': 1.1 }, idol);
  h('rect', { x: -11, y: -17, width: 22, height: 6, rx: 1.5, fill: '#8A887B', stroke: '#6F6D62', 'stroke-width': 1 }, idol);
  h('path', { d: 'M-5-6h3.4M1.6-6h3.4M-4 1.5h8M-2 4.6h4', stroke: '#E4E1D2', 'stroke-width': 1.7, 'stroke-linecap': 'round' }, idol);

  // Puente de madera con barandales, donde el sendero cruza el arroyo.
  const bridge = pop(317, 221, 1, -62);
  h('rect', { x: -20, y: -8, width: 42, height: 20, rx: 2, fill: '#22402C', opacity: 0.22 }, bridge);
  h('rect', { x: -21, y: -10, width: 42, height: 20, rx: 2, fill: '#B88655' }, bridge);
  h('path', { d: 'M-15-10v20M-9-10v20M-3-10v20M3-10v20M9-10v20M15-10v20', stroke: '#8A6038', 'stroke-width': 0.9 }, bridge);
  h('path', { d: 'M-21-10h42M-21 10h42', stroke: '#6A4429', 'stroke-width': 2.6, 'stroke-linecap': 'round' }, bridge);

  // Lotos, juncos, peces koi y patos.
  [[162, 146, 30, 1], [188, 194, 140, 0], [232, 158, 260, 1], [208, 138, 80, 0], [150, 184, 200, 1], [416, 236, 200, 0], [462, 284, 20, 1], [486, 240, 120, 0], [420, 276, 300, 1]].forEach(([x, y, r, lotus]) => {
    const g = pop(x, y, 1, r);
    h('path', { d: 'M0 0L7-2.3A7.3 7.3 0 1 0 7 2.3Z', fill: '#5FA35F', stroke: '#3F7F48', 'stroke-width': 0.8 }, g);
    h('path', { d: 'M0 0L-6-3M0 0L-7 1M0 0L-3 6M0 0L-2-6.5', stroke: '#3F7F48', 'stroke-width': 0.5, opacity: 0.7 }, g);
    if (lotus) { for (let k = 0; k < 6; k++) h('ellipse', { cx: -1, cy: -2.6, rx: 1.5, ry: 2.8, fill: k % 2 ? '#F6B3BE' : '#FBD3DA', transform: `rotate(${k * 60} -1 0)` }, g); h('circle', { cx: -1, r: 1.3, fill: '#F4C542' }, g); }
  });
  [[140, 142, -30], [248, 190, 40], [400, 226, -40], [500, 268, 30], [226, 216, 10]].forEach(([x, y, r]) => {
    const g = pop(x, y, 1, r);
    [-5, 0, 5].forEach((dx, k) => { h('path', { d: `M${dx} 4L${dx * 1.4}-9`, stroke: '#4E8F5A', 'stroke-width': 1.3, 'stroke-linecap': 'round' }, g); h('ellipse', { cx: dx * 1.4, cy: -10, rx: 1.3, ry: 3, fill: k === 1 ? '#7A4E2D' : '#8A6038' }, g); });
  });
  [[176, 176, 20, '#F08A2E'], [206, 156, 160, '#FFFDF5'], [214, 176, -50, '#F08A2E'], [434, 262, 30, '#F08A2E'], [464, 246, 200, '#FFFDF5'], [450, 272, -20, '#E0562E']].forEach(([x, y, r, c]) => {
    const g = h('g', { class: 'swim' }, at(svg, x, y, 1, r));
    h('path', { d: 'M-5 0C-2-2.6 3-2.2 5.5 0 3 2.2-2 2.6-5 0ZM-5 0l-4-2.6v5.2Z', fill: c }, g);
    if (c === '#FFFDF5') h('circle', { cx: 0.5, cy: 0, r: 1.3, fill: '#F08A2E' }, g);
  });
  [[178, 160, -20], [218, 190, 15], [444, 250, -10]].forEach(([x, y, r]) => {
    const g = h('g', { class: 'swim' }, at(svg, x, y, 1, r));
    h('path', { d: 'M-22 0Q-14-5-9 0-14 5-22 0', fill: 'none', stroke: '#DDF3F0', 'stroke-width': 1, opacity: 0.9 }, g);
    h('ellipse', { cx: 1, cy: 1.6, rx: 8, ry: 5.2, fill: '#1F5A62', opacity: 0.3 }, g);
    h('ellipse', { rx: 8, ry: 5.3, fill: '#FFFDF5' }, g);
    h('path', { d: 'M-5-1.5Q0-4 4-1.5M-5 1.5Q0 4 4 1.5', fill: 'none', stroke: '#D8D2BE', 'stroke-width': 0.9 }, g);
    h('circle', { cx: 7.6, cy: 0, r: 3.4, fill: '#FFFDF5' }, g);
    h('path', { d: 'M10.4-1.5L14.2 0 10.4 1.5Z', fill: '#EE8A2E' }, g);
    h('circle', { cx: 8.4, cy: -1.5, r: 0.6, fill: '#14302E' }, g);
    h('circle', { cx: 8.4, cy: 1.5, r: 0.6, fill: '#14302E' }, g);
  });

  // Matas de platanillo y heliconia en las orillas.
  [[90, 124, -14, 1], [264, 240, 22, 0], [352, 206, -16, 1], [524, 306, 10, 0], [150, 246, 0, 1], [402, 310, 6, 0], [558, 232, -22, 1], [34, 110, 30, 0]].forEach(([x, y, r, bloom]) => {
    const g = pop(x, y, 1.12, r);
    h('ellipse', { cx: 3, cy: 2, rx: 14, ry: 6, fill: '#22402C', opacity: 0.2 }, g);
    [-56, -28, 0, 28, 56].forEach((a) => {
      const leaf = h('g', { transform: `rotate(${a}) scale(${1 - Math.abs(a) / 180})` }, g);
      h('path', { d: 'M0 0C-9-8-8-23 0-31 8-23 9-8 0 0Z', fill: a % 56 ? '#3E8A5B' : '#2F7A50', stroke: '#1F5A3C', 'stroke-width': 0.7 }, leaf);
      h('path', { d: 'M0-2V-27M0-10l-5-4M0-10l5-4M0-17l-4.5-4M0-17l4.5-4', fill: 'none', stroke: '#8FC08A', 'stroke-width': 0.7, opacity: 0.85 }, leaf);
    });
    if (bloom) h('path', { d: 'M0-6l4-4-4-3 4-4-4-3 3-4', fill: 'none', stroke: '#D4442E', 'stroke-width': 2.6, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, g);
  });

  // Hamaca colgada entre dos palmeras (va antes que las copas, para que las cuerdas salgan de debajo).
  const hammock = pop(117, 231, 1, 53.6);
  h('path', { d: 'M-70 0-27-5M-70 0-28 0M-70 0-27 5M70 0 27-5M70 0 28 0M70 0 27 5', fill: 'none', stroke: '#8A6038', 'stroke-width': 0.9 }, hammock);
  h('path', { d: 'M-28 3C-14-6 14-6 28 3 14 13-14 13-28 3Z', fill: '#22402C', opacity: 0.2 }, hammock);
  h('path', { d: 'M-28 0C-14-10 14-10 28 0 14 10-14 10-28 0Z', fill: '#F6EAD3', stroke: '#C8683A', 'stroke-width': 1.1 }, hammock);
  h('path', { d: 'M-17-5.6v11.2M-6-7.2v14.4M6-7.2v14.4M17-5.6v11.2', stroke: '#C8683A', 'stroke-width': 2 }, hammock);
  h('path', { d: 'M-11.5-6.6v13.2M0-7.5v15M11.5-6.6v13.2', stroke: '#2F6B72', 'stroke-width': 1 }, hammock);

  // Copas de árboles (algunos con fruta) y palmeras, vistas desde arriba, con su sombra.
  [[38, 36, 30, 0], [100, 30, 19, 1], [60, 300, 30, 2], [120, 398, 24, 0], [345, 398, 22, 1], [250, 410, 18, 0], [565, 398, 32, 0], [575, 58, 30, 2], [300, 50, 26, 0], [412, 150, 17, 1], [28, 208, 20, 0]].forEach(([x, y, r, kind], n) => {
    const g = pop(x, y), tone = [['#2B6A4C', '#3A8059', '#5DA373'], ['#346F46', '#48895A', '#74B27C'], ['#2F6F52', '#3F8A62', '#63A97E']][n % 3];
    h('circle', { cx: r * 0.18, cy: r * 0.24, r: r * 1.05, fill: '#22402C', opacity: 0.24 }, g);
    for (let k = 0; k < 8; k++) h('circle', { cx: Math.cos(k * 0.785) * r * 0.52, cy: Math.sin(k * 0.785) * r * 0.52, r: r * 0.52, fill: tone[0] }, g);
    h('circle', { r: r * 0.7, fill: tone[1] }, g);
    for (let k = 0; k < 5; k++) h('circle', { cx: Math.cos(3.2 + k * 0.6) * r * 0.5, cy: Math.sin(3.2 + k * 0.6) * r * 0.5, r: r * 0.3, fill: tone[1] }, g);
    [[-0.3, -0.36, 0.28], [-0.02, -0.52, 0.18], [-0.52, -0.06, 0.17], [-0.16, -0.12, 0.2]].forEach(([dx, dy, q]) => h('circle', { cx: dx * r, cy: dy * r, r: q * r, fill: tone[2], opacity: 0.9 }, g));
    if (kind) for (let k = 0; k < 6; k++) h('circle', { cx: Math.cos(k * 1.9 + n) * r * (0.25 + 0.1 * k), cy: Math.sin(k * 1.9 + n) * r * (0.25 + 0.1 * k), r: 2.2, fill: kind === 1 ? '#EF8C34' : '#F4C542' }, g);
  });
  [[215, 58, 1], [385, 44, 0.9], [72, 170, 0.9], [162, 292, 1], [440, 362, 1.05], [552, 328, 0.9]].forEach(([x, y, s]) => {
    const g = pop(x, y, s);
    h('circle', { cx: 5, cy: 7, r: 25, fill: '#22402C', opacity: 0.2 }, g);
    for (let k = 0; k < 11; k++) {
      const f = h('g', { transform: `rotate(${k * 32.7}) scale(${k % 2 ? 1 : 0.82})` }, g);
      h('path', { d: 'M0 0C8-7 22-7 31 0 22 7 8 7 0 0Z', fill: k % 2 ? '#3F8D58' : '#5AA86C' }, f);
      h('path', { d: 'M2 0H29', stroke: '#2B6A4C', 'stroke-width': 0.8, opacity: 0.7 }, f);
    }
    h('circle', { r: 4, fill: '#7A5B3A' }, g);
    h('circle', { cx: 2.4, cy: 1.6, r: 2, fill: '#5E4529' }, g);
  });

  // Macizos de flores: heliconias, bugambilias y floripondios.
  [[135, 266, '#D4442E'], [188, 262, '#EF8C34'], [284, 168, '#C2377A'], [242, 98, '#FFF6E0'], [124, 72, '#C2377A'], [352, 102, '#EF8C34'], [484, 338, '#D4442E'], [374, 346, '#FFF6E0'], [300, 364, '#C2377A'], [56, 250, '#EF8C34'], [462, 182, '#D4442E'], [204, 376, '#EF8C34'], [506, 92, '#FFF6E0'], [334, 284, '#D4442E'], [520, 410, '#C2377A'], [448, 120, '#F6B3BE']].forEach(([x, y, c], n) => {
    const g = pop(x, y, 1, n * 47);
    h('path', { d: 'M-9 3C-13-3-7-8-2-5M9 4C13-2 8-8 3-5M0 9C-6 9-8 3-4 0', fill: '#4E8F5A' }, g);
    [[0, -3, 1], [-7, 4, 0.8], [7, 5, 0.75]].forEach(([fx, fy, fs]) => {
      for (let k = 0; k < 5; k++) h('circle', { cx: fx + Math.cos(k * 1.2566) * 3.9 * fs, cy: fy + Math.sin(k * 1.2566) * 3.9 * fs, r: 2.8 * fs, fill: c }, g);
      h('circle', { cx: fx, cy: fy, r: 1.9 * fs, fill: c === '#FFF6E0' ? '#F4C542' : '#FBE3A0' }, g);
    });
  });

  // Banca de madera, hamaca entre dos palmeras y fogata con su círculo de piedras.
  const bench = pop(292, 132, 1, 24);
  h('rect', { x: -12, y: -3, width: 26, height: 9, rx: 1.5, fill: '#22402C', opacity: 0.2 }, bench);
  h('rect', { x: -13, y: -5, width: 26, height: 9, rx: 1.5, fill: '#B88655', stroke: '#8A6038', 'stroke-width': 0.9 }, bench);
  h('path', { d: 'M-13-2h26M-13 1h26', stroke: '#8A6038', 'stroke-width': 0.7 }, bench);
  const fire = pop(222, 330);
  h('circle', { r: 15, fill: '#D9CC9C' }, fire);
  for (let k = 0; k < 9; k++) h('ellipse', { cx: Math.cos(k * 0.698) * 11.5, cy: Math.sin(k * 0.698) * 11.5, rx: 3.6, ry: 2.8, fill: k % 2 ? '#A9A698' : '#8F8D80', transform: `rotate(${k * 40} ${Math.cos(k * 0.698) * 11.5} ${Math.sin(k * 0.698) * 11.5})` }, fire);
  h('circle', { r: 6.5, fill: '#4A3A2E' }, fire);
  h('path', { d: 'M0-5C3-2 4 1 0 4-4 1-3-2 0-5Z', fill: '#F0703A' }, fire);
  h('path', { d: 'M0-2C1.4-0.5 2 1 0 2.6-2 1-1.4-0.5 0-2Z', fill: '#F4C542' }, fire);

  // Aviario: quiosco octogonal con techo de cobre y malla, y sus aves.
  const av = pop(542, 166);
  const oct = (r) => Array.from({ length: 8 }, (_, k) => `${(Math.cos(k * 0.7854 + 0.3927) * r).toFixed(1)} ${(Math.sin(k * 0.7854 + 0.3927) * r).toFixed(1)}`);
  h('path', { d: `M${oct(35).join('L')}Z`, fill: '#22402C', opacity: 0.22, transform: 'translate(5 7)' }, av);
  h('path', { d: `M${oct(35).join('L')}Z`, fill: '#EDE2C2', stroke: '#8A6038', 'stroke-width': 2, 'stroke-linejoin': 'round' }, av);
  h('path', { d: 'M-32-12h64M-34 0h68M-32 12h64M-12-32v64M0-34v68M12-32v64', stroke: '#8A6038', 'stroke-width': 0.5, opacity: 0.55 }, av);
  const o24 = oct(24);
  o24.forEach((p, k) => h('path', { d: `M0 0L${p}L${o24[(k + 1) % 8]}Z`, fill: k % 2 ? '#B5622F' : '#C97B45', stroke: '#8A4A22', 'stroke-width': 0.7, 'stroke-linejoin': 'round' }, av));
  h('circle', { r: 3.2, fill: '#F4D58D', stroke: '#8A4A22', 'stroke-width': 0.8 }, av);
  [[-27, -9, '#F2C230', 20], [26, -14, '#3F8FC0', 150], [10, 29, '#D4442E', -40], [-20, 22, '#5FA35F', 70]].forEach(([x, y, c, r]) => {
    const b = at(av, x, y, 1, r);
    h('path', { d: 'M-9 0L-3-2.4V2.4Z', fill: c }, b);
    h('ellipse', { rx: 4.4, ry: 2.9, fill: c }, b);
    h('path', { d: 'M3.6-0.8L6 0 3.6 0.8Z', fill: '#14302E' }, b);
  });

  // Mariposas y aves en vuelo.
  [[330, 300, 20], [96, 200, -30], [470, 140, 60]].forEach(([x, y, r]) => {
    const g = h('g', { class: 'bird' }, at(svg, x, y, 1, r));
    h('path', { d: 'M0 0C-6-7-10-3-7 1-10 4-5 7 0 0ZM0 0C6-7 10-3 7 1 10 4 5 7 0 0Z', fill: '#EF8C34', stroke: '#14302E', 'stroke-width': 0.7 }, g);
    h('path', { d: 'M0-3V3', stroke: '#14302E', 'stroke-width': 1.3, 'stroke-linecap': 'round' }, g);
  });
  [[300, 96, 1.5], [330, 80, 1.3], [356, 102, 1.1]].forEach(([x, y, s]) => h('path', { class: 'bird', d: 'M-8-2Q-4-8 0 0 4-8 8-2', fill: 'none', stroke: '#14302E', 'stroke-width': 1.5, 'stroke-linecap': 'round' }, at(svg, x, y, s)));
}

// ───────────── 1.5 h desde CDMX: mapa con relieve y carreteras reales ─────────────
// Proyección: lon −99.60…−98.52 → x 0…600, lat 19.51…18.76 → y 0…440 (unos 5.3 px por km).
function buildMap(svg, grid) {
  const art = $('.fm-art', svg), defs = h('defs', {}, art);
  const pat = h('pattern', { id: grid, width: 7, height: 7, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(14)' }, defs);
  h('path', { d: 'M0 0H7M0 0V7', fill: 'none', stroke: '#B08A6C', 'stroke-width': 0.9 }, pat);

  // Relieve: una capa por franja de altitud, de los valles cálidos a la nieve de los volcanes.
  BANDS.forEach(([fill, d], k) => {
    h('path', { class: 'fm-band', d, fill, 'fill-rule': 'evenodd' }, art);
    if (k < BANDS.length - 1) h('path', { class: 'fm-band', d, fill: 'none', stroke: '#14302E', 'stroke-width': 0.5, opacity: 0.13 }, art);
  });
  // Manchas urbanas: Ciudad de México y Cuernavaca–Jiutepec.
  ['M176-5C172 40 186 92 222 118 244 136 258 160 284 164 320 168 352 150 372 122 388 96 390 40 384-5Z',
    'M186 330C196 320 214 324 224 338 236 352 246 366 240 382 232 394 212 392 204 378 196 364 182 346 186 330Z'].forEach((d) => {
    h('path', { class: 'fm-land', d, fill: '#D9B79A', opacity: 0.6 }, art);
    h('path', { class: 'fm-land', d, fill: `url(#${grid})`, opacity: 0.75 }, art);
  });
  // Agua: Texcoco, Xochimilco y las lagunas de Zempoala.
  [[352, 30, 14, 9, 0], [290, 143, 12, 4, -15], [156, 269, 3.5, 3.5, 0], [163, 275, 3, 3, 0]].forEach(([cx, cy, rx, ry, r]) => h('ellipse', { class: 'fm-land', cx, cy, rx, ry, fill: '#6FB3B5', stroke: '#4F979B', 'stroke-width': 0.7, transform: `rotate(${r} ${cx} ${cy})` }, art));
  // Límites estatales y carreteras principales.
  h('path', { class: 'fm-land', d: BORDERS, fill: 'none', stroke: '#6A4429', 'stroke-width': 1.1, 'stroke-dasharray': '5 2.5 1 2.5', 'stroke-linejoin': 'round', opacity: 0.55 }, art);
  h('path', { class: 'fm-land', d: ROADS, fill: 'none', stroke: '#FFF9EA', 'stroke-width': 3.4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, art);
  h('path', { class: 'fm-land', d: ROADS, fill: 'none', stroke: '#C58A5C', 'stroke-width': 1.3, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, art);

  // La ruta: punteada de base; el trazo sólido lo dibuja el scroll.
  const road = { d: ROUTE, fill: 'none', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' };
  h('path', { ...road, stroke: '#FFF9EA', 'stroke-width': 5.2 }, art);
  h('path', { ...road, stroke: '#94512D', 'stroke-width': 1.5, 'stroke-dasharray': '1 4.2', opacity: 0.8 }, art);
  h('path', { ...road, class: 'draw fm-route', pathLength: 1, stroke: '#B5512C', 'stroke-width': 3.4 }, art);

  // Lugares: zonas arqueológicas (pirámide), ciudades y cumbres.
  [[58, 330], [277, 300], [169, 414]].forEach(([x, y]) => {
    const g = at(art, x, y);
    h('path', { class: 'fm-land', d: 'M-9 5.5H9L6 1.5H-6ZM-6 1.5-3.4-2.4H3.4L6 1.5ZM-3.4-2.4-1.6-5.6H1.6L3.4-2.4Z', fill: '#94512D', stroke: '#FFF9EA', 'stroke-width': 0.8, 'stroke-linejoin': 'round' }, g);
  });
  [[532, 194, 0], [540, 286, 40]].forEach(([x, y, r]) => h('path', { class: 'fm-land', d: 'M-10 2C-11-6-5-12 1-11 8-10 12-4 10 3 8 10-6 10-10 2Z', fill: '#FFFDF5', stroke: '#BCBFB1', 'stroke-width': 0.8, transform: `translate(${x} ${y}) rotate(${r})` }, art)); // nieve
  [[532, 194], [540, 286], [190, 177]].forEach(([x, y]) => h('path', { class: 'fm-land', d: 'M-5 3.5 0-4.5 5 3.5Z', fill: '#14302E', transform: `translate(${x} ${y})` }, art));
  [[203, 345, 3.4], [358, 409, 2.6]].forEach(([cx, cy, r]) => h('circle', { class: 'fm-land', cx, cy, r, fill: '#14302E', stroke: '#FFF9EA', 'stroke-width': 1.2 }, art));
  h('circle', { cx: 259.3, cy: 45.8, r: 6.5, fill: '#FFF9EA', stroke: '#14302E', 'stroke-width': 2.4 }, art);
  h('circle', { cx: 259.3, cy: 45.8, r: 2.4, fill: '#14302E' }, art);

  const dot = h('g', { class: 'fm-dot' }, art);
  h('circle', { r: 11, fill: '#B5512C', opacity: 0.25 }, dot);
  h('circle', { r: 5, fill: '#B5512C', stroke: '#FFF9EA', 'stroke-width': 1.5 }, dot);
  const star = h('g', { class: 'fm-star' }, art);
  h('circle', { cx: HERE[0], cy: HERE[1], r: 17, fill: '#FFF9EA', stroke: '#94512D', 'stroke-width': 1.3 }, star);
  h('use', { href: '#star' }, h('svg', { x: HERE[0] - 15, y: HERE[1] - 15, width: 30, height: 30, viewBox: '0 0 200 200' }, star));

  // Escala (20 km) y norte.
  const key = h('g', { class: 'fm-land' }, art);
  h('rect', { x: 456, y: 392, width: 132, height: 38, rx: 6, fill: '#FBF6E4', opacity: 0.86 }, key);
  h('path', { d: 'M468 420H573.6M468 415V425M520.8 417V423M573.6 415V425', fill: 'none', stroke: '#14302E', 'stroke-width': 1.4, 'stroke-linecap': 'round' }, key);
  h('circle', { cx: 566, cy: 34, r: 17, fill: '#FBF6E4', opacity: 0.86 }, key);
  h('path', { d: 'M566 21 571 40 566 36 561 40Z', fill: '#14302E' }, key);
}

/** Genera las ilustraciones (una sola vez): los tres datos y el mapa grande de «cómo llegar». */
export function buildFacts() {
  buildRooms($('#fact-rooms svg'));
  buildGarden($('#fact-garden svg'));
  buildMap($('#fact-route svg'), 'fm-grid');
  buildMap($('#find svg'), 'fm-grid-find');
}

/** El mapa se levanta por franjas y un punto recorre la carretera hasta Nikan Ká. */
function travel(tl, row) {
  const road = $('.fm-route', row), dot = $('.fm-dot', row), len = road.getTotalLength(), p = { t: 0 };
  const place = () => { const pt = road.getPointAtLength(len * p.t); gsap.set(dot, { x: pt.x, y: pt.y }); };
  tl.from($$('.fm-band', row), { opacity: 0, duration: 0.1, stagger: 0.012 }, 0)
    .from($$('.fm-land', row), { opacity: 0, duration: 0.14, stagger: 0.012 }, 0.1)
    .from($$('.fm-labels text:not(.fm-here):not(.fm-km)', row), { opacity: 0, duration: 0.12, stagger: 0.02 }, 0.14)
    .fromTo(road, { strokeDashoffset: 1 }, { strokeDashoffset: 0, autoRound: false, duration: 0.66 }, 0.2)
    .to(p, { t: 1, duration: 0.66, onUpdate: place }, 0.2)
    .fromTo(dot, { opacity: 0 }, { opacity: 1, duration: 0.04 }, 0.2)
    .to(dot, { opacity: 0, duration: 0.05 }, 0.85)
    .from($('.fm-km', row), { opacity: 0, duration: 0.1 }, 0.52)
    .from($('.fm-star', row), { scale: 0, rotate: -120, svgOrigin: HERE.join(' '), duration: 0.13, ease: 'back.out(2)' }, 0.84)
    .from($('.fm-here', row), { opacity: 0, duration: 0.1 }, 0.9);
  place();
}

/** Liga cada ilustración y su número al scroll. Devuelve la función que restaura los números. */
export function animateFacts(sound) {
  const resets = [];
  const drawn = (dur) => ({ strokeDashoffset: 0, autoRound: false, duration: dur });
  const grow = (dur, ease) => ({ scale: 0, svgOrigin: '0 0', duration: dur, ease });
  const fact = (id, build, { enter, leave } = {}) => {
    const row = $(id), num = $('[data-count]', row), final = num.textContent;
    const end = parseFloat(num.dataset.count), dec = +num.dataset.dec || 0, c = { v: 0 };
    const show = () => { num.textContent = dec ? c.v.toFixed(dec) : Math.round(c.v).toLocaleString('en-US'); };
    const tl = gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: row, start: 'top 82%', once: true, onEnter: enter }, onComplete: leave });
    tl.timeScale(0.36); // unos 2,8 s: se ve completo sin alargar el recorrido
    build(tl, row, (pos, dur, ease = 'none') => tl.to(c, { v: end, duration: dur, ease, onUpdate: show }, pos));
    show();
    resets.push(() => { num.textContent = final; });
  };

  fact('#fact-rooms', (tl, row, count) => {
    const step = 0.078, first = 0.2;
    tl.from($('.v-sun', row), { y: 90, opacity: 0, duration: 0.4, ease: 'power2.out' }, 0)
      .from($$('.v-cloud', row), { x: (i) => (i % 2 ? 60 : -60), opacity: 0, duration: 0.4, stagger: 0.06, ease: 'power1.out' }, 0.05)
      .from($$('.v-hill', row), { y: 46, opacity: 0, duration: 0.2, stagger: 0.02, ease: 'power2.out' }, 0)
      .from($('.v-tuft', row), { opacity: 0, duration: 0.15 }, 0.14)
      .fromTo($('.v-path', row), { strokeDashoffset: 1 }, drawn(0.3), 0.12)
      .from($$('.grow', row), { ...grow(0.18, 'back.out(1.6)'), stagger: 0.03 }, 0.16)
      .from($$('.v-fg', row), { ...grow(0.25, 'power2.out'), stagger: 0.03 }, 0.1)
      .from($$('.bird', row), { x: -40, y: 14, opacity: 0, duration: 0.3, stagger: 0.05, ease: 'power1.out' }, 0.5);
    // Cada casita se levanta, enciende sus ventanas y recibe a sus dos huéspedes antes de la siguiente.
    $$('.cabin', row).forEach((cab, i) => {
      const t = first + i * step;
      tl.from(cab, grow(0.12, 'back.out(1.7)'), t)
        .from($$('.cabin__glow', cab), { opacity: 0, duration: 0.04 }, t + 0.09)
        .from($$('.guest', cab), { ...grow(0.07, 'back.out(3)'), stagger: 0.03 }, t + 0.11);
    });
    count(first + 0.06 - step, step * 9, 'steps(9)'); // el número sube justo cuando cada casita está en pie
  }, { enter: () => sound.knock(0.1) });

  fact('#fact-garden', (tl, row, count) => {
    const pops = $$('.pop', row).sort((a, b) => a.dataset.x - b.dataset.x), ponds = $$('.g-pond', row);
    tl.from($$('.g-lawn', row), { opacity: 0, duration: 0.25, stagger: 0.04, ease: 'power2.out' }, 0)
      .fromTo($('.g-path', row), { strokeDashoffset: 1 }, drawn(0.45), 0.04)
      .fromTo($$('.g-stream', row), { strokeDashoffset: 1 }, drawn(0.56), 0.06)
      // cada estanque se llena cuando el arroyo llega a él; las plantas brotan detrás del agua, de izquierda a derecha
      .from(ponds.slice(0, 2), { scale: 0, transformOrigin: '50% 50%', duration: 0.16, ease: 'power2.out' }, 0.15)
      .from(ponds.slice(2), { scale: 0, transformOrigin: '50% 50%', duration: 0.16, ease: 'power2.out' }, 0.38)
      .from($$('.g-glint', row), { opacity: 0, duration: 0.15, stagger: 0.03 }, 0.6)
      .from(pops, { ...grow(0.12, 'back.out(1.8)'), stagger: { amount: 0.62 } }, 0.1)
      .from($$('.swim', row), { x: -22, opacity: 0, duration: 0.24, stagger: 0.04, ease: 'power1.out' }, 0.6)
      .from($$('.bird', row), { x: -44, y: 18, opacity: 0, duration: 0.3, stagger: 0.05, ease: 'power1.out' }, 0.66);
    count(0, 1, 'power1.out');
  }, { enter: () => sound.drop() });

  fact('#fact-route', (tl, row, count) => {
    travel(tl, row);
    count(0.2, 0.66);
  }, { leave: () => sound.bowl(293.66, 0.16, 0.3) });

  // El mapa grande, al final de la página, hace el mismo viaje cuando se llega a él.
  const find = $('#find .find__art');
  const trip = gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: find, start: 'top 72%', once: true }, onComplete: () => sound.bowl(293.66, 0.16, 0.3) });
  trip.timeScale(0.32);
  travel(trip, find);

  return () => resets.forEach((fn) => fn());
}
