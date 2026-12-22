// Panel de administración de Nikan Ká: consultas, calendario, contenido del sitio y ajustes.
// Todo el texto que viene de fuera (consultas, contenido) se pinta con textContent, nunca como HTML.
import * as store from '../js/store.js?v=5';
import { toSpanish } from '../js/translate.js?v=5';
import { SCHEMA, VERSION, readContent, srcOf, today, addDays, overlaps, fmtDay, fmtRange, monthGrid } from '../js/content.js?v=5';

const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];
/** Crea un elemento: h('p', { class, text, onclick, … }, ...hijos). */
const h = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k in n) n[k] = v;
    else n.setAttribute(k, v);
  }
  n.append(...kids.flat(3).filter((x) => x != null && x !== false && x !== ''));
  return n;
};
const uid = () => Math.random().toString(36).slice(2, 10);
const nights = (a, b) => Math.round((new Date(`${b}T12:00`) - new Date(`${a}T12:00`)) / 864e5);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const STATUS = { new: 'New', replied: 'In conversation', confirmed: 'Confirmed', declined: 'Declined' };
const KIND = { booked: 'Booked', hold: 'On hold', blocked: 'Blocked' };
const now = new Date();
const S = { view: 'inquiries', defaults: null, content: null, saved: '', inquiries: [], calendar: [], comments: [], settings: { email: '' }, filter: 'open', voices: 'new', month: { y: now.getFullYear(), m: now.getMonth() }, pick: null, open: new Set() };

// ───────────── avisos y diálogos ─────────────
let toastTimer;
function toast(text, bad = false) {
  const t = $('#toast');
  t.textContent = text;
  t.className = `toast is-on${bad ? ' is-bad' : ''}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = 'toast'; }, bad ? 6000 : 2600);
}
/** Abre un diálogo; build(close) devuelve su contenido y close(valor) lo cierra. */
function modal(build) {
  const dlg = $('#dlg');
  return new Promise((done) => {
    let result = null;
    dlg.replaceChildren(build((v) => { result = v; dlg.close(); }));
    dlg.onclose = () => done(result);
    dlg.showModal();
  });
}
const ask = (text, ok) => modal((close) => h('form', { class: 'dlg__body', onsubmit: (e) => { e.preventDefault(); close(true); } },
  h('p', { text }),
  h('div', { class: 'dlg__actions' }, h('button', { type: 'button', class: 'btn', onclick: () => close(false) }, 'Cancel'), h('button', { class: 'btn btn--danger' }, ok))));
/** Ejecuta una acción que guarda en el servidor y avisa si falla. */
async function run(fn, done) {
  try { await fn(); if (done) toast(done); return true; } catch (e) {
    if (e.status === 401) { toast('Your session has ended. Please sign in again.', true); setTimeout(() => location.reload(), 1500); } else toast(e.message, true);
    return false;
  }
}

// ───────────── arranque y acceso ─────────────
async function boot() {
  let st;
  try { st = await store.connect(); } catch (e) { $('#boot').textContent = `The admin could not be opened: ${e.message}`; return; }
  $('#boot').hidden = true;
  $('#demo').hidden = st.mode !== 'demo';
  if (st.authed) return start();
  const form = $('#gate-form'), msg = $('#gate-msg');
  $('#gate').hidden = false;
  $('#gate-lede').textContent = st.setup ? 'This is the first time the admin is opened. Create its password: at least 10 characters.' : 'Enter the password to sign in.';
  $('#gate-repeat').hidden = !st.setup;
  if (st.setup) { form.password.autocomplete = 'new-password'; form.password.minLength = 10; $('#gate-go').textContent = 'Create password and sign in'; }
  form.password.focus();
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (st.setup && form.password.value !== form.repeat.value) { msg.textContent = 'The two passwords do not match.'; return; }
    $('#gate-go').disabled = true;
    try { await (st.setup ? store.setup : store.login)(form.password.value); form.reset(); $('#gate').hidden = true; await start(); } catch (err) { msg.textContent = err.message; }
    $('#gate-go').disabled = false;
  });
}

const merge = (def, saved) => {
  const out = structuredClone(def);
  if (saved && saved.v === VERSION) for (const k of Object.keys(def)) if (saved[k]) out[k] = { ...out[k], ...structuredClone(saved[k]) };
  out.v = VERSION;
  return out;
};

async function start() {
  const [data, html] = await Promise.all([store.load(), fetch('../index.html').then((r) => r.text())]);
  S.defaults = readContent(new DOMParser().parseFromString(html, 'text/html'));
  S.content = merge(S.defaults, data.content);
  S.saved = JSON.stringify(S.content);
  Object.assign(S, { inquiries: data.inquiries, calendar: data.calendar, comments: data.comments, settings: data.settings });
  $('#app').hidden = false;
  $('#tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-view]'); if (b) go(b.dataset.view); });
  $('#save').addEventListener('click', publish);
  $('#discard').addEventListener('click', () => { S.content = JSON.parse(S.saved); render(); touched(); });
  addEventListener('beforeunload', (e) => { if (dirty()) e.preventDefault(); });
  go(location.hash.slice(1));
}

// ───────────── navegación ─────────────
const VIEWS = {
  inquiries: viewInquiries, calendar: viewCalendar, comments: viewComments,
  ...Object.fromEntries(Object.keys(SCHEMA).map((k) => [k, () => viewContent(k)])),
  settings: viewSettings,
};
function render() {
  $('#view').replaceChildren(...[VIEWS[S.view]()].flat(3).filter(Boolean));
  const fresh = S.inquiries.filter((q) => q.status === 'new').length;
  $('#badge').hidden = !fresh;
  $('#badge').textContent = fresh;
  const waiting = S.comments.filter((c) => c.status === 'new').length;
  $('#badge-comments').hidden = !waiting;
  $('#badge-comments').textContent = waiting;
}
function go(name) {
  S.view = VIEWS[name] ? name : 'inquiries';
  S.pick = null;
  history.replaceState(null, '', `#${S.view}`);
  $$('#tabs [data-view]').forEach((b) => { const on = b.dataset.view === S.view; b.toggleAttribute('aria-current', on); if (on) b.scrollIntoView({ block: 'nearest', inline: 'center' }); });
  render();
  scrollTo(0, 0);
}
const head = (title, lede) => h('header', { class: 'view__head' }, h('h1', { text: title }), lede && h('p', { text: lede }));

