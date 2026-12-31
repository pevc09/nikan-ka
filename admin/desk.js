// El día a día: resumen, calendario, retiros, comentarios y boletín.
import * as store from '../js/store.js?v=20';
import { srcOf, today, addDays, fmtDay, fmtRange, monthGrid } from '../js/content.js?v=20';
import { HOUSES, icsOf, download } from '../js/plan.js?v=20';
import { toSpanish } from '../js/translate.js?v=20';
import { h, S, keep, uid, nights, plural, when, STATUS, KIND, HOUSE, housesText, modal, ask, run, toast, btn, input, choice, check, csv, copy, head, render, go, VIEWS, clash, clashText, mergeList, saveCalendar } from './ui.js?v=20';
import { FILTERS, openInquiry, releaseStay, typeOf } from './inquiries.js?v=20';
import { seed } from './sample.js?v=20';

const ROOMS = HOUSES.reduce((n, x) => n + x.rooms, 0);
const roomsOf = (e) => HOUSES.filter((x) => !e.houses?.length || e.houses.includes(x.id)).reduce((n, x) => n + x.rooms, 0);
const taken = (e) => e.status === 'booked';
/** Parte de las habitaciones-noche ocupadas entre dos fechas (0 a 1). */
function occupancy(from, to) {
  const used = S.calendar.filter(taken).reduce((n, e) => { const a = e.from > from ? e.from : from, b = e.to < to ? e.to : to; return n + (b > a ? nights(a, b) * roomsOf(e) : 0); }, 0);
  return used / (nights(from, to) * ROOMS);
}

// ───────────── gráficas ─────────────
/** Barras de una sola serie: verticales para meses, horizontales para nombres. Con su tabla debajo. */
function bars({ title, note, rows, across = false, fmt = String, max, unit }) {
  const top = max || Math.max(...rows.map((r) => r.value), 1), best = Math.max(...rows.map((r) => r.value));
  return h('figure', { class: `card chart${across ? ' chart--across' : ''}` }, h('figcaption', {}, h('h2', { text: title }), h('p', { class: 'hint', text: note })),
    rows.some((r) => r.value) ? h('div', { class: 'chart__plot', style: `--n:${rows.length}` }, rows.map((r) => h('div', { class: 'chart__col', tabIndex: 0, 'data-tip': `${r.tip || r.label}: ${fmt(r.value)}`, 'aria-label': `${r.tip || r.label}: ${fmt(r.value)}` },
      across && h('span', { class: 'chart__label', text: r.label }),
      h('span', { class: 'chart__track' }, h('b', { text: across || (r.value && r.value === best) ? fmt(r.value) : '' }), h('i', { style: `--v:${r.value / top}` })),
      !across && h('span', { class: 'chart__label', text: r.label }))))
      : h('p', { class: 'chart__none', text: 'Nothing to show yet.' }),
    h('details', { class: 'chart__table' }, h('summary', { text: 'See as a table' }), h('table', {}, h('thead', {}, h('tr', {}, h('th', { text: across ? 'Name' : 'Month' }), h('th', { text: unit }))), h('tbody', {}, rows.map((r) => h('tr', {}, h('td', { text: r.tip || r.label }), h('td', { text: fmt(r.value) })))))));
}
function monthsFrom(first, n) {
  return Array.from({ length: n }, (_, i) => { const d = new Date(), x = new Date(d.getFullYear(), d.getMonth() + first + i, 1), y = new Date(x.getFullYear(), x.getMonth() + 1, 1), f = (z) => `${z.getFullYear()}-${String(z.getMonth() + 1).padStart(2, '0')}-01`; return { from: f(x), to: f(y), label: x.toLocaleDateString('en-US', { month: 'short' }), tip: x.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) }; });
}

