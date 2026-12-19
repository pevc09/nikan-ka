// Los tres datos del santuario como ilustraciones: una aldea de nueve casitas, el plano del
// jardín y el mapa con la ruta real desde la Ciudad de México. Se generan aquí y el scroll las arma.
const { gsap } = window;
const NS = 'http://www.w3.org/2000/svg';
const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];
const h = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return parent ? parent.appendChild(n) : n; };
/** Grupo fijo que coloca una pieza; lo que se anima va dentro, en coordenadas propias. */
const at = (parent, x, y, s = 1, r = 0) => h('g', { transform: `translate(${x} ${y}) rotate(${r}) scale(${s})` }, parent);

// ───────────── 9 habitaciones: una aldea de casitas ─────────────
const ELEMENT = ['#2F6B72', '#B5512C', '#8C6A2E']; // agua, fuego y tierra: marco de la puerta y guardapolvo
const WALL = ['#F4E6CB', '#EDD5AE', '#F7EDD8'];
const PEOPLE = ['#14302E', '#94512D'];

function cabin(parent, cx, base, s, i) {
  const g = h('g', { class: 'cabin' }, at(parent, cx, base, s));
  const c = ELEMENT[i % 3];
  h('ellipse', { cx: 0, cy: 1, rx: 54, ry: 5, fill: '#48683F', opacity: 0.3 }, g);
  h('rect', { x: -38, y: -52, width: 76, height: 52, fill: WALL[i % 3] }, g);
  h('rect', { x: -38, y: -52, width: 76, height: 5, fill: '#000', opacity: 0.12 }, g);
  h('rect', { x: -38, y: -11, width: 76, height: 11, fill: c, opacity: 0.9 }, g);
  h('path', { d: 'M-50-50 0-96 50-50Z', fill: '#C4643B', stroke: '#8E3F22', 'stroke-width': 2.5, 'stroke-linejoin': 'round' }, g);
  h('path', { d: 'M-38-58H38M-25-70H25M-12-82H12', fill: 'none', stroke: '#A44E2C', 'stroke-width': 1.6 }, g);
  [-31, 18].forEach((x) => {
    h('rect', { x, y: -41, width: 13, height: 15, rx: 1.5, fill: '#6B5642' }, g);
    h('rect', { class: 'cabin__glow', x, y: -41, width: 13, height: 15, rx: 1.5, fill: '#FBDD8E' }, g);
  });
  h('path', { d: 'M-12 0V-27a12 12 0 0 1 24 0V0Z', fill: c }, g);
  h('path', { d: 'M-8.5 0V-26a8.5 8.5 0 0 1 17 0V0Z', fill: '#6A4429' }, g);
  [-25, 25].forEach((px, k) => {
    const p = h('g', { class: 'guest', fill: PEOPLE[(i + k) % 2] }, g);
    h('path', { d: `M${px - 5} 0V-9a5 5 0 0 1 10 0V0Z` }, p);
    h('circle', { cx: px, cy: -17.5, r: 4.2 }, p);
  });
}

