// «Tu día»: una panorámica con fotos reales del santuario, del amanecer a la noche. El sol (o la luna, con su fase
// de esa noche) la recorre y cada experiencia se posa a su hora; al arrastrarla cambian la hora, la luz y el sonido.
import { sun, moonAge, moonPath, moonName } from './astro.js?v=19';
import { toMin, toTime } from './plan.js?v=19';
import { small } from './pics.js?v=19';
import { el, t, lang } from './lang.js?v=19';

const START = 5 * 60, END = 24 * 60;
/** Las fotos de la panorámica y la franja del día que cubre cada una (en % del ancho). */
const PICS = [['garden-chairs', 0, 27], ['tlaloc-pond', 18, 46], ['pool', 38, 70], ['pool-night', 62, 87], ['fire-night', 79, 100]];
export const clock = (min) => { const h = Math.floor(min / 60) % 24, m = String(min % 60).padStart(2, '0'); return `${h % 12 || 12}:${m} ${h < 12 ? 'am' : 'pm'}`; };
const x = (min) => ((Math.min(END, Math.max(START, min)) - START) / (END - START)) * 100;
const smooth = (a, b, v) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
/** Lo que se oye a cada hora. */
const heard = (min, s) => (min < s.rise + 90 ? { birds: 0.6, water: 0.15 } : min < s.set - 60 ? { birds: 0.3, water: 0.35, wind: 0.15 } : min < s.set + 60 ? { wind: 0.25, crickets: 0.25, birds: 0.1 } : { crickets: 0.45, fire: 0.3 });

/**
 * Dibuja el día. items: [{ at:'HH:MM', img, name }]. day: 'AAAA-MM-DD' (o el de hoy, si aún no hay fechas).
 * onpick(i): se tocó una experiencia. onmove(i, 'HH:MM'): se soltó en otra hora. sound: para que cada hora suene.
 */