// ───────────── resumen ─────────────
VIEWS.overview = () => {
  const t = today(), fresh = S.inquiries.filter((q) => q.status === 'new'), unread = S.inquiries.filter((q) => q.unread && q.status !== 'new');
  const coming = S.calendar.filter((e) => taken(e) && e.to > t).sort((a, b) => a.from.localeCompare(b.from));
  const waiting = S.comments.filter((c) => c.status === 'new');
  const todo = [
    ...fresh.map((q) => [`${q.name} is waiting for an answer`, when(q.at), 'Answer', () => openInquiry(q)]),
    ...unread.map((q) => [q.quote?.accepted && q.status !== 'confirmed' ? `${q.name} accepted the cost` : `New message from ${q.name}`, q.arrival ? fmtRange(q.arrival, q.departure) : '', 'Open', () => openInquiry(q)]),
    ...(waiting.length ? [[`${plural(waiting.length, 'comment')} waiting for approval`, '', 'Review', () => go('comments')]] : []),
  ];
  const tile = (label, value, sub, view) => h('button', { type: 'button', class: 'card tile', onclick: () => go(view) }, h('span', { text: label }), h('strong', { text: value }), h('small', { text: sub }));
  const count = {};
  S.inquiries.forEach((q) => (q.items || []).filter((i) => !i.id.startsWith('meal:')).forEach((i) => { count[i.name.en] = (count[i.name.en] || 0) + 1; }));
  const past = monthsFrom(-5, 6), next = monthsFrom(0, 6);
  const empty = !S.inquiries.length && !S.calendar.length;
  return [
    head('Overview', new Date().toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' })),
    store.mode === 'demo' && empty && h('div', { class: 'empty' }, h('p', { text: 'The demo is empty. Load sample inquiries, dates and a retreat to see how everything works. They are marked as “Sample” and stay in this browser.' }), btn('Load sample data', async () => { seed(); location.reload(); }, 'btn--solid')),
    h('div', { class: 'tiles' },
      tile('Waiting for an answer', fresh.length, fresh.length ? `Oldest from ${fmtDay(fresh[fresh.length - 1].at.slice(0, 10))}` : 'You are up to date', 'inquiries'),
      tile('Next arrival', coming[0] ? (coming[0].from <= t ? 'Now' : fmtDay(coming[0].from, 'en', { day: 'numeric', month: 'short' })) : 'None', coming[0]?.label || 'No dates booked', 'calendar'),
      tile('Next 30 nights booked', `${Math.round(occupancy(t, addDays(t, 30)) * 100)}%`, `Of all ${ROOMS} rooms`, 'calendar'),
      tile('Newsletter', S.subscribers.length, S.subscribers.length === 1 ? 'person on the list' : 'people on the list', 'newsletter')),
    h('h2', { class: 'sub', text: 'What needs you' }),
    todo.length ? h('ul', { class: 'stays' }, todo.slice(0, 8).map(([text, sub, go2, fn]) => h('li', { class: 'card stay' }, h('p', { class: 'stay__what' }, h('strong', { text }), sub && h('small', { text: sub })), btn(go2, fn)))) : h('p', { class: 'empty', text: 'Nothing is waiting for you.' }),
    coming.length > 0 && h('h2', { class: 'sub', text: 'Coming up' }),
    coming.length > 0 && h('ul', { class: 'stays' }, coming.slice(0, 4).map((e) => { const q = S.inquiries.find((x) => x.id === e.inquiry); return h('li', { class: 'card stay' }, h('p', { class: 'stay__what' }, h('strong', { text: e.label || KIND[e.status] }), h('small', { text: [fmtRange(e.from, e.to), housesText(e.houses), q && plural(q.guests, 'guest')].filter(Boolean).join(', ') })), q ? btn('Open', () => openInquiry(q)) : btn('Edit', () => editEntry(e))); })),
    !empty && h('div', { class: 'charts' },
      bars({ title: 'Requests received', note: 'Last six months', unit: 'Requests', rows: past.map((m) => ({ ...m, value: S.inquiries.filter((q) => q.at >= m.from && q.at < m.to).length })) }),
      bars({ title: 'Rooms booked', note: 'Share of all room nights, next six months', unit: 'Booked', max: 1, fmt: (v) => `${Math.round(v * 100)}%`, rows: next.map((m) => ({ ...m, value: occupancy(m.from, m.to) })) })),
    !empty && bars({ title: 'What guests ask for', note: 'Experiences chosen most often in the stay designer', unit: 'Times chosen', across: true, rows: Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([label, value]) => ({ label, value })) }),
  ];
};

