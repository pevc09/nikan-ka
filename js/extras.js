// Lo que rodea a la estancia: el cielo de ahora, avisos, retiros con fecha, artículos, preguntas y boletín.
import { el, t, lang, locale, pick } from './lang.js?v=13';
import { fmtRange, srcOf, today, SOCIAL } from './content.js?v=13';
import { sendInquiry, subscribe } from './store.js?v=13';
import { here, sun, moonName } from './astro.js?v=13';
import { clock } from './arc.js?v=13';
import { money } from './plan.js?v=13';

const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];
const lock = (dlg) => { dlg.showModal(); document.body.classList.add('is-locked'); };
/** Un diálogo que se cierra con su botón, con Escape o tocando fuera. */
function closable(dlg, after) {
  dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.closest('[data-close]')) dlg.close(); });
  dlg.addEventListener('close', () => { document.body.classList.remove('is-locked'); if (after) after(); });
}

// ───────── ahora mismo en el santuario ─────────
function initNow() {
  const box = $('#now');
  const draw = () => {
    const { day, min } = here(), s = sun(day);
    const next = min < s.rise ? t(`the sun rises at ${clock(s.rise)}`, `amanece a las ${clock(s.rise)}`) : min < s.set ? t(`the sun sets at ${clock(s.set)}`, `el sol se pone a las ${clock(s.set)}`) : moonName(day)[lang === 'es' ? 1 : 0].toLowerCase();
    box.textContent = t(`Now at the sanctuary it is ${clock(min)}: ${next}`, `Ahora en el santuario son las ${clock(min)}: ${next}`);
    box.hidden = false;
  };
  draw();
  setInterval(draw, 30000);
}

