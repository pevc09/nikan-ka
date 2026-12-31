// La página de cada huésped: cómo va su solicitud, su cotización, sus días y la conversación.
import { el, t, lang, locale, pick, translate, switchLang } from './lang.js?v=20';
import { fmtDay, fmtRange, addDays } from './content.js?v=20';
import { loadStay, stayAction, mode } from './store.js?v=20';
import { dayArc, clock } from './arc.js?v=20';
import { toMin, money, icsOf, download, isMeal } from './plan.js?v=20';
import { here, sun } from './astro.js?v=20';

const main = document.querySelector('#main');
const PLACE = 'C. de los Doctores 15, Lomas de Jiutepec, 62550 Jiutepec, Morelos, México';
const HOUSE = { fuego: ['Air building', 'Edificio Aire'], tierra: ['Earth building', 'Edificio Tierra'], agua: ['Water building', 'Edificio Agua'] };
const KIND = { 'Spiritual retreat': 'Retiro espiritual', 'Corporate retreat': 'Retiro corporativo', 'Family reunion': 'Reunión familiar', 'Creative workshop': 'Taller creativo', 'Time to rest': 'Unos días de descanso', 'Something else': 'Otra cosa' };

translate();
document.title = t('My stay | Nikan Ká', 'Mi estancia | Nikan Ká');
const langBtn = document.querySelector('#lang');
langBtn.textContent = lang === 'es' ? 'EN' : 'ES';
langBtn.setAttribute('aria-label', lang === 'es' ? 'Switch to English' : 'Cambiar a español');
langBtn.addEventListener('click', switchLang);
// Los colores de la página son los de la hora que es en el santuario.
{ const { day, min } = here(), s = sun(day); document.documentElement.dataset.theme = min < s.rise - 60 || min > s.set + 90 ? 'night' : min < s.rise + 60 ? 'dawn' : min > s.set - 40 ? 'dusk' : 'midday'; }

