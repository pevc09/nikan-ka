// Panel de administración de Nikan Ká: consultas, calendario, contenido del sitio y ajustes.
// Todo el texto que viene de fuera (consultas, contenido) se pinta con textContent, nunca como HTML.
import * as store from '../js/store.js';
import { SCHEMA, readContent, srcOf, today, addDays, overlaps, fmtRange, monthGrid } from '../js/content.js';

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

const STATUS = { new: 'Nueva', replied: 'En conversación', confirmed: 'Confirmada', declined: 'Descartada' };
const KIND = { booked: 'Reservada', hold: 'Apartada sin confirmar', blocked: 'Bloqueada' };
const now = new Date();
const S = { view: 'inquiries', defaults: null, content: null, saved: '', inquiries: [], calendar: [], settings: { email: '' }, filter: 'open', month: { y: now.getFullYear(), m: now.getMonth() }, pick: null, open: new Set() };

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
  h('div', { class: 'dlg__actions' }, h('button', { type: 'button', class: 'btn', onclick: () => close(false) }, 'Cancelar'), h('button', { class: 'btn btn--danger' }, ok))));
/** Ejecuta una acción que guarda en el servidor y avisa si falla. */
async function run(fn, done) {
  try { await fn(); if (done) toast(done); return true; } catch (e) {
    if (e.status === 401) { toast('La sesión terminó. Vuelve a entrar.', true); setTimeout(() => location.reload(), 1500); } else toast(e.message, true);
    return false;
  }
}

// ───────────── arranque y acceso ─────────────
async function boot() {
  let st;
  try { st = await store.connect(); } catch (e) { $('#boot').textContent = `No se pudo abrir el panel: ${e.message}`; return; }
  $('#boot').hidden = true;
  $('#demo').hidden = st.mode !== 'demo';
  if (st.authed) return start();
  const form = $('#gate-form'), msg = $('#gate-msg');
  $('#gate').hidden = false;
  $('#gate-lede').textContent = st.setup ? 'Es la primera vez que se abre. Crea la contraseña del panel: al menos 10 caracteres.' : 'Escribe la contraseña para entrar.';
  $('#gate-repeat').hidden = !st.setup;
  if (st.setup) { form.password.autocomplete = 'new-password'; form.password.minLength = 10; $('#gate-go').textContent = 'Crear contraseña y entrar'; }
  form.password.focus();
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (st.setup && form.password.value !== form.repeat.value) { msg.textContent = 'Las dos contraseñas no coinciden.'; return; }
    $('#gate-go').disabled = true;
    try { await (st.setup ? store.setup : store.login)(form.password.value); form.reset(); $('#gate').hidden = true; await start(); } catch (err) { msg.textContent = err.message; }
    $('#gate-go').disabled = false;
  });
}

const merge = (def, saved) => {
  const out = structuredClone(def);
  if (saved) for (const k of Object.keys(def)) if (saved[k]) out[k] = { ...out[k], ...structuredClone(saved[k]) };
  return out;
};

async function start() {
  const [data, html] = await Promise.all([store.load(), fetch('../index.html').then((r) => r.text())]);
  S.defaults = readContent(new DOMParser().parseFromString(html, 'text/html'));
  S.content = merge(S.defaults, data.content);
  S.saved = JSON.stringify(S.content);
  Object.assign(S, { inquiries: data.inquiries, calendar: data.calendar, settings: data.settings });
  $('#app').hidden = false;
  $('#tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-view]'); if (b) go(b.dataset.view); });
  $('#save').addEventListener('click', publish);
  $('#discard').addEventListener('click', () => { S.content = JSON.parse(S.saved); render(); touched(); });
  addEventListener('beforeunload', (e) => { if (dirty()) e.preventDefault(); });
  go(location.hash.slice(1));
}

