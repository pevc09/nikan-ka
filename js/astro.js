// El cielo sobre Nikan Ká: amanecer, atardecer y luna, calculados aquí mismo, sin pedir nada a otro servicio.
// Sol: ecuaciones de la NOAA (error de un par de minutos). Lunas: Meeus, «Astronomical Algorithms», cap. 49.
const LAT = 18.8814, LON = -99.1776, TZ = 'America/Mexico_City';
const rad = Math.PI / 180, DAY = 864e5;

const parts = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
/** Fecha y hora en el santuario: { day: 'AAAA-MM-DD', min: minutos desde medianoche }. */
export function here(date = new Date()) {
  const p = Object.fromEntries(parts.formatToParts(date).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute };
}

/** Amanecer y atardecer de un día, en minutos desde medianoche, hora del centro de México. */
export function sun(day) {
  const [y, m, d] = day.split('-').map(Number);
  const n = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / DAY);
  const g = (2 * Math.PI / 365) * n;
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const ha = Math.acos(Math.cos(90.833 * rad) / (Math.cos(LAT * rad) * Math.cos(dec)) - Math.tan(LAT * rad) * Math.tan(dec)) / rad;
  const noon = 720 - 4 * LON - eq - 360; // UTC-6 todo el año: México ya no cambia de horario
  return { rise: Math.round(noon - 4 * ha), set: Math.round(noon + 4 * ha) };
}

/** Instante de la luna nueva (k entero) o llena (k + 0.5). */
function phase(k) {
  const T = k / 1236.85, E = 1 - 0.002516 * T - 0.0000074 * T * T;
  const M = (2.5534 + 29.1053567 * k) * rad, Mp = (201.5643 + 385.81693528 * k + 0.0107582 * T * T) * rad;
  const F = (160.7108 + 390.67050284 * k - 0.0016118 * T * T) * rad, O = (124.7746 - 1.56375588 * k) * rad;
  const s = Math.sin, full = k % 1 !== 0;
  const c = full
    ? -0.40614 * s(Mp) + 0.17302 * E * s(M) + 0.01614 * s(2 * Mp) + 0.01043 * s(2 * F) + 0.00734 * E * s(Mp - M) - 0.00515 * E * s(Mp + M) + 0.00209 * E * E * s(2 * M) - 0.00111 * s(Mp - 2 * F)
    : -0.4072 * s(Mp) + 0.17241 * E * s(M) + 0.01608 * s(2 * Mp) + 0.01039 * s(2 * F) + 0.00739 * E * s(Mp - M) - 0.00514 * E * s(Mp + M) + 0.00208 * E * E * s(2 * M) - 0.00111 * s(Mp - 2 * F);
  const jde = 2451550.09766 + 29.530588861 * k + 0.00015437 * T * T + c - 0.00017 * s(O);
  return new Date((jde - 2440587.5) * DAY - 69000); // 69 s: diferencia entre el tiempo dinámico y el UTC
}
const near = (date) => Math.floor((date.getUTCFullYear() + (date.getUTCMonth() + 0.5) / 12 - 2000) * 12.3685);

const cache = new Map();
/** 'full', 'new' o '' según la luna que toque ese día en el santuario. */
export function moonEvent(day) {
  const ym = day.slice(0, 7);
  if (!cache.has(ym)) {
    const k0 = near(new Date(`${ym}-15T12:00Z`)), found = {};
    for (let k = k0 - 2; k <= k0 + 2; k++) { found[here(phase(k)).day] = 'new'; found[here(phase(k + 0.5)).day] = 'full'; }
    cache.set(ym, found);
  }
  return cache.get(ym)[day] || '';
}
/** Edad de la luna de 0 a 1 (0 nueva, 0.5 llena) al anochecer de ese día. */
export function moonAge(day) {
  const at = new Date(`${day}T21:00:00-06:00`);
  let k = near(at) + 2;
  while (phase(k) > at) k--;
  const a = phase(k), f = phase(k + 0.5), b = phase(k + 1);
  return at < f ? 0.5 * (at - a) / (f - a) : 0.5 + 0.5 * (at - f) / (b - f);
}
const NAMES = [['New moon', 'Luna nueva'], ['Waxing crescent', 'Luna creciente'], ['First quarter', 'Cuarto creciente'], ['Waxing gibbous', 'Gibosa creciente'], ['Full moon', 'Luna llena'], ['Waning gibbous', 'Gibosa menguante'], ['Last quarter', 'Cuarto menguante'], ['Waning crescent', 'Luna menguante']];
/** Nombre de la luna de ese día: [inglés, español]. Nueva y llena solo el día exacto. */
export function moonName(day) {
  const ev = moonEvent(day);
  if (ev) return NAMES[ev === 'full' ? 4 : 0];
  const a = moonAge(day), i = Math.abs(a - 0.25) < 0.02 ? 2 : Math.abs(a - 0.75) < 0.02 ? 6 : a < 0.25 ? 1 : a < 0.5 ? 3 : a < 0.75 ? 5 : 7;
  return NAMES[i];
}
/** Trazo de la parte iluminada de la luna (hemisferio norte), con centro en 0,0. */
export function moonPath(age, r) {
  const w = Math.cos(2 * Math.PI * age) * r, right = age < 0.5;
  return `M0 ${-r}A${r} ${r} 0 0 ${right ? 1 : 0} 0 ${r}A${Math.abs(w).toFixed(2)} ${r} 0 0 ${(w > 0) === right ? 0 : 1} 0 ${-r}Z`;
}