// ───────────── consultas ─────────────
const FILTERS = {
  open: ['Pending', (q) => q.status === 'new' || q.status === 'replied'],
  confirmed: ['Confirmed', (q) => q.status === 'confirmed'],
  declined: ['Declined', (q) => q.status === 'declined'],
  all: ['All', () => true],
};

function viewInquiries() {
  const list = S.inquiries.filter(FILTERS[S.filter][1]);
  return [
    head('Inquiries', 'Date requests sent from the website. Reply, keep track of each one, and reserve its dates when you confirm it.'),
    h('div', { class: 'chips', role: 'group', 'aria-label': 'Filter inquiries' }, Object.entries(FILTERS).map(([k, [label, fn]]) =>
      h('button', { type: 'button', class: 'chip', 'aria-pressed': String(S.filter === k), onclick: () => { S.filter = k; render(); } }, `${label} · ${S.inquiries.filter(fn).length}`))),
    list.length ? list.map(inquiryCard) : h('div', { class: 'empty' },
      h('p', { text: S.inquiries.length ? 'No inquiries match this filter.' : 'No inquiries yet. When someone requests dates on the website, they will appear here.' }),
      store.mode === 'demo' && !S.inquiries.length && h('button', { type: 'button', class: 'btn', onclick: sampleInquiry }, 'Create a sample inquiry')),
  ];
}