// ───────────── navegación ─────────────
const VIEWS = {
  inquiries: viewInquiries, calendar: viewCalendar,
  sanctuary: () => viewContent('sanctuary'), practices: () => viewContent('practices'), spaces: () => viewContent('spaces'),
  settings: viewSettings,
};
function render() {
  $('#view').replaceChildren(...[VIEWS[S.view]()].flat(3).filter(Boolean));
  const fresh = S.inquiries.filter((q) => q.status === 'new').length;
  $('#badge').hidden = !fresh;
  $('#badge').textContent = fresh;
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
  open: ['Pendientes', (q) => q.status === 'new' || q.status === 'replied'],
  confirmed: ['Confirmadas', (q) => q.status === 'confirmed'],
  declined: ['Descartadas', (q) => q.status === 'declined'],
  all: ['Todas', () => true],
};

function viewInquiries() {
  const list = S.inquiries.filter(FILTERS[S.filter][1]);
  return [
    head('Consultas', 'Las solicitudes de fechas que llegan desde el sitio. Responde, lleva el estado de cada una y aparta sus fechas al confirmarla.'),
    h('div', { class: 'chips', role: 'group', 'aria-label': 'Filtrar consultas' }, Object.entries(FILTERS).map(([k, [label, fn]]) =>
      h('button', { type: 'button', class: 'chip', 'aria-pressed': String(S.filter === k), onclick: () => { S.filter = k; render(); } }, `${label} · ${S.inquiries.filter(fn).length}`))),
    list.length ? list.map(inquiryCard) : h('div', { class: 'empty' },
      h('p', { text: S.inquiries.length ? 'No hay consultas en este filtro.' : 'Aún no hay consultas. Cuando alguien solicite fechas desde el sitio, aparecerá aquí.' }),
      store.mode === 'demo' && !S.inquiries.length && h('button', { type: 'button', class: 'btn', onclick: sampleInquiry }, 'Crear una consulta de ejemplo')),
  ];
}

function inquiryCard(q) {
  const own = S.calendar.find((e) => e.inquiry === q.id);
  const clash = S.calendar.filter((e) => e !== own && overlaps(e, { from: q.arrival, to: q.departure }));
  const save = (patch) => { Object.assign(q, patch); return run(() => store.updateInquiry(q), 'Guardado').then(render); };
  const phone = (q.phone || '').replace(/\D/g, '');
  const hello = q.lang === 'es' ? `Hola ${q.name}:\n\nGracias por escribir a Nikan Ká. ` : `Hello ${q.name},\n\nThank you for writing to Nikan Ká. `;
  const subject = q.lang === 'es' ? 'Tu solicitud en Nikan Ká' : 'Your request at Nikan Ká';
  return h('article', { class: `card inq is-${q.status}` },
    h('header', { class: 'inq__head' },
      h('span', { class: `tag tag--${q.status}`, text: STATUS[q.status] }),
      h('h2', { text: q.name }),
      h('p', { class: 'inq__when', text: `Recibida el ${new Date(q.at).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' })}` })),
    h('p', { class: 'inq__stay', text: `${fmtRange(q.arrival, q.departure)} · ${plural(nights(q.arrival, q.departure), 'noche', 'noches')} · ${plural(q.guests, 'huésped', 'huéspedes')}${q.kind ? ` · ${q.kind}` : ''}` }),
    h('p', { class: 'inq__contact' }, h('a', { href: `mailto:${q.email}`, text: q.email }), q.phone && ` · ${q.phone}`),
    q.message && h('blockquote', { text: q.message }),
    own && h('p', { class: 'note note--ok', text: 'Sus fechas ya están apartadas en el calendario.' }),
    !own && clash.length > 0 && h('p', { class: 'note note--warn', text: `Estas fechas se cruzan con: ${clash.map((e) => `${e.label || KIND[e.status]} (${fmtRange(e.from, e.to)})`).join('; ')}.` }),
    h('div', { class: 'inq__edit' },
      h('label', { class: 'field' }, h('span', { text: 'Estado' }),
        h('select', { onchange: (e) => save({ status: e.target.value }) }, Object.entries(STATUS).map(([k, label]) => h('option', { value: k, selected: q.status === k, text: label })))),
      h('label', { class: 'field' }, h('span', { text: 'Nota privada (solo la ves tú)' }),
        h('textarea', { rows: 2, value: q.note || '', onchange: (e) => save({ note: e.target.value }) }))),
    h('div', { class: 'inq__actions' },
      h('a', { class: 'btn', href: `mailto:${q.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(hello)}`, text: 'Responder por correo' }),
      phone.length >= 8 && h('a', { class: 'btn', href: `https://wa.me/${phone}`, target: '_blank', rel: 'noopener', text: 'WhatsApp' }),
      !own && h('button', { type: 'button', class: 'btn btn--solid', onclick: () => confirmInquiry(q, clash) }, 'Confirmar y apartar fechas'),
      own && h('button', { type: 'button', class: 'btn', onclick: () => { const d = new Date(`${own.from}T12:00`); S.month = { y: d.getFullYear(), m: d.getMonth() }; go('calendar'); } }, 'Ver en el calendario'),
      h('button', { type: 'button', class: 'btn btn--quiet', onclick: () => removeInquiry(q) }, 'Eliminar')));
}

