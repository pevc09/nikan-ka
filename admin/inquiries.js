// Solicitudes: respuestas, cotización, conversación, confirmación y exportación.
import * as store from '../js/store.js?v=19';
import { fmtDay, fmtRange, addDays, today } from '../js/content.js?v=19';
import { estimate, money, toMin } from '../js/plan.js?v=19';
import { h, S, uid, nights, plural, when, STATUS, housesText, modal, ask, run, toast, btn, input, choice, check, csv, copy, head, render, go, VIEWS, clash, clashText } from './ui.js?v=19';

export const FILTERS = {
  open: ['Pending', (q) => q.status === 'new' || q.status === 'replied'],
  confirmed: ['Confirmed', (q) => q.status === 'confirmed'],
  declined: ['Closed', (q) => q.status === 'declined'],
  all: ['All', () => true],
};
const TYPE = { stay: 'Stay', event: 'Retreat place', question: 'Question' };
export const typeOf = (q) => q.type || 'stay';
const statusName = (q) => (typeOf(q) === 'question' && q.status === 'declined' ? 'Closed' : STATUS[q.status]);
const guestLink = (q) => new URL(`../stay.html#k=${q.key}`, location.href).href;
const put = (q, fresh) => { Object.assign(q, fresh); };
export const openInquiry = (q) => { S.filter = Object.keys(FILTERS).find((k) => FILTERS[k][1](q)); S.find = ''; S.open.add(q.id); go('inquiries'); document.getElementById(`q-${q.id}`)?.scrollIntoView({ block: 'start' }); };

/** Respuestas listas para editar, en el idioma en que escribió el huésped. */
function templates(q) {
  const name = q.name.split(' ')[0], es = q.lang === 'es', dates = q.arrival ? fmtRange(q.arrival, q.departure, q.lang) : '';
  return [
    !dates ? null : ['The dates are free', es ? `Hola, ${name}:\n\nGracias por escribir a Nikan Ká. Tus fechas (${dates}) están libres. Estamos preparando el costo de tu estancia y te lo enviaremos aquí mismo.\n\n¿Hay algo más que quieras contarnos de tu grupo?` : `Hello ${name},\n\nThank you for writing to Nikan Ká. Your dates (${dates}) are free. We are preparing the cost of your stay and will send it to you here.\n\nIs there anything else you would like to tell us about your group?`],
    !dates ? null : ['The dates are taken', es ? `Hola, ${name}:\n\nGracias por escribir a Nikan Ká. Esas fechas (${dates}) ya están apartadas. ¿Podrían venir unos días antes o después? Dinos qué les acomoda y lo revisamos.` : `Hello ${name},\n\nThank you for writing to Nikan Ká. Those dates (${dates}) are already taken. Could you come a few days earlier or later? Tell us what suits you and we will check.`],
    ['Ask about the group', es ? `Hola, ${name}:\n\nGracias por escribir a Nikan Ká. Para preparar bien su estancia, cuéntanos por favor: edades del grupo, dietas o alergias, a qué hora llegarían y si necesitan traslado desde el aeropuerto.` : `Hello ${name},\n\nThank you for writing to Nikan Ká. To prepare your stay well, please tell us: the ages in your group, diets or allergies, what time you would arrive, and whether you need a transfer from the airport.`],
    q.status !== 'confirmed' ? null : ['Before arrival', es ? `Hola, ${name}:\n\nYa casi es su estancia (${dates}). Traigan ropa cómoda, traje de baño, un suéter para la noche y zapatos para caminar en el jardín. ¿A qué hora llegarían?` : `Hello ${name},\n\nYour stay (${dates}) is almost here. Bring comfortable clothes, a swimsuit, something warm for the night and shoes for walking in the garden. What time would you arrive?`],
  ].filter(Boolean);
}

