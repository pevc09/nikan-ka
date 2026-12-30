// Alojamiento: cuatro edificios; al elegir uno se ven, debajo, sus habitaciones.
import { el, t } from './lang.js?v=13';
import { plan, onPlan, HOUSES } from './plan.js?v=13';

const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];

export function initRooms({ albums, sound, explore, reduce }) {
  const houses = $$('#houses > .card'), box = $('#house-open'), list = $('#suites');
  if (!houses.length) return;
  const rooms = [...list.children];
  rooms.forEach((r) => {
    if (r.dataset.tour) r.append(el('button', { type: 'button', class: 'btn suite__go', onclick: () => explore.open(r.dataset.tour), text: t('360° view', 'Vista 360°') }));
  });
  let chosen = null;
  // «Quedarnos aquí» hace lo mismo que el «+» de la tarjeta, que es de planner.js.
  const stay = el('button', { type: 'button', class: 'btn btn--solid', onclick: () => $('.pickit', chosen)?.click() });
  const paintStay = () => { stay.textContent = plan.houses.includes(chosen?.dataset.house) ? t('Take out this building', 'Quitar este edificio') : t('Stay in this building', 'Quedarnos en este edificio'); };
  onPlan(paintStay);
  function choose(card, byHand = true) {
    if (chosen === card) return;
    chosen = card;
    const id = card.dataset.house, mine = rooms.filter((r) => r.dataset.house === id);
    houses.forEach((h) => { const on = h === card; h.classList.toggle('is-on', on); $('.shot', h).setAttribute('aria-pressed', String(on)); });
    box.style.setProperty('--el', getComputedStyle(card).getPropertyValue('--el'));
    box.replaceChildren(
      el('h3', { text: $('h3', card).textContent }), el('p', { text: $('.card__text', card).textContent }),
      el('div', { class: 'house__acts' }, HOUSES.some((h) => h.id === id) && stay,
        el('button', { type: 'button', class: 'btn', onclick: () => albums.open(albums.photosOf(card), { title: $('h3', card).textContent, text: $('.card__text', card).textContent, action: card.__act?.(() => $('#album').close()) }), text: 'soon' in card.dataset ? t('See the work in progress', 'Ver la obra') : t('Photos of the building', 'Fotos del edificio') })));
    paintStay();
    rooms.forEach((r) => { r.hidden = !mine.includes(r); });
    list.hidden = !mine.length;
    list.scrollLeft = 0;
    if (byHand) {
      if (!reduce) window.gsap.fromTo([box, ...mine], { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.5, ease: 'power3.out', stagger: 0.05, clearProps: 'transform,opacity,visibility' });
      window.ScrollTrigger.refresh();
    }
  }
  houses.forEach((h) => { h.__open = () => choose(h); $('.shot', h).setAttribute('aria-controls', 'suites'); });
  choose(houses[0], false);
}