function inquiryCard(q) {
  const own = S.calendar.find((e) => e.inquiry === q.id);
  const clash = S.calendar.filter((e) => e !== own && overlaps(e, { from: q.arrival, to: q.departure }));
  const save = (patch) => { Object.assign(q, patch); return run(() => store.updateInquiry(q), 'Saved').then(render); };
  const phone = (q.phone || '').replace(/\D/g, '');
  const hello = `Hello ${q.name},\n\nThank you for writing to Nikan Ká. `;
  const subject = 'Your request at Nikan Ká';
  return h('article', { class: `card inq is-${q.status}` },
    h('header', { class: 'inq__head' },
      h('span', { class: `tag tag--${q.status}`, text: STATUS[q.status] }),
      h('h2', { text: q.name }),
      h('p', { class: 'inq__when', text: `Received ${new Date(q.at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}` })),
    h('p', { class: 'inq__stay', text: `${fmtRange(q.arrival, q.departure)} · ${plural(nights(q.arrival, q.departure), 'night', 'nights')} · ${plural(q.guests, 'guest', 'guests')}${q.kind ? ` · ${q.kind}` : ''}` }),
    h('p', { class: 'inq__contact' }, h('a', { href: `mailto:${q.email}`, text: q.email }), q.phone && ` · ${q.phone}`),
    q.message && h('blockquote', { text: q.message }),
    own && h('p', { class: 'note note--ok', text: 'These dates are already reserved in the calendar.' }),
    !own && clash.length > 0 && h('p', { class: 'note note--warn', text: `These dates overlap with: ${clash.map((e) => `${e.label || KIND[e.status]} (${fmtRange(e.from, e.to)})`).join('; ')}.` }),
    h('div', { class: 'inq__edit' },
      h('label', { class: 'field' }, h('span', { text: 'Status' }),
        h('select', { onchange: (e) => save({ status: e.target.value }) }, Object.entries(STATUS).map(([k, label]) => h('option', { value: k, selected: q.status === k, text: label })))),
      h('label', { class: 'field' }, h('span', { text: 'Private note (only you can see it)' }),
        h('textarea', { rows: 2, value: q.note || '', onchange: (e) => save({ note: e.target.value }) }))),
    h('div', { class: 'inq__actions' },
      h('a', { class: 'btn', href: `mailto:${q.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(hello)}`, text: 'Reply by email' }),
      phone.length >= 8 && h('a', { class: 'btn', href: `https://wa.me/${phone}`, target: '_blank', rel: 'noopener', text: 'WhatsApp' }),
      !own && h('button', { type: 'button', class: 'btn btn--solid', onclick: () => confirmInquiry(q, clash) }, 'Confirm and reserve dates'),
      own && h('button', { type: 'button', class: 'btn', onclick: () => { const d = new Date(`${own.from}T12:00`); S.month = { y: d.getFullYear(), m: d.getMonth() }; go('calendar'); } }, 'View in calendar'),
      h('button', { type: 'button', class: 'btn btn--quiet', onclick: () => removeInquiry(q) }, 'Delete')));
}

async function confirmInquiry(q, clash) {
  if (clash.length) return toast('These dates cannot be reserved: they overlap with others in the calendar.', true);
  const entry = { id: uid(), from: q.arrival, to: q.departure, status: 'booked', label: q.name, inquiry: q.id };
  S.calendar.push(entry);
  q.status = 'confirmed';
  const ok = await run(async () => { await store.saveCalendar(S.calendar); await store.updateInquiry(q); }, 'Confirmed: the dates are now booked');
  if (!ok) S.calendar = S.calendar.filter((e) => e !== entry);
  render();
}
async function removeInquiry(q) {
  if (!await ask(`Delete the inquiry from ${q.name}? This cannot be undone.`, 'Yes, delete')) return;
  if (await run(() => store.deleteInquiry(q.id), 'Inquiry deleted')) S.inquiries = S.inquiries.filter((x) => x !== q);
  render();
}
async function sampleInquiry() {
  const arrival = addDays(today(), 40);
  await run(() => store.sendInquiry({ name: 'Jane Sample', email: 'jane@example.com', phone: '+1 555 000 0000', arrival, departure: addDays(arrival, 4), guests: 12, kind: 'Spiritual retreat', message: 'We are a yoga group looking for four nights with meals included. Are these dates free?', lang: 'en' }));
  S.inquiries = (await store.load()).inquiries;
  render();
}