function buildRooms(svg) {
  h('circle', { class: 'v-sun', cx: 478, cy: 92, r: 44, fill: '#F8D88F' }, svg);
  [['M0 172C70 140 140 150 215 166S350 128 440 150 545 160 600 140V440H0Z', '#D3DEB4'],
    ['M0 212C100 200 200 206 300 212S500 200 600 210V440H0Z', '#BDD296'],
    ['M0 296C110 286 230 292 330 298S510 288 600 296V440H0Z', '#B0C988'],
    ['M0 394C120 384 240 390 340 396S520 386 600 392V440H0Z', '#A2BE7A']].forEach(([d, fill]) => h('path', { class: 'v-hill', d, fill }, svg));
  h('path', { class: 'draw v-path', pathLength: 1, d: 'M255 452C250 400 300 372 345 345S410 300 388 262 372 232 382 214', fill: 'none', stroke: '#ECE1BD', 'stroke-width': 16, 'stroke-linecap': 'round' }, svg);

  const palm = (x, y, s) => {
    const g = h('g', { class: 'grow' }, at(svg, x, y, s));
    h('path', { d: 'M0 0C-3-22 4-44-1-64', fill: 'none', stroke: '#8A6B45', 'stroke-width': 5, 'stroke-linecap': 'round' }, g);
    [-72, -34, 8].forEach((r, k) => [1, -1].forEach((m) => h('path', { d: 'M0 0Q18-15 40 3 19-5 0 0Z', fill: k % 2 ? '#3F8A58' : '#2F7550', transform: `translate(-1 -64) scale(${m} 1) rotate(${r})` }, g)));
  };
  const bush = (x, y, s, fill = '#4E8F5A') => h('path', { d: 'M-22 0C-27-14-12-22-4-16 0-28 16-26 16-14 27-14 26 0 22 0Z', fill }, h('g', { class: 'grow' }, at(svg, x, y, s)));

  // De atrás hacia adelante: tres terrazas de tres casitas.
  const rows = [[224, 0.66, [135, 300, 462]], [308, 0.82, [82, 252, 520]], [408, 1, [122, 402, 540]]];
  const green = [[[40, 0.6], [232, 0.55], [545, 0.6]], [[170, 0.8], [448, 0.72]], [[30, 1], [316, 0.9]]];
  const shrubs = [[[195, 0.7], [520, 0.7], [75, 0.6]], [[150, 0.9], [330, 0.8], [592, 0.9]], [[215, 1], [470, 1], [598, 1]]];
  let n = 0;
  rows.forEach(([base, s, xs], r) => {
    green[r].forEach(([x, ps]) => palm(x, base + 2, ps));
    shrubs[r].forEach(([x, bs], k) => bush(x, base + 3, bs, k % 2 ? '#3F7F52' : '#5A9A62'));
    xs.forEach((cx) => cabin(svg, cx, base, s, n++));
  });
}

// ───────────── 4,000 m² de jardines: plano a color ─────────────
const GREEN = ['#2F6F52', '#3C8560', '#4E9468'];