async function confirmInquiry(q, clash) {
  if (clash.length) return toast('No se pueden apartar: esas fechas se cruzan con otras del calendario.', true);
  const entry = { id: uid(), from: q.arrival, to: q.departure, status: 'booked', label: q.name, inquiry: q.id };
  S.calendar.push(entry);
  q.status = 'confirmed';
  const ok = await run(async () => { await store.saveCalendar(S.calendar); await store.updateInquiry(q); }, 'Confirmada: las fechas quedaron reservadas');
  if (!ok) S.calendar = S.calendar.filter((e) => e !== entry);
  render();
}
async function removeInquiry(q) {
  if (!await ask(`¿Eliminar la consulta de ${q.name}? No se puede deshacer.`, 'Sí, eliminar')) return;
  if (await run(() => store.deleteInquiry(q.id), 'Consulta eliminada')) S.inquiries = S.inquiries.filter((x) => x !== q);
  render();
}
async function sampleInquiry() {
  const arrival = addDays(today(), 40);
  await run(() => store.sendInquiry({ name: 'María Ejemplo', email: 'maria@example.com', phone: '+52 55 0000 0000', arrival, departure: addDays(arrival, 4), guests: 12, kind: 'Retiro espiritual', message: 'Somos un grupo de yoga y buscamos cuatro noches con comidas incluidas. ¿Tienen esas fechas libres?', lang: 'es' }));
  S.inquiries = (await store.load()).inquiries;
  render();
}

