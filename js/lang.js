// Idioma del sitio. Sin preferencia guardada, se sigue el del navegador.
export let lang = (navigator.language || 'en').toLowerCase().startsWith('es') ? 'es' : 'en';
try { lang = localStorage.getItem('nk-lang') || lang; } catch { /* sin almacenamiento */ }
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
  try { localStorage.setItem('nk-lang', lang === 'es' ? 'en' : 'es'); } catch { /* nada */ }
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