function buildGarden(svg) {
  const pop = (x, y, s = 1, r = 0) => h('g', { class: 'pop', 'data-x': x }, at(svg, x, y, s, r));

  [[90, 90, 70, 40], [330, 130, 90, 46], [520, 330, 80, 50], [200, 310, 100, 50], [430, 60, 70, 34]].forEach(([cx, cy, rx, ry]) => h('ellipse', { class: 'g-lawn', cx, cy, rx, ry, fill: '#B1CA88' }, svg));
  h('path', { class: 'draw g-path', pathLength: 1, d: 'M70 452C90 380 190 350 262 300S330 220 350 170 420 90 470-12', fill: 'none', stroke: '#EDE2BC', 'stroke-width': 13, 'stroke-linecap': 'round' }, svg);

  const stream = 'M-12 96C50 92 95 122 150 160S250 198 300 214 390 242 440 252 540 286 612 246';
  h('path', { class: 'draw g-stream', pathLength: 1, d: stream, fill: 'none', stroke: '#DCD0A0', 'stroke-width': 24, 'stroke-linecap': 'round' }, svg);
  h('path', { class: 'draw g-stream', pathLength: 1, d: stream, fill: 'none', stroke: '#4FA0A6', 'stroke-width': 15, 'stroke-linecap': 'round' }, svg);
  ['M128 166C124 130 172 114 216 126 258 138 266 180 242 204 216 228 158 224 138 200 131 191 129 178 128 166Z',
    'M384 250C386 218 430 206 470 216 504 226 510 264 488 282 460 304 410 298 393 278 386 270 383 260 384 250Z'].forEach((d) => h('path', { class: 'g-pond', d, fill: '#57A8AD', stroke: '#DCD0A0', 'stroke-width': 5 }, svg));
  h('path', { class: 'g-glint', d: stream, fill: 'none', stroke: '#C9EBE7', 'stroke-width': 1.6, 'stroke-dasharray': '10 16', 'stroke-linecap': 'round' }, svg);
  [[194, 168, 34, 20], [194, 168, 17, 9], [446, 254, 30, 17], [446, 254, 14, 7]].forEach(([cx, cy, rx, ry]) => h('ellipse', { class: 'g-glint', cx, cy, rx, ry, fill: 'none', stroke: '#fff', 'stroke-width': 1.2, opacity: 0.45 }, svg));

  // Puente de madera donde el sendero cruza el arroyo.
  const bridge = pop(317, 221, 1, -62);
  h('rect', { x: -19, y: -9, width: 38, height: 18, rx: 2, fill: '#B88655', stroke: '#8A6038', 'stroke-width': 1.2 }, bridge);
  h('path', { d: 'M-11-9V9M-3.5-9V9M3.5-9V9M11-9V9', stroke: '#8A6038', 'stroke-width': 1 }, bridge);

  // Rocas de la cascada y la figura de piedra que la vigila.
  const rocks = pop(126, 146);
  [[0, 0, 11, 8, '#A3A092'], [14, -12, 9, 7, '#B7B4A5'], [-10, 13, 8, 6, '#8F8D80']].forEach(([cx, cy, rx, ry, fill]) => h('ellipse', { cx, cy, rx, ry, fill }, rocks));
  h('path', { d: 'M10 2q5 4 10 2M8 9q6 4 12 1', fill: 'none', stroke: '#fff', 'stroke-width': 1.6, 'stroke-linecap': 'round' }, rocks);
  const idol = pop(101, 124);
  h('rect', { x: -9, y: -11, width: 18, height: 22, rx: 3, fill: '#8E8C7F', stroke: '#6F6D62', 'stroke-width': 1.2 }, idol);
  h('path', { d: 'M-5-4h3M2-4h3M-4 3h8', stroke: '#DAD7C8', 'stroke-width': 1.8, 'stroke-linecap': 'round' }, idol);

  // Hojas de loto y patos en los estanques.
  [[165, 150, 30, 1], [190, 188, 140, 0], [226, 160, 260, 1], [206, 140, 80, 0], [420, 240, 200, 0], [458, 274, 20, 1], [482, 242, 120, 0]].forEach(([x, y, r, lotus]) => {
    const g = pop(x, y, 1, r);
    h('path', { d: 'M0 0L6-2A6.3 6.3 0 1 0 6 2Z', fill: '#5FA35F', stroke: '#3F7F48', 'stroke-width': 0.8 }, g);
    if (lotus) h('circle', { cx: -1.5, cy: 0, r: 2.4, fill: '#F6B3BE' }, g);
  });
  [[178, 166, -20], [214, 184, 15], [444, 254, -10]].forEach(([x, y, r]) => {
    const g = h('g', { class: 'duck' }, at(svg, x, y, 1, r));
    h('path', { d: 'M-17 0Q-11-3-8 0-11 3-17 0', fill: 'none', stroke: '#D7EFEC', 'stroke-width': 1 }, g);
    h('ellipse', { rx: 7, ry: 4.8, fill: '#FFFDF5' }, g);
    h('circle', { cx: 6.5, cy: 0, r: 3.1, fill: '#FFFDF5' }, g);
    h('path', { d: 'M9-1.4L12.5 0 9 1.4Z', fill: '#EE8A2E' }, g);
  });

  // Matas de hojas grandes en las orillas.
  [[92, 122, -10], [262, 236, 20], [352, 208, -15], [522, 304, 10], [150, 242, 0], [402, 306, 5], [556, 232, -20]].forEach(([x, y, r]) => {
    const g = pop(x, y, 1.1, r);
    [-36, 0, 36].forEach((a) => h('path', { d: 'M0 0C-9-8-8-22 0-30 8-22 9-8 0 0Z', fill: a ? '#3E8A5B' : '#2F7A50', stroke: '#1F5A3C', 'stroke-width': 0.8, transform: `rotate(${a}) scale(${a ? 0.85 : 1})` }, g));
  });

  // Copas de árboles y palmeras vistas desde arriba.
  [[38, 36, 30], [100, 30, 19], [60, 300, 30], [120, 396, 24], [345, 396, 22], [250, 408, 18], [565, 396, 32], [575, 60, 30], [300, 52, 26], [412, 150, 17], [28, 208, 20]].forEach(([x, y, r], k) => {
    const g = pop(x, y);
    h('circle', { cx: 4, cy: 6, r, fill: '#2E4A30', opacity: 0.22 }, g);
    h('circle', { r, fill: GREEN[k % 3] }, g);
    h('circle', { cx: -r * 0.28, cy: -r * 0.3, r: r * 0.55, fill: '#fff', opacity: 0.13 }, g);
    h('circle', { cx: r * 0.3, cy: r * 0.28, r: r * 0.35, fill: '#000', opacity: 0.07 }, g);
  });
  [[215, 58, 1], [385, 44, 0.9], [72, 170, 0.9], [162, 292, 1], [440, 362, 1.05], [552, 328, 0.9]].forEach(([x, y, s]) => {
    const g = pop(x, y, s);
    h('circle', { cx: 3, cy: 5, r: 24, fill: '#2E4A30', opacity: 0.18 }, g);
    for (let k = 0; k < 9; k++) h('path', { d: 'M0 0C8-7 21-7 29 0 21 7 8 7 0 0Z', fill: k % 2 ? '#3F8D58' : '#5AA86C', transform: `rotate(${k * 40})` }, g);
    h('circle', { r: 3.2, fill: '#7A5B3A' }, g);
  });

  // Flores: heliconias, bugambilias y floripondios.
  [[135, 262, '#D4442E'], [186, 258, '#EF8C34'], [282, 170, '#C2377A'], [240, 100, '#FFF6E0'], [120, 70, '#C2377A'], [370, 110, '#EF8C34'], [482, 334, '#D4442E'], [372, 344, '#FFF6E0'], [300, 362, '#C2377A'], [58, 248, '#EF8C34'], [458, 184, '#D4442E'], [200, 372, '#EF8C34'], [505, 90, '#FFF6E0'], [330, 280, '#D4442E']].forEach(([x, y, c]) => {
    const g = pop(x, y);
    for (let k = 0; k < 5; k++) h('circle', { cx: Math.cos(k * 1.2566) * 4.4, cy: Math.sin(k * 1.2566) * 4.4, r: 3.1, fill: c }, g);
    h('circle', { r: 2.1, fill: '#F4C542' }, g);
  });

  // Aviario: una cúpula vista desde arriba, con sus aves.
  const av = pop(542, 166);
  h('circle', { cx: 3, cy: 5, r: 31, fill: '#2E4A30', opacity: 0.18 }, av);
  h('circle', { r: 31, fill: '#F3EACD', stroke: '#A05A33', 'stroke-width': 2.2 }, av);
  for (let k = 0; k < 6; k++) h('path', { d: 'M-31 0H31', stroke: '#A05A33', 'stroke-width': 1, transform: `rotate(${k * 30})` }, av);
  h('circle', { r: 12, fill: '#F3EACD', stroke: '#A05A33', 'stroke-width': 1.4 }, av);
  [[-15, -9, '#F2C230', 20], [12, -15, '#3F8FC0', 150], [6, 16, '#D4442E', -40]].forEach(([x, y, c, r]) => {
    const b = at(av, x, y, 1, r);
    h('path', { d: 'M-8 0L-3-2V2Z', fill: c }, b);
    h('ellipse', { rx: 4.2, ry: 2.8, fill: c }, b);
  });

  [[300, 122, 1.5], [328, 106, 1.3], [354, 128, 1.1]].forEach(([x, y, s]) => h('path', { class: 'bird', d: 'M-8-2Q-4-8 0 0 4-8 8-2', fill: 'none', stroke: '#14302E', 'stroke-width': 1.5, 'stroke-linecap': 'round' }, at(svg, x, y, s)));
}

