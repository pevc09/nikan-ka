// Las vistas de 360 grados: el plano del santuario, su lista y el recorrido que pasa solo de un lugar a otro.
// El visor (tour.js, con three.js) solo se descarga al abrir la primera.
const $$ = (s, c = document) => [...c.querySelectorAll(s)];

export function initExplore({ sound, reduce, onLeave }) {
  let viewer = null;
  /** Abre un lugar: 'pool', o 'studio:2' para empezar en su segunda vista. */
  async function open(name) {
    const [place, scene] = name.split(':');
    sound.whoosh();
    try {
      viewer ||= (await import('./tour.js?v=15')).createTour({ sound, reduce, onLeave });
      if (new URLSearchParams(location.search).has('pruebas')) window.__tour = viewer;
      viewer.open(place, scene ? +scene - 1 : null);
    } catch (err) { viewer = null; console.warn('No se pudo abrir la vista de 360 grados.', err); }
  }
  /** Recorrido completo: por todo el santuario o por un solo edificio. */
  async function play(route = 'all') {
    sound.whoosh();
    try {
      viewer ||= (await import('./tour.js?v=15')).createTour({ sound, reduce, onLeave });
      if (new URLSearchParams(location.search).has('pruebas')) window.__tour = viewer;
      viewer.play(route);
    } catch (err) { viewer = null; console.warn('No se pudo abrir el recorrido.', err); }
  }
  document.querySelector('#tour-start').addEventListener('click', () => play());
  lean(document.querySelector('.plan__stage'), reduce);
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

  return { open, play };
}

/** El plano flota: se inclina con el cursor o, en el teléfono, con el scroll. Solo mientras está a la vista. */
function lean(stage, reduce) {
  if (reduce) return;
  const set = (x, y) => { stage.style.setProperty('--rx', `${(7 - y * 9).toFixed(2)}deg`); stage.style.setProperty('--ry', `${(x * 9).toFixed(2)}deg`); };
  if (matchMedia('(hover: hover)').matches) {
    stage.addEventListener('pointermove', (e) => { const r = stage.getBoundingClientRect(); set((e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5); });
    stage.addEventListener('pointerleave', () => set(0, 0));
    return set(0, 0);
  }
  let near = false;
  const roll = () => { if (near) { const r = stage.getBoundingClientRect(); set(0, Math.max(-0.5, Math.min(0.5, 0.5 - (r.top + r.height / 2) / innerHeight))); } };
  new IntersectionObserver(([e]) => { near = e.isIntersecting; roll(); }).observe(stage);
  addEventListener('scroll', roll, { passive: true });
}
