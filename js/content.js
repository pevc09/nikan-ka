// Qué partes del sitio se editan desde el panel y dónde están en el HTML.
// El mismo mapa sirve para leer los textos originales (el panel) y para aplicar los editados (el sitio).
const text = (key, sel, label, rows = 1) => ({ key, sel, label, rows });
const image = (key, sel, label) => ({ key, sel, label });

export const SCHEMA = {
  sanctuary: {
    label: 'Sanctuary',
    texts: [
      text('statement', '#sanctuary .statement', 'Welcome phrase', 3),
      text('p1', '.sanctuary__text p:nth-of-type(1)', 'First paragraph', 4),
      text('p2', '.sanctuary__text p:nth-of-type(2)', 'Second paragraph', 4),
      text('rooms', '#fact-rooms dd:not(.fact__art)', 'Next to “9”: rooms', 2),
      text('garden', '#fact-garden dd:not(.fact__art)', 'Next to “4,000 m²”: gardens', 2),
      text('route', '#fact-route dd:not(.fact__art)', 'Next to “1.5 h”: distance', 2),
    ],
    images: [image('img1', '.sanctuary__arch img', 'Arch photo'), image('img2', '.sanctuary__side img', 'Side photo')],
  },
  practices: {
    label: 'Practices',
    texts: [text('title', '#practices .head h2', 'Section title'), text('lede', '#practices .head__lede', 'Introduction', 3)],
    list: {
      one: 'practice', box: '#index', item: 'li', template: 0,
      texts: [text('title', 'h3', 'Name'), text('text', 'p', 'Description', 2)],
      images: [image('img', 'img', 'Photo')],
    },
  },
  spaces: {
    label: 'Spaces',
    texts: [text('title', '.spaces__intro h2', 'Section title'), text('lede', '.spaces__intro p', 'Introduction', 2)],
    list: {
      one: 'space', box: '.spaces__track', item: 'article.space', template: 1,
      texts: [text('time', '.time', 'Time of day'), text('title', 'h3', 'Name'), text('text', '.space__copy > p:not(.time)', 'Description', 3)],
      images: [image('img', '.space__big img, .space__ring img', 'Main photo'), image('img2', '.space__arch img', 'Arch photo')],
    },
  },
  testimonials: {
    label: 'Testimonials',
    texts: [text('title', '#testimonials .head h2', 'Section title'), text('lede', '#testimonials .head__lede', 'Introduction', 2)],
    list: {
      one: 'testimonial', box: '#voices', item: 'li', template: 0,
      texts: [text('text', 'blockquote', 'What the guest said', 4), text('title', '.voice__name', 'Guest name'), text('from', '.voice__from', 'Kind of stay and where they are from')],
      images: [],
    },
  },
  journal: {
    label: 'Blog & News',
    texts: [text('title', '#journal .head h2', 'Section title'), text('lede', '#journal .head__lede', 'Introduction', 2)],
    list: {
      one: 'entry', box: '#posts', item: 'article', template: 0,
      texts: [text('tag', '.post__tag', 'Topic or date'), text('title', 'h3', 'Title'), text('text', '.post__text', 'Text', 5)],
      images: [image('img', 'img', 'Photo')],
    },
  },
};

const readText = (el) => ({ en: el.textContent.trim(), es: el.dataset.es ?? null });
const readImage = (el) => ({ src: el.getAttribute('src'), alt: el.getAttribute('alt') || '', w: +el.getAttribute('width') || 0, h: +el.getAttribute('height') || 0 });
function readFields(root, def, into) {
  (def.texts || []).forEach((f) => { const el = root.querySelector(f.sel); if (el) into[f.key] = readText(el); });
  (def.images || []).forEach((f) => { const el = root.querySelector(f.sel); if (el) into[f.key] = readImage(el); });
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
    el.setAttribute('src', srcOf(v.src));
    el.setAttribute('alt', v.alt || '');
    if (v.w && v.h) { el.setAttribute('width', v.w); el.setAttribute('height', v.h); }
  });
}

/** Aplica al sitio el contenido guardado en el panel. Debe correr antes de animar o traducir la página. */
export function applyContent(doc, content) {
  if (!content) return;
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
      if (!el || used.has(el)) el = template.cloneNode(true);
      used.add(el);
      applyFields(el, sec.list, it);
      box.append(el);
    });
    originals.forEach((el) => { if (!used.has(el)) el.remove(); });
  }
}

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
 * `info(day)` devuelve { cls, title, disabled } para cada día.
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
    const day = `${year}-${pad(month + 1)}-${pad(d)}`, { cls = '', title = '', disabled = false } = info(day) || {};
    const b = el('button', `cal__day ${cls}`.trim(), d);
    b.type = 'button';
    b.dataset.day = day;
    b.disabled = disabled;
    if (title) b.title = title;
    b.setAttribute('aria-label', `${fmtDay(day, lang)}${title ? `: ${title}` : ''}`);
    grid.append(b);
  }
  box.append(grid);
  return box;
}