function viewInquiries() {
  const match = (q) => [q.name, q.email, q.phone, q.code, q.kind, q.message].join(' ').toLowerCase().includes(S.find.trim().toLowerCase());
  const results = h('div', { class: 'list' });
  const draw = () => {
    const list = S.inquiries.filter(FILTERS[S.filter][1]).filter(match);
    results.replaceChildren(...(list.length ? list.map(card) : [h('div', { class: 'empty' },
      h('p', { text: S.inquiries.length ? 'No inquiries match.' : 'No inquiries yet. When someone writes from the website, they will appear here.' }))]));
  };
  draw();
  return [
    head('Inquiries', 'Everything guests send from the website. Answer here and they will read it on their own page.',
      S.inquiries.length > 0 && btn('Download as spreadsheet', exportAll)),
    h('div', { class: 'row' }, h('div', { class: 'chips', role: 'group', 'aria-label': 'Filter inquiries' }, Object.entries(FILTERS).map(([k, [label, fn]]) =>
      h('button', { type: 'button', class: 'chip', 'aria-pressed': String(S.filter === k), onclick: () => { S.filter = k; render(); } }, `${label} (${S.inquiries.filter(fn).length})`))),
    h('input', { type: 'search', class: 'find', value: S.find, placeholder: 'Search name, email or code', 'aria-label': 'Search inquiries', oninput: (e) => { S.find = e.target.value; draw(); } })),
    results,
  ];
}
function card(q) {
  const kind = typeOf(q), stay = kind === 'stay', dated = !!q.arrival;
  const own = S.calendar.find((e) => e.inquiry === q.id), hit = stay && !own ? clash(q.arrival, q.departure, q.houses) : null;
  const save = (patch, done = 'Saved') => run(async () => put(q, await store.updateInquiry(q.id, patch)), done).then(render);
  // El estado y el calendario van juntos: confirmar aparta las fechas y dejar de confirmar las libera.
  const setStatus = async (status) => {
    if (stay && status === 'confirmed' && !own) return confirmStay(q);
    if (stay && status !== 'confirmed' && own) {
      if (!await ask(`${q.name} has ${fmtRange(own.from, own.to)} reserved. Those dates will be free again on the website.`, 'Yes, free them')) return render();
      return releaseStay(q, status);
    }
    return save({ status, log: `Status: ${STATUS[status]}` });
  };
  // La nota no repinta la tarjeta: al salir del campo se perdería el clic que se está dando en otro botón.
  const saveNote = (note) => run(async () => { await store.updateInquiry(q.id, { note }); q.note = note; }, 'Saved');
  const news = q.status === 'new' ? 'New' : q.unread ? 'New message' : '';
  return h('details', { class: `card item inq${news ? ' is-new' : ''}`, id: `q-${q.id}`, open: S.open.has(q.id), ontoggle: (e) => {
    S.open[e.target.open ? 'add' : 'delete'](q.id);
    if (e.target.open && q.unread) run(async () => put(q, await store.updateInquiry(q.id, { unread: false })));
  } },
  h('summary', {}, h('span', { class: `tag tag--${q.status}`, text: news || statusName(q) }), h('strong', { text: q.name }),
    h('span', { class: 'inq__sum', text: [kind !== 'stay' && TYPE[kind], dated && fmtRange(q.arrival, q.departure), dated && plural(q.guests, 'guest')].filter(Boolean).join(', ') })),
  h('div', { class: 'item__body' },
    h('dl', { class: 'facts' }, [
      ['Request', [q.code, `received ${when(q.at)}`].filter(Boolean).join(', ')],
      dated && ['Stay', `${fmtRange(q.arrival, q.departure)}, ${plural(nights(q.arrival, q.departure), 'night')}${q.flexible ? ' (flexible dates)' : ''}`],
      dated && ['Group', `${plural(q.guests, 'guest')}${q.kind ? `, ${q.kind}` : ''}`],
      stay && ['Building', housesText(q.houses)],
      ['Language', q.lang === 'es' ? 'Writes in Spanish' : 'Writes in English'],
      ['Contact', [h('a', { href: `mailto:${q.email}`, text: q.email }), q.phone && `, ${q.phone}`]],
    ].filter(Boolean).map(([k, v]) => h('div', {}, h('dt', { text: k }), h('dd', {}, v)))),
    q.items?.length > 0 && h('div', {}, h('h3', { text: 'What they would like to do' }), h('ul', { class: 'plan' }, [...q.items].sort((a, b) => a.day - b.day || toMin(a.at) - toMin(b.at)).map((i) =>
      h('li', {}, h('time', { text: `${fmtDay(addDays(q.arrival, i.day), 'en', { weekday: 'short', day: 'numeric', month: 'short' })}, ${i.at}` }), i.name.en)))),
    own && h('p', { class: 'note note--ok', text: 'These dates are reserved in the calendar.' }),
    hit && h('p', { class: 'note note--warn', text: `These dates overlap with ${clashText(hit)}.` }),
    quoteBox(q, save), thread(q),
    h('div', { class: 'inq__edit' },
      choice('Status', Object.keys(STATUS).filter((k) => kind !== 'question' || k !== 'confirmed').map((k) => [k, kind === 'question' && k === 'declined' ? 'Closed' : STATUS[k]]), q.status, setStatus),
      input('Private note (only you can see it)', { rows: 2, value: q.note || '', onchange: (e) => saveNote(e.target.value) })),
    h('div', { class: 'inq__actions' },
      stay && !own && btn('Confirm and reserve dates', () => confirmStay(q), 'btn--solid'),
      kind === 'event' && q.status !== 'confirmed' && btn('Confirm the place', () => save({ status: 'confirmed', log: 'Place confirmed' }, 'Confirmed'), 'btn--solid'),
      own && btn('View in calendar', () => { const d = new Date(`${own.from}T12:00`); S.month = { y: d.getFullYear(), m: d.getMonth() }; go('calendar'); }),
      q.key && h('a', { class: 'btn', href: guestLink(q), target: '_blank', rel: 'noopener', text: 'See the guest’s page' }),
      q.key && btn('Copy its link', () => copy(guestLink(q), 'Link copied')),
      (q.phone || '').replace(/\D/g, '').length >= 8 && h('a', { class: 'btn', href: `https://wa.me/${q.phone.replace(/\D/g, '')}`, target: '_blank', rel: 'noopener', text: 'WhatsApp' }),
      btn('Delete', () => remove(q), 'btn--quiet')),
    q.log?.length > 0 && h('details', { class: 'log' }, h('summary', { text: 'History' }), h('ul', {}, q.log.map((l) => h('li', { text: `${when(l.at)}: ${l.what}` }))))));
}