// ───────────── comentarios de la comunidad ─────────────
const VOICES = { new: 'Waiting for approval', approved: 'Published', hidden: 'Hidden' };
function viewComments() {
  const list = S.comments.filter((c) => c.status === S.voices);
  const set = async (c, status, done) => { if (await run(() => store.updateComment(c.id, status), done)) c.status = status; render(); };
  return [
    head('Comments', 'What guests share “around the fire”. Nothing appears on the website until you publish it.'),
    h('div', { class: 'chips', role: 'group', 'aria-label': 'Filter comments' }, Object.entries(VOICES).map(([k, label]) =>
      h('button', { type: 'button', class: 'chip', 'aria-pressed': String(S.voices === k), onclick: () => { S.voices = k; render(); } }, `${label} · ${S.comments.filter((c) => c.status === k).length}`))),
    list.length ? list.map((c) => h('article', { class: 'card inq' },
      h('header', { class: 'inq__head' }, h('h2', { text: c.name }), h('p', { class: 'inq__when', text: new Date(c.at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) })),
      h('blockquote', { text: c.text }),
      c.photos.length > 0 && h('div', { class: 'album' }, c.photos.map((src, i) => h('a', { href: srcOf(src, '../'), target: '_blank', rel: 'noopener', 'aria-label': `Open photo ${i + 1}` }, h('img', { src: srcOf(src, '../'), alt: '' })))),
      h('div', { class: 'inq__actions' },
        c.status !== 'approved' && h('button', { type: 'button', class: 'btn btn--solid', onclick: () => set(c, 'approved', 'Published on the website') }, 'Publish'),
        c.status !== 'hidden' && h('button', { type: 'button', class: 'btn', onclick: () => set(c, 'hidden', 'Hidden from the website') }, 'Hide'),
        h('button', { type: 'button', class: 'btn btn--quiet', onclick: async () => {
          if (!await ask(`Delete the comment from ${c.name}${c.photos.length ? ' and its photos' : ''}? This cannot be undone.`, 'Yes, delete')) return;
          if (await run(() => store.deleteComment(c.id), 'Comment deleted')) S.comments = S.comments.filter((x) => x !== c);
          render();
        } }, 'Delete'))))
      : h('p', { class: 'empty', text: { new: 'Nothing is waiting. When a guest leaves a comment on the website, it will appear here.', approved: 'No published comments yet.', hidden: 'No hidden comments.' }[S.voices] }),
  ];
}

