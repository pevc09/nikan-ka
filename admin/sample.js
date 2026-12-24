// Datos de muestra para enseñar el panel. Solo en modo demostración y siempre marcados como «Sample».
import { seedDemo, uid, newKey, codeOf } from '../js/store.js?v=11';
import { addDays, today } from '../js/content.js?v=11';

const X = { yoga: ['practices:o0', 'Outdoor yoga', 'Yoga al aire libre', 'svc-yoga', '07:00'], watsu: ['practices:o2', 'Watsu, water therapy', 'Watsu, terapia en el agua', 'svc-watsu', '15:00'], sound: ['practices:o3', 'Sound bath meditation', 'Meditación con baño de sonido', 'svc-soundbath', '20:00'], cook: ['practices:o8', 'Cooking and dining', 'Cocina y mesa', 'svc-cooking', '12:30'], walk: ['practices:o9', 'Garden walks', 'Caminatas por el jardín', 'svc-walks', '08:30'], temazcal: ['spaces:o2', 'Traditional Aztec temazcal', 'Temazcal azteca tradicional', 'space-temazcal', '17:30'], fire: ['spaces:o5', 'Fire pit', 'Fogata íntima', 'space-firepit', '21:30'] };
export function seed() {
  const t = today(), ago = (n) => `${addDays(t, -n)}T16:20:00.000Z`;
  const q = (name, type, days, inDays, nights, guests, kind, houses, picks, message, more = {}) => {
    const key = newKey(), arrival = inDays === null ? '' : addDays(t, inDays);
    return { id: uid(), key, code: codeOf(key), type, name: `${name} (Sample)`, email: 'sample@example.com', phone: '', lang: 'en', at: ago(days), arrival, departure: arrival && addDays(arrival, nights), guests, kind, houses, flexible: false, message, status: 'new', note: '', thread: [], log: [],
      items: picks.map((k, i) => ({ id: X[k][0], day: Math.min(nights, Math.floor(i / 2) + (+X[k][4].slice(0, 2) < 15 ? 1 : 0)), at: X[k][4], name: { en: X[k][1], es: X[k][2] }, img: `assets/img/${X[k][3]}.webp` })), ...more };
  };
  const list = [
    q('Yoga group', 'stay', 0, 34, 4, 14, 'Spiritual retreat', [], ['temazcal', 'yoga', 'sound', 'walk'], 'We are a yoga group looking for four nights with meals. Are these dates free?'),
    q('Family Ortega', 'stay', 2, 20, 3, 6, 'Family reunion', ['agua'], ['watsu', 'cook', 'fire'], 'Somos seis, dos niños. ¿Hay cunas?', { lang: 'es' }),
    q('Curious visitor', 'question', 3, null, 0, 1, '', [], [], 'Do you host day visits without staying the night?'),
    q('Design team', 'stay', 16, 9, 3, 8, 'Corporate retreat', ['tierra', 'fuego'], ['yoga', 'cook', 'walk'], 'A quiet place to plan our year.', { status: 'confirmed' }),
    q('Ceramics workshop', 'stay', 41, 52, 5, 10, 'Creative workshop', [], ['cook', 'sound', 'walk'], 'We would bring our own clay.', { status: 'replied' }),
    q('Breathwork circle', 'stay', 44, -20, 3, 12, 'Spiritual retreat', [], ['temazcal', 'sound', 'yoga'], '', { status: 'confirmed' }),
    q('Two friends', 'stay', 75, 80, 2, 2, 'Time to rest', ['fuego'], ['watsu', 'walk'], '', { status: 'declined' }),
    q('Reading club', 'stay', 104, 63, 4, 9, 'Something else', [], ['walk', 'fire', 'cook'], '', { status: 'confirmed' }),
  ];
  const booked = (x) => ({ id: uid(), from: x.arrival, to: x.departure, status: 'booked', label: x.name, inquiry: x.id, houses: x.houses }), ev = uid(), from = addDays(t, 100);
  seedDemo((d) => {
    d.inquiries = list;
    d.calendar = [...list.filter((x) => x.status === 'confirmed').map(booked), { id: uid(), from: addDays(t, 45), to: addDays(t, 48), status: 'blocked', label: 'Garden maintenance (Sample)', inquiry: '', houses: [] }, { id: uid(), from, to: addDays(from, 3), status: 'booked', label: 'Full moon retreat (Sample)', inquiry: `event:${ev}`, houses: [] }];
    d.events = [{ id: ev, from, to: addDays(from, 3), title: { en: 'Full moon retreat (Sample)', es: 'Retiro de luna llena (muestra)' }, text: { en: 'This is a sample to see how a retreat looks on the website.', es: 'Esto es una muestra para ver cómo se ve un retiro en el sitio.' }, img: 'assets/img/gather-ceremony.webp', price: 0, currency: 'USD', spots: 12, live: true, block: true }];
  });
}
