// Qué partes del sitio se editan desde el panel y dónde están en el HTML.
// El mismo mapa sirve para leer los textos originales (el panel) y para aplicar los editados (el sitio).
const text = (key, sel, label, rows = 1) => ({ key, sel, label, rows });
const image = (key, sel, label) => ({ key, sel, label });

/** Las fotos de un álbum van en data-album, separadas por espacios: un nombre corto de assets o una ruta completa. */
export const mediaOf = (t) => (/[/:]/.test(t) ? t : t.endsWith('.mp4') ? `assets/video/${t}` : `assets/img/${t}.webp`);
const cards = (one, box, texts) => ({ one, box, item: 'li', template: 0, texts, images: [image('img', '.shot img', 'Cover photo')], album: true });
const NAME = text('title', 'h3', 'Name');
const ABOUT = text('text', '.card__text', 'Description', 3);
/** Hora a la que «Diseña tu estancia» coloca esa experiencia. Vacía, no se ofrece ahí. */
const HOUR = [{ key: 'at', attr: 'data-at', type: 'time', label: 'Best time of day, for the stay designer (leave empty to keep it out)' }];

/** Versión de la estructura: lo guardado con un diseño anterior no se aplica sobre el actual. */
export const VERSION = 4;
/** Textos y fotos que cambiaron con el diseño de la versión 4: de lo guardado antes, estos se dejan como vienen ahora. */
const RENEWED = { sanctuary: ['statement', 'p1', 'p2'], gatherings: ['title'], spaces: ['lede'], studio: ['lede'], practices: ['title', 'lede'], included: ['title'], explore: ['title', 'lede'], gallery: ['title'], testimonials: ['lede'], rooms: ['lede'], find: ['title'] };
/** Pone al día lo guardado con versiones anteriores: solo se renueva lo que cambió; todo lo demás se conserva. */
export function upgrade(content) {
  if (!content || (content.v !== 2 && content.v !== 3)) return content;
  const c = structuredClone(content);
  if (c.v === 2) { // los edificios y sus datos cambiaron
    const stale = /18 guests in nine|its three houses/;
    delete c.rooms;
    if (c.sanctuary) delete c.sanctuary.rooms;
    c.faq?.items?.forEach((it) => { if (stale.test(it.text?.en)) delete it.text; });
  }
  for (const [sec, keys] of Object.entries(RENEWED)) for (const k of keys) if (c[sec]) delete c[sec][k];
  // «La mesa» dejó de ser una tarjeta de grupos: ahora es el apartado del chef.
  if (c.gatherings?.items) c.gatherings.items = c.gatherings.items.filter((it) => it.id !== 'o3');
  c.spaces?.items?.forEach((it) => { if (['o0', 'o1', 'o5'].includes(it.id) && /^assets\/img\/(garden-poster|pool-poster|hero-fire)\.webp$/.test(it.img?.src)) { delete it.img; delete it.album; } if (it.at === '') delete it.at; });
  c.rooms?.items?.forEach((it) => { if (/^assets\/img\/room-/.test(it.img?.src)) delete it.img; });
  // Las fotos nuevas de la galería se suman a las que ya había.
  if (c.gallery?.items && !c.gallery.items.some((it) => it.id === 'o12')) c.gallery.items.push(...[12, 13, 14, 15, 16, 17].map((n) => ({ id: `o${n}` })));
  return { ...c, v: VERSION };
}
/** Edificio de cada tarjeta original de #houses, para asignar habitaciones desde el panel. */
const HOUSE_IDS = ['fuego', 'tierra', 'agua', 'nuevo'];
export const SCHEMA = {
  sanctuary: {
    label: 'Sanctuary',
    texts: [
      text('statement', '#sanctuary .statement', 'Welcome phrase', 3),
      text('p1', '.sanctuary__text p:nth-of-type(1)', 'First paragraph', 4),
      text('p2', '.sanctuary__text p:nth-of-type(2)', 'Second paragraph', 4),
      text('rooms', '#fact-rooms dd:not(.fact__art)', 'Next to “8”: rooms', 2),
      text('garden', '#fact-garden dd:not(.fact__art)', 'Next to “4,000 m²”: gardens', 2),
      text('route', '#fact-route dd:not(.fact__art)', 'Next to “1.5 h”: distance', 2),
      text('quote', '.footer__quote', 'Closing phrase, at the end of the page', 2),
    ],
  },
  elements: {
    label: 'The four elements',
    texts: [],
    list: { one: 'element', box: '#elements', item: 'li', template: 0, texts: [NAME, text('text', '.element__text', 'What it feels like', 2)], images: [image('img', 'img', 'Photo')] },
  },
  practices: {
    label: 'Services',
    texts: [text('title', '#practices .head h2', 'Section title'), text('lede', '#practices .head__lede', 'Introduction', 3)],
    list: { ...cards('practice', '#index', [NAME, ABOUT]), attrs: HOUR },
  },
  included: {
    label: 'What is included',
    texts: [text('title', '#included-title', 'Section title')],
    list: { one: 'group', box: '#included', item: 'li', template: 0, texts: [text('title', 'h4', 'Group'), text('text', 'p', 'What it includes, one per line', 6)], images: [] },
  },
  gatherings: {
    label: 'Groups',
    texts: [text('title', '#gatherings .head h2', 'Section title')],
    list: cards('gathering', '#events', [NAME, ABOUT]),
  },
  spaces: {
    label: 'Spaces',
    texts: [text('title', '#spaces .head h2', 'Section title'), text('lede', '#spaces .head__lede', 'Introduction', 2)],
    list: { ...cards('space', '#places', [text('time', '.card__time', 'Time of day'), NAME, ABOUT]), attrs: HOUR },
  },
  table: {
    label: 'Gastronomy',
    texts: [text('title', '#table .head h2', 'Section title'), text('lede', '#table .head__lede', 'Introduction', 3), text('p1', '.chef__p1', 'Cooking class', 3), text('p2', '.chef__p2', 'Dinner', 3)],
    list: { ...cards('photo', '#chef', []), album: false },
  },
  studio: {
    label: 'Gym, yoga & workspace',
    texts: [text('title', '#studio .head h2', 'Section title'), text('lede', '#studio .head__lede', 'Introduction', 2)],
    list: cards('space', '#studios', [NAME, ABOUT]),
  },
  explore: {
    label: '360° tour',
    texts: [text('title', '#explore .head h2', 'Section title'), text('lede', '#explore .head__lede', 'Introduction', 2)],
  },
  gallery: {
    label: 'Gallery',
    texts: [text('title', '#gallery .head h2', 'Section title')],
    list: { ...cards('photo', '#photos', []), album: false },
  },
  testimonials: {
    label: 'Testimonials section',
    texts: [text('title', '#testimonials .head h2', 'Section title'), text('lede', '#testimonials .head__lede', 'Introduction', 2)],
  },
  rooms: {
    label: 'Buildings',
    texts: [text('title', '#rooms .head h2', 'Section title'), text('lede', '#rooms .head__lede', 'Introduction', 2)],
    list: cards('building', '#houses', [NAME, text('el', '.house__el', 'Short line, on the photo'), ABOUT]),
  },
  suites: {
    label: 'Rooms',
    texts: [],
    list: { ...cards('room', '#suites', [NAME, text('bed', '.suite__bed', 'Beds'), ABOUT]), attrs: [{ key: 'house', attr: 'data-house', label: 'Building', options: (content) => content.rooms.items.map((it) => [HOUSE_IDS[/^o(\d+)$/.exec(it.id)?.[1]] || it.id, it.title.en]) }] },
  },
  find: {
    label: 'How to get here',
    texts: [text('title', '#find h4', 'Title about the city'), text('p1', '.find__p1', 'First paragraph', 4), text('p2', '.find__p2', 'Second paragraph', 3), text('p3', '.find__way', 'Distance and transfers', 2)],
  },
  journal: {
    label: 'Blog & News',
    texts: [text('title', '#journal .head h2', 'Section title')],
    list: cards('entry', '#posts', [text('tag', '.post__tag', 'Topic or date'), text('title', 'h3', 'Title'), text('text', '.card__text', 'Summary, on the card', 3), text('body', '.post__body', 'Full article (leave a blank line between paragraphs)', 10)]),
  },
  faq: {
    label: 'Questions',
    texts: [text('title', '#faq .head h2', 'Section title')],
    list: { one: 'question', box: '#faq-list', item: 'details', template: 0, texts: [text('title', 'h3', 'Question'), text('text', '.faq__text', 'Answer', 4)], images: [] },
  },
};

