// Nikan Ká — un día, del amanecer a la noche.
// Cada bloque con clase .scene declara su hora, su paleta (data-theme) y su
// ambiente sonoro (data-amb). Al entrar en pantalla, la página entera cambia con él.
import { Soundscape } from './audio.js?v=12';
import { buildFacts, animateFacts } from './facts.js?v=12';
import { publicData, sendComment } from './store.js?v=12';
import { applyContent } from './content.js?v=12';
import { initAlbums } from './albums.js?v=12';
import { initCommunity } from './community.js?v=12';
import { initPlanner } from './planner.js?v=12';
import { initExtras } from './extras.js?v=12';
import { lang, translate, switchLang } from './lang.js?v=12';

const { gsap, ScrollTrigger, SplitText } = window;
gsap.registerPlugin(ScrollTrigger, SplitText);
// En móviles, la barra de direcciones que aparece y desaparece no debe recalcular (y sacudir) el recorrido.
ScrollTrigger.config({ ignoreMobileResize: true });

// Lo que se edita en el panel (textos, fotos, listas) se aplica antes de traducir o animar nada.
const site = await publicData();
try { applyContent(document, site.content); } catch (err) { console.warn('Contenido del panel no aplicado', err); }

const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];
const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sound = new Soundscape();

// ───────────── idioma ─────────────
// Inglés y español los trae el sitio (lang.js); en cualquier otro idioma traduce el navegador del visitante.
const TEXT = {
  en: { soundOn: 'Turn sound off', soundOff: 'Turn sound on',
    photos: '{n} photos', close: 'Close', before: 'Previous photo', after: 'Next photo',
    seat: 'Empty seat: share your story', read: 'Read what {name} shared', photoBy: 'Photo shared by {name}', sample: 'Example', pending: 'Waiting for approval. Only you can see it',
    empty: 'These three are examples. The first real stories will take their place.', thanks: 'Thank you for sitting with us. Your story will be public as soon as we read it.',
    needName: 'Tell us your name.', needText: 'Write a few words before sharing.', sending2: 'Bringing it to the fire…', failed: 'It could not be shared. Try again in a moment.', badPhoto: 'One of the photos could not be read. Remove it or choose a JPG or PNG.',
    pick: 'Add photos', unpick: 'Remove photo {n}',
    samples: [
      { name: 'Guest name', text: 'A guest will tell here, in a few lines, what they found at Nikan Ká.', photos: ['assets/img/lilypond.webp', 'assets/img/garden-chairs.webp', 'assets/img/temazcal.webp'] },
      { name: 'Guest name', text: 'Here, a team that came for a few days of work and long dinners.', photos: ['assets/img/dining-long.webp', 'assets/img/lounge.webp'] },
      { name: 'Guest name', text: 'And here a family, with the photos from their own album.', photos: ['assets/img/pool.webp', 'assets/img/dog-sun.webp', 'assets/img/hero-fire.webp', 'assets/img/fountain.webp'] },
    ] },
  es: { soundOn: 'Apagar el sonido', soundOff: 'Encender el sonido',
    photos: '{n} fotos', close: 'Cerrar', before: 'Foto anterior', after: 'Foto siguiente',
    seat: 'Asiento libre: comparte tu historia', read: 'Leer lo que compartió {name}', photoBy: 'Foto compartida por {name}', sample: 'Ejemplo', pending: 'En revisión. Por ahora solo tú lo ves',
    empty: 'Estas tres son de ejemplo. Las primeras historias reales tomarán su lugar.', thanks: 'Gracias por sentarte con nosotros. Tu historia será pública en cuanto la leamos.',
    needName: 'Dinos tu nombre.', needText: 'Escribe unas palabras antes de compartir.', sending2: 'Llevándolo al fuego…', failed: 'No se pudo compartir. Inténtalo de nuevo en un momento.', badPhoto: 'Una de las fotos no se pudo leer. Quítala o elige una JPG o PNG.',
    pick: 'Añadir fotos', unpick: 'Quitar la foto {n}',
    samples: [
      { name: 'Nombre del huésped', text: 'Aquí un huésped contará, en unas líneas, lo que encontró en Nikan Ká.', photos: ['assets/img/lilypond.webp', 'assets/img/garden-chairs.webp', 'assets/img/temazcal.webp'] },
      { name: 'Nombre del huésped', text: 'Aquí, un equipo que vino a trabajar unos días y a cenar sin prisa.', photos: ['assets/img/dining-long.webp', 'assets/img/lounge.webp'] },
      { name: 'Nombre del huésped', text: 'Y aquí una familia, con las fotos de su propio álbum.', photos: ['assets/img/pool.webp', 'assets/img/dog-sun.webp', 'assets/img/hero-fire.webp', 'assets/img/fountain.webp'] },
    ] },
}[lang];
translate();
if (lang === 'es') $('.news__field input').placeholder = 'tu@correo.com';
const langBtn = $('#lang-toggle');
langBtn.textContent = lang === 'es' ? 'EN' : 'ES';
langBtn.setAttribute('aria-label', lang === 'es' ? 'Switch to English' : 'Cambiar a español');
langBtn.addEventListener('click', switchLang);