// ───────────── calendario ─────────────
VIEWS.calendar = () => {
  const { y, m } = S.month, t = today(), pending = S.inquiries.filter((q) => FILTERS.open[1](q) && typeOf(q) === 'stay');
  const info = (day) => {
    const cls = [], on = S.calendar.filter((x) => x.from <= day && day < x.to), whole = on.find((e) => !e.houses?.length) || (HOUSES.every((x) => on.some((e) => e.houses.includes(x.id))) && on[0]);
    let title = 'Free';
    if (whole) cls.push(`is-${whole.status}`, day === whole.from && 'is-start', addDays(day, 1) === whole.to && 'is-end');
    else if (on.length) cls.push('is-part');
    const q = pending.find((x) => x.arrival <= day && day < x.departure);
    if (on.length) title = on.map(clashText).join('; ');
    else if (q) { cls.push('is-req'); title = `Requested by ${q.name}`; }
    cls.push(day < t && 'is-past', day === t && 'is-today', day === S.pick && 'is-pick');
    return { cls: cls.filter(Boolean).join(' '), title: `${fmtDay(day)}: ${title}` };
  };
  const shift = (n) => { const d = new Date(y, m + n, 1); S.month = { y: d.getFullYear(), m: d.getMonth() }; render(); };
  const next = new Date(y, m + 1, 1), upcoming = S.calendar.filter((e) => e.to > t).sort((a, b) => a.from.localeCompare(b.from));
  const file = h('input', { type: 'file', accept: '.ics,text/calendar', hidden: true, onchange: () => file.files[0] && importIcs(file.files[0]) });
  return [
    head('Calendar', 'Taken dates are no longer offered on the website. To reserve, click the arrival day and then the departure day.'),
    h('div', { class: 'cal__bar' }, h('button', { type: 'button', class: 'btn', onclick: () => shift(-1), 'aria-label': 'Previous month', text: '←' }), btn('Today', () => { const d = new Date(); S.month = { y: d.getFullYear(), m: d.getMonth() }; render(); }), h('button', { type: 'button', class: 'btn', onclick: () => shift(1), 'aria-label': 'Next month', text: '→' }),
      h('p', { class: 'cal__hint', 'aria-live': 'polite', text: S.pick ? `Arrival: ${fmtDay(S.pick)}. Now click the departure day.` : '' }), S.pick && btn('Cancel', () => { S.pick = null; render(); }, 'btn--quiet')),
    h('div', { class: 'cal', onclick: (ev) => { const b = ev.target.closest('.cal__day'); if (b) pickDay(b.dataset.day); } }, monthGrid(y, m, info), monthGrid(next.getFullYear(), next.getMonth(), info)),
    h('ul', { class: 'legend' }, [['', 'Free'], ['is-booked', KIND.booked], ['is-part', 'Some buildings taken'], ['is-hold', KIND.hold], ['is-blocked', KIND.blocked], ['is-req', 'Requested']].map(([c, label]) => h('li', {}, h('span', { class: `cal__day ${c}` }), label))),
    h('h2', { class: 'sub', text: 'Upcoming taken dates' }),
    upcoming.length ? h('ul', { class: 'stays' }, upcoming.map((e) => h('li', { class: 'card stay' }, h('span', { class: `tag tag--${e.status}`, text: KIND[e.status] }),
      h('p', { class: 'stay__what' }, h('strong', { text: e.label || fmtRange(e.from, e.to) }), h('small', { text: [e.label && fmtRange(e.from, e.to), plural(nights(e.from, e.to), 'night'), housesText(e.houses)].filter(Boolean).join(', ') })), btn('Edit', () => editEntry(e)))))
      : h('p', { class: 'empty', text: 'No taken dates from today on.' }),
    h('div', { class: 'card form' }, h('h2', { text: 'Other calendars' }), h('p', { class: 'hint', text: 'Bring the dates taken on Airbnb, Booking or Google with their .ics file, or take yours there.' }),
      h('div', { class: 'row' }, btn('Bring in an .ics file', () => file.click()), file, btn('Download my calendar', () => { const all = S.calendar.map((e) => icsOf({ id: e.id, arrival: e.from, departure: e.to, title: `Nikan Ká: ${e.label || KIND[e.status]}`, place: housesText(e.houses) })); if (!all.length) return toast('There are no dates to download yet.', true); download('nikan-ka.ics', all.map((x, i) => (i ? x.slice(x.indexOf('BEGIN:VEVENT')) : x)).map((x, i, a) => (i < a.length - 1 ? x.replace(/\r\nEND:VCALENDAR$/, '') : x)).join('\r\n'), 'text/calendar'); }),
        store.mode === 'api' && S.settings.feed && btn('Copy the live link', () => copy(store.feedUrl(S.settings.feed), 'Link copied. It shows only taken dates, never names.')))),
  ];
};
function pickDay(day) {
  const on = S.calendar.filter((x) => x.from <= day && day < x.to), whole = on.find((e) => !e.houses?.length);
  if (!S.pick && (whole || on.length === HOUSES.length)) return editEntry(whole || on[0]);
  if (!S.pick || day < S.pick) { S.pick = day; return render(); }
  const from = S.pick;
  S.pick = null;
  editEntry({ id: uid(), from, to: day === from ? addDays(day, 1) : day, status: 'booked', label: '', inquiry: '', houses: [] }, true);
}
async function editEntry(entry, isNew = false) {
  const draft = { ...entry, houses: [...(entry.houses || [])] };
  const result = await modal((close) => {
    const msg = h('p', { class: 'msg', role: 'alert' }), sum = h('p', { class: 'dlg__sum' });
    const sync = () => { sum.textContent = draft.to > draft.from ? plural(nights(draft.from, draft.to), 'night') : ''; };
    sync();
    return h('form', { class: 'dlg__body', onsubmit: (e) => {
      e.preventDefault();
      if (!(draft.to > draft.from)) { msg.textContent = 'Departure has to be after arrival.'; return; }
      if (draft.houses.length === HOUSES.length) draft.houses = [];
      const hit = clash(draft.from, draft.to, draft.houses, draft.id);
      if (hit) { msg.textContent = `Overlaps with ${clashText(hit)}.`; return; }
      close('save');
    } },
    h('h2', { text: isNew ? 'Reserve dates' : 'Edit dates' }),
    h('fieldset', { class: 'kinds' }, h('legend', { text: 'Type' }), Object.entries(KIND).map(([k, label]) => h('label', {}, h('input', { type: 'radio', name: 'kind', value: k, checked: draft.status === k, onchange: () => { draft.status = k; } }), label))),
    h('fieldset', { class: 'kinds kinds--row' }, h('legend', { text: 'Buildings. Leave them empty for the whole sanctuary' }), Object.entries(HOUSE).map(([k, label]) => check(label, draft.houses.includes(k), (on) => { draft.houses = Object.keys(HOUSE).filter((x) => (x === k ? on : draft.houses.includes(x))); }))),
    h('div', { class: 'dlg__dates' }, input('Arrival', { type: 'date', required: true, value: draft.from, oninput: (e) => { draft.from = e.target.value; sync(); } }), input('Departure', { type: 'date', required: true, value: draft.to, oninput: (e) => { draft.to = e.target.value; sync(); } })),
    sum, input('Name or note (only you can see it)', { maxLength: 120, value: draft.label, placeholder: 'Yoga group, maintenance…', oninput: (e) => { draft.label = e.target.value; } }), msg,
    h('div', { class: 'dlg__actions' }, !isNew && btn('Free these dates', () => close('delete'), 'btn--danger'), btn('Cancel', () => close(null)), h('button', { class: 'btn btn--solid' }, 'Save')));
  });
  if (!result) return render();
  const guest = result === 'delete' && S.inquiries.find((q) => q.id === entry.inquiry && q.status === 'confirmed');
  if (guest) {
    if (!await ask(`${guest.name} is confirmed for these dates. If you free them, the request goes back to “${STATUS.replied}”.`, 'Yes, free them')) return render();
    return releaseStay(guest, 'replied');
  }
  await saveDates([...S.calendar.filter((x) => x.id !== entry.id), ...(result === 'save' ? [draft] : [])], result === 'save' ? 'Dates saved' : 'Dates freed');
}
async function saveDates(list, done) {
  await run(() => saveCalendar(list), done);
  render();
}
async function importIcs(file) {
  const text = (await file.text()).replace(/\r?\n[ \t]/g, ''), add = [];
  let clashes = 0;
  for (const [ev] of text.matchAll(/BEGIN:VEVENT[\s\S]*?END:VEVENT/g)) {
    const day = (k) => { const x = new RegExp(`^${k}[^:\\r\\n]*:(\\d{4})(\\d{2})(\\d{2})`, 'm').exec(ev); return x ? `${x[1]}-${x[2]}-${x[3]}` : ''; };
    const from = day('DTSTART');
    if (!from) continue;
    let to = day('DTEND') || addDays(from, 1);
    if (to <= from) to = addDays(from, 1);
    if (to <= today()) continue;
    if (clash(from, to, []) || add.some((e) => e.from < to && from < e.to)) { clashes++; continue; }
    add.push({ id: uid(), from, to, status: 'blocked', label: (/^SUMMARY[^:\r\n]*:(.*)$/m.exec(ev)?.[1] || 'Imported').replace(/\\([\\;,])/g, '$1').trim().slice(0, 120), inquiry: '', houses: [] });
  }
  if (!add.length) { render(); return toast(clashes ? 'All of its dates were already taken here.' : 'That file has no upcoming dates.', true); }
  await saveDates([...S.calendar, ...add], `${plural(add.length, 'date')} added as blocked${clashes ? `, ${clashes} skipped because they overlap` : ''}`);
}