// ───────────── calendario ─────────────
function viewCalendar() {
  const { y, m } = S.month, t = today();
  const pending = S.inquiries.filter(FILTERS.open[1]);
  const info = (day) => {
    const cls = [], e = S.calendar.find((x) => x.from <= day && day < x.to);
    let title = 'Libre';
    if (e) {
      cls.push(`is-${e.status}`, day === e.from && 'is-start', addDays(day, 1) === e.to && 'is-end');
      title = `${KIND[e.status]}${e.label ? ` · ${e.label}` : ''}`;
    } else {
      const q = pending.find((x) => x.arrival <= day && day < x.departure);
      if (q) { cls.push('is-req'); title = `Solicitada por ${q.name}`; }
    }
    cls.push(day < t && 'is-past', day === t && 'is-today', day === S.pick && 'is-pick');
    return { cls: cls.filter(Boolean).join(' '), title };
  };
  const shift = (n) => { const d = new Date(y, m + n, 1); S.month = { y: d.getFullYear(), m: d.getMonth() }; render(); };
  const next = new Date(y, m + 1, 1);
  const upcoming = S.calendar.filter((e) => e.to > t).sort((a, b) => a.from.localeCompare(b.from));
  return [
    head('Calendario', 'Las fechas ocupadas dejan de ofrecerse en el sitio. Para apartar, toca el día de llegada y luego el de salida.'),
    h('div', { class: 'cal__bar' },
      h('button', { type: 'button', class: 'btn', onclick: () => shift(-1), 'aria-label': 'Mes anterior' }, '←'),
      h('button', { type: 'button', class: 'btn', onclick: () => { S.month = { y: now.getFullYear(), m: now.getMonth() }; render(); } }, 'Hoy'),
      h('button', { type: 'button', class: 'btn', onclick: () => shift(1), 'aria-label': 'Mes siguiente' }, '→'),
      h('p', { class: 'cal__hint', 'aria-live': 'polite', text: S.pick ? `Llegada: ${fmtRange(S.pick, S.pick).split(' – ')[1]}. Ahora toca el día de salida.` : '' }),
      S.pick && h('button', { type: 'button', class: 'btn btn--quiet', onclick: () => { S.pick = null; render(); } }, 'Cancelar')),
    h('div', { class: 'cal', onclick: (ev) => { const b = ev.target.closest('.cal__day'); if (b) pickDay(b.dataset.day); } },
      monthGrid(y, m, info), monthGrid(next.getFullYear(), next.getMonth(), info)),
    h('ul', { class: 'legend' },
      [['', 'Libre'], ['is-booked', 'Reservada'], ['is-hold', 'Apartada sin confirmar'], ['is-blocked', 'Bloqueada'], ['is-req', 'Solicitada (consulta pendiente)']].map(([c, label]) => h('li', {}, h('span', { class: `cal__day ${c}` }), label))),
    h('h2', { class: 'sub', text: 'Próximas fechas ocupadas' }),
    upcoming.length ? h('ul', { class: 'stays' }, upcoming.map((e) => h('li', { class: 'card stay' },
      h('span', { class: `tag tag--${e.status}`, text: KIND[e.status] }),
      h('p', { class: 'stay__what' }, h('strong', { text: fmtRange(e.from, e.to) }), ` · ${plural(nights(e.from, e.to), 'noche', 'noches')}${e.label ? ` · ${e.label}` : ''}`),
      h('button', { type: 'button', class: 'btn', onclick: () => editEntry(e) }, 'Editar'))))
      : h('p', { class: 'empty', text: 'No hay fechas ocupadas de hoy en adelante.' }),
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
    const sync = () => { sum.textContent = draft.to > draft.from ? plural(nights(draft.from, draft.to), 'noche', 'noches') : ''; };
    sync();
    return h('form', { class: 'dlg__body', onsubmit: (e) => {
      e.preventDefault();
      if (!(draft.to > draft.from)) { msg.textContent = 'La salida tiene que ser posterior a la llegada.'; return; }
      const clash = S.calendar.find((x) => x.id !== draft.id && overlaps(x, draft));
      if (clash) { msg.textContent = `Se cruza con ${clash.label || KIND[clash.status]} (${fmtRange(clash.from, clash.to)}).`; return; }
      close('save');
    } },
    h('h2', { text: isNew ? 'Apartar fechas' : 'Editar fechas' }),
    h('fieldset', { class: 'kinds' }, h('legend', { text: 'Tipo' }), Object.entries(KIND).map(([k, label]) =>
      h('label', {}, h('input', { type: 'radio', name: 'kind', value: k, checked: draft.status === k, onchange: () => { draft.status = k; } }), label))),
    h('div', { class: 'dlg__dates' },
      h('label', { class: 'field' }, h('span', { text: 'Llegada' }), h('input', { type: 'date', required: true, value: draft.from, oninput: (e) => { draft.from = e.target.value; sync(); } })),
      h('label', { class: 'field' }, h('span', { text: 'Salida' }), h('input', { type: 'date', required: true, value: draft.to, oninput: (e) => { draft.to = e.target.value; sync(); } }))),
    sum,
    h('label', { class: 'field' }, h('span', { text: 'Nombre o nota (solo la ves tú)' }), h('input', { type: 'text', maxLength: 120, value: draft.label, placeholder: 'Grupo de yoga, mantenimiento…', oninput: (e) => { draft.label = e.target.value; } })),
    msg,
    h('div', { class: 'dlg__actions' },
      !isNew && h('button', { type: 'button', class: 'btn btn--danger', onclick: () => close('delete') }, 'Liberar fechas'),
      h('button', { type: 'button', class: 'btn', onclick: () => close(null) }, 'Cancelar'),
      h('button', { class: 'btn btn--solid' }, 'Guardar')));
  });
  if (!result) return render();
  const before = S.calendar;
  S.calendar = S.calendar.filter((x) => x.id !== entry.id);
  if (result === 'save') S.calendar.push(draft);
  if (!await run(() => store.saveCalendar(S.calendar), result === 'save' ? 'Fechas guardadas' : 'Fechas liberadas')) S.calendar = before;
  render();
}

