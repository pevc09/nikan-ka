// La estancia que el visitante va armando mientras recorre la página: fechas, casas y experiencias.
// Vive en su navegador, viaja con la solicitud y se puede compartir en un enlace.
import { addDays, overlaps } from './content.js?v=17';

const KEY = 'nk-plan';
const FRESH = { arrival: '', departure: '', guests: 2, kind: 'Spiritual retreat', flexible: false, houses: [], items: [], event: '', meals: true };
/**
 * Los tres edificios y cuántas habitaciones tiene cada uno (dos huéspedes por habitación).
 * El edificio Aire se llamaba Fuego: conserva el id «fuego» para que valgan las solicitudes, fechas y tarifas ya guardadas.
 * El Fuego nuevo, en obra, lleva el id «nuevo» en la página y se suma aquí cuando abra.
 */
export const HOUSES = [{ id: 'fuego', el: 'air', rooms: 2 }, { id: 'tierra', el: 'earth', rooms: 2 }, { id: 'agua', el: 'water', rooms: 4 }];
export const capacity = (houses) => HOUSES.filter((h) => !houses.length || houses.includes(h.id)).reduce((n, h) => n + h.rooms * 2, 0);
export const MAX_PER_DAY = 6;
/** Las comidas incluidas en la estancia: salen solas en el itinerario, salvo que el grupo prefiera organizar las suyas. */
export const MEALS = [
  { id: 'meal:breakfast', at: '09:00', en: 'Breakfast', es: 'Desayuno', img: 'assets/img/dining-table.webp' },
  { id: 'meal:lunch', at: '14:00', en: 'Lunch', es: 'Almuerzo', img: 'assets/img/chef-plating.webp' },
  { id: 'meal:dinner', at: '20:00', en: 'Dinner', es: 'Cena', img: 'assets/img/dining-long.webp' },
];
export const isMeal = (i) => i.id.startsWith('meal:');

export const plan = { ...FRESH };
const subs = new Set();
/** Avisa a quien pinte la estancia cada vez que cambia. */
export const onPlan = (fn) => { subs.add(fn); };
export function setPlan(patch) {
  Object.assign(plan, patch);
  try { localStorage.setItem(KEY, JSON.stringify(plan)); } catch { /* sin almacenamiento: dura lo que la visita */ }
  subs.forEach((fn) => fn(plan));
}
export const clearPlan = () => setPlan({ ...FRESH, houses: [], items: [] });
export const nightsOf = (p = plan) => (p.arrival && p.departure ? Math.round((new Date(`${p.departure}T12:00`) - new Date(`${p.arrival}T12:00`)) / 864e5) : 0);
/** Días que se pueden planear: sin fechas, uno; con fechas, de la llegada a la salida. */
export const daysOf = (p = plan) => Math.min(15, nightsOf(p) + 1);
export const dayDate = (i, p = plan) => (p.arrival ? addDays(p.arrival, i) : '');

export const toMin = (s) => { const [h, m] = String(s).split(':').map(Number); return h * 60 + (m || 0); };
export const toTime = (n) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;

/** Reparte las experiencias entre los días y les da aire: cada una a su mejor hora, con hora y media entre dos. */
export function arrange(items, days, bestOf) {
  const load = Array.from({ length: days }, () => []);
  const last = days - 1;
  const fits = (d, at) => days === 1 || (d === 0 ? at >= 15 * 60 : d === last ? at <= 11 * 60 : true);
  const out = [...items].map((it) => ({ ...it, best: toMin(bestOf(it.id) || '10:00') })).sort((a, b) => a.best - b.best).map((it) => {
    const free = load.map((_, d) => d).filter((d) => fits(d, it.best));
    const pool = free.length ? free : [it.best > 780 ? 0 : last];
    const day = pool.reduce((best, d) => (load[d].length < load[best].length ? d : best), pool[0]);
    load[day].push(it);
    return Object.assign(it, { day });
  });
  load.forEach(space);
  return out.map(({ id, day, at }) => ({ id, day, at }));
}
/** Coloca las experiencias de un día sin que se encimen. */
function space(list) {
  list.sort((a, b) => a.best - b.best);
  let prev = 0;
  list.forEach((it) => { const at = Math.max(it.best, prev + 90); it.at = toTime(Math.min(at, 22 * 60 + 30)); prev = at; });
  // Si el día se llenó hasta la noche, se recorre hacia atrás.
  let next = 24 * 60;
  for (const it of [...list].reverse()) { const at = Math.min(toMin(it.at), next - 90); it.at = toTime(Math.max(6 * 60, at)); next = at; }
}
/** Hora libre más cercana a la mejor hora de una experiencia, en un día dado. */
export function freeTime(items, day, best) {
  const busy = items.filter((x) => x.day === day).map((x) => toMin(x.at)), want = toMin(best || '10:00');
  for (let d = 0; d <= 900; d += 30) for (const at of [want + d, want - d]) if (at >= 360 && at <= 1350 && busy.every((b) => Math.abs(b - at) >= 90)) return toTime(at);
  return toTime(want);
}