export function dayArc({ day, items = [], onpick, onmove, label, sound, still = false }) {
  const s = sun(day), reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const NS = 'http://www.w3.org/2000/svg', svg = (tag, attrs, ...kids) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); n.append(...kids); return n; };
  const moon = svg('svg', { viewBox: '-30 -30 60 60', class: 'sky__moon', 'aria-hidden': 'true' }, svg('circle', { r: 25, fill: 'rgba(5,97,109,.55)' }), svg('path', { d: moonPath(moonAge(day), 25), fill: '#FEFAF3' }));
  const light = el('div', { class: 'sky__light' }), star = el('div', { class: 'sky__star', title: moonName(day)[lang === 'es' ? 1 : 0] }, el('i', { class: 'sky__sun' }), moon);
  const hourTag = el('output', { class: 'sky__hour' });
  const scene = el('div', { class: 'sky__scene' },
    PICS.map(([n, a, b]) => el('img', { src: small(`assets/img/${n}.webp`), alt: '', loading: 'lazy', draggable: false, style: `left:${a}%;width:${b - a}%;--in:${a ? 9 / (b - a) * 100 : 0}%;--out:${b < 100 ? 100 - 9 / (b - a) * 100 : 100}%` })),
    el('div', { class: 'sky__tint' }), light, star);
  const marks = [[s.rise, t('Sunrise', 'Amanecer')], [12 * 60, t('Noon', 'Mediodía')], [s.set, t('Sunset', 'Atardecer')], [22 * 60, t('Night', 'Noche')]];
  const strip = el('div', { class: 'sky__strip' }, scene, el('div', { class: 'sky__marks' }, marks.map(([m, name]) => el('span', { style: `left:${x(m).toFixed(2)}%` }, el('b', { text: name }), clock(m)))));
  const view = el('div', { class: 'sky__view', role: 'group', 'aria-label': label }, strip);
  const box = el('div', { class: `sky${still ? ' is-still' : ''}` }, view);

  /** Pone el sol (o la luna) a esa hora y con él la luz de la escena. */
  let now = 0;
  function shine(min) {
    now = min;
    const night = smooth(s.set - 5, s.set + 45, min) + (1 - smooth(s.rise - 40, s.rise + 5, min));
    const k = Math.max(0, Math.min(1, (min - s.rise) / (s.set - s.rise))), n = min > s.set ? (min - s.set) / (END + 120 - s.set) : 0;
    const up = night > 0.5 ? Math.sin(Math.PI * (0.18 + n * 0.6)) : Math.sin(Math.PI * Math.max(0.03, Math.min(0.97, k)));
    const low = 1 - up;
    box.style.setProperty('--x', `${x(min).toFixed(2)}%`); box.style.setProperty('--y', `${(64 - up * 50).toFixed(1)}%`);
    box.style.setProperty('--night', Math.min(1, night).toFixed(3)); box.style.setProperty('--low', (night > 0.5 ? 0 : low).toFixed(3));
    hourTag.textContent = clock(Math.round(min));
  }
  let mood = '';
  const hear = (min) => { const mix = heard(min, s), sig = JSON.stringify(mix); if (sound && sig !== mood) { mood = sig; sound.scene(mix); } };

  // ───── experiencias ─────
  const heights = [], placed = [];
  const lay = (all) => { const list = all.filter((it) => !it.meal); all.forEach((it, i) => { heights[i] = 0; }); // las que quedan muy juntas suben o bajan para no taparse
    placed.length = 0;
    list.map((it) => [toMin(it.at), all.indexOf(it)]).sort((a, b) => a[0] - b[0]).forEach(([m, i]) => { const near = placed.filter((p) => m - p[0] < 105).map((p) => p[1]); const lane = [1, 0, 2].find((l) => !near.includes(l)) ?? 1; placed.push([m, lane]); heights[i] = lane; });
  };
  lay(items);
  const dots = items.map((it, i) => {
    const tag = el('time', { text: clock(toMin(it.at)) });
    const b = el('button', { type: 'button', class: `sky__item${it.meal ? ' is-meal' : ''}`, style: `left:${x(toMin(it.at)).toFixed(2)}%;--lane:${heights[i]};--i:${i}`, 'aria-label': `${clock(toMin(it.at))}, ${it.name}${onmove ? t('. Use the arrow keys to change the time', '. Usa las flechas para cambiar la hora') : ''}` },
      el('span', { class: 'sky__pic' }, el('img', { src: it.img, alt: '', draggable: false })), el('span', { class: 'sky__name' }, tag, it.name));
    b.addEventListener('pointerenter', () => { if (!run) glide(toMin(b.__at || it.at)); });
    b.addEventListener('focus', () => { if (!run) glide(toMin(b.__at || it.at)); });
    if (!onmove || it.meal) return b;
    const put = (min) => { const m = Math.max(6 * 60, Math.min(22 * 60 + 30, Math.round(min / 15) * 15)); if (toTime(m) !== (b.__at || it.at)) sound?.knock(0.03); b.__at = toTime(m); b.style.left = `${x(m)}%`; tag.textContent = clock(m); shine(m); hear(m); };
    let grab = null;
    b.addEventListener('pointerdown', (e) => { if (e.button) return; grab = { x: e.clientX, y: e.clientY, m: toMin(b.__at || it.at), moved: false }; cancelAnimationFrame(anim); if (e.pointerType !== 'touch') b.setPointerCapture(e.pointerId); });
    b.addEventListener('pointermove', (e) => {
      if (!grab) return;
      const dx = e.clientX - grab.x;
      if (!grab.moved) { if (Math.abs(dx) < 6) return; grab.moved = true; b.classList.add('is-held'); b.setPointerCapture(e.pointerId); }
      put(grab.m + (dx / strip.offsetWidth) * (END - START));
    });
    const drop = () => { if (!grab) return; const { moved } = grab; grab = null; b.classList.remove('is-held'); if (moved) { b.__skip = true; setTimeout(() => { b.__skip = false; }, 60); if (b.__at !== it.at) onmove(i, b.__at); } };
    b.addEventListener('pointerup', drop); b.addEventListener('pointercancel', drop);
    b.addEventListener('keydown', (e) => { const d = { ArrowLeft: -15, ArrowRight: 15 }[e.key]; if (!d) return; e.preventDefault(); put(toMin(b.__at || it.at) + d); clearTimeout(b.__t); b.__t = setTimeout(() => b.__at !== it.at && onmove(i, b.__at), 700); });
    b.addEventListener('click', () => { if (!b.__skip) onpick?.(i); });
    return b;
  });
  strip.append(...dots);

  // ───── movimiento del sol ─────
  let anim = 0, run = false;
  function glide(to, ms = 700) {
    cancelAnimationFrame(anim);
    if (reduce) return shine(to);
    const from = now, t0 = performance.now();
    const step = (n) => { const k = Math.min(1, (n - t0) / ms); shine(from + (to - from) * (1 - (1 - k) ** 3)); if (k < 1 && box.isConnected) anim = requestAnimationFrame(step); };
    anim = requestAnimationFrame(step);
  }
  /** «Ver mi día completo»: el sol recorre el día y cada experiencia se presenta a su hora. */
  const order = items.map((it, i) => [toMin(it.at), i]).sort((a, b) => a[0] - b[0]);
  const follow = (min) => { if (view.scrollWidth > view.clientWidth + 4) view.scrollLeft = (x(min) / 100) * strip.offsetWidth - view.clientWidth / 2; };
  function stop() { run = false; cancelAnimationFrame(anim); box.classList.remove('is-playing'); dots.forEach((d) => d.classList.remove('is-now', 'is-past')); if (play) play.textContent = playText; mood = ''; }
  function start() {
    run = true; box.classList.add('is-playing'); play.textContent = t('Stop', 'Detener');
    // el sol corre entre una experiencia y otra, y se detiene un momento en cada una
    const legs = []; let clockAt = 0, m = s.rise - 20;
    for (const [when, i] of order) { const d = Math.max(500, (when - m) * 5.5); legs.push([clockAt, clockAt + d, m, when, -1]); clockAt += d; legs.push([clockAt, clockAt + 1700, when, when, i]); clockAt += 1700; m = when; }
    legs.push([clockAt, clockAt + Math.max(900, (END - 30 - m) * 5.5), m, END - 30, -1]);
    const t0 = performance.now(); let seen = -2;
    shine(s.rise - 20); follow(s.rise - 20);
    const step = (n) => {
      if (!run || !box.isConnected) return;
      const e = n - t0, leg = legs.find((l) => e < l[1]);
      if (!leg) return stop();
      const k = Math.max(0, (e - leg[0]) / (leg[1] - leg[0])), min = leg[2] + (leg[3] - leg[2]) * (k * k * (3 - 2 * k));
      shine(min); follow(min); hear(min);
      if (leg[4] !== seen) { seen = leg[4]; dots.forEach((d, i) => { d.classList.toggle('is-now', i === seen); if (i === seen) d.classList.add('is-past'); }); if (seen >= 0) sound?.bowl(196 * [1, 1.125, 1.25, 1.5, 1.667, 2][order.findIndex((o) => o[1] === seen) % 6], 0.26); }
      anim = requestAnimationFrame(step);
    };
    anim = requestAnimationFrame(step);
  }
  const playText = t('See my full day', 'Ver mi día completo');
  const play = onmove && items.filter((i) => !i.meal).length > 1 && !reduce ? el('button', { type: 'button', class: 'btn sky__play', onclick: () => (run ? stop() : start()), text: playText }) : null;
  scene.append(hourTag);
  if (play) box.append(play);
  view.addEventListener('pointerdown', (e) => { if (run && !e.target.closest('.sky__play')) stop(); });

  const first = order.length ? order[Math.floor((order.length - 1) / 2)][0] : Math.round((s.rise + s.set) / 2) - 90;
  shine(first);
  requestAnimationFrame(() => follow(order.length ? order[0][0] + 60 : first)); // en el teléfono abre donde empieza el día
  return box;
}