// ───────────── calendario ─────────────
function viewCalendar() {
  const { y, m } = S.month, t = today();
  const pending = S.inquiries.filter(FILTERS.open[1]);
  const info = (day) => {
    const cls = [], e = S.calendar.find((x) => x.from <= day && day < x.to);
    let title = 'Free';
    if (e) {
      cls.push(`is-${e.status}`, day === e.from && 'is-start', addDays(day, 1) === e.to && 'is-end');
      title = `${KIND[e.status]}${e.label ? ` · ${e.label}` : ''}`;
    } else {
      const q = pending.find((x) => x.arrival <= day && day < x.departure);
      if (q) { cls.push('is-req'); title = `Requested by ${q.name}`; }
    }
    cls.push(day < t && 'is-past', day === t && 'is-today', day === S.pick && 'is-pick');
    return { cls: cls.filter(Boolean).join(' '), title };
  };
  const shift = (n) => { const d = new Date(y, m + n, 1); S.month = { y: d.getFullYear(), m: d.getMonth() }; render(); };
  const next = new Date(y, m + 1, 1);
  const upcoming = S.calendar.filter((e) => e.to > t).sort((a, b) => a.from.localeCompare(b.from));
  return [
    head('Calendar', 'Taken dates are no longer offered on the website. To reserve, click the arrival day and then the departure day.'),
    h('div', { class: 'cal__bar' },
      h('button', { type: 'button', class: 'btn', onclick: () => shift(-1), 'aria-label': 'Previous month' }, '←'),
      h('button', { type: 'button', class: 'btn', onclick: () => { S.month = { y: now.getFullYear(), m: now.getMonth() }; render(); } }, 'Today'),
      h('button', { type: 'button', class: 'btn', onclick: () => shift(1), 'aria-label': 'Next month' }, '→'),
      h('p', { class: 'cal__hint', 'aria-live': 'polite', text: S.pick ? `Arrival: ${fmtDay(S.pick)}. Now click the departure day.` : '' }),
      S.pick && h('button', { type: 'button', class: 'btn btn--quiet', onclick: () => { S.pick = null; render(); } }, 'Cancel')),
    h('div', { class: 'cal', onclick: (ev) => { const b = ev.target.closest('.cal__day'); if (b) pickDay(b.dataset.day); } },
      monthGrid(y, m, info), monthGrid(next.getFullYear(), next.getMonth(), info)),
    h('ul', { class: 'legend' },
      [['', 'Free'], ['is-booked', KIND.booked], ['is-hold', KIND.hold], ['is-blocked', KIND.blocked], ['is-req', 'Requested (pending inquiry)']].map(([c, label]) => h('li', {}, h('span', { class: `cal__day ${c}` }), label))),
    h('h2', { class: 'sub', text: 'Upcoming taken dates' }),
    upcoming.length ? h('ul', { class: 'stays' }, upcoming.map((e) => h('li', { class: 'card stay' },
      h('span', { class: `tag tag--${e.status}`, text: KIND[e.status] }),
      h('p', { class: 'stay__what' }, h('strong', { text: fmtRange(e.from, e.to) }), ` · ${plural(nights(e.from, e.to), 'night', 'nights')}${e.label ? ` · ${e.label}` : ''}`),
      h('button', { type: 'button', class: 'btn', onclick: () => editEntry(e) }, 'Edit'))))
      : h('p', { class: 'empty', text: 'No taken dates from today on.' }),
  ];
}

function pickDay(day) {
  const e = S.calendar.find((x) => x.from <= day && day < x.to);
  if (e) { S.pick = null; return editEntry(e); }
  if (!S.pick || day < S.pick) { S.pick = day; return render(); }
  const from = S.pick;
  S.pick = null;
  editEntry({ id: uid(), from, to: day === from ? addDays(day, 1) : day, status: 'booked', label: '', inquiry: '' }, true);
}

async function editEntry(entry, isNew = false) {
  const draft = { ...entry };
  const result = await modal((close) => {
    const msg = h('p', { class: 'msg', role: 'alert' });
    const sum = h('p', { class: 'dlg__sum' });
    const sync = () => { sum.textContent = draft.to > draft.from ? plural(nights(draft.from, draft.to), 'night', 'nights') : ''; };
    sync();
    return h('form', { class: 'dlg__body', onsubmit: (e) => {
      e.preventDefault();
      if (!(draft.to > draft.from)) { msg.textContent = 'Departure has to be after arrival.'; return; }
      const clash = S.calendar.find((x) => x.id !== draft.id && overlaps(x, draft));
      if (clash) { msg.textContent = `Overlaps with ${clash.label || KIND[clash.status]} (${fmtRange(clash.from, clash.to)}).`; return; }
      close('save');
    } },
    h('h2', { text: isNew ? 'Reserve dates' : 'Edit dates' }),
    h('fieldset', { class: 'kinds' }, h('legend', { text: 'Type' }), Object.entries(KIND).map(([k, label]) =>
      h('label', {}, h('input', { type: 'radio', name: 'kind', value: k, checked: draft.status === k, onchange: () => { draft.status = k; } }), label))),
    h('div', { class: 'dlg__dates' },
      h('label', { class: 'field' }, h('span', { text: 'Arrival' }), h('input', { type: 'date', required: true, value: draft.from, oninput: (e) => { draft.from = e.target.value; sync(); } })),
      h('label', { class: 'field' }, h('span', { text: 'Departure' }), h('input', { type: 'date', required: true, value: draft.to, oninput: (e) => { draft.to = e.target.value; sync(); } }))),
    sum,
    h('label', { class: 'field' }, h('span', { text: 'Name or note (only you can see it)' }), h('input', { type: 'text', maxLength: 120, value: draft.label, placeholder: 'Yoga group, maintenance…', oninput: (e) => { draft.label = e.target.value; } })),
    msg,
    h('div', { class: 'dlg__actions' },
      !isNew && h('button', { type: 'button', class: 'btn btn--danger', onclick: () => close('delete') }, 'Free these dates'),
      h('button', { type: 'button', class: 'btn', onclick: () => close(null) }, 'Cancel'),
      h('button', { class: 'btn btn--solid' }, 'Save')));
  });
  if (!result) return render();
  const before = S.calendar;
  S.calendar = S.calendar.filter((x) => x.id !== entry.id);
  if (result === 'save') S.calendar.push(draft);
  if (!await run(() => store.saveCalendar(S.calendar), result === 'save' ? 'Dates saved' : 'Dates freed')) S.calendar = before;
  render();
}