/** Las comidas de un día, sin encimarse con las experiencias. Al llegar (por la tarde) toca la cena; al salir, el desayuno. */
export function mealsOf(day, p = plan) {
  if (!p.meals) return [];
  const days = daysOf(p), busy = p.items.filter((i) => i.day === day).map((i) => toMin(i.at));
  const table = p.items.some((i) => i.day === day && i.id === 'spaces:o4'); // la cena en el comedor ya es la cena de ese día
  const list = (days === 1 ? MEALS : day === 0 ? MEALS.slice(2) : day === days - 1 ? MEALS.slice(0, 1) : MEALS).filter((m) => !(table && m.id === 'meal:dinner'));
  return list.map((m) => {
    const want = toMin(m.at), near = [0, 30, -30, 60, -60, 90, -90].map((d) => want + d);
    const gap = (at) => Math.min(999, ...busy.map((b) => Math.abs(b - at)));
    const at = near.find((x) => gap(x) >= 60) ?? near.reduce((a, b) => (gap(b) > gap(a) ? b : a));
    return { ...m, day, at: toTime(at) };
  });
}

// ───────── disponibilidad por casa ─────────
/** Una fecha ocupada sin casas aparta el santuario entero. */
const hits = (b, houses) => !b.houses?.length || !houses.length || b.houses.some((h) => houses.includes(h));
/** Primera ocupación que choca con esas fechas y casas (sin casas: el santuario completo). */
export const clashOf = (busy, from, to, houses = []) => busy.find((b) => overlaps(b, { from, to }) && hits(b, houses));
export const freeHouses = (busy, from, to) => HOUSES.map((h) => h.id).filter((id) => !clashOf(busy, from, to, [id]));
/** 'free', 'some' (queda alguna casa) o 'busy' para la noche de ese día. */
export function nightState(busy, day) {
  const n = freeHouses(busy, day, addDays(day, 1)).length;
  return n === HOUSES.length ? 'free' : n ? 'some' : 'busy';
}

// ───────── cuentas ─────────
/** Costo estimado con las tarifas del panel; null si falta la tarifa de lo que se pide. */
export function estimate(p, rates) {
  const nights = nightsOf(p);
  if (!rates || !nights) return null;
  const whole = !p.houses.length, lines = [];
  const night = whole ? +rates.whole || HOUSES.reduce((n, h) => n + (+rates[h.id] || 0), 0) * (HOUSES.every((h) => +rates[h.id]) ? 1 : 0) : p.houses.reduce((n, id) => n + (+rates[id] || 0), 0);
  if (!night || p.houses.some((id) => !+rates[id])) return null;
  lines.push({ key: 'stay', qty: nights, unit: night, total: night * nights });
  let open = 0; // experiencias sin precio publicado: se cotizan aparte
  for (const it of p.items) {
    if (isMeal(it)) continue; // ya van en la estancia
    const x = rates.extras?.[it.id];
    if (!x || !+x.price) { open++; continue; }
    const qty = x.per === 'group' ? 1 : p.guests;
    lines.push({ key: it.id, qty, unit: +x.price, total: +x.price * qty });
  }
  return { lines, open, total: lines.reduce((n, l) => n + l.total, 0), currency: rates.currency || 'USD' };
}
export const money = (n, currency = 'USD', locale = 'en-US') => new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: n % 1 ? 2 : 0 }).format(n);