// ───────────── 1.5 h desde CDMX: mapa con la ruta real ─────────────
// Proyección: lon −99.60…−98.52 → x 0…600, lat 19.51…18.76 → y 0…440 (unos 5.3 px por km).
// Ruta por carretera (OpenStreetMap/OSRM) del Zócalo a Av. de los Doctores, Jiutepec: 84 km.
const ROUTE = 'M259.3 45.8L252.4 93.4 256.7 110.9 251.5 127 243.8 132.7 240.7 137.9 242.4 140.5 241.1 145.6 246.4 150.4 246.9 153.2 250.1 155.7 253.8 163.9 252.9 167.6 257 168.5 258.2 165.8 260 165.2 261.7 167.3 261.6 169.2 258.7 174.3 256.8 181.6 253 182 245.2 186.3 250.1 200.8 247.7 202.9 247.6 205.8 240.8 219.7 233.2 228.3 229.2 235.9 215.8 243.9 211.5 249.1 204.8 250.7 200.9 258.8 199.3 269.2 197.1 267.7 193.2 273.3 190.3 273.7 186.9 276.1 186.9 279.6 184.3 282.9 186.6 288.7 186 291.8 188.2 293.3 189.3 298.2 190.7 298.9 188.9 301.4 191.2 305.2 190.5 308.1 192.4 309.4 191.9 311.2 193.4 315.4 196.1 319.6 200.9 318.2 205.7 322.4 204.9 326.9 207.8 327.7 210.8 339.5 210.1 343.2 212 349.4 216.5 354.2 219.4 355.1 221.4 362.9 223.5 365.2 226.7 364.1 229 365.3 230.7 364.9 232.8 367.8 229.4 368.4 226.8 372.7';
const HERE = [226.8, 372.7];