const readText = (el) => ({ en: el.textContent.trim(), es: el.dataset.es ?? null });
const readImage = (el) => ({ src: el.getAttribute('src'), alt: el.getAttribute('alt') || '', w: +el.getAttribute('width') || 0, h: +el.getAttribute('height') || 0 });
function readFields(root, def, into) {
  (def.texts || []).forEach((f) => { const el = root.querySelector(f.sel); if (el) into[f.key] = readText(el); });
  (def.images || []).forEach((f) => { const el = root.querySelector(f.sel); if (el) into[f.key] = readImage(el); });
  (def.attrs || []).forEach((f) => { into[f.key] = root.getAttribute(f.attr) || ''; });
  if (def.album) into.album = (root.dataset.album || '').split(/\s+/).filter(Boolean).map(mediaOf);
  return into;
}

/** Lee del HTML del sitio el contenido tal como viene de fábrica. */
export function readContent(doc) {
  const out = {};
  for (const [name, sec] of Object.entries(SCHEMA)) {
    out[name] = readFields(doc, sec, {});
    if (sec.list) out[name].items = [...doc.querySelectorAll(`${sec.list.box} > ${sec.list.item}`)].map((el, i) => readFields(el, sec.list, { id: `o${i}` }));
  }
  return out;
}

/** Ruta de una foto vista desde `base` ('' en el sitio, '../' en el panel). */
export const srcOf = (src, base = '') => (/^(data:|blob:|https?:|\/)/.test(src) ? src : base + src);