// ───────────── contenido del sitio ─────────────
const dirty = () => JSON.stringify(S.content) !== S.saved;
function touched() { $('#savebar').hidden = !dirty(); }
/** Recorre a la vez los textos de `content` y los de otra versión suya; las listas se emparejan por id. */
function eachText(content, other, fn) {
  for (const [name, sec] of Object.entries(SCHEMA)) {
    const val = content[name], old = other[name] || {};
    sec.texts.forEach((f) => { if (val[f.key]) fn(val[f.key], old[f.key]); });
    if (sec.list) val.items.forEach((it) => { const o = (old.items || []).find((x) => x.id === it.id) || {}; sec.list.texts.forEach((f) => { if (it[f.key]) fn(it[f.key], o[f.key]); }); });
  }
}
/**
 * El panel solo se escribe en inglés: aquí se pone al día el español que verá el visitante.
 * Un texto igual al original recupera su traducción cuidada; uno cambiado se traduce solo.
 * Si el traductor falla, ese texto se queda sin español (el sitio muestra el inglés) y se reintenta al volver a publicar.
 */
async function syncSpanish() {
  const jobs = [];
  eachText(S.content, JSON.parse(S.saved), (v, old) => { if (v.es !== null && (!old || old.en !== v.en || !v.es)) jobs.push(v); });
  jobs.forEach((v) => { v.es = ''; });
  eachText(S.content, S.defaults, (v, orig) => { if (orig && orig.es && v.en.trim() === orig.en && !v.es) v.es = orig.es; });
  const todo = jobs.filter((v) => !v.es && v.en.trim());
  const done = await toSpanish(todo.map((v) => v.en.trim()));
  todo.forEach((v, i) => { v.es = done[i] || ''; });
  return done.every(Boolean);
}
async function publish() {
  const save = $('#save'), label = save.textContent, view = $('#view');
  save.disabled = $('#discard').disabled = view.inert = true;
  save.textContent = 'Publishing…';
  const translated = await syncSpanish();
  if (await run(() => store.saveContent(S.content))) {
    S.saved = JSON.stringify(S.content);
    const where = store.mode === 'demo' ? 'Saved in this browser' : 'Published on the website';
    toast(translated ? where : `${where}. Some new texts could not be translated, so Spanish visitors will see them in English.`, !translated);
  }
  touched();
  save.textContent = label;
  save.disabled = $('#discard').disabled = view.inert = false;
}

function textField(f, obj) {
  const v = obj[f.key];
  if (!v) return null;
  return h('label', { class: `field text${v.es === null ? ' text--short' : ''}` }, h('span', { text: f.label }),
    h('textarea', { rows: f.rows, value: v.en || '', oninput: (e) => { v.en = e.target.value; touched(); } }));
}

