// Idioma del sitio. Siempre abre en inglés, sea cual sea el del navegador; solo cambia si el visitante pulsa ES.
const KEY = 'nk-idioma';
// El español tiene su propia dirección (?lang=es), para que se pueda compartir y Google la encuentre.
export let lang = 'en';
const asked = new URLSearchParams(location.search).get('lang');
try { if (asked === 'es' || asked === 'en') localStorage.setItem(KEY, asked); if (localStorage.getItem(KEY) === 'es') lang = 'es'; } catch { /* sin almacenamiento */ }
if (asked === 'es') lang = 'es';
export const locale = lang === 'es' ? 'es-MX' : 'en-US';
/** Elige el texto del idioma activo: t('Hello', 'Hola'). */
export const t = (en, es) => (lang === 'es' ? es : en);
/** De un texto guardado en los dos idiomas ({ en, es }), el que toca. */
export const pick = (v) => (v ? (lang === 'es' && v.es) || v.en || '' : '');

/** Pone la página en español. Guarda el inglés en data-en, que es como llega al panel. */
export function translate(root = document) {
  root.querySelectorAll('[data-es]').forEach((el) => {
    if (el.dataset.en != null) return;
    el.dataset.en = el.textContent.trim();
    if (el.tagName === 'OPTION' && !el.hasAttribute('value')) el.value = el.dataset.en;
    if (lang === 'es') el.textContent = el.dataset.es || el.dataset.en;
  });
  if (lang === 'es') document.documentElement.lang = 'es';
}
export function switchLang() {
  const to = lang === 'es' ? 'en' : 'es', url = new URL(location.href);
  try { localStorage.setItem(KEY, to); } catch { /* nada */ }
  if (to === 'es') url.searchParams.set('lang', 'es'); else url.searchParams.delete('lang');
  history.replaceState(null, '', url);
  location.reload();
}

/** Crea un elemento: el('p', { class, text, onclick, … }, ...hijos). Nunca interpreta HTML. */
export function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k in n && k !== 'list') n[k] = v;
    else n.setAttribute(k, v);
  }
  n.append(...kids.flat(3).filter((x) => x != null && x !== false && x !== ''));
  return n;
}