function applyFields(root, def, values) {
  (def.texts || []).forEach((f) => {
    const el = root.querySelector(f.sel), v = values[f.key];
    if (!el || !v) return;
    el.textContent = v.en;
    if (v.es != null) el.dataset.es = v.es || v.en;
  });
  (def.images || []).forEach((f) => {
    const el = root.querySelector(f.sel), v = values[f.key];
    if (!el || !v || !v.src) return;
    if (v.src !== el.getAttribute('src')) { el.removeAttribute('srcset'); el.removeAttribute('sizes'); } // la versión ligera era de la foto anterior
    el.setAttribute('src', srcOf(v.src));
    el.setAttribute('alt', v.alt || '');
    if (v.w && v.h) { el.setAttribute('width', v.w); el.setAttribute('height', v.h); }
  });
  (def.attrs || []).forEach((f) => { const v = values[f.key]; if (v) root.setAttribute(f.attr, v); else if (v === '') root.removeAttribute(f.attr); });
  if (def.album && Array.isArray(values.album)) root.dataset.album = values.album.join(' ');
}

/** Aplica al sitio el contenido guardado en el panel. Debe correr antes de animar o traducir la página. */
export function applyContent(doc, content) {
  // Cada elemento de una lista lleva su id: con él lo reconocen la estancia del huésped y las tarifas.
  for (const { list } of Object.values(SCHEMA)) if (list) doc.querySelectorAll(`${list.box} > ${list.item}`).forEach((el, i) => { el.dataset.id = `o${i}`; });
  content = upgrade(content);
  if (!content || content.v !== VERSION) return;
  for (const [name, sec] of Object.entries(SCHEMA)) {
    const values = content[name];
    if (!values) continue;
    applyFields(doc, sec, values);
    if (!sec.list || !Array.isArray(values.items)) continue;
    // Listas: cada elemento conserva su bloque original (por id); los nuevos se clonan de una plantilla.
    const box = doc.querySelector(sec.list.box);
    const originals = [...box.querySelectorAll(`:scope > ${sec.list.item}`)];
    const template = originals[sec.list.template] || originals[0];
    const used = new Set();
    values.items.forEach((it) => {
      const n = /^o(\d+)$/.exec(it.id || '');
      let el = n && originals[+n[1]];
      if (!el || used.has(el)) {
        el = template.cloneNode(true);
        delete el.dataset.tour; // la vista de 360 grados es de la habitación original
        if (name === 'rooms') el.dataset.house = it.id;
      }
      el.dataset.id = it.id;
      used.add(el);
      applyFields(el, sec.list, it);
      box.append(el);
    });
    originals.forEach((el) => { if (!used.has(el)) el.remove(); });
  }
}

