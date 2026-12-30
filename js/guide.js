// Orden en el teléfono: lo largo se pliega, el plano se mira por grupos y la película se abre desde la entrada.
// En computadora nada se pliega: lo decide el CSS (max-width: 760px).
import { el, t } from './lang.js?v=14';

const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];

/** Pliega `box` y pone debajo un botón que lo abre; una vez abierto, el botón se va. */
function fold(box, label) {
  if (!box) return;
  box.classList.add('fold');
  const b = el('button', { type: 'button', class: 'btn fold__go', 'aria-expanded': 'false', text: label, onclick: () => {
    const first = $$('*', box).find((x) => !x.offsetParent && x.matches('li, p'));
    box.classList.add('is-open'); b.remove();
    if (first) { first.tabIndex = -1; first.focus({ preventScroll: true }); }
    dispatchEvent(new Event('nk:resize'));
  } });
  box.after(b);
}

export function initGuide({ sound }) {
  $('#film-open')?.addEventListener('click', () => $('#film .shot').click());

  const many = (id, one) => { const box = $(id), n = box ? box.children.length : 0; if (n > 6) fold(box, one(n)); };
  many('#index', (n) => t(`See all ${n} experiences`, `Ver las ${n} experiencias`));
  many('#photos', (n) => t(`See all ${n} photos`, `Ver las ${n} fotos`));
  fold($('.sanctuary__text'), t('Read more', 'Leer más'));
  fold($('#included'), t('See the full list', 'Ver la lista completa'));

  // El plano por grupos: áreas comunes y cada edificio. Cada pestaña enseña sus puntos y su lista.
  const list = $('#plan-list'), groups = list ? $$(':scope > div', list) : [];
  if (!groups.length) return;
  const pins = $$('#plan .pin');
  const pick = (i) => {
    const names = $$('[data-tour]', groups[i]).map((b) => b.dataset.tour);
    groups.forEach((g, k) => g.classList.toggle('is-group', k === i));
    pins.forEach((p) => p.classList.toggle('is-group', names.includes(p.dataset.tour)));
    tabs.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
  };
  const tabs = groups.map((g, i) => el('button', { type: 'button', text: $('h3', g).textContent.replace(/^Edificio | building$/i, ''), onclick: () => { pick(i); sound.knock(); } }));
  const bar = el('div', { class: 'plan__tabs', role: 'group', 'aria-label': t('Places on the map', 'Lugares del plano') });
  bar.append(...tabs); $('.plan__frame').before(bar);
  pick(0);
}
