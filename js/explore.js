// Las vistas de 360 grados: el plano del santuario, su lista y la insignia «360°» de cada tarjeta.
// El visor (tour.js, con three.js) solo se descarga al abrir la primera.
import { el, t } from './lang.js?v=14';

const $$ = (s, c = document) => [...c.querySelectorAll(s)];

export function initExplore({ sound, reduce, onLeave }) {
  let viewer = null;
  /** Abre un lugar: 'pool', o 'studio:2' para empezar en su segunda vista. */
  async function open(name) {
    const [place, scene] = name.split(':');
    sound.whoosh();
    try {
      viewer ||= (await import('./tour.js?v=14')).createTour({ sound, reduce, onLeave });
      if (new URLSearchParams(location.search).has('pruebas')) window.__tour = viewer;
      viewer.open(place, scene ? +scene - 1 : null);
    } catch (err) { viewer = null; console.warn('No se pudo abrir la vista de 360 grados.', err); }
  }
  // El plano y la lista señalan a la vez el mismo lugar.
  const spots = $$('#explore [data-tour]');
  const point = (name, on) => spots.forEach((b) => b.classList.toggle('is-on', on && b.dataset.tour === name));
  spots.forEach((b) => {
    b.addEventListener('click', () => open(b.dataset.tour));
    b.addEventListener('pointerenter', () => { point(b.dataset.tour, true); if (b.classList.contains('pin')) sound.knock(0.05); });
    b.addEventListener('pointerleave', () => point(b.dataset.tour, false));
    b.addEventListener('focus', () => point(b.dataset.tour, true));
    b.addEventListener('blur', () => point(b.dataset.tour, false));
  });
  // En el teléfono el plano es más ancho que la pantalla: empieza centrado.
  const frame = document.querySelector('.plan__frame');
  const center = () => { frame.scrollLeft = (frame.scrollWidth - frame.clientWidth) / 2; };
  new IntersectionObserver((es, io) => { if (es[0].isIntersecting) { center(); io.disconnect(); } }, { rootMargin: '600px' }).observe(frame);

  $$('.card[data-tour]').forEach((card) => {
    const name = card.querySelector('h3').textContent;
    card.__act = (close) => el('button', { type: 'button', class: 'btn btn--cream', onclick: () => { close(); open(card.dataset.tour); }, text: t('360° view', 'Vista 360°') }); // también dentro de su álbum
    if (!card.matches('.suite')) card.append(el('button', { type: 'button', class: 'see360', 'aria-label': t(`${name}: 360-degree view`, `${name}: vista de 360 grados`), onclick: (e) => { e.stopPropagation(); open(card.dataset.tour); }, text: '360°' }));
  });
  return { open };
}