// ───────── aviso y contacto, según Ajustes ─────────
function initContact({ notice, contact = {}, preview }) {
  const n = $('#notice'), text = preview ? t('Preview: these changes are not published yet.', 'Vista previa: estos cambios aún no están publicados.') : pick(notice);
  let closed = '';
  try { closed = sessionStorage.getItem('nk-notice') || ''; } catch { /* nada */ }
  if (text && closed !== text) {
    n.append(el('span', { text }), el('button', { type: 'button', 'aria-label': t('Close', 'Cerrar'), text: '×', onclick: () => { n.hidden = true; try { sessionStorage.setItem('nk-notice', text); } catch { /* nada */ } } }));
    n.hidden = false;
  }
  const links = [], phone = String(contact.whatsapp || '').replace(/\D/g, '');
  if (phone.length >= 8) links.push(['WhatsApp', `https://wa.me/${phone}?text=${encodeURIComponent(t('Hello, I am writing from the Nikan Ká website.', 'Hola, les escribo desde el sitio de Nikan Ká.'))}`]);
  for (const [k, name, base] of [['instagram', 'Instagram', 'https://www.instagram.com/'], ['facebook', 'Facebook', 'https://www.facebook.com/']]) {
    const v = String(contact[k] ?? SOCIAL[k]).trim();
    if (v) links.push([name, /^https:\/\//i.test(v) ? v : base + encodeURIComponent(v.replace(/^@/, ''))]);
  }
  $('#social').append(...links.map(([text, href]) => el('a', { href, target: '_blank', rel: 'noopener', text })));
}

// ───────── pregunta suelta o lugar en un retiro ─────────
function initAsk({ sound }) {
  const dlg = $('#ask'), form = $('#ask-form'), note = $('#ask-note'), go = $('[type="submit"]', form);
  let retreat = null;
  closable(dlg);
  $('[data-close]', dlg).setAttribute('aria-label', t('Close', 'Cerrar'));
  function open(ev = null) {
    retreat = ev;
    $('#ask-title').textContent = ev ? t('Save my place', 'Apartar mi lugar') : t('Ask us anything', 'Pregúntanos lo que quieras');
    $('#ask-lede').textContent = ev ? `${pick(ev.title)}, ${fmtRange(ev.from, ev.to, lang)}` : t('We will answer you by email.', 'Te respondemos por correo.');
    $('#ask-guests').hidden = !ev;
    if (ev && ev.left != null) form.guests.max = ev.left;
    $('#ask-what').textContent = ev ? t('Anything we should know? (optional)', '¿Algo que debamos saber? (opcional)') : t('Your question', 'Tu pregunta');
    go.textContent = ev ? t('Ask for my place', 'Pedir mi lugar') : t('Send', 'Enviar');
    go.hidden = false;
    note.textContent = ''; note.classList.remove('is-error');
    lock(dlg); sound.knock(0.1); form.elements.name.focus();
  }
  const fail = (msg, f) => { note.textContent = msg; note.classList.add('is-error'); f?.focus(); };
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = form.elements, places = +f.guests.value || 1;
    if (!f.name.value.trim()) return fail(t('Tell us your name.', 'Dinos tu nombre.'), f.name);
    if (!f.email.value.trim() || !f.email.validity.valid) return fail(t('Write an email address where we can reply.', 'Escribe un correo donde podamos responderte.'), f.email);
    if (!retreat && f.message.value.trim().length < 3) return fail(t('Write your question.', 'Escribe tu pregunta.'), f.message);
    if (retreat && retreat.left != null && places > retreat.left) return fail(t(`Only ${retreat.left} places are left.`, `Solo quedan ${retreat.left} lugares.`), f.guests);
    go.disabled = true;
    note.classList.remove('is-error'); note.textContent = t('Sending…', 'Enviando…');
    const q = { type: retreat ? 'event' : 'question', name: f.name.value.trim(), email: f.email.value.trim(), message: f.message.value.trim(), website: f.website.value, lang };
    if (retreat) Object.assign(q, { event: retreat.id, arrival: retreat.from, departure: retreat.to, guests: places, kind: retreat.title.en });
    try {
      const res = await sendInquiry(q);
      form.reset(); go.hidden = true;
      note.replaceChildren(
        res.demo ? t('Preview: it was saved only in this browser. For anything real, write to info@nikan-ka.com. ', 'Vista previa: quedó guardado solo en este navegador. Para algo real, escribe a info@nikan-ka.com. ') : t('Received. We will write to you soon. ', 'Recibido. Te escribiremos pronto. '),
        el('a', { href: `stay.html#k=${res.key}`, text: t('Follow it here', 'Síguelo aquí') }));
      sound.bowl(196, 0.35);
    } catch (err) { fail(err.status === 429 ? t('Too many messages for now. Try again later.', 'Demasiados mensajes por ahora. Inténtalo más tarde.') : t('It could not be sent. Write to info@nikan-ka.com.', 'No se pudo enviar. Escribe a info@nikan-ka.com.')); }
    go.disabled = false;
  });
  $('#ask-open').addEventListener('click', () => open());
  return open;
}

// ───────── retiros con fecha ─────────
function initRetreats({ events = [], rates }, { ask, albums }) {
  const sec = $('#retreats'), list = events.filter((e) => e.to > today()).sort((a, b) => a.from.localeCompare(b.from));
  // Sin retiros el apartado se retira del todo: así el reloj y los colores del día no cuentan con él.
  if (!list.length) return sec.remove();
  $('#retreats-list').append(...list.map((e) => {
    const full = e.left === 0, price = +e.price ? money(+e.price, e.currency || rates?.currency || 'USD', locale) : '';
    const li = el('li', { class: 'card' }, el('button', { type: 'button', class: 'shot' }, el('img', { src: srcOf(e.img || 'assets/img/gather-ceremony.webp'), alt: '', loading: 'lazy' })),
      el('p', { class: 'post__tag', text: fmtRange(e.from, e.to, lang) }), el('h3', { text: pick(e.title) }), el('p', { class: 'card__text', text: pick(e.text) }),
      el('p', { class: 'retreat__meta', text: [price && t(`${price} per person`, `${price} por persona`), full ? t('Full', 'Lleno') : e.left != null ? t(`${e.left} places left`, `Quedan ${e.left} lugares`) : ''].filter(Boolean).join(', ') }),
      el('button', { type: 'button', class: 'btn btn--solid', disabled: full, onclick: () => ask(e), text: full ? t('No places left', 'Sin lugares') : t('Save my place', 'Apartar mi lugar') }));
    return li;
  }));
  $('.footer__cols nav').append(el('a', { href: '#retreats', text: t('Upcoming retreats', 'Próximos retiros') }));
}