// ───────────── contenido del sitio ─────────────
const dirty = () => JSON.stringify(S.content) !== S.saved;
function touched() { $('#savebar').hidden = !dirty(); }
async function publish() {
  const snapshot = JSON.stringify(S.content);
  if (await run(() => store.saveContent(S.content), store.mode === 'demo' ? 'Guardado en este navegador' : 'Publicado en el sitio')) { S.saved = snapshot; touched(); }
}

function textField(f, obj) {
  const v = obj[f.key];
  if (!v) return null;
  const box = (lang, label) => h('label', { class: 'field' }, label && h('span', { text: label }),
    h('textarea', { rows: f.rows, lang, value: v[lang] || '', oninput: (e) => { v[lang] = e.target.value; touched(); } }));
  return h('fieldset', { class: `pair${v.es === null ? ' pair--one' : ''}` }, h('legend', { text: f.label }), v.es === null ? box('en') : [box('es', 'Español'), box('en', 'English')]);
}

function imageField(f, obj, withAlt = true) {
  const v = obj[f.key];
  if (!v) return null;
  const img = h('img', { src: srcOf(v.src, '../'), alt: '' });
  const input = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => {
    const file = input.files[0];
    if (!file) return;
    btn.disabled = true; btn.textContent = 'Subiendo…';
    if (await run(async () => { Object.assign(v, await store.uploadImage(file)); })) { img.src = srcOf(v.src, '../'); touched(); }
    btn.disabled = false; btn.textContent = 'Cambiar foto'; input.value = '';
  } });
  const btn = h('button', { type: 'button', class: 'btn', onclick: () => input.click() }, 'Cambiar foto');
  return h('div', { class: 'photo' }, h('figure', {}, img),
    h('div', { class: 'photo__side' }, h('p', { class: 'photo__label', text: f.label }), btn, input,
      withAlt && h('label', { class: 'field' }, h('span', { text: 'Qué se ve en la foto (para quien no puede verla)' }),
        h('input', { type: 'text', value: v.alt || '', oninput: (e) => { v.alt = e.target.value; touched(); } }))));
}

function listEditor(name, def, val) {
  const wrap = h('div', { class: 'list' });
  const nameOf = (it, i) => `${i + 1}. ${it.title?.es || it.title?.en || `Sin nombre`}`;
  const move = (i, d) => { const [it] = val.items.splice(i, 1); val.items.splice(i + d, 0, it); touched(); draw(); };
  const add = () => {
    const t = S.defaults[name].items[def.template], it = { id: `n${uid()}` };
    def.texts.forEach((f) => { if (t[f.key]) it[f.key] = f.key === 'time' ? { ...t[f.key] } : { en: '', es: t[f.key].es === null ? null : '' }; });
    def.images.forEach((f) => { if (t[f.key]) it[f.key] = { ...t[f.key], alt: '' }; });
    val.items.push(it); S.open.add(it.id); touched(); draw();
    wrap.querySelector('details[open]:last-of-type textarea')?.focus();
  };
  const remove = async (i) => {
    if (val.items.length < 2) return toast(`Tiene que quedar al menos un ${def.one}.`, true);
    if (!await ask(`¿Quitar «${nameOf(val.items[i], i).replace(/^\d+\. /, '')}» del sitio?`, 'Sí, quitar')) return;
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
          def.images.map((f) => imageField(f, it, name !== 'practices')),
          h('div', { class: 'item__tools' },
            h('button', { type: 'button', class: 'btn', disabled: i === 0, onclick: () => move(i, -1) }, 'Subir'),
            h('button', { type: 'button', class: 'btn', disabled: i === val.items.length - 1, onclick: () => move(i, 1) }, 'Bajar'),
            h('button', { type: 'button', class: 'btn btn--quiet', onclick: () => remove(i) }, 'Quitar'))));
      item.addEventListener('input', () => { title.textContent = nameOf(it, i); });
      return item;
    }), h('button', { type: 'button', class: 'btn btn--solid list__add', onclick: add }, `Añadir ${def.one}`));
  }
  draw();
  return wrap;
}

