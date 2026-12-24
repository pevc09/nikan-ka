// Los tres datos del santuario: una habitación real, el jardín visto desde el aire y el mapa tallado en cal y barro
// (relieve y ruta reales desde la Ciudad de México; la placa se hace con herramientas/mapa.html).
import { BORDERS, ROADS, ROUTE, HERE } from './mapdata.js';

const { gsap } = window;
const NS = 'http://www.w3.org/2000/svg';
const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];
const h = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return parent ? parent.appendChild(n) : n; };
/** Grupo fijo que coloca una pieza; lo que se anima va dentro, con su origen en (0,0). */
const at = (parent, x, y, s = 1, r = 0) => h('g', { transform: `translate(${x} ${y}) rotate(${r}) scale(${s})` }, parent);

// ───────────── el mapa ─────────────
function buildMap(svg) {
  const art = $('.fm-art', svg);
  h('image', { class: 'fm-band', href: 'assets/tex/mapa.webp?v=11', width: 600, height: 440, preserveAspectRatio: 'xMidYMid slice' }, art);
  // Agua: Xochimilco y las lagunas de Zempoala.
  [[290, 143, 12, 4, -15], [156, 269, 3.5, 3.5, 0], [163, 275, 3, 3, 0]].forEach(([cx, cy, rx, ry, r]) => h('ellipse', { class: 'fm-land', cx, cy, rx, ry, fill: '#2F7076', stroke: '#F3E7CC', 'stroke-width': 0.7, transform: `rotate(${r} ${cx} ${cy})` }, art));
  // Límites estatales y carreteras principales.
  h('path', { class: 'fm-land', d: BORDERS, fill: 'none', stroke: '#4A3323', 'stroke-width': 1, 'stroke-dasharray': '5 2.5 1 2.5', 'stroke-linejoin': 'round', opacity: 0.4 }, art);
  h('path', { class: 'fm-land', d: ROADS, fill: 'none', stroke: '#5A3B26', 'stroke-width': 2.6, opacity: 0.28, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, art);
  h('path', { class: 'fm-land', d: ROADS, fill: 'none', stroke: '#FFF6E2', 'stroke-width': 1.3, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, art);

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

/** Dibuja la ruta sobre la placa: la del dato y la grande de «cómo llegar». */
export function buildFacts() {
  buildMap($('#fact-route svg'));
  buildMap($('#find svg'));
  const film = $('#fact-garden video');
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) new IntersectionObserver(([e]) => { if (e.isIntersecting) film.play().catch(() => {}); else film.pause(); }).observe(film);
}

/** Aparece la placa y un punto recorre la carretera hasta Nikan Ká. */
function travel(tl, row) {
  const road = $('.fm-route', row), dot = $('.fm-dot', row), len = road.getTotalLength(), p = { t: 0 };
  const place = () => { const pt = road.getPointAtLength(len * p.t); gsap.set(dot, { x: pt.x, y: pt.y }); };
  tl.from($$('.fm-band', row), { opacity: 0, duration: 0.2 }, 0)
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

/** Liga cada imagen y su número al scroll. Devuelve la función que restaura los números. */
export function animateFacts(sound) {
  const resets = [];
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

  // Las fotos se asientan mientras sube su número; la del jardín es un video de dron que solo corre a la vista.
  const settle = (tl, row, count) => { tl.fromTo($('img, video', row), { scale: 1.16 }, { scale: 1, duration: 1.1, ease: 'power2.out' }, 0); count(0, 0.8, 'power2.out'); };
  fact('#fact-rooms', settle, { enter: () => sound.knock(0.1) });
  fact('#fact-garden', settle, { enter: () => sound.drop() });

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