// ───────── artículos ─────────
function initReader({ sound, albums }) {
  const dlg = $('#reader'), posts = $$('#posts > .card').filter((c) => $('.post__body', c)?.textContent.trim());
  closable(dlg, () => { if (location.hash.startsWith('#journal/')) history.replaceState(null, '', location.pathname + location.search); });
  const show = (card) => {
    const i = posts.indexOf(card), next = posts[(i + 1) % posts.length], photos = albums.photosOf(card), title = $('h3', card).textContent;
    const text = $('.post__body', card).textContent.trim(), mins = Math.max(1, Math.round(text.split(/\s+/).length / 200));
    dlg.replaceChildren(el('article', { class: 'reader__in' },
      el('button', { type: 'button', class: 'album__close', 'data-close': '', 'aria-label': t('Close', 'Cerrar'), text: '×' }),
      el('p', { class: 'post__tag', text: `${$('.post__tag', card).textContent}, ${t(`${mins} min read`, `${mins} min de lectura`)}` }),
      el('h2', { id: 'reader-title', text: title }),
      el('div', { class: 'reader__pics' }, photos.slice(0, 3).map((p, k) => el('button', { type: 'button', class: 'shot', 'aria-label': p.alt || albums.caption(p.src) || title, onclick: () => { dlg.close(); albums.open(photos, { title, start: k }); } }, el('img', { src: p.poster || p.src, alt: '' })))),
      el('div', { class: 'reader__text' }, text.split(/\n\s*\n/).map((p) => el('p', { text: p.trim() }))),
      el('div', { class: 'reader__foot' },
        el('button', { type: 'button', class: 'btn', text: t('Copy link', 'Copiar enlace'), onclick: async (e) => { const b = e.currentTarget; try { await navigator.clipboard.writeText(location.href); b.textContent = t('Copied', 'Copiado'); } catch { /* sin permiso para copiar */ } } }),
        el('a', { class: 'btn btn--solid', href: '#reserve', 'data-close': '', text: t('Design my stay', 'Diseñar mi estancia') }),
        next !== card && el('button', { type: 'button', class: 'btn', onclick: () => show(next), text: t('Next article', 'Siguiente artículo') }))));
    history.replaceState(null, '', `#journal/${card.dataset.id}`);
    if (!dlg.open) lock(dlg);
    dlg.scrollTop = 0; sound.whoosh();
  };
  posts.forEach((c) => { c.__open = () => show(c); c.append(el('span', { class: 'link', text: t('Read more', 'Leer más') })); });
  const linked = () => { const m = /^#journal\/(\w+)$/.exec(location.hash); return m && posts.find((c) => c.dataset.id === m[1]); };
  if (linked()) setTimeout(() => show(linked() || posts[0]), 600);
  addEventListener('hashchange', () => { if (linked()) show(linked()); });
}

// ───────── boletín ─────────
function initNews({ sound }) {
  const form = $('#news'), note = $('.news__note', form), go = $('button', form);
  form.noValidate = true;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = form.elements.email;
    if (!input.value.trim() || !input.validity.valid) { note.textContent = t('Write a valid email address.', 'Escribe un correo válido.'); return input.focus(); }
    go.disabled = true;
    try {
      const res = await subscribe(input.value.trim(), lang);
      note.textContent = res.demo ? t('Preview: your email was saved only in this browser.', 'Vista previa: tu correo quedó guardado solo en este navegador.') : t('Done. You are on the list.', 'Listo. Ya estás en la lista.');
      form.reset(); sound.bowl(220, 0.3);
    } catch { note.textContent = t('It could not be saved. Try again later.', 'No se pudo guardar. Inténtalo más tarde.'); }
    go.disabled = false;
  });
}

export function initExtras(site, { sound, albums }) {
  initNow();
  initContact(site);
  const ask = initAsk({ sound });
  initRetreats(site, { ask, albums });
  initReader({ sound, albums });
  initNews({ sound });
}