function buildMap(svg) {
  const art = $('.fm-art', svg);
  const defs = h('defs', {}, art);
  const pat = h('pattern', { id: 'fm-grid', width: 9, height: 9, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(18)' }, defs);
  h('rect', { width: 9, height: 9, fill: '#DEC9B0' }, pat);
  h('path', { d: 'M0 0H9M0 0V9', fill: 'none', stroke: '#C7AB8E', 'stroke-width': 1.1 }, pat);
  const land = (d, fill, extra = {}) => h('path', { class: 'fm-land', d, fill, ...extra }, art);

  // Valles cálidos de Morelos al sur; sierras boscosas que rodean la cuenca de México.
  land('M0 318C110 296 220 300 300 306S470 300 600 340V440H0Z', '#E7DDA6');
  land('M120 0C100 60 110 120 140 170 150 220 130 260 110 300 170 300 230 285 290 300 350 312 420 290 470 300 500 330 540 345 585 330 600 280 590 170 560 90 545 60 520 50 500 70 490 120 470 170 440 185 380 200 320 200 270 180 230 165 200 120 190 60 186 30 180 10 176 0Z', '#93B686');
  land('M150 215C210 195 300 215 380 232S450 262 400 270 250 262 190 262 120 240 150 215Z', '#76A175');
  land('M500 110C530 100 560 150 566 210S560 300 540 318 505 280 500 220 488 140 500 110Z', '#76A175');
  land('M128 20C150 40 158 110 150 150S120 120 118 80 120 30 128 20Z', '#76A175');
  land('M20 300C50 285 95 300 100 330S60 372 30 356 0 320 20 300Z', '#93B686');
  // Manchas urbanas: Ciudad de México y Cuernavaca–Jiutepec.
  land('M176-5C172 40 186 92 222 118 250 140 262 160 290 160 330 160 372 132 382 86 388 50 380 18 374-5Z', 'url(#fm-grid)');
  land('M190 330C200 322 216 326 224 340 236 352 244 366 238 380 230 392 212 390 204 376 196 364 186 346 190 330Z', 'url(#fm-grid)');
  // Agua: Texcoco, Xochimilco y las lagunas de Zempoala.
  [[352, 30, 14, 9, 0], [290, 143, 12, 4, -15], [156, 269, 3.5, 3.5, 0], [163, 275, 3, 3, 0]].forEach(([cx, cy, rx, ry, r]) => h('ellipse', { class: 'fm-land', cx, cy, rx, ry, fill: '#6FB3B5', transform: `rotate(${r} ${cx} ${cy})` }, art));

  // Cerros y los dos volcanes nevados.
  [[150, 60, 1], [140, 112, 1], [165, 150, 1], [190, 179, 1.6], [215, 216, 1], [258, 250, 1.1], [320, 240, 1], [352, 256, 1], [398, 258, 1], [442, 242, 1], [470, 206, 1], [118, 236, 1], [92, 272, 1], [150, 290, 1], [505, 150, 1], [556, 250, 1], [566, 168, 1], [30, 340, 1], [520, 110, 1]].forEach(([x, y, s]) => h('path', { class: 'fm-peak', d: 'M-8 5 0-7 8 5Z', fill: '#5E8F66', stroke: '#3F6F52', 'stroke-width': 1.1, 'stroke-linejoin': 'round' }, at(art, x, y, s)));
  const izta = h('g', { class: 'fm-peak' }, at(art, 532, 200));
  h('path', { d: 'M-28 8-12-10-5-4 4-16 14-6 28 8Z', fill: '#8C8F7E', stroke: '#6B6E60', 'stroke-width': 1.1, 'stroke-linejoin': 'round' }, izta);
  h('path', { d: 'M-16-5.5-12-10-5-4 4-16 14-6 10-5 4-9-3 0-10-6Z', fill: '#FFFDF5' }, izta);
  const popo = h('g', { class: 'fm-peak' }, at(art, 540, 292));
  h('path', { d: 'M4-26c-4-7 4-9 1-15 8 2 7 9 3 14', fill: '#fff', opacity: 0.75 }, popo);
  h('path', { d: 'M-24 8 0-26 24 8Z', fill: '#8C8F7E', stroke: '#6B6E60', 'stroke-width': 1.1, 'stroke-linejoin': 'round' }, popo);
  h('path', { d: 'M-8.5-14 0-26 8.5-14 4-17 0-12-4-17Z', fill: '#FFFDF5' }, popo);

  // La carretera: punteada de base; el trazo sólido lo dibuja el scroll.
  const road = { d: ROUTE, fill: 'none', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' };
  h('path', { ...road, stroke: '#FFF9EA', 'stroke-width': 4.6, opacity: 0.85 }, art);
  h('path', { ...road, stroke: '#8A7458', 'stroke-width': 1.6, 'stroke-dasharray': '1 4.5' }, art);
  h('path', { ...road, class: 'draw fm-route', pathLength: 1, stroke: '#B5512C', 'stroke-width': 3.4 }, art);

  // Lugares.
  [[58, 330], [277, 300], [169, 414]].forEach(([x, y]) => h('path', { class: 'fm-land', d: 'M-8 5H8L5.5 1H-5.5ZM-5.5 1-3-3H3L5.5 1Z M-3-3-1.5-6H1.5L3-3Z', fill: '#94512D' }, at(art, x, y)));
  h('circle', { cx: 203, cy: 345, r: 3.6, fill: '#14302E' }, art);
  h('circle', { cx: 259.3, cy: 45.8, r: 6.5, fill: '#FFF9EA', stroke: '#14302E', 'stroke-width': 2.4 }, art);
  h('circle', { cx: 259.3, cy: 45.8, r: 2.4, fill: '#14302E' }, art);

  const dot = h('g', { class: 'fm-dot' }, art);
  h('circle', { r: 11, fill: '#B5512C', opacity: 0.25 }, dot);
  h('circle', { r: 5, fill: '#B5512C', stroke: '#FFF9EA', 'stroke-width': 1.5 }, dot);

  const star = h('g', { class: 'fm-star' }, art);
  h('circle', { cx: HERE[0], cy: HERE[1], r: 17, fill: '#FFF9EA', stroke: '#94512D', 'stroke-width': 1.2 }, star);
  h('use', { href: '#star' }, h('svg', { x: HERE[0] - 20, y: HERE[1] - 20, width: 40, height: 40, viewBox: '0 0 200 200' }, star));

  // Escala (20 km) y norte.
  const key = h('g', { class: 'fm-land', fill: 'none', stroke: '#14302E', 'stroke-width': 1.4, 'stroke-linecap': 'round' }, art);
  h('path', { d: 'M468 418H573.6M468 413V423M520.8 415V421M573.6 413V423' }, key);
  h('path', { d: 'M566 46V22M560 30L566 20 572 30' }, key);
}

/** Genera las tres ilustraciones (una sola vez). */
export function buildFacts() {
  buildRooms($('#fact-rooms svg'));
  buildGarden($('#fact-garden svg'));
  buildMap($('#fact-route svg'));
}

/** Liga cada ilustración y su número al scroll. Devuelve la función que restaura los números. */
export function animateFacts(sound) {
  const resets = [];
  const drawn = (dur) => ({ strokeDashoffset: 0, autoRound: false, duration: dur });
  const fact = (id, build, { enter, leave } = {}) => {
    const row = $(id), num = $('[data-count]', row), final = num.textContent;
    const end = parseFloat(num.dataset.count), dec = +num.dataset.dec || 0, c = { v: 0 };
    const show = () => { num.textContent = dec ? c.v.toFixed(dec) : Math.round(c.v).toLocaleString('en-US'); };
    const tl = gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: row, start: 'top 84%', end: 'top 20%', scrub: 0.7, onEnter: enter, onLeave: leave } });
    build(tl, row, (pos, dur, ease = 'none') => tl.to(c, { v: end, duration: dur, ease, onUpdate: show }, pos));
    show();
    resets.push(() => { num.textContent = final; });
  };

  fact('#fact-rooms', (tl, row, count) => {
    tl.from($('.v-sun', row), { y: 80, opacity: 0, duration: 0.4, ease: 'power2.out' }, 0)
      .from($$('.v-hill', row), { y: 46, opacity: 0, duration: 0.22, stagger: 0.05, ease: 'power2.out' }, 0)
      .fromTo($('.v-path', row), { strokeDashoffset: 1 }, drawn(0.3), 0.14)
      .from($$('.grow', row), { scale: 0, transformOrigin: '50% 100%', duration: 0.2, stagger: 0.02, ease: 'back.out(1.6)' }, 0.18)
      .from($$('.cabin', row), { scale: 0, transformOrigin: '50% 100%', duration: 0.16, stagger: 0.07, ease: 'back.out(1.7)' }, 0.22)
      .from($$('.cabin__glow', row), { opacity: 0, duration: 0.08, stagger: 0.035 }, 0.34)
      .from($$('.guest', row), { scale: 0, transformOrigin: '50% 100%', duration: 0.1, stagger: 0.035, ease: 'back.out(3)' }, 0.36);
    count(0.26, 0.63);
  }, { enter: () => sound.knock(0.1) });

  fact('#fact-garden', (tl, row, count) => {
    const pops = $$('.pop', row).sort((a, b) => a.dataset.x - b.dataset.x);
    tl.from($$('.g-lawn', row), { scale: 0, opacity: 0, transformOrigin: '50% 50%', duration: 0.3, stagger: 0.04, ease: 'power2.out' }, 0)
      .fromTo($('.g-path', row), { strokeDashoffset: 1 }, drawn(0.4), 0.04)
      .fromTo($$('.g-stream', row), { strokeDashoffset: 1 }, drawn(0.55), 0.1)
      .from($$('.g-pond', row), { scale: 0, transformOrigin: '50% 50%', duration: 0.2, stagger: 0.2, ease: 'power2.out' }, 0.2)
      .from($$('.g-glint', row), { opacity: 0, duration: 0.15, stagger: 0.03 }, 0.58)
      .from(pops, { scale: 0, transformOrigin: '50% 50%', duration: 0.14, stagger: { amount: 0.62 }, ease: 'back.out(1.8)' }, 0.16)
      .from($$('.duck', row), { x: -20, opacity: 0, duration: 0.24, stagger: 0.08, ease: 'power1.out' }, 0.6)
      .from($$('.bird', row), { x: -44, y: 18, opacity: 0, duration: 0.3, stagger: 0.05, ease: 'power1.out' }, 0.66);
    count(0, 1, 'power1.out');
  }, { enter: () => sound.drop() });

  fact('#fact-route', (tl, row, count) => {
    const road = $('.fm-route', row), dot = $('.fm-dot', row), len = road.getTotalLength(), p = { t: 0 };
    const place = () => { const pt = road.getPointAtLength(len * p.t); gsap.set(dot, { x: pt.x, y: pt.y }); };
    tl.from($$('.fm-land', row), { opacity: 0, duration: 0.18, stagger: 0.015 }, 0)
      .from($$('.fm-peak', row), { scale: 0, transformOrigin: '50% 100%', duration: 0.12, stagger: 0.012, ease: 'back.out(2)' }, 0.04)
      .from($$('.fm-labels text:not(.fm-here):not(.fm-km)', row), { opacity: 0, duration: 0.14, stagger: 0.03 }, 0.1)
      .fromTo(road, { strokeDashoffset: 1 }, drawn(0.7), 0.16)
      .to(p, { t: 1, duration: 0.7, onUpdate: place }, 0.16)
      .fromTo(dot, { opacity: 0 }, { opacity: 1, duration: 0.04 }, 0.16)
      .to(dot, { opacity: 0, duration: 0.05 }, 0.85)
      .from($('.fm-km', row), { opacity: 0, duration: 0.1 }, 0.5)
      .from($('.fm-star', row), { scale: 0, rotate: -120, svgOrigin: HERE.join(' '), duration: 0.13, ease: 'back.out(2)' }, 0.84)
      .from($('.fm-here', row), { opacity: 0, duration: 0.1 }, 0.9);
    count(0.16, 0.7);
    place();
  }, { leave: () => sound.bowl(293.66, 0.16, 0.3) });

  return () => resets.forEach((fn) => fn());
}
