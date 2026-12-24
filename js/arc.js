// El arco del día: del amanecer (izquierda) a la noche (derecha). Cada experiencia se posa a su hora.
import { sun, moonAge, moonPath, moonName } from './astro.js?v=12';
import { toMin } from './plan.js?v=12';
import { t, lang } from './lang.js?v=12';

const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs = {}, ...kids) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); n.append(...kids); return n; };
const START = 5 * 60, END = 24 * 60, W = 1000, R = 420, CX = W / 2, CY = 478;
const at = (min, r = R) => { const a = Math.PI * (1 - (Math.min(END, Math.max(START, min)) - START) / (END - START)); return [CX + Math.cos(a) * r * 1.06, CY - Math.sin(a) * r]; };
export const clock = (min) => { const h = Math.floor(min / 60) % 24, m = String(min % 60).padStart(2, '0'); return `${h % 12 || 12}:${m} ${h < 12 ? 'am' : 'pm'}`; };

let n = 0;
/**
 * Dibuja el día. items: [{ at:'HH:MM', img, name }]. day: 'AAAA-MM-DD' (o el de hoy, si aún no hay fechas).
 * onpick(i) se llama al tocar una experiencia.
 */
export function dayArc({ day, items = [], onpick, label }) {
  const id = `arc${++n}`, { rise, set } = sun(day);
  const svg = s('svg', { viewBox: `0 0 ${W} 520`, class: 'arc', role: 'img', 'aria-label': label });
  const x = (min) => ((at(min)[0] - (CX - R * 1.06)) / (R * 2.12) * 100).toFixed(1) + '%';
  const grad = s('linearGradient', { id: `${id}g`, x1: 0, x2: 1 });
  [['0%', '#27424F'], [x(rise - 25), '#6E6C74'], [x(rise + 20), '#F2B27E'], [x(rise + 110), '#F4D9A0'], [x(12.5 * 60), '#F7E8BE'], [x(set - 110), '#F2C988'], [x(set), '#E8854F'], [x(set + 55), '#6B4A63'], [x(set + 130), '#1D3947'], ['100%', '#0D222B']].forEach(([o, c]) => grad.append(s('stop', { offset: o, 'stop-color': c })));
  svg.append(s('defs', {}, grad));
  const [x0, y0] = at(START), [x1, y1] = at(END);
  const dome = `M${x0} ${y0}A${R * 1.06} ${R} 0 0 1 ${x1} ${y1}`;
  svg.append(s('path', { d: `${dome}Z`, fill: `url(#${id}g)`, class: 'arc__sky' }));
  // estrellas, solo del lado de la noche
  for (let i = 0; i < 26; i++) {
    const m = set + 70 + ((i * 47) % (END - set - 80)), [px, py] = at(m, R * (0.3 + ((i * 29) % 60) / 100));
    if (px > at(set + 60)[0]) svg.append(s('circle', { cx: px, cy: py, r: 1.2 + (i % 3) * 0.6, fill: '#F3EFE0', opacity: 0.35 + (i % 4) * 0.14 }));
  }
  // la luna de esa noche, con su fase real
  const [mx, my] = at(set + (END - set) * 0.52, R * 0.55), age = moonAge(day);
  svg.append(s('g', { transform: `translate(${mx} ${my})` }, s('circle', { r: 25, fill: '#26424D' }), s('path', { d: moonPath(age, 25), fill: '#F6EDD0' }), s('title', {}, moonName(day)[lang === 'es' ? 1 : 0])));
  const sunAt = items.length ? toMin(items[Math.floor((items.length - 1) / 2)].at) : 12 * 60 + 30;
  const [sx, sy] = at(Math.min(set - 60, Math.max(rise + 60, sunAt)), R * 0.55);
  const rays = s('g', { transform: `translate(${sx} ${sy})`, class: 'arc__sun' }, s('circle', { r: 27, fill: '#C9703A' }));
  for (let i = 0; i < 16; i++) rays.append(s('path', { d: i % 2 ? 'M-4 -33L0 -44L4 -33Z' : 'M-5 -33L0 -56L5 -33Z', fill: '#C9703A', transform: `rotate(${i * 22.5})` }));
  svg.append(rays);
  svg.append(s('path', { d: dome, fill: 'none', class: 'arc__line' }), s('path', { d: `M10 ${CY}H${W - 10}`, class: 'arc__line' }));
  for (const [m, lab] of [[rise, t('Sunrise', 'Amanecer')], [set, t('Sunset', 'Atardecer')]]) {
    const [ax, ay] = at(m, R - 11), [bx, by] = at(m, R + 11);
    svg.append(s('path', { d: `M${ax} ${ay}L${bx} ${by}`, class: 'arc__line' }));
    // Las horas van bajo el horizonte: sobre el arco las taparían las fotos.
    const left = m < 720;
    svg.append(s('text', { x: left ? x0 : x1, y: CY + 32, 'text-anchor': left ? 'start' : 'end', class: 'arc__t' }, `${lab} ${clock(m)}`));
  }
  items.forEach((it, i) => {
    const [cx, cy] = at(toMin(it.at)), clip = `${id}c${i}`;
    svg.firstChild.append(s('clipPath', { id: clip }, s('circle', { r: 38 })));
    const im = s('image', { href: it.img, x: -38, y: -38, width: 76, height: 76, preserveAspectRatio: 'xMidYMid slice', 'clip-path': `url(#${clip})` });
    const g = s('g', { transform: `translate(${cx} ${cy})`, class: 'arc__item' }, s('g', { class: 'arc__pop', style: `animation-delay:${i * 70}ms` }, s('circle', { r: 41, class: 'arc__ring' }), im), s('title', {}, `${clock(toMin(it.at))}, ${it.name}`));
    if (onpick) g.addEventListener('click', () => onpick(i));
    svg.append(g);
  });
  return svg;
}