/** Redes del santuario mientras no se escriban otras en Ajustes. */
export const SOCIAL = { instagram: 'nikan__ka', facebook: 'https://www.facebook.com/profile.php?id=61552709250909' };

// ───────────── fechas ─────────────
const pad = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => iso(new Date());
export const addDays = (day, n) => { const d = new Date(`${day}T12:00`); d.setDate(d.getDate() + n); return iso(d); };
/** Una estancia ocupa las noches de `from` a `to`; el día de salida queda libre para la siguiente. */
export const overlaps = (a, b) => a.from < b.to && b.from < a.to;
export const fmtDay = (day, lang = 'en', opts = { day: 'numeric', month: 'short', year: 'numeric' }) => new Date(`${day}T12:00`).toLocaleDateString(lang === 'es' ? 'es-MX' : 'en-US', opts);
export const fmtRange = (from, to, lang = 'en') => `${fmtDay(from, lang, { day: 'numeric', month: 'short' })} – ${fmtDay(to, lang)}`;

/**
 * Dibuja un mes como cuadrícula de botones (lunes primero).
 * `info(day)` devuelve { cls, title, disabled, moon } para cada día.
 */
export function monthGrid(year, month, info, lang = 'en') {
  const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };
  const first = new Date(year, month, 1), box = el('div', 'cal__month');
  const name = first.toLocaleDateString(lang === 'es' ? 'es-MX' : 'en-US', { month: 'long', year: 'numeric' });
  box.append(el('p', 'cal__name', name.charAt(0).toUpperCase() + name.slice(1)));
  const grid = el('div', 'cal__grid');
  (lang === 'es' ? ['L', 'M', 'X', 'J', 'V', 'S', 'D'] : ['M', 'T', 'W', 'T', 'F', 'S', 'S']).forEach((d) => grid.append(el('span', 'cal__dow', d)));
  for (let i = (first.getDay() + 6) % 7; i > 0; i--) grid.append(el('span'));
  const days = new Date(year, month + 1, 0).getDate();
  for (let d = 1; d <= days; d++) {
    const day = `${year}-${pad(month + 1)}-${pad(d)}`, { cls = '', title = '', disabled = false, moon = '' } = info(day) || {};
    const b = el('button', `cal__day ${cls}`.trim(), d);
    b.type = 'button';
    b.dataset.day = day;
    b.disabled = disabled;
    if (title) b.title = title;
    if (moon) b.dataset.moon = moon;
    b.setAttribute('aria-label', `${fmtDay(day, lang)}${title ? `: ${title}` : ''}`);
    grid.append(b);
  }
  box.append(grid);
  return box;
}