function imageField(f, obj, withAlt = true) {
  const v = obj[f.key];
  if (!v) return null;
  const img = h('img', { src: srcOf(v.src, '../'), alt: '' });
  const input = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => {
    const file = input.files[0];
    if (!file) return;
    btn.disabled = true; btn.textContent = 'Uploading…';
    if (await run(async () => { Object.assign(v, await store.uploadImage(file)); })) { img.src = srcOf(v.src, '../'); touched(); }
    btn.disabled = false; btn.textContent = 'Change photo'; input.value = '';
  } });
  const btn = h('button', { type: 'button', class: 'btn', onclick: () => input.click() }, 'Change photo');
  return h('div', { class: 'photo' }, h('figure', {}, img),
    h('div', { class: 'photo__side' }, h('p', { class: 'photo__label', text: f.label }), btn, input,
      withAlt && h('label', { class: 'field' }, h('span', { text: 'What the photo shows (for people who cannot see it)' }),
        h('input', { type: 'text', value: v.alt || '', oninput: (e) => { v.alt = e.target.value; touched(); } }))));
}

/** Las demás fotos de un álbum: se ven, se quitan y se añaden varias a la vez. */
function albumField(it) {
  const box = h('div', { class: 'album' });
  const poster = (src) => (src.endsWith('.mp4') ? src.replace('/video/', '/img/').replace('.mp4', '-poster.webp') : src);
  const input = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: async () => {
    const files = [...input.files];
    input.value = '';
    add.disabled = true; add.textContent = 'Uploading…';
    for (const f of files) await run(async () => { it.album.push((await store.uploadImage(f)).src); });
    touched(); draw();
  } });
  let add;
  function draw() {
    add = h('button', { type: 'button', class: 'album__add', onclick: () => input.click() }, 'Add photos');
    box.replaceChildren(...it.album.map((src, i) => h('button', { type: 'button', class: 'album__one', title: 'Remove from the album', 'aria-label': `Remove photo ${i + 1} from the album`, onclick: () => { it.album.splice(i, 1); touched(); draw(); } },
      h('img', { src: srcOf(poster(src), '../'), alt: '' }), h('span', { text: '×' }))), add);
  }
  draw();
  return h('div', { class: 'field' }, h('span', { text: 'More photos in its album (click one to remove it)' }), box, input);
}

function listEditor(name, def, val) {
  const wrap = h('div', { class: 'list' });
  const nameOf = (it, i) => `${i + 1}. ${it.title?.en || it.img?.alt || 'Untitled'}`;
  const move = (i, d) => { const [it] = val.items.splice(i, 1); val.items.splice(i + d, 0, it); touched(); draw(); };
  const add = () => {
    const t = S.defaults[name].items[def.template], it = { id: `n${uid()}` };
    def.texts.forEach((f) => { if (t[f.key]) it[f.key] = f.key === 'time' ? { ...t[f.key] } : { en: '', es: t[f.key].es === null ? null : '' }; });
    def.images.forEach((f) => { if (t[f.key]) it[f.key] = { ...t[f.key], alt: '' }; });
    if (def.album) it.album = [];
    val.items.push(it); S.open.add(it.id); touched(); draw();
    wrap.querySelector('details[open]:last-of-type :is(textarea, .photo .btn)')?.focus();
  };
  const remove = async (i) => {
    if (val.items.length < 2) return toast(`At least one ${def.one} has to stay.`, true);
    if (!await ask(`Remove “${nameOf(val.items[i], i).replace(/^\d+\. /, '')}” from the website?`, 'Yes, remove')) return;
    val.items.splice(i, 1); touched(); draw();
  };
  function draw() {
    wrap.replaceChildren(...val.items.map((it, i) => {
      const title = h('span', { class: 'item__name', text: nameOf(it, i) });
      const thumb = it.img && h('img', { src: srcOf(it.img.src, '../'), alt: '' });
      const item = h('details', { class: 'card item', open: S.open.has(it.id), ontoggle: (e) => { S.open[e.target.open ? 'add' : 'delete'](it.id); } },
        h('summary', {}, thumb, title),
        h('div', { class: 'item__body' },
          def.texts.map((f) => textField(f, it)),
          def.images.map((f) => imageField(f, it)),
          def.album && albumField(it),
          h('div', { class: 'item__tools' },
            h('button', { type: 'button', class: 'btn', disabled: i === 0, onclick: () => move(i, -1) }, 'Move up'),
            h('button', { type: 'button', class: 'btn', disabled: i === val.items.length - 1, onclick: () => move(i, 1) }, 'Move down'),
            h('button', { type: 'button', class: 'btn btn--quiet', onclick: () => remove(i) }, 'Remove'))));
      item.addEventListener('input', () => { title.textContent = nameOf(it, i); });
      return item;
    }), h('button', { type: 'button', class: 'btn btn--solid list__add', onclick: add }, `Add ${def.one}`));
  }
  draw();
  return wrap;
}