// ───────────── conversación ─────────────
function thread(q) {
  const all = [...(q.message ? [{ by: 'guest', at: q.at, text: q.message }] : []), ...(q.thread || [])];
  const area = h('textarea', { rows: 4, maxLength: 4000, 'aria-label': `Answer to ${q.name}`, placeholder: `Answer to ${q.name}`, value: S.drafts[q.id] || '', oninput: (e) => { S.drafts[q.id] = e.target.value; } });
  const send = async (e) => {
    const text = area.value.trim(), b = e.currentTarget;
    if (!text) return area.focus();
    b.disabled = true;
    if (await run(async () => { put(q, await store.replyInquiry(q.id, text)); delete S.drafts[q.id]; }, store.mode === 'demo' ? 'Added to the guest’s page. In the demo no email is sent.' : 'Sent')) render(); else b.disabled = false;
  };
  return h('div', { class: 'talk' }, h('h3', { text: 'Conversation' }),
    all.map((m) => h('div', { class: `msg${m.by === 'host' ? ' msg--mine' : ''}` }, m.text, h('small', { text: `${m.by === 'host' ? 'You' : q.name}, ${when(m.at)}` }))),
    h('div', { class: 'chips' }, h('span', { class: 'hint', text: 'Start from:' }), templates(q).map(([label, text]) => h('button', { type: 'button', class: 'chip', onclick: () => { area.value = S.drafts[q.id] = text; area.focus(); } }, label))),
    area,
    h('div', { class: 'row' }, btn('Send answer', send, 'btn--solid'),
      btn('Write it from my email', () => { location.href = `mailto:${q.email}?subject=${encodeURIComponent(`Nikan Ká ${q.code || ''}`)}&body=${encodeURIComponent(area.value)}`; })));
}