// ───────────── eventos especiales y retiros con fecha ─────────────
const nthSunday = (y, m, n) => { const d = new Date(y, m, 1); d.setDate(1 + ((7 - d.getDay()) % 7) + (n - 1) * 7); return `${y}-${String(m + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/** Plantillas: nombre, texto en los dos idiomas, foto y las fechas de ese año. */
const TEMPLATES = [
  { name: 'New Year', img: 'assets/img/fire-night.webp', days: (y) => [`${y}-12-30`, `${y + 1}-01-02`], title: { en: 'New Year around the fire', es: 'Año Nuevo alrededor del fuego' }, text: { en: 'Leave the old year in the flames and start the new one with the people you choose. Dinner at the long table, a fire at midnight and a slow first morning by the water.', es: 'Deja el año viejo en las llamas y empieza el nuevo con quienes tú elijas. Cena en la mesa larga, fogata a medianoche y una primera mañana sin prisa junto al agua.' } },
  { name: 'Valentine’s Day', img: 'assets/img/pool-night.webp', days: (y) => [`${y}-02-13`, `${y}-02-15`], title: { en: 'Two nights for two', es: 'Dos noches para dos' }, text: { en: 'Phones away, one table under the lamps and nowhere else to be. Come and remember why you chose each other.', es: 'Los teléfonos guardados, una mesa bajo las lámparas y ningún otro lugar a donde ir. Vengan a recordar por qué se eligieron.' } },
  { name: 'Mother’s Day', img: 'assets/img/garden-chairs.webp', days: (y) => [`${y}-05-09`, `${y}-05-11`], title: { en: 'This time, she rests', es: 'Esta vez, ella descansa' }, text: { en: 'She sits, you serve. A long breakfast in the garden, a massage and an afternoon with everyone at the same table.', es: 'Ella se sienta y ustedes sirven. Un desayuno largo en el jardín, un masaje y una tarde con todos en la misma mesa.' } },
  { name: 'Father’s Day', img: 'assets/img/chef-flame.webp', days: (y) => { const d = nthSunday(y, 5, 3); return [addDays(d, -1), addDays(d, 1)]; }, title: { en: 'A weekend with dad', es: 'Un fin de semana con papá' }, text: { en: 'Cook together at the chef’s counter, swim until dark and stay up talking by the fire.', es: 'Cocinen juntos en la barra del chef, naden hasta que oscurezca y quédense platicando junto al fuego.' } },
];
/** Una plantilla con sus próximas fechas; se anuncia desde 60 días antes. */
function fromTemplate(x) {
  let y = +today().slice(0, 4), [from, to] = x.days(y);
  if (from <= today()) [from, to] = x.days(y + 1);
  return { type: 'special', from, to, showFrom: addDays(from, -60) < today() ? today() : addDays(from, -60), showTo: from, title: { ...x.title }, text: { ...x.text }, img: x.img };
}
const stateOf = (e, t) => (e.to <= t ? ['Past', ''] : !e.live ? ['Draft', 'tag--hold'] : e.type === 'special' && e.showFrom > t ? [`On the website from ${fmtDay(e.showFrom)}`, 'tag--hold'] : e.type === 'special' && e.showTo && e.showTo < t ? ['No longer announced', ''] : ['Published', 'tag--confirmed']);
VIEWS.events = () => {
  const list = [...S.events].sort((a, b) => a.from.localeCompare(b.from)), t = today();
  return [
    head('Events & retreats', 'A special event has its own space near the top of the website, only between the days you choose. A retreat appears in “Upcoming retreats”. With none published, the website shows nothing.', btn('Add a special event', () => editEvent(null, { type: 'special' }), 'btn--solid'), btn('Add a retreat', () => editEvent(null))),
    h('div', { class: 'card templates' }, h('h2', { text: 'Start from a template' }), h('p', { class: 'hint', text: 'It fills in the text in both languages, the photo and the dates of that celebration. You can change everything before saving.' }), h('div', { class: 'inq__actions' }, TEMPLATES.map((x) => btn(x.name, () => editEvent(null, fromTemplate(x)))))),
    list.length ? h('ul', { class: 'stays' }, list.map((e) => {
      const going = S.inquiries.filter((q) => q.event === e.id), sure = going.filter((q) => q.status === 'confirmed').reduce((n, q) => n + q.guests, 0), wait = going.filter((q) => q.status === 'new' || q.status === 'replied').length;
      return h('li', { class: 'card stay' }, h('img', { src: srcOf(e.img || 'assets/img/temazcal-garden.webp', '../'), alt: '' }), h('span', { class: `tag ${stateOf(e, t)[1]}`, text: stateOf(e, t)[0] }),
        h('p', { class: 'stay__what' }, h('strong', { text: e.title.en }), h('small', { text: [e.type === 'special' && 'Special event', fmtRange(e.from, e.to), `${sure}${e.spots ? ` of ${e.spots}` : ''} places confirmed`, wait && `${plural(wait, 'request')} to answer`].filter(Boolean).join(', ') })), btn('Edit', () => editEvent(e)));
    })) : h('p', { class: 'empty', text: 'Nothing yet. Add one with its dates, places and price, or start from a template.' }),
  ];
};
async function editEvent(ev, start = {}) {
  const from = addDays(today(), 60), d = structuredClone(ev) || { id: uid(), type: 'retreat', from, to: addDays(from, 3), showFrom: today(), showTo: from, title: { en: '', es: '' }, text: { en: '', es: '' }, img: 'assets/img/temazcal-garden.webp', price: 0, currency: S.settings.rates?.currency || 'USD', spots: start.type === 'special' ? 0 : 12, live: true, block: start.type !== 'special', ...structuredClone(start) };
  const special = d.type === 'special', before = structuredClone(d);
  const result = await modal((close) => {
    const msg = h('p', { class: 'msg', role: 'alert' }), img = h('img', { src: srcOf(d.img, '../'), alt: '' });
    const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => { if (file.files[0] && await run(async () => { d.img = (await store.uploadImage(file.files[0])).src; })) img.src = srcOf(d.img, '../'); } });
    return h('form', { class: 'dlg__body', noValidate: true, onsubmit: (e) => {
      e.preventDefault();
      if (!d.title.en.trim()) { msg.textContent = 'Write its name.'; return; }
      if (!d.from || !d.to) { msg.textContent = 'Choose the first and the last day.'; return; }
      if (!(d.to > d.from)) { msg.textContent = 'The last day has to be after the first.'; return; }
      if (special && d.showFrom && d.showTo && d.showTo < d.showFrom) { msg.textContent = 'The last day of the announcement has to be after the first.'; return; }
      if (d.price < 0) { msg.textContent = 'The price cannot be negative.'; return; }
      if (d.spots < 0 || d.spots > 99) { msg.textContent = 'Places can go from 1 to 99. Leave it empty for no limit.'; return; }
      const hit = d.block && clash(d.from, d.to, [], S.calendar.find((x) => x.inquiry === `event:${d.id}`)?.id);
      if (hit) { msg.textContent = `Those dates overlap with ${clashText(hit)}.`; return; }
      close('save');
    } },
    h('h2', { text: `${ev ? 'Edit' : 'New'} ${special ? 'special event' : 'retreat'}` }),
    input('Name', { value: d.title.en, maxLength: 120, oninput: (e) => { d.title.en = e.target.value; } }),
    input('Description', { rows: 4, value: d.text.en, maxLength: 1200, oninput: (e) => { d.text.en = e.target.value; } }),
    h('div', { class: 'photo' }, h('figure', {}, img), h('div', { class: 'photo__side' }, btn('Change photo', () => file.click()), file)),
    h('div', { class: 'dlg__dates' }, input('First day', { type: 'date', value: d.from, oninput: (e) => { d.from = e.target.value; } }), input('Last day', { type: 'date', value: d.to, oninput: (e) => { d.to = e.target.value; } }),
      input('Price per person (empty to hide it)', { type: 'number', min: 0, step: 'any', value: d.price || '', oninput: (e) => { d.price = +e.target.value || 0; } }), choice('Currency', ['USD', 'MXN', 'EUR', 'CAD'].map((x) => [x, x]), d.currency, (v) => { d.currency = v; }),
      input('Places (empty for no limit)', { type: 'number', min: 0, max: 99, value: d.spots || '', oninput: (e) => { d.spots = Math.round(+e.target.value) || 0; } })),
    special && h('div', { class: 'dlg__dates' }, input('Announce it from', { type: 'date', value: d.showFrom, oninput: (e) => { d.showFrom = e.target.value; } }), input('Announce it until', { type: 'date', value: d.showTo, oninput: (e) => { d.showTo = e.target.value; } })),
    check('Show it on the website', d.live, (v) => { d.live = v; }), check('Reserve these dates in the calendar', d.block, (v) => { d.block = v; }), msg,
    h('div', { class: 'dlg__actions' }, ev && btn('Delete', () => close('delete'), 'btn--danger'), btn('Cancel', () => close(null)), h('button', { class: 'btn btn--solid' }, 'Save')));
  }, true);
  if (!result) return;
  if (result === 'delete' && !await ask(`Delete “${ev.title.en}”? The requests you received for it stay in Inquiries.`, 'Yes, delete')) return;
  const todo = result === 'save' ? ['title', 'text'].filter((k) => d[k].en.trim() && (!d[k].es || d[k].en !== before[k].en)) : [];
  if (todo.length) { toast('Translating into Spanish…'); const es = await toSpanish(todo.map((k) => d[k].en.trim())); todo.forEach((k, i) => { d[k].es = es[i] || ''; }); }
  const events = [...S.events.filter((e) => e.id !== d.id), ...(result === 'save' ? [d] : [])], tag = `event:${d.id}`, old = S.calendar.find((e) => e.inquiry === tag);
  const calendar = [...S.calendar.filter((e) => e !== old), ...(result === 'save' && d.block ? [{ id: old?.id || uid(), from: d.from, to: d.to, status: 'booked', label: d.title.en, inquiry: tag, houses: [] }] : [])];
  await run(async () => {
    await saveCalendar(calendar); // primero las fechas: si están tomadas, el evento no se guarda
    const { rest, mine } = mergeList((await store.load()).events, S.events, events), next = [...rest, ...mine];
    await store.saveEvents(next);
    S.events = next;
  }, result === 'save' ? (special ? 'Event saved' : 'Retreat saved') : (special ? 'Event deleted' : 'Retreat deleted'));
  render();
}

// ───────────── comentarios de la comunidad ─────────────
const VOICES = { new: 'Waiting for approval', approved: 'Published', hidden: 'Hidden' };
VIEWS.comments = () => {
  const list = S.comments.filter((c) => c.status === S.voices);
  const set = async (c, status, done) => { if (await run(() => store.updateComment(c.id, status), done)) c.status = status; render(); };
  return [
    head('Comments', 'What guests share “around the fire”. Nothing appears on the website until you publish it.'),
    !S.comments.some((c) => c.status === 'approved') && h('div', { class: 'card samples' }, h('p', { text: S.settings.samples === false ? 'The three example stories are hidden. The website shows only the empty chairs until the first real comment is published.' : 'While there are no published comments, the website shows three stories marked “Example”.' }),
      btn(S.settings.samples === false ? 'Show the examples again' : 'Remove the examples', () => keep({ samples: S.settings.samples === false }, S.settings.samples === false ? 'The examples are back' : 'The examples are no longer on the website'))),
    h('div', { class: 'chips', role: 'group', 'aria-label': 'Filter comments' }, Object.entries(VOICES).map(([k, label]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(S.voices === k), onclick: () => { S.voices = k; render(); } }, `${label} (${S.comments.filter((c) => c.status === k).length})`))),
    list.length ? list.map((c) => h('article', { class: 'card voice' },
      h('header', { class: 'inq__head' }, h('h2', { text: c.name }), h('p', { class: 'inq__when', text: when(c.at) })), h('blockquote', { text: c.text }),
      c.photos.length > 0 && h('div', { class: 'album' }, c.photos.map((src, i) => h('a', { href: srcOf(src, '../'), target: '_blank', rel: 'noopener', 'aria-label': `Open photo ${i + 1}` }, h('img', { src: srcOf(src, '../'), alt: '' })))),
      h('div', { class: 'inq__actions' }, c.status !== 'approved' && btn('Publish', () => set(c, 'approved', 'Published on the website'), 'btn--solid'), c.status !== 'hidden' && btn('Hide', () => set(c, 'hidden', 'Hidden from the website')),
        btn('Delete', async () => {
          if (!await ask(`Delete the comment from ${c.name}${c.photos.length ? ' and its photos' : ''}? This cannot be undone.`, 'Yes, delete')) return;
          if (await run(() => store.deleteComment(c.id), 'Comment deleted')) S.comments = S.comments.filter((x) => x !== c);
          render();
        }, 'btn--quiet'))))
      : h('p', { class: 'empty', text: { new: 'Nothing is waiting. When a guest leaves a comment on the website, it will appear here.', approved: 'No published comments yet.', hidden: 'No hidden comments.' }[S.voices] }),
  ];
};

// ───────────── boletín ─────────────
VIEWS.newsletter = () => {
  const list = S.subscribers;
  return [
    head('Newsletter', 'People who left their email at the bottom of the website. Take the list to the service you use to send news.',
      list.length > 0 && btn('Download as spreadsheet', () => csv(`nikan-ka-newsletter-${today()}.csv`, [['Email', 'Language', 'Since'], ...list.map((x) => [x.email, x.lang === 'es' ? 'Spanish' : 'English', x.at.slice(0, 10)])]), 'btn--solid'), list.length > 0 && btn('Copy all the emails', () => copy(list.map((x) => x.email).join(', '), 'Emails copied'))),
    list.length ? h('ul', { class: 'stays' }, list.map((x) => h('li', { class: 'card stay' }, h('p', { class: 'stay__what' }, h('strong', { text: x.email }), h('small', { text: `${x.lang === 'es' ? 'Spanish' : 'English'}, since ${fmtDay(x.at.slice(0, 10))}` })), btn('Remove', async () => {
      if (!await ask(`Remove ${x.email} from the list?`, 'Yes, remove')) return;
      if (await run(() => store.deleteSubscriber(x.id), 'Removed')) S.subscribers = S.subscribers.filter((y) => y !== x);
      render();
    }, 'btn--quiet')))) : h('p', { class: 'empty', text: 'Nobody has subscribed yet.' }),
  ];
};
