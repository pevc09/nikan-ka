// Los tres datos del santuario: una habitación real, el jardín en 3D visto desde arriba y la ruta desde la Ciudad de México
// sobre un mapa de carreteras (datos de OpenStreetMap; el fondo se hace con herramientas/mapa.mjs).
import { ROUTE, FROM, HERE } from './mapdata.js?v=18';
import { initGarden } from './garden.js?v=18';

const { gsap } = window;
const NS = 'http://www.w3.org/2000/svg';
const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];
const h = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return parent ? parent.appendChild(n) : n; };

// ───────────── el mapa ─────────────
function buildMap(svg) {
  const art = $('.fm-art', svg);
  h('image', { class: 'fm-band', href: 'assets/tex/mapa.webp?v=18', width: 1364, height: 1000, preserveAspectRatio: 'none' }, art);
  const road = { d: ROUTE, fill: 'none', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' };
  h('path', { ...road, stroke: '#FFFFFF', 'stroke-width': 17 }, art);
  h('path', { ...road, stroke: '#0C858A', 'stroke-width': 3, 'stroke-dasharray': '1 9', opacity: 0.8 }, art);
  h('path', { ...road, class: 'draw fm-route', pathLength: 1, stroke: '#05616D', 'stroke-width': 10 }, art); // el trazo lo dibuja el scroll
  // Ciudades de paso y el punto de salida.
  [[598, 800], [796, 734], [980, 946], [664, 392]].forEach(([cx, cy]) => h('circle', { class: 'fm-land', cx, cy, r: 6, fill: '#1E120D', stroke: '#FFFFFF', 'stroke-width': 3 }, art));
  h('circle', { cx: FROM[0], cy: FROM[1], r: 15, fill: '#FFFFFF', stroke: '#1E120D', 'stroke-width': 6 }, art);
  h('circle', { cx: FROM[0], cy: FROM[1], r: 5, fill: '#1E120D' }, art);
  const dot = h('g', { class: 'fm-dot' }, art);
  h('circle', { r: 26, fill: '#E99E59', opacity: 0.35 }, dot);
  h('circle', { r: 12, fill: '#B96609', stroke: '#FFFFFF', 'stroke-width': 4 }, dot);
  const star = h('g', { class: 'fm-star' }, art);
  h('circle', { cx: HERE[0], cy: HERE[1], r: 43, fill: '#B96609', stroke: '#FFFFFF', 'stroke-width': 5 }, star);
  h('use', { href: '#star' }, h('svg', { x: HERE[0] - 34, y: HERE[1] - 34, width: 68, height: 68, viewBox: '0 0 200 200' }, star));
}

let garden = null;
/** Dibuja la ruta: la del dato y la grande de «cómo llegar». */
export function buildFacts() {
  buildMap($('#fact-route svg'));
  buildMap($('#find svg'));
  garden = initGarden($('#garden'));
  if (new URLSearchParams(location.search).has('pruebas')) window.__garden = garden;
  dissolve($('#fact-rooms .fact__fade'));
}

/** Las ocho recámaras pasan solas, disolviéndose una en otra, mientras la tarjeta está a la vista. */
const BEDS = ['agua-bed', 'fuego-bed', 'tlaloc-bed', 'tierra-bed', 'cipactli-bed', 'fuego-bed2', 'agua-bed2', 'tierra-bed2'];
function dissolve(box) {
  if (!box || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const pics = [$('img', box)];
  let at = 0, timer = 0;
  const pic = (i) => { if (!pics[i]) { const im = new Image(); im.alt = ''; im.src = `assets/img/${BEDS[i]}.webp`; box.append(im); pics[i] = im; } return pics[i]; };
  const next = async () => {
    const i = (at + 1) % BEDS.length, im = pic(i);
    try { await im.decode(); } catch { return; }
    pics[at].classList.remove('is-on'); im.classList.add('is-on'); at = i;
    pic((i + 1) % BEDS.length);
  };
  new IntersectionObserver(([e]) => { clearInterval(timer); if (e.isIntersecting) { pic(1); timer = setInterval(next, 3000); } }).observe(box);
}

/** Aparece el mapa y un punto recorre la carretera hasta Nikan Ká. */
function travel(tl, row) {
  const road = $('.fm-route', row), dot = $('.fm-dot', row), len = road.getTotalLength(), p = { t: 0 };
  const place = () => { const pt = road.getPointAtLength(len * p.t); gsap.set(dot, { x: pt.x, y: pt.y }); };
  tl.from($$('.fm-land', row), { opacity: 0, duration: 0.14, stagger: 0.02 }, 0.05)
    .from($$('.fm-labels text:not(.fm-here):not(.fm-km)', row), { opacity: 0, duration: 0.12, stagger: 0.02 }, 0.1)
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

  // Las fotos se asientan mientras sube su número; el jardín, además, levanta su relieve.
  const settle = (tl, row, count) => { tl.fromTo($('.fact__art', row), { scale: 1.16 }, { scale: 1, duration: 1.1, ease: 'power2.out' }, 0); count(0, 0.8, 'power2.out'); };
  fact('#fact-rooms', settle, { enter: () => sound.knock(0.1) });
  fact('#fact-garden', (tl, row, count) => { settle(tl, row, count); if (garden) tl.to(garden.rise, { v: 1, duration: 1.1, ease: 'power2.out' }, 0.1); }, { enter: () => sound.drop() });
  fact('#fact-route', (tl, row, count) => { travel(tl, row); count(0.2, 0.66); }, { leave: () => sound.bowl(293.66, 0.16, 0.3) });

  // El mapa grande, al final de la página, hace el mismo viaje cuando se llega a él.
  const find = $('#find .find__art');
  const trip = gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: find, start: 'top 72%', once: true }, onComplete: () => sound.bowl(293.66, 0.16, 0.3) });
  trip.timeScale(0.32);
  travel(trip, find);

  return () => resets.forEach((fn) => fn());
}