// ───────────── escena activa: paleta, atmósfera y sonido ─────────────
const AIR = {
  dawn: { day: 0.7 }, morning: { day: 1 }, midday: { day: 1 }, day: { day: 0.9 }, noon: { day: 0.6 },
  dusk: { day: 0.25, night: 0.3 }, evening: { night: 0.7 }, night: { night: 1 }, predawn: { night: 0.55, day: 0.1 },
};
const air = { day: 0.7, night: 0, ember: 0, min: 390 };
let wall = null, lamps = null; // la pared del fondo (wall.js) y los cuartos que la alumbran
let current = null;

const parseMix = (str = '') => Object.fromEntries(str.split(',').filter(Boolean).map((p) => { const [k, v] = p.split(':'); return [k.trim(), parseFloat(v)]; }));

const navLinks = $$('#nav-links a');
function setScene(el) {
  if (!el || current === el) return;
  current = el;
  // El menú subraya el apartado en el que se está.
  const here = el.closest('main > section');
  navLinks.forEach((a) => { if (here && a.hash === `#${here.id}`) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
  const theme = el.dataset.theme;
  root.dataset.theme = theme;
  const a = AIR[theme] || {};
  gsap.to(air, { day: a.day || 0, night: a.night || 0, ember: parseFloat(el.dataset.ember) || 0, duration: 1.8, ease: 'sine.inOut', overwrite: true });
  root.style.setProperty('--eye', (a.night || 0) > 0.5 ? 0.08 : 1); // el ojo de la estrella se cierra de noche
  sound.scene(parseMix(el.dataset.amb));
  if (el.dataset.foley) sound.play(el.dataset.foley);
}

// ───────────── reloj ─────────────
const clock = $('#clock');
let anchors = [];
let heroEnd = innerHeight * 0.88;
const fmt = (min) => {
  const m = ((Math.round(min) % 1440) + 1440) % 1440, h = Math.floor(m / 60), mm = String(m % 60).padStart(2, '0');
  return `${h % 12 || 12}:${mm} ${h < 12 ? 'am' : 'pm'}`;
};
const toMin = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
let albumsApi = null;
let hour = null; // hora que marca una tarjeta de «Espacios» mientras se mira
function buildAnchors() {
  const vh = innerHeight;
  heroEnd = $('.hero').offsetHeight * 0.88;
  anchors = $$('[data-time]').map((el) => ({ y: Math.max(0, el.getBoundingClientRect().top + scrollY - vh * 0.45), min: toMin(el.dataset.time) })).sort((a, b) => a.y - b.y);
  updateClock();
}
function updateClock() {
  if (!anchors.length) return;
  const y = scrollY;
  let i = 0;
  while (i < anchors.length - 1 && anchors[i + 1].y <= y) i++;
  const a = anchors[i], b = anchors[Math.min(i + 1, anchors.length - 1)];
  const k = b.y > a.y ? gsap.utils.clamp(0, 1, (y - a.y) / (b.y - a.y)) : 0;
  air.min = a.min + (b.min - a.min) * k;
  clock.textContent = hour || fmt(air.min);
  root.classList.toggle('on-hero', y < heroEnd);
}

// ───────────── movimiento ligado al scroll ─────────────
function initScroll() {
  const mm = gsap.matchMedia();
  buildFacts();
  const sceneTriggers = $$('.scene').map((el) => ScrollTrigger.create({ trigger: el, start: 'top 55%', end: 'bottom 55%', onToggle: (s) => s.isActive && setScene(el) }));
  // Tras un cambio de tamaño o un salto (enlaces del menú) se vuelve a fijar la escena que toca.
  const syncScene = () => {
    const live = sceneTriggers.filter((t) => t.start <= scrollY).pop();
    if (live) setScene(live.trigger);
  };
  ScrollTrigger.create({ start: 0, end: 'max', onUpdate: updateClock });
  ScrollTrigger.addEventListener('refresh', () => { buildAnchors(); requestAnimationFrame(syncScene); });
  ScrollTrigger.addEventListener('scrollEnd', syncScene);
  addEventListener('nk:resize', () => ScrollTrigger.refresh());

  mm.add('(prefers-reduced-motion: no-preference)', () => {
    // Inicio: el texto se retira y la foto se acerca.
    gsap.to('.hero__copy', { yPercent: -14, autoAlpha: 0, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom 35%', scrub: true } });
    gsap.to('.hero__slide', { scale: 1.1, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });

    // Los tres datos del santuario se arman solos, una vez, al llegar.
    const resetFacts = animateFacts(sound);

    // Las fotos de cada apartado se abren del centro hacia los lados, siempre en simetría.
    $$('.cards').forEach((grid) => {
      if (grid.id === 'voices' || !grid.children.length) return;
      gsap.from(grid.children, { autoAlpha: 0, scale: 0.9, duration: 0.8, ease: 'power3.out', stagger: { amount: 0.35, from: 'center' }, clearProps: 'transform,opacity,visibility', scrollTrigger: { trigger: grid, start: 'top 88%', once: true } });
    });

    // La estrella del menú gira con el día.
    gsap.to('.nav__star', { rotate: 360, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: 1 } });
    return resetFacts;
  });

  ScrollTrigger.refresh();
}

// ───────────── inicio: primero las fotos ─────────────
function initHero() {
  const slides = $$('.hero__slide'), thumbs = $$('#hero-thumbs button');
  let at = 0, timer = 0;
  const go = (i) => {
    const img = $('img', slides[i]);
    if (img.dataset.src) { img.src = img.dataset.src; delete img.dataset.src; }
    const swap = () => {
      at = i;
      slides.forEach((s, k) => s.classList.toggle('is-on', k === i));
      thumbs.forEach((b, k) => { if (k === i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
    };
    if (img.complete) swap(); else img.addEventListener('load', swap, { once: true });
  };
  const next = () => { if (!document.hidden && scrollY < innerHeight * 0.6) go((at + 1) % slides.length); };
  thumbs.forEach((b, i) => {
    b.addEventListener('click', () => { clearInterval(timer); go(i); sound.play(['drop', 'splash', 'clink', 'steam', 'flare'][i]); }); // al elegir una, dejan de pasar solas
    b.addEventListener('pointerenter', () => sound.bowl([146.83, 196, 220, 293.66, 392][i], 0.1, i * 0.3 - 0.6));
  });
  if (!reduce) timer = setInterval(next, 6500);
  // Las siguientes fotos se piden cuando la página ya cargó, para no frenar la primera.
  const warm = () => setTimeout(() => slides.forEach((s) => { const img = $('img', s); if (img.dataset.src) { img.src = img.dataset.src; delete img.dataset.src; } }), 1200);
  if (document.readyState === 'complete') warm(); else addEventListener('load', warm, { once: true });
}

// ───────────── interacciones ─────────────
function initUI() {
  // Sonido
  // El sitio abre con el sonido encendido; el botón de arriba lo apaga y la elección se recuerda.
  // Los navegadores sólo dejan sonar tras un gesto del visitante (clic, toque o tecla; el scroll no cuenta):
  // se intenta al cargar y, si está bloqueado, arranca con el primer gesto.
  const sBtn = $('#sound-toggle'), hint = $('#sound-hint');
  let wantSound = true, greeted = false;
  try { wantSound = localStorage.getItem('nk-sound') !== 'off'; } catch { /* sin almacenamiento */ }
  const paint = () => {
    sBtn.setAttribute('aria-pressed', String(wantSound));
    sBtn.setAttribute('aria-label', wantSound ? TEXT.soundOn : TEXT.soundOff);
    sBtn.classList.toggle('is-waiting', wantSound && !sound.on);
    if (hint && (!wantSound || sound.on)) hint.classList.add('is-off');
  };
  const wake = () => {
    if (!wantSound || sound.on) return;
    sound.enable().then(() => {
      if (!wantSound) return sound.disable();
      if (!greeted) { greeted = true; sound.bowl(146.83, 0.5); sound.bowl(220, 0.22, 0.3); }
      paint();
    }).catch(() => { /* audio no disponible: la página sigue en silencio */ });
  };
  sBtn.addEventListener('click', () => {
    wantSound = !wantSound;
    try { localStorage.setItem('nk-sound', wantSound ? 'on' : 'off'); } catch { /* nada */ }
    if (wantSound) wake(); else sound.disable();
    paint();
  });
  ['pointerdown', 'pointerup', 'keydown', 'touchend', 'click'].forEach((ev) => addEventListener(ev, wake, { passive: true, capture: true }));
  wake();
  paint();
  // Si a los dos segundos el navegador sigue sin dejar sonar, un aviso discreto dice cómo oírlo.
  setTimeout(() => { if (hint && wantSound && !sound.on) { hint.hidden = false; setTimeout(() => hint.classList.add('is-off'), 9000); } }, 2000);
  document.addEventListener('visibilitychange', () => sound.hush(document.hidden));
  // En móviles el audio puede quedar en pausa al volver a la pestaña: cualquier toque lo reanuda.
  ['touchend', 'click'].forEach((ev) => addEventListener(ev, () => { if (sound.on && sound.ctx && sound.ctx.state !== 'running') sound.ctx.resume(); }, { passive: true }));

  // Enlaces internos: se deslizan hasta su apartado.
  const topOf = (el) => (el.id === 'top' ? 0 : el.getBoundingClientRect().top + scrollY);
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]:not(.skip)');
    const target = a && a.hash.length > 1 && document.getElementById(a.hash.slice(1));
    if (!target) return;
    e.preventDefault();
    scrollTo({ top: topOf(target), behavior: reduce ? 'auto' : 'smooth' });
    history.replaceState(null, '', a.hash);
  });
  window.__topOf = topOf;

  // Menú en pantallas pequeñas
  const mBtn = $('#menu-toggle'), links = $('#nav-links'), nav = $('#nav');
  const closeMenu = () => { links.classList.remove('is-open'); nav.classList.remove('menu-open'); mBtn.setAttribute('aria-expanded', 'false'); document.body.classList.remove('is-locked'); };
  mBtn.addEventListener('click', () => {
    const open = !links.classList.contains('is-open');
    if (!open) return closeMenu();
    links.classList.add('is-open'); nav.classList.add('menu-open'); mBtn.setAttribute('aria-expanded', 'true'); document.body.classList.add('is-locked');
    sound.knock();
  });
  links.addEventListener('click', (e) => { if (e.target.closest('a')) closeMenu(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });

  // Servicios: cada cuadro hace sonar un cuenco, con el cursor o, en táctil, al cruzar el centro de la pantalla.
  const NOTES = [146.83, 164.81, 196, 220, 246.94, 293.66, 329.63, 392, 440, 493.88, 587.33, 659.25];
  const touch = matchMedia('(hover: none), (pointer: coarse)').matches;
  const rows = $$('#index .card');
  const ring = (li, vel) => { const i = rows.indexOf(li); sound.bowl(NOTES[i % NOTES.length], vel, (i % 6) * 0.24 - 0.6); };
  if (touch) {
    let wait = 0;
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      const now = performance.now();
      wait = Math.max(now, wait + 130); // dos cuadros de una misma fila suenan uno tras otro
      setTimeout(() => ring(e.target, 0.2), wait - now);
    }), { rootMargin: '-50% 0px -50% 0px' });
    rows.forEach((li) => { io.observe(li); li.addEventListener('pointerdown', () => ring(li, 0.2)); });
  } else rows.forEach((li) => li.addEventListener('pointerenter', () => ring(li, 0.13)));

  // Espacios: al acercarse a uno, la página suena como ese lugar y el reloj marca su hora.
  $$('#places .card').forEach((c) => {
    const on = () => { if (hour) return; hour = $('.card__time', c).textContent; updateClock(); sound.scene(parseMix(c.dataset.amb)); sound.play(c.dataset.foley); };
    const off = () => { if (!hour) return; hour = null; updateClock(); if (current) sound.scene(parseMix(current.dataset.amb)); };
    if (!touch) { c.addEventListener('pointerenter', on); c.addEventListener('pointerleave', off); }
  });

  // Casas: cada elemento responde con su sonido.
  const ELEMENT = { fire: () => sound.flare(), earth: () => sound.drum(0.3), water: () => sound.splash() };
  $$('.house').forEach((h) => h.addEventListener(touch ? 'pointerdown' : 'pointerenter', () => ELEMENT[h.dataset.element]?.()));

  $$('.btn, .nav__links a').forEach((el) => el.addEventListener('pointerenter', () => sound.knock(0.05)));

  // Álbumes y comunidad
  const albums = (albumsApi = initAlbums({ sound, lang, reduce, T: TEXT }));
  initCommunity({ comments: site.comments, send: sendComment, sound, lang, reduce, albums, T: { ...TEXT, sending: TEXT.sending2 } });

  // Estancia, retiros, artículos, preguntas y boletín
  initExtras(site, { sound, albums });
  initPlanner({ site, sound, reduce });
}

// ───────────── entrada ─────────────
// Sin pantalla previa: la página abre en el inicio y el título se compone al cargar.
function initIntro() {
  history.scrollRestoration = 'manual';
  scrollTo(0, 0);
  root.classList.add('on-hero');
  const old = $('#gate'); // una copia en caché del HTML anterior aún trae la pantalla de entrada
  if (old) old.remove();
  const title = SplitText.create('.hero__title', { type: 'chars', charsClass: 'char' });
  if (reduce) return root.classList.add('is-ready');
  gsap.set(title.chars, { yPercent: 45, autoAlpha: 0 });
  gsap.set(['.hero__tag', '.hero__lede', '.hero__cta', '.hero__now', '.hero__thumbs', '.nav'], { autoAlpha: 0 });
  root.classList.add('is-ready');
  gsap.timeline({ defaults: { ease: 'power3.out' } })
    .fromTo('.hero__media', { scale: 1.18 }, { scale: 1, duration: 2.6, ease: 'power2.out' })
    .to(title.chars, { yPercent: 0, autoAlpha: 1, duration: 1.3, stagger: 0.07 }, 0.25)
    .to('.nav', { autoAlpha: 1, duration: 0.9 }, 0.4)
    .to(['.hero__tag', '.hero__lede', '.hero__cta', '.hero__now', '.hero__thumbs'], { autoAlpha: 1, duration: 1, stagger: 0.12 }, 0.9);
}

// ───────────── las casas: Fuego, Tierra y Agua ─────────────
// Se cargan cuando el visitante se acerca a las casas. Mientras tanto, o si no hay WebGL, cada tarjeta es su foto con su álbum.
function initHouses() {
  const box = $('#houses'), seen = new Set();
  // Una casa añadida desde el panel no pertenece a un elemento: conserva su foto y su álbum.
  const cards = $$('.house[data-element][data-house]', box).filter((c) => /^o\d+$/.test(c.dataset.id || 'o0') && !seen.has(c.dataset.house) && seen.add(c.dataset.house));
  if (!cards.length) return;
  new IntersectionObserver(async (es, io) => {
    if (!es.some((e) => e.isIntersecting)) return;
    io.disconnect();
    try {
      const { initRooms } = await import('./rooms.js?v=12');
      const rooms = await initRooms({ cards, albums: albumsApi, sound, lang, reduce, onLeave: () => current && sound.scene(parseMix(current.dataset.amb)) });
      lamps = rooms.lights; // cada cuarto encendido alumbra la pared con su color
      if (wall) { wall.lamps = lamps; wall.poke?.(); }
      if (new URLSearchParams(location.search).has('pruebas')) window.__rooms = rooms;
    } catch (err) { console.warn('Luz de los cuartos no disponible; quedan las fotos.', err); }
  }, { rootMargin: '900px' }).observe(box);
}

// ───────────── arranque ─────────────
async function start() {
  initIntro();
  initUI();
  initHero();
  setScene($('#top'));
  try {
    const [gl, { initWall }] = await Promise.all([import('./gl.js?v=12'), import('./wall.js?v=12')]);
    initWall($('#atmos'), air, { still: reduce }).then((w) => {
      wall = w; if (lamps) { wall.lamps = lamps; wall.poke?.(); }
      if (new URLSearchParams(location.search).has('pruebas')) window.__wall = wall;
    }).catch((err) => console.warn('El fondo se queda en color liso.', err));
    if (!reduce) gl.initHeroWater($('.hero__gl'), $('.hero__media img'), $('.hero'));
  } catch (err) {
    console.warn('WebGL no disponible; la página sigue sin la capa de atmósfera.', err);
  }
  const go = () => {
    // Las animaciones se crean con la página arriba: si el navegador ya saltó a un apartado, las de una sola vez
    // se borran mientras se construyen y GSAP detiene todo el arranque. Después se vuelve a donde estaba.
    const y = scrollY;
    if (y) { scrollTo(0, 0); ScrollTrigger.update(); }
    initScroll();
    initHouses();
    // Si la dirección trae un apartado (#reserve…), se abre ahí.
    const target = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
    if (target) scrollTo(0, window.__topOf(target)); else if (y) scrollTo(0, y);
  };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(go); else go();
}
start();
