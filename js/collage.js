// El álbum de la galería: fotos de distinto tamaño, como pegadas a mano. Se acomodan al bajar
// y, cada pocos segundos, una de ellas cambia por otra del santuario.
import { small } from './pics.js?v=20';
const EXTRA = ['heliconia', 'drone-ponds', 'guardian', 'lilypond', 'spider-lily', 'mask-stairs', 'waterfall-idol', 'dog-sun', 'pool-serpent', 'flowers', 'statue-seated', 'ducks-swim', 'airplant', 'dessert', 'torch-ginger', 'clay-cups'];
/** Estas se quedan quietas: habitaciones, alberca, mesa y terrazas siempre ocupan la mitad de la galería. */
const STAY = /\/(pool-night|dining-|cipactli-|mayahuel-|agua-|fuego-|lounge|garden-chairs)/;
const TILT = [-1.6, 1.2, -0.7, 1.8, -1.3, 0.8, 1.5, -1.9, 0.6, -1.1, 1.7, -0.6, 1.1, -1.5, 0.9, -0.9, 1.4, -1.2];

export function initCollage({ albums, reduce }) {
  const box = document.querySelector('#photos'), cards = [...box.children];
  if (!cards.length) return;
  cards.forEach((c, i) => c.style.setProperty('--tilt', `${TILT[i % TILT.length]}deg`));
  // Las fotos de relevo también se ven dentro del álbum, al final.
  let pool = EXTRA.map((n) => ({ src: `assets/img/${n}.webp`, alt: albums.caption(`assets/img/${n}.webp`) }));
  const more = () => { box.__more = pool.map((p) => ({ ...p })); };
  more();
  const { gsap } = window;
  if (reduce) return;
  gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
    cards.forEach((c, i) => gsap.fromTo(c, { y: 70 + (i % 3) * 26, rotate: (i % 2 ? 1 : -1) * 5, autoAlpha: 0 }, { y: 0, rotate: 0, autoAlpha: 1, duration: 1.05, ease: 'power3.out', delay: (i % 4) * 0.07, clearProps: 'transform,opacity,visibility', scrollTrigger: { trigger: c, start: 'top 94%', once: true } }));
  });

  const $src = (c) => c.querySelector('.shot img').getAttribute('src').replace('/s/', '/');
  let timer = 0, last = -1;
  async function swap() {
    const seen = cards.map((c, i) => [c, i]).filter(([c, i]) => { const r = c.getBoundingClientRect(); return i !== last && !STAY.test($src(c)) && r.width && r.bottom > 80 && r.top < innerHeight - 80 && !c.matches(':hover, :focus-within'); });
    if (!seen.length || document.hidden || document.querySelector('dialog[open]')) return;
    const [card, i] = seen[Math.floor(Math.random() * seen.length)], btn = card.querySelector('.shot'), old = btn.querySelector('img'), next = pool.shift(), im = new Image();
    last = i;
    im.src = small(next.src); im.alt = next.alt || ''; im.className = 'is-new';
    try { await im.decode(); } catch { pool.push(next); return; }
    pool.push({ src: $src(card), alt: old.alt });
    btn.append(im); void im.offsetWidth; im.classList.remove('is-new');
    btn.setAttribute('aria-label', albums.caption(next.src) || next.alt || '');
    more();
    setTimeout(() => old.remove(), 1700);
  }
  new IntersectionObserver(([e]) => { clearInterval(timer); if (e.isIntersecting) timer = setInterval(swap, 4200); }).observe(box);
}