function viewContent(name) {
  const sec = SCHEMA[name], val = S.content[name];
  return [
    head(sec.label, 'Write in English. Your changes appear on the website when you save.'),
    h('div', { class: 'card form' }, sec.texts.map((f) => textField(f, val)), (sec.images || []).map((f) => imageField(f, val))),
    sec.list && h('h2', { class: 'sub', text: `${sec.label} shown on the website` }),
    sec.list && listEditor(name, sec.list, val),
    h('button', { type: 'button', class: 'btn btn--quiet restore', onclick: async () => {
      if (!await ask(`Go back to the original texts and photos of “${sec.label}”? It takes effect when you save.`, 'Yes, restore')) return;
      S.content[name] = structuredClone(S.defaults[name]); render(); touched();
    } }, 'Restore the original content of this section'),
  ];
}

// ───────────── ajustes ─────────────
function viewSettings() {
  const api = store.mode === 'api';
  const email = h('input', { type: 'email', value: S.settings.email || '', placeholder: 'you@email.com', autocomplete: 'email' });
  const pass = h('form', { class: 'card form', onsubmit: async (e) => {
    e.preventDefault();
    const f = e.target;
    if (f.next.value !== f.repeat.value) return toast('The two new passwords do not match.', true);
    if (await run(() => store.changePassword(f.current.value, f.next.value), 'Password changed')) f.reset();
  } },
  h('h2', { text: 'Admin password' }),
  h('label', { class: 'field' }, h('span', { text: 'Current password' }), h('input', { type: 'password', name: 'current', required: true, autocomplete: 'current-password' })),
  h('label', { class: 'field' }, h('span', { text: 'New password (at least 10 characters)' }), h('input', { type: 'password', name: 'next', required: true, minLength: 10, autocomplete: 'new-password' })),
  h('label', { class: 'field' }, h('span', { text: 'Repeat the new password' }), h('input', { type: 'password', name: 'repeat', required: true, autocomplete: 'new-password' })),
  h('button', { class: 'btn btn--solid' }, 'Change password'));
  return [
    head('Settings'),
    h('form', { class: 'card form', onsubmit: async (e) => { e.preventDefault(); const next = { email: email.value.trim() }; if (await run(() => store.saveSettings(next), 'Saved')) S.settings = next; } },
      h('h2', { text: 'Inquiry alerts' }),
      h('label', { class: 'field' }, h('span', { text: 'Email address where you want to receive each new inquiry' }), email),
      h('p', { class: 'hint', text: api ? 'Leave it empty if you prefer to see them only here.' : 'Email alerts work once the website is on its hosting.' }),
      h('button', { class: 'btn btn--solid' }, 'Save')),
    api && pass,
    api && h('div', { class: 'card form' }, h('h2', { text: 'Session' }),
      h('button', { type: 'button', class: 'btn', onclick: async () => { if (await run(() => store.logout())) location.reload(); } }, 'Sign out')),
    !api && h('div', { class: 'card form' }, h('h2', { text: 'Demo' }),
      h('p', { class: 'hint', text: 'Clears the test inquiries, dates and changes from this browser and puts the website back as it was.' }),
      h('button', { type: 'button', class: 'btn btn--danger', onclick: async () => { if (await ask('Delete all the test data in this browser?', 'Yes, delete')) { store.resetDemo(); S.saved = JSON.stringify(S.content); location.reload(); } } }, 'Reset the demo')),
  ];
}

boot();