// ───────────── cotización ─────────────
function quoteBox(q, save) {
  if (typeOf(q) === 'question') return null;
  const c = q.quote;
  if (!c) return h('div', { class: 'row' }, btn('Prepare the cost', () => editQuote(q)), h('p', { class: 'hint', text: 'The guest can accept it on their page.' }));
  return h('div', { class: 'quote' }, h('h3', { text: 'Cost of the stay' }), h('p', { class: 'quote__sum' }, h('strong', { text: money(c.total, c.currency) }),
    ` ${q.paid ? `Paid on ${when(q.paid)}` : c.accepted ? `Accepted on ${when(c.accepted)}` : `Sent on ${when(c.at)}, not accepted yet`}`),
  h('div', { class: 'row' }, btn('Change the cost', () => editQuote(q)),
    q.paid ? btn('Undo the payment mark', () => save({ paid: '', log: 'Payment mark removed' })) : btn('Mark as paid', () => save({ paid: new Date().toISOString(), log: 'Marked as paid' }))));
}
/** Lo que eligió el huésped, sin contar las comidas incluidas. */
const chosen = (q) => (q.items || []).filter((i) => !i.id.startsWith('meal:'));
async function editQuote(q) {
  const rates = S.settings.rates || {}, est = typeOf(q) === 'stay' ? estimate({ ...q, items: q.items || [], houses: q.houses || [] }, rates) : null, ev = S.events.find((e) => e.id === q.event);
  // Los conceptos se proponen en el idioma del huésped: es quien los va a leer.
  const es = q.lang === 'es', item = (i) => (es && i.name.es) || i.name.en, n = q.arrival ? nights(q.arrival, q.departure) : 0;
  const place = es ? `${q.houses?.length ? `Edificio ${q.houses.map((k) => ({ fuego: 'Aire', tierra: 'Tierra', agua: 'Agua' })[k]).join(' + ')}` : 'Todo el santuario'}, ${plural(n, 'noche')}` : `${housesText(q.houses)}, ${plural(n, 'night')}`;
  const nameOf = (l) => (l.key === 'stay' ? place : item(q.items.find((i) => i.id === l.key)));
  const food = q.items?.length > chosen(q).length ? [{ text: es ? 'Desayuno, almuerzo y cena' : 'Breakfast, lunch and dinner', amount: 0 }] : [];
  const d = structuredClone(q.quote) || { currency: rates.currency || ev?.currency || 'USD', deposit: 0, note: '', pay: '',
    lines: est ? [...est.lines.map((l) => ({ text: nameOf(l), amount: l.total })), ...food, ...chosen(q).filter((i) => !est.lines.some((l) => l.key === i.id)).map((i) => ({ text: item(i), amount: 0 }))]
      : ev?.price ? [{ text: (es && ev.title.es) || ev.title.en, amount: ev.price * q.guests }] : [{ text: place, amount: 0 }, ...food, ...chosen(q).map((i) => ({ text: item(i), amount: 0 }))] };
  let tell = true;
  const result = await modal((close) => {
    const lines = h('div', { class: 'lines' }), total = h('p', { class: 'lines__total' }), msg = h('p', { class: 'msg', role: 'alert' });
    const sum = () => d.lines.reduce((n, l) => n + (+l.amount || 0), 0), show = () => { total.textContent = `Total ${money(sum(), d.currency)}`; };
    const draw = () => { lines.replaceChildren(...d.lines.map((l, i) => h('div', { class: 'line' },
      h('input', { type: 'text', value: l.text, maxLength: 160, 'aria-label': 'Concept', placeholder: 'Concept', oninput: (e) => { l.text = e.target.value; } }),
      h('input', { type: 'number', min: 0, step: 'any', value: l.amount, 'aria-label': 'Amount', oninput: (e) => { l.amount = +e.target.value || 0; show(); } }),
      h('button', { type: 'button', class: 'btn btn--quiet', 'aria-label': `Remove ${l.text}`, onclick: () => { d.lines.splice(i, 1); draw(); }, text: '×' })))); show(); };
    draw();
    return h('form', { class: 'dlg__body', noValidate: true, onsubmit: (e) => {
      e.preventDefault();
      if (d.lines.some((l) => +l.amount && !l.text.trim())) { msg.textContent = 'Write a name for every line that has an amount.'; return; }
      if (d.deposit < 0 || d.lines.some((l) => l.amount < 0)) { msg.textContent = 'Amounts cannot be negative.'; return; }
      if (!sum()) { msg.textContent = 'Write at least one amount.'; return; }
      if (d.pay && !/^https:\/\//i.test(d.pay)) { msg.textContent = 'The payment link has to start with https://'; return; }
      if (d.deposit > sum()) { msg.textContent = 'The deposit cannot be larger than the total.'; return; }
      close({ ...d, lines: d.lines.filter((l) => l.text.trim()), total: sum(), at: new Date().toISOString(), accepted: '' });
    } },
    h('h2', { text: `Cost for ${q.name}` }),
    q.lang === 'es' && h('p', { class: 'hint', text: 'This guest reads the site in Spanish, so the concepts are suggested in Spanish.' }),
    h('p', { class: 'hint', text: 'Lines at 0 appear as “Included”.' }), lines, btn('Add a line', () => { d.lines.push({ text: '', amount: 0 }); draw(); lines.lastChild.firstChild.focus(); }), total,
    h('div', { class: 'dlg__dates' }, choice('Currency', ['USD', 'MXN', 'EUR', 'CAD'].map((x) => [x, x]), d.currency, (v) => { d.currency = v; show(); }),
      input('Deposit to hold the dates (optional)', { type: 'number', min: 0, step: 'any', value: d.deposit || '', oninput: (e) => { d.deposit = +e.target.value || 0; } })),
    input('Payment link, from Stripe, Mercado Pago, PayPal… (optional)', { type: 'url', value: d.pay, placeholder: 'https://', oninput: (e) => { d.pay = e.target.value.trim(); } }),
    input('What it includes, or conditions (optional)', { rows: 2, value: d.note, maxLength: 1000, oninput: (e) => { d.note = e.target.value; } }),
    check('Tell the guest with a message', true, (v) => { tell = v; }), msg,
    h('div', { class: 'dlg__actions' }, btn('Cancel', () => close(null)), h('button', { class: 'btn btn--solid' }, 'Save the cost')));
  }, true);
  if (!result) return;
  // Un pago marcado vale para el importe de entonces: si cambia, se quita la marca.
  const unpaid = !!q.paid && (q.quote?.total !== result.total || q.quote?.currency !== result.currency);
  await run(async () => {
    put(q, await store.updateInquiry(q.id, { quote: result, ...(unpaid && { paid: '' }), log: `Cost sent: ${money(result.total, result.currency)}`, ...(q.status === 'new' && { status: 'replied' }) }));
    if (tell) put(q, await store.replyInquiry(q.id, q.lang === 'es' ? `Hola, ${q.name.split(' ')[0]}:\n\nEl costo de tu estancia ya está en tu página de Nikan Ká. Si todo está bien, acéptalo ahí mismo y te confirmamos.` : `Hello ${q.name.split(' ')[0]},\n\nThe cost of your stay is now on your Nikan Ká page. If everything is right, accept it there and we will confirm.`));
  }, unpaid ? 'Cost saved. It is no longer marked as paid, because the amount changed.' : 'Cost saved on the guest’s page');
  render();
}

// ───────────── confirmar, borrar, exportar ─────────────
async function confirmStay(q) {
  const hit = clash(q.arrival, q.departure, q.houses);
  if (hit) { render(); return toast(`These dates cannot be reserved: they overlap with ${clashText(hit)}.`, true); }
  const entry = { id: uid(), from: q.arrival, to: q.departure, status: 'booked', label: q.name, inquiry: q.id, houses: q.houses || [] };
  S.calendar.push(entry);
  if (!await run(async () => { await store.saveCalendar(S.calendar); put(q, await store.updateInquiry(q.id, { status: 'confirmed', log: 'Stay confirmed and dates reserved' })); }, 'Confirmed: the dates are now booked')) S.calendar = S.calendar.filter((e) => e !== entry);
  render();
}
/** Libera las fechas de una estancia confirmada y deja su solicitud en otro estado. */
export async function releaseStay(q, status) {
  const calendar = S.calendar.filter((e) => e.inquiry !== q.id);
  await run(async () => {
    await store.saveCalendar(calendar);
    S.calendar = calendar;
    put(q, await store.updateInquiry(q.id, { status, log: `Status: ${STATUS[status]}. Dates freed` }));
  }, 'Dates freed');
  render();
}
async function remove(q) {
  const own = S.calendar.some((e) => e.inquiry === q.id);
  if (!await ask(`Delete the inquiry from ${q.name}? Its page will stop working and this cannot be undone.${own ? ' Its dates stay reserved in the calendar.' : ''}`, 'Yes, delete')) return;
  if (await run(() => store.deleteInquiry(q.id), 'Inquiry deleted')) { S.inquiries = S.inquiries.filter((x) => x !== q); delete S.drafts[q.id]; }
  render();
}
const exportAll = () => csv(`nikan-ka-inquiries-${today()}.csv`, [['Code', 'Received', 'Type', 'Status', 'Name', 'Email', 'Phone', 'Language', 'Arrival', 'Departure', 'Guests', 'Kind', 'Houses', 'Experiences', 'Message', 'Cost', 'Currency', 'Paid', 'Note'],
  ...S.inquiries.map((q) => [q.code, q.at, TYPE[typeOf(q)], statusName(q), q.name, q.email, q.phone, q.lang, q.arrival, q.departure, q.guests, q.kind, typeOf(q) === 'stay' ? housesText(q.houses) : '', chosen(q).map((i) => i.name.en).join('; '), q.message, q.quote?.total, q.quote?.currency, q.paid, q.note])]);

VIEWS.inquiries = viewInquiries;