function viewContent(name) {
  const sec = SCHEMA[name], val = S.content[name];
  return [
    head(sec.label, 'Cada texto va en español y en inglés: el sitio muestra uno u otro según el idioma del visitante. Los cambios se ven en el sitio al guardar.'),
    h('div', { class: 'card form' }, sec.texts.map((f) => textField(f, val)), (sec.images || []).map((f) => imageField(f, val))),
    sec.list && h('h2', { class: 'sub', text: `${sec.label} que aparecen en el sitio` }),
    sec.list && listEditor(name, sec.list, val),
    h('button', { type: 'button', class: 'btn btn--quiet restore', onclick: async () => {
      if (!await ask(`¿Volver a los textos y fotos originales de «${sec.label}»? Se aplicará al guardar.`, 'Sí, restaurar')) return;
      S.content[name] = structuredClone(S.defaults[name]); render(); touched();
    } }, 'Restaurar el contenido original de esta sección'),
  ];
}

// ───────────── ajustes ─────────────
function viewSettings() {
  const api = store.mode === 'api';
  const email = h('input', { type: 'email', value: S.settings.email || '', placeholder: 'tu@correo.com', autocomplete: 'email' });
  const pass = h('form', { class: 'card form', onsubmit: async (e) => {
    e.preventDefault();
    const f = e.target;
    if (f.next.value !== f.repeat.value) return toast('Las dos contraseñas nuevas no coinciden.', true);
    if (await run(() => store.changePassword(f.current.value, f.next.value), 'Contraseña cambiada')) f.reset();
  } },
  h('h2', { text: 'Contraseña del panel' }),
  h('label', { class: 'field' }, h('span', { text: 'Contraseña actual' }), h('input', { type: 'password', name: 'current', required: true, autocomplete: 'current-password' })),
  h('label', { class: 'field' }, h('span', { text: 'Contraseña nueva (al menos 10 caracteres)' }), h('input', { type: 'password', name: 'next', required: true, minLength: 10, autocomplete: 'new-password' })),
  h('label', { class: 'field' }, h('span', { text: 'Repite la contraseña nueva' }), h('input', { type: 'password', name: 'repeat', required: true, autocomplete: 'new-password' })),
  h('button', { class: 'btn btn--solid' }, 'Cambiar contraseña'));
  return [
    head('Ajustes'),
    h('form', { class: 'card form', onsubmit: async (e) => { e.preventDefault(); const next = { email: email.value.trim() }; if (await run(() => store.saveSettings(next), 'Guardado')) S.settings = next; } },
      h('h2', { text: 'Avisos de consultas' }),
      h('label', { class: 'field' }, h('span', { text: 'Correo donde quieres recibir cada consulta nueva' }), email),
      h('p', { class: 'hint', text: api ? 'Déjalo vacío si prefieres verlas solo en el panel.' : 'El aviso por correo funciona cuando el sitio está en el hosting.' }),
      h('button', { class: 'btn btn--solid' }, 'Guardar')),
    api && pass,
    api && h('div', { class: 'card form' }, h('h2', { text: 'Sesión' }),
      h('button', { type: 'button', class: 'btn', onclick: async () => { if (await run(() => store.logout())) location.reload(); } }, 'Cerrar sesión')),
    !api && h('div', { class: 'card form' }, h('h2', { text: 'Demostración' }),
      h('p', { class: 'hint', text: 'Borra de este navegador las consultas, fechas y cambios de prueba, y deja el sitio como viene.' }),
      h('button', { type: 'button', class: 'btn btn--danger', onclick: async () => { if (await ask('¿Borrar todos los datos de prueba de este navegador?', 'Sí, borrar')) { store.resetDemo(); S.saved = JSON.stringify(S.content); location.reload(); } } }, 'Restablecer la demostración')),
  ];
}

boot();