// ───────── compartir ─────────
const b64 = { enc: (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), dec: (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))) };
/** El enlace lleva solo la estancia, nunca nombre ni correo. */
export function planLink() {
  const { arrival, departure, guests, kind, houses, items, meals } = plan;
  return `${location.origin}${location.pathname}#plan=${b64.enc(JSON.stringify([arrival, departure, guests, kind, houses, items.map((i) => [i.id, i.day, i.at]), meals ? 1 : 0]))}`;
}
const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(+new Date(s));
/** Deja pasar solo lo que tiene la forma esperada: el enlace o lo guardado pueden venir de cualquier sitio. */
function clean(p) {
  const dates = isDay(p.arrival) && isDay(p.departure) && p.departure > p.arrival;
  return {
    arrival: dates ? p.arrival : '', departure: dates ? p.departure : '', guests: Math.min(capacity([]), Math.max(1, Math.round(+p.guests) || 2)),
    kind: String(p.kind || FRESH.kind).slice(0, 80), flexible: !!p.flexible, meals: p.meals !== false && p.meals !== 0, event: String(p.event || '').slice(0, 24),
    houses: HOUSES.map((h) => h.id).filter((id) => Array.isArray(p.houses) && p.houses.includes(id)),
    items: (Array.isArray(p.items) ? p.items : []).filter((i) => i && /^[a-z]+:\w{1,20}$/.test(i.id)).slice(0, 40).map((i) => ({ id: i.id, day: Math.min(14, Math.max(0, i.day | 0)), at: /^\d{2}:\d{2}$/.test(i.at) ? i.at : '10:00' })),
  };
}
/** Recupera la estancia del enlace compartido o de la última visita. Devuelve true si llegó por enlace. */
export function restorePlan(today, known) {
  let saved = null, shared = false;
  const m = /^#plan=([\w-]+)$/.exec(location.hash);
  if (m) {
    try { const [arrival, departure, guests, kind, houses, items, meals] = JSON.parse(b64.dec(m[1])); saved = { arrival, departure, guests, kind, houses, meals, items: items.map(([id, day, at]) => ({ id, day, at })) }; shared = true; } catch { /* enlace cortado o alterado */ }
  }
  if (!saved) try { saved = JSON.parse(localStorage.getItem(KEY)); } catch { /* nada guardado */ }
  if (!saved || typeof saved !== 'object') return false;
  const p = clean(saved);
  if (p.arrival && p.arrival < today) p.arrival = p.departure = '';
  p.items = p.items.filter((i) => known(i.id)); // el panel pudo retirar alguna experiencia
  const last = daysOf(p) - 1;
  p.items.forEach((i) => { i.day = Math.min(i.day, last); });
  setPlan(p);
  return shared;
}

// ───────── archivo para el calendario del teléfono ─────────
const esc = (s) => String(s).replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
/** Texto .ics con la estancia (día completo) y, si se piden, cada experiencia a su hora. */
export function icsOf({ id, arrival, departure, title, place, items = [] }) {
  const stamp = new Date().toISOString().replace(/[-:]|\.\d{3}/g, ''), d = (s) => s.replace(/-/g, '');
  const ev = (uid, body) => ['BEGIN:VEVENT', `UID:${uid}@nikan-ka.com`, `DTSTAMP:${stamp}`, ...body, `LOCATION:${esc(place)}`, 'END:VEVENT'];
  const utc = (day, at, plus = 0) => new Date(+new Date(`${day}T${at}:00-06:00`) + plus * 6e4).toISOString().replace(/[-:]|\.\d{3}/g, '');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Nikan Ka//Stay//EN', 'CALSCALE:GREGORIAN',
    ...ev(id, [`DTSTART;VALUE=DATE:${d(arrival)}`, `DTEND;VALUE=DATE:${d(departure)}`, `SUMMARY:${esc(title)}`]),
    ...items.flatMap((it, i) => ev(`${id}-${i}`, [`DTSTART:${utc(it.date, it.at)}`, `DTEND:${utc(it.date, it.at, 60)}`, `SUMMARY:${esc(it.name)}`])),
    'END:VCALENDAR'].join('\r\n');
}
export function download(name, text, type = 'text/plain') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

