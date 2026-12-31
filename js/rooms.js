// Alojamiento: cuatro edificios; al tocar uno se entra en él. Cambian la luz y el sonido, y sus
// habitaciones se leen como en una revista: la foto grande y, al lado, el nombre, la cama y su deidad.
import { el, t } from './lang.js?v=20';
import { plan, onPlan, HOUSES } from './plan.js?v=20';
import { mediaOf } from './content.js?v=20';
import { createAura } from './aura.js?v=20';

const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];
/** Cómo suena cada edificio mientras se está dentro. */
const AMB = { air: 'wind:.5,birds:.3', earth: 'birds:.55,wind:.12', water: 'water:.6,birds:.15', fire: 'fire:.3,birds:.2' };
const HELLO = { air: 'steam', earth: 'drum', water: 'splash', fire: 'flare' };

export function initRooms({ albums, sound, explore, planner, reduce, rescene }) {
  const sec = $('#rooms'), grid = $('#houses'), houses = $$('#houses > .card'), inside = $('#inside'), list = $('#suites');
  if (!houses.length) return;
  const { gsap, ScrollTrigger } = window, base = { theme: sec.dataset.theme, amb: sec.dataset.amb };
  const rooms = [...list.children];
  let aura = null, house = null, at = 0, mine = [], stage, text, tabs, stay;

  const paintStay = () => {
    if (!stay || !house) return;
    const on = plan.houses.includes(house.dataset.house);
    stay.textContent = on ? t('Remove from my booking', 'Quitar de mi reserva') : t('Reserve this building', 'Reservar este edificio');
    stay.classList.toggle('btn--solid', !on);
    stay.setAttribute('aria-pressed', String(on));
  };
  onPlan(paintStay);

  /** La página toma la luz y el sonido del edificio, o vuelve a los suyos. */
  function mood(elm) {
    if (elm) { sec.dataset.in = elm; aura ||= createAura($('#aura'), { still: reduce }); aura.show(elm); } else { delete sec.dataset.in; setTimeout(() => { if (!sec.dataset.in) aura?.hide(); }, 900); }
    sec.dataset.theme = elm ? 'morning' : base.theme;
    sec.dataset.amb = elm ? AMB[elm] : base.amb;
    rescene(sec);
  }

  function pick(i, byHand = true) {
    at = (i + mine.length) % mine.length;
    const r = mine[at], src = $('.shot img', r), im = el('img', { src: src.getAttribute('src'), alt: src.alt, class: byHand && !reduce ? 'is-new' : '' });
    [...tabs.children].forEach((b, k) => { b.setAttribute('aria-pressed', String(k === at)); if (k === at && byHand) b.parentNode.scrollTo({ left: b.offsetLeft - (b.parentNode.clientWidth - b.offsetWidth) / 2, behavior: reduce ? 'auto' : 'smooth' }); });
    const olds = $$('img', stage);
    stage.append(im); stage.setAttribute('aria-label', albumName(r));
    const enter = () => { im.classList.remove('is-new'); setTimeout(() => olds.forEach((o) => o.remove()), reduce ? 0 : 900); };
    if (im.complete) { void im.offsetWidth; enter(); } else { im.addEventListener('load', enter, { once: true }); im.addEventListener('error', enter, { once: true }); }
    text.replaceChildren(el('h4', { text: $('h3', r).textContent }), el('p', { class: 'room__bed', text: $('.suite__bed', r).textContent }), el('p', { class: 'room__text', text: $('.card__text', r).textContent }));
    if (byHand) { sound.knock(0.06); if (!reduce) gsap.fromTo(text.children, { y: 12, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.55, stagger: 0.06, ease: 'power3.out' }); }
    // la siguiente se adelanta, para que el cambio no espere
    if (mine.length > 1) new Image().src = $('.shot img', mine[(at + 1) % mine.length]).getAttribute('src');
  }
  const albumName = (r) => t(`Photos of ${$('h3', r).textContent}`, `Fotos de ${$('h3', r).textContent}`);
  /** Todas las fotos del edificio: primero por fuera y después habitación por habitación. */
  function photos() {
    const seen = new Set(), out = [];
    for (const [c, name] of [[house, $('h3', house).textContent], ...mine.map((r) => [r, $('h3', r).textContent])]) for (const p of albums.photosOf(c)) if (!seen.has(p.src)) { seen.add(p.src); out.push([p, albums.caption(p.src) || name]); }
    albums.open(out.map((x) => x[0]), { titles: out.map((x) => x[1]) });
  }

  function enter(card) {
    house = card; at = 0;
    const elm = card.dataset.element, id = card.dataset.house, name = $('h3', card).textContent, img = $('.shot img', card);
    mine = rooms.filter((r) => r.dataset.house === id);
    stay = HOUSES.some((h) => h.id === id) ? el('button', { type: 'button', class: 'btn', onclick: () => planner.toggleHouse(id) }) : null;
    // Afuera se ve una cama; al entrar, la fachada: la primera foto de su álbum.
    const face = (card.dataset.album || '').split(/\s+/).filter(Boolean).map(mediaOf)[0] || img.getAttribute('src');
    const front = el('div', { class: 'inside__front' }, el('img', { src: face, alt: albums.caption(face) || img.alt }), el('div', { class: 'inside__name' }, el('h3', { tabIndex: -1, text: name }), el('p', { text: $('.house__el', card).textContent })));
    inside.replaceChildren(
      el('button', { type: 'button', class: 'btn inside__back', onclick: leave, text: t('Back to the buildings', 'Volver a los edificios') }),
      front, el('p', { class: 'inside__text', text: $('.card__text', card).textContent }));
    if (mine.length) {
      stage = el('button', { type: 'button', class: 'room__pic', onclick: () => albums.open(albums.photosOf(mine[at]), { title: $('h3', mine[at]).textContent, text: $('.card__text', mine[at]).textContent }) });
      text = el('div', { class: 'room__in', 'aria-live': 'polite' });
      tabs = el('div', { class: 'room__tabs', role: 'group', 'aria-label': t('Rooms in this building', 'Habitaciones del edificio') }, mine.map((r, i) => el('button', { type: 'button', onclick: () => i !== at && pick(i), text: $('h3', r).textContent })));
      inside.append(el('div', { class: 'room' }, stage, el('div', { class: 'room__side' }, tabs, text)),
        el('div', { class: 'inside__acts' }, el('button', { type: 'button', class: 'btn', onclick: photos, text: t('All the photos', 'Todas las fotos') }), stay, el('button', { type: 'button', class: 'btn', onclick: () => explore.play(id), text: t('360° tour', 'Recorrido 360°') })));
      pick(0, false);
      swipe(stage);
    }
    paintStay();
    const from = img.getBoundingClientRect();
    inside.hidden = false; grid.hidden = true; sec.classList.add('is-in');
    mood(elm); sound.play(HELLO[elm]);
    ScrollTrigger.refresh();
    const top = inside.getBoundingClientRect().top + scrollY - (innerWidth <= 760 ? 70 : 96);
    scrollTo({ top, behavior: 'auto' });
    if (!reduce) {
      // la fachada crece desde su tarjeta hasta llenar el ancho
      const to = front.getBoundingClientRect(), pic = $('img', front);
      gsap.fromTo(front, { clipPath: `inset(${pct(from.top < 0 || from.top > innerHeight ? to.top : from.top, to.top, to.height)}% ${pct(to.right, from.right, to.width)}% 0% ${pct(from.left, to.left, to.width)}% round 12px)` }, { clipPath: 'inset(0% 0% 0% 0% round 12px)', duration: 1.05, ease: 'power3.inOut', clearProps: 'clipPath' });
      gsap.fromTo(pic, { scale: 1.25 }, { scale: 1, duration: 1.5, ease: 'power3.out', clearProps: 'transform' });
      gsap.from([...inside.children].filter((n) => n !== front), { autoAlpha: 0, y: 26, duration: 0.8, delay: 0.55, stagger: 0.08, ease: 'power3.out', clearProps: 'transform,opacity,visibility' });
    }
    $('h3', front).focus({ preventScroll: true });
  }
  const pct = (a, b, size) => Math.max(0, Math.min(45, ((a - b) / size) * 100)).toFixed(1);

  function leave() {
    const card = house;
    house = null; stay = null;
    inside.hidden = true; inside.replaceChildren(); grid.hidden = false; sec.classList.remove('is-in');
    mood(null); sound.whoosh();
    ScrollTrigger.refresh();
    scrollTo({ top: sec.getBoundingClientRect().top + scrollY, behavior: 'auto' });
    if (!reduce) gsap.fromTo(houses, { autoAlpha: 0, scale: 0.94 }, { autoAlpha: 1, scale: 1, duration: 0.6, stagger: 0.06, ease: 'power3.out', clearProps: 'transform,opacity,visibility' });
    $('.shot', card).focus({ preventScroll: true });
  }

  /** En el teléfono, las habitaciones también se pasan con el dedo. */
  function swipe(node) {
    let x = null, y = 0;
    node.addEventListener('touchstart', (e) => { x = e.touches[0].clientX; y = e.touches[0].clientY; }, { passive: true });
    node.addEventListener('touchend', (e) => { const p = e.changedTouches[0], dx = p.clientX - x; if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(p.clientY - y) * 1.4) { e.preventDefault(); pick(at + (dx < 0 ? 1 : -1)); } });
  }

  houses.forEach((h) => {
    if ('soon' in h.dataset) { h.__open = () => {}; return; } // el que está en obra es un renglón: todavía no hay nada que abrir
    h.__open = () => enter(h);
    $('.shot', h).setAttribute('aria-label', `${t('Enter', 'Entrar a')} ${$('h3', h).textContent}. ${$('.house__el', h).textContent}`);
  });
}