const key = /k=(\w{8,64})/.exec(location.hash)?.[1] || '';
let q, contact = {};
const when = (iso) => new Date(iso).toLocaleString(locale, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const link = (href, text, solid) => el('a', { class: `btn${solid ? ' btn--solid' : ''}`, href, target: '_blank', rel: 'noopener', text });

function headline() {
  const first = q.name.split(' ')[0], paid = q.quote && q.paid;
  if (q.type === 'question') return [t(`Hello, ${first}`, `Hola, ${first}`), q.thread?.some((m) => m.by === 'host') ? t('We have answered your question.', 'Ya respondimos tu pregunta.') : t('We have your question. You will read our answer here.', 'Tenemos tu pregunta. Aquí leerás nuestra respuesta.')];
  if (q.status === 'declined') return [t(`We could not host you this time, ${first}`, `Esta vez no pudimos recibirte, ${first}`), t('Read our message below. We would love to find you other dates.', 'Lee nuestro mensaje más abajo. Nos encantaría encontrarte otras fechas.')];
  if (q.status === 'confirmed') return [t(`We are waiting for you, ${first}`, `Te esperamos, ${first}`), paid ? t('Your stay is confirmed and your payment received.', 'Tu estancia está confirmada y recibimos tu pago.') : t('Your stay is confirmed.', 'Tu estancia está confirmada.')];
  if (q.quote?.accepted) return [t(`Almost there, ${first}`, `Ya casi, ${first}`), t('You accepted the cost. We will confirm your stay shortly.', 'Aceptaste el costo. En breve confirmamos tu estancia.')];
  if (q.quote) return [t(`Your stay is ready, ${first}`, `Tu estancia está lista, ${first}`), t('Look at the cost and accept it if everything is right.', 'Revisa el costo y acéptalo si todo está bien.')];
  return [t(`Hello, ${first}`, `Hola, ${first}`), t('We have your request and are checking the dates. You will read our answer here.', 'Tenemos tu solicitud y estamos revisando las fechas. Aquí leerás nuestra respuesta.')];
}
function track() {
  const steps = [[t('Request sent', 'Solicitud enviada'), true], [t('Answered', 'Respondida'), q.status !== 'new' || !!q.quote], [t('Cost accepted', 'Costo aceptado'), !!q.quote?.accepted || q.status === 'confirmed'], [t('Confirmed', 'Confirmada'), q.status === 'confirmed']];
  const now = steps.filter((s) => s[1]).length - 1;
  return el('ol', { class: 'track' }, steps.map(([name, done], i) => el('li', { class: `${done ? 'is-done' : ''}${i === now ? ' is-now' : ''}`, 'aria-current': i === now ? 'step' : null, text: name })));
}
function quote() {
  const c = q.quote;
  if (!c) return null;
  const pay = /^https:\/\//i.test(c.pay || '') && !q.paid && c.accepted;
  const note = el('p', { class: 'stay__note', role: 'status' });
  return el('section', { class: 'panel' }, el('h2', { text: t('The cost of your stay', 'El costo de tu estancia') }),
    el('p', { class: 'quote__total', text: money(+c.total, c.currency, locale) }),
    el('dl', { class: 'quote__lines' }, (c.lines || []).map((l) => el('div', {}, el('dt', { text: l.text }), el('dd', { text: +l.amount ? money(+l.amount, c.currency, locale) : t('Included', 'Incluido') }))),
      +c.deposit > 0 && el('div', {}, el('dt', { text: t('To pay now, to hold your dates', 'A pagar ahora, para apartar tus fechas') }), el('dd', { text: money(+c.deposit, c.currency, locale) }))),
    c.note && el('p', { class: 'guest__lede', text: c.note }),
    el('p', { class: 'stay__tools no-print' },
      !c.accepted && q.status !== 'confirmed' && q.status !== 'declined' && el('button', { type: 'button', class: 'btn btn--solid', text: t('Accept this cost', 'Aceptar este costo'), onclick: (e) => act(e.currentTarget, note, 'accept') }),
      pay && link(c.pay, t('Go to payment', 'Ir a pagar'), true)),
    q.paid ? el('p', { class: 'guest__lede', text: t(`Payment received on ${when(q.paid)}`, `Pago recibido el ${when(q.paid)}`) }) : c.accepted && el('p', { class: 'guest__lede', text: pay ? t('The payment opens on a secure page outside this site.', 'El pago se abre en una página segura, fuera de este sitio.') : t(`You accepted it on ${when(c.accepted)}.`, `Lo aceptaste el ${when(c.accepted)}.`) }), note);
}
async function act(btn, note, action, text) {
  btn.disabled = true;
  try { ({ stay: q } = await stayAction(key, action, text)); draw(); return true; } catch (e) {
    note.textContent = e.status === 429 ? t('Too many messages for now. Try again later.', 'Demasiados mensajes por ahora. Inténtalo más tarde.') : t('It could not be sent. Try again.', 'No se pudo enviar. Inténtalo de nuevo.');
    note.classList.add('is-error'); btn.disabled = false; return false;
  }
}
function facts() {
  if (!q.arrival) return null;
  const nights = Math.round((new Date(`${q.departure}T12:00`) - new Date(`${q.arrival}T12:00`)) / 864e5);
  return el('section', {}, el('h2', { text: q.type === 'event' ? q.kind : fmtRange(q.arrival, q.departure, lang) }),
    el('p', { class: 'guest__lede', text: [q.type === 'event' ? fmtRange(q.arrival, q.departure, lang) : t(`${nights} ${nights === 1 ? 'night' : 'nights'}`, `${nights} ${nights === 1 ? 'noche' : 'noches'}`), t(`${q.guests} ${q.guests === 1 ? 'guest' : 'guests'}`, `${q.guests} ${q.guests === 1 ? 'huésped' : 'huéspedes'}`), q.type !== 'event' && (q.houses?.length ? q.houses.map((h) => t(...(HOUSE[h] || [h, h]))).join(', ') : t('The whole sanctuary', 'Todo el santuario')), q.type !== 'event' && t(q.kind, KIND[q.kind] || q.kind)].filter(Boolean).join(', ') }),
    el('p', { class: 'stay__tools no-print' },
      el('button', { type: 'button', class: 'btn', text: t('Add to my calendar', 'Agregar a mi calendario'), onclick: () => download('nikan-ka.ics', icsOf({ id: q.code, arrival: q.arrival, departure: q.departure, title: `Nikan Ká${q.status === 'confirmed' ? '' : t(' (to be confirmed)', ' (por confirmar)')}`, place: PLACE, items: (q.items || []).map((i) => ({ date: addDays(q.arrival, i.day), at: i.at, name: pick(i.name) })) }), 'text/calendar') }),
      link('https://www.google.com/maps/dir/?api=1&destination_place_id=ChIJD_5UTKnfzYURX3ht2hqaSgk&destination=' + encodeURIComponent(`Nikan Ká, ${PLACE}`), t('How to get there', 'Cómo llegar')),
      el('button', { type: 'button', class: 'btn', text: t('Print', 'Imprimir'), onclick: () => print() })));
}
function days() {
  if (!q.items?.length) return null;
  const used = [...new Set(q.items.map((i) => i.day))].sort((a, b) => a - b);
  return el('section', {}, el('h2', { text: t('Your days', 'Tus días') }), el('div', { class: 'itin' }, used.map((d) => {
    const date = addDays(q.arrival, d), list = q.items.filter((i) => i.day === d).sort((a, b) => toMin(a.at) - toMin(b.at)).map((i) => ({ at: i.at, img: /^assets\/img\/[\w-]+\.webp$/.test(i.img) ? i.img : 'assets/img/aerial-poster.webp', name: pick(i.name), meal: isMeal(i) }));
    return el('div', {}, el('h3', { text: fmtDay(date, lang, { weekday: 'long', day: 'numeric', month: 'long' }) }), dayArc({ day: date, items: list, label: list.map((i) => i.name).join(', ') }),
      el('ul', { class: 'hours' }, list.map((i) => el('li', { class: i.meal ? 'is-meal' : '' }, el('time', { text: clock(toMin(i.at)) }), el('span', { class: 'hours__name', text: i.name }), i.meal && el('span', { class: 'hours__in', text: t('Included', 'Incluido') })))));
  })));
}
function talk() {
  const note = el('p', { class: 'stay__note', role: 'status' }), area = el('textarea', { rows: 3, maxLength: 2000, 'aria-label': t('Your message', 'Tu mensaje'), placeholder: t('Write to us here', 'Escríbenos aquí') });
  const all = [...(q.message ? [{ by: 'guest', at: q.at, text: q.message }] : []), ...(q.thread || [])];
  const wa = String(contact.whatsapp || '').replace(/\D/g, '');
  return el('section', { class: 'panel' }, el('h2', { text: t('Our conversation', 'Nuestra conversación') }),
    el('div', { class: 'thread' }, all.length ? all.map((m) => el('div', { class: `msg${m.by === 'guest' ? ' msg--mine' : ''}` }, m.text, el('small', { text: `${m.by === 'guest' ? t('You', 'Tú') : 'Nikan Ká'}, ${when(m.at)}` }))) : el('p', { class: 'guest__lede', text: t('Is there anything you want to change or ask? Write it here.', '¿Quieres cambiar o preguntar algo? Escríbelo aquí.') })),
    el('form', { class: 'write no-print', onsubmit: (e) => { e.preventDefault(); if (area.value.trim()) act(e.submitter, note, 'message', area.value.trim()); else area.focus(); } }, area, note,
      el('p', { class: 'stay__tools', style: 'margin-top:0' }, el('button', { class: 'btn btn--solid', text: t('Send message', 'Enviar mensaje') }), wa.length >= 8 && link(`https://wa.me/${wa}?text=${encodeURIComponent(`${q.code}: `)}`, 'WhatsApp'))));
}
function draw() {
  const [h, p] = headline(), y = scrollY;
  main.replaceChildren(...[el('div', {}, el('h1', { text: h }), el('p', { class: 'guest__lede', text: p }), el('p', { class: 'sent__code' }, el('strong', { text: q.code })),
    mode === 'demo' && el('p', { class: 'guest__lede no-print', text: t('Preview: this request lives only in this browser. Answer it from the admin panel to see it change here.', 'Vista previa: esta solicitud vive solo en este navegador. Respóndela desde el panel para verla cambiar aquí.') })),
  q.type !== 'question' && q.status !== 'declined' && track(), quote(), facts(), days(), talk()].filter(Boolean));
  scrollTo(0, y);
}
const lost = (h, p) => main.replaceChildren(el('div', {}, el('h1', { text: h }), el('p', { class: 'guest__lede', text: p }), el('p', { class: 'stay__tools' }, el('a', { class: 'btn btn--solid', href: './#reserve', text: t('Design my stay', 'Diseñar mi estancia') }), el('a', { class: 'btn', href: 'mailto:info@nikan-ka.com', text: 'info@nikan-ka.com' }))));

async function load(first) {
  try { const r = await loadStay(key); if (!first && JSON.stringify(r.stay) === JSON.stringify(q)) return; q = r.stay; contact = r.contact || {}; draw(); } catch (e) {
    if (!first) return;
    lost(e.status === 404 ? t('We did not find this request', 'No encontramos esta solicitud') : t('The page could not be opened', 'No se pudo abrir la página'), e.status === 404 ? t('Check that the link is complete. In the preview, it opens only in the browser that sent it.', 'Revisa que el enlace esté completo. En la vista previa, solo se abre en el navegador que la envió.') : t('Check your connection and try again.', 'Revisa tu conexión e inténtalo de nuevo.'));
  }
}
if (key) load(true); else lost(t('This link is incomplete', 'Este enlace está incompleto'), t('Open it from the message we sent you, or send a new request.', 'Ábrelo desde el mensaje que te enviamos, o envía una solicitud nueva.'));
// Al volver a la pestaña se busca si ya hay respuesta, salvo que esté escribiendo.
addEventListener('visibilitychange', () => { if (!document.hidden && q && !main.querySelector('textarea')?.value) load(false); });
addEventListener('hashchange', () => location.reload());
