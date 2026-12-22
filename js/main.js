// Nikan Ká — un día, del amanecer a la noche.
// Cada bloque con clase .scene declara su hora, su paleta (data-theme) y su
// ambiente sonoro (data-amb). Al entrar en pantalla, la página entera cambia con él.
import { Soundscape } from './audio.js?v=6';
import { buildFacts, animateFacts } from './facts.js?v=6';
import { publicData, sendInquiry, sendComment } from './store.js?v=6';
import { applyContent, overlaps, fmtRange, monthGrid, today as todayISO } from './content.js?v=6';
import { initAlbums } from './albums.js?v=6';
import { initCommunity } from './community.js?v=6';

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
// Sin preferencia guardada, se sigue el idioma del navegador. Inglés y español los trae el sitio;
// en cualquier otro idioma traduce el navegador del visitante (Google Translate en Chrome).
let lang = (navigator.language || 'en').toLowerCase().startsWith('es') ? 'es' : 'en';
try { lang = localStorage.getItem('nk-lang') || lang; } catch { /* sin almacenamiento */ }
const browserTranslates = !/^(en|es)\b/i.test(navigator.language || 'en');
const TEXT = {
  en: { dates: 'Choose an arrival and a departure date.', order: 'Departure has to be after arrival.', mail: 'Your email app is opening with the request.', taken: 'Those dates are no longer available: {range} is already taken.', name: 'Tell us your name.', email: 'Write an email address where we can reply.', sending: 'Sending your request…', sent: 'Request received. We will write to you soon to confirm availability.', error: 'The request could not be sent. Try again, or write to info@nikan-ka.com.', free: 'Available', busy: 'Taken', yours: 'Your dates', prev: 'Previous month', next: 'Next month', pick: 'Tap your arrival day, then your departure day.', news: 'The newsletter is not connected yet. Write to info@nikan-ka.com and we will add you.', subject: 'Stay request', soundOn: 'Turn sound off', soundOff: 'Turn sound on',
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
  es: { dates: 'Elige una fecha de llegada y una de salida.', order: 'La salida tiene que ser posterior a la llegada.', mail: 'Se está abriendo tu correo con la solicitud.', taken: 'Esas fechas ya no están disponibles: {range} ya está apartado.', name: 'Dinos tu nombre.', email: 'Escribe un correo donde podamos responderte.', sending: 'Enviando tu solicitud…', sent: 'Solicitud recibida. Te escribiremos pronto para confirmar disponibilidad.', error: 'No se pudo enviar la solicitud. Inténtalo de nuevo o escribe a info@nikan-ka.com.', free: 'Disponible', busy: 'Ocupado', yours: 'Tus fechas', prev: 'Mes anterior', next: 'Mes siguiente', pick: 'Toca tu día de llegada y luego el de salida.', news: 'El boletín aún no está conectado. Escribe a info@nikan-ka.com y te añadimos.', subject: 'Solicitud de estancia', soundOn: 'Apagar el sonido', soundOff: 'Encender el sonido',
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
if (lang === 'es') {
  root.lang = 'es';
  $$('option[data-es]').forEach((el) => { el.value = el.textContent; }); // el tipo de estancia llega al panel en inglés
  $$('[data-es]').forEach((el) => { el.textContent = el.dataset.es; });
  $('.news__field input').placeholder = 'tu@correo.com';
}
const langBtn = $('#lang-toggle');
langBtn.textContent = lang === 'es' ? 'EN' : 'ES';
langBtn.setAttribute('aria-label', lang === 'es' ? 'Switch to English' : 'Cambiar a español');
langBtn.addEventListener('click', () => {
  try { localStorage.setItem('nk-lang', lang === 'es' ? 'en' : 'es'); } catch { /* nada */ }
  location.reload();
});

// ───────────── escena activa: paleta, atmósfera y sonido ─────────────
const AIR = {
  dawn: { day: 0.7 }, morning: { day: 1 }, midday: { day: 1 }, day: { day: 0.9 }, noon: { day: 0.6 },
  dusk: { day: 0.25, night: 0.3 }, evening: { night: 0.7 }, night: { night: 1 }, predawn: { night: 0.55, day: 0.1 },
};
const air = { day: 0.7, night: 0, ember: 0 };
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
  clock.textContent = hour || fmt(a.min + (b.min - a.min) * k);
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
      if (grid.id === 'voices') return;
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
  const albums = initAlbums({ sound, lang, reduce, T: TEXT });
  initCommunity({ comments: site.comments, send: sendComment, sound, lang, reduce, albums, T: { ...TEXT, sending: TEXT.sending2 } });

  // Solicitud de fechas: llega al panel de administración (con servidor) y respeta las fechas ya ocupadas.
  const form = $('#booking'), note = $('#booking-note'), send = $('button', form);
  const today = todayISO(), busy = site.busy || [];
  form.arrival.min = today; form.departure.min = today;
  const takenBy = (from, to) => busy.find((b) => overlaps(b, { from, to }));
  const fail = (msg, field) => { note.textContent = msg; note.classList.add('is-error'); if (field) field.focus(); };
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const { arrival, departure, guests, kind, name, email, phone, message, website } = form;
    if (!arrival.value || !departure.value) return fail(TEXT.dates, arrival.value ? departure : arrival);
    if (departure.value <= arrival.value) return fail(TEXT.order, departure);
    const hit = takenBy(arrival.value, departure.value);
    if (hit) return fail(TEXT.taken.replace('{range}', fmtRange(hit.from, hit.to, lang)), arrival);
    if (!name.value.trim()) return fail(TEXT.name, name);
    if (!email.value.trim() || !email.validity.valid) return fail(TEXT.email, email);
    note.classList.remove('is-error');
    note.textContent = TEXT.sending;
    send.disabled = true;
    const q = { name: name.value.trim(), email: email.value.trim(), phone: phone.value.trim(), arrival: arrival.value, departure: departure.value, guests: +guests.value || 1, kind: kind.value, message: message.value.trim(), website: website.value, lang };
    try {
      const res = await sendInquiry(q);
      if (res.demo) { // vista previa sin servidor: la solicitud sale por correo, como antes
        note.textContent = TEXT.mail;
        const body = `${q.name} · ${q.email} ${q.phone}\n${q.kind}\n${q.arrival} → ${q.departure}\n${q.guests} ${lang === 'es' ? 'huéspedes' : 'guests'}\n\n${q.message}`;
        location.href = `mailto:info@nikan-ka.com?subject=${encodeURIComponent(TEXT.subject + ' · Nikan Ká')}&body=${encodeURIComponent(body)}`;
      } else { note.textContent = TEXT.sent; form.reset(); drawAvail(); }
    } catch { fail(TEXT.error); }
    send.disabled = false;
  });

  // Disponibilidad: dos meses donde se ven los días ocupados y se eligen llegada y salida con un toque.
  const avail = $('#avail'), availBody = $('.avail__body', avail);
  const view = new Date(); view.setDate(1);
  function drawAvail() {
    if (!avail.open) return;
    const a = form.arrival.value, d = form.departure.value;
    const info = (day) => {
      if (day < today) return { cls: 'is-past', disabled: true };
      if (busy.some((b) => b.from <= day && day < b.to)) return { cls: 'is-busy', title: TEXT.busy, disabled: true };
      const mine = a && (day === a || (d && day > a && day < d));
      return { cls: mine ? 'is-mine' : '', title: mine ? TEXT.yours : TEXT.free };
    };
    const btn = (label, name, step) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'avail__nav'; b.textContent = label; b.setAttribute('aria-label', name); b.addEventListener('click', () => { view.setMonth(view.getMonth() + step); drawAvail(); }); return b; };
    const prev = btn('←', TEXT.prev, -1);
    prev.disabled = view <= new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const hint = document.createElement('p'); hint.className = 'avail__hint'; hint.textContent = TEXT.pick;
    const months = document.createElement('div'); months.className = 'avail__months';
    const nextMonth = new Date(view.getFullYear(), view.getMonth() + 1, 1);
    months.append(monthGrid(view.getFullYear(), view.getMonth(), info, lang), monthGrid(nextMonth.getFullYear(), nextMonth.getMonth(), info, lang));
    const bar = document.createElement('div'); bar.className = 'avail__bar';
    bar.append(prev, btn('→', TEXT.next, 1), hint);
    const legend = document.createElement('p'); legend.className = 'avail__legend';
    [['', TEXT.free], ['is-busy', TEXT.busy], ['is-mine', TEXT.yours]].forEach(([cls, label]) => { const s = document.createElement('span'); const dot = document.createElement('i'); dot.className = `cal__day ${cls}`; s.append(dot, label); legend.append(s); });
    availBody.replaceChildren(bar, months, legend);
  }
  avail.addEventListener('toggle', drawAvail);
  availBody.addEventListener('click', (e) => {
    const b = e.target.closest('.cal__day[data-day]');
    if (!b) return;
    const day = b.dataset.day, a = form.arrival.value;
    if (!a || form.departure.value || day <= a) { form.arrival.value = day; form.departure.value = ''; note.classList.remove('is-error'); note.textContent = TEXT.pick; } else {
      const hit = takenBy(a, day);
      if (hit) fail(TEXT.taken.replace('{range}', fmtRange(hit.from, hit.to, lang)));
      else { form.departure.value = day; note.classList.remove('is-error'); note.textContent = fmtRange(a, day, lang); }
    }
    drawAvail();
  });
  form.arrival.addEventListener('change', drawAvail);
  form.departure.addEventListener('change', drawAvail);
  $('#news').addEventListener('submit', (e) => { e.preventDefault(); $('.news__note').textContent = TEXT.news; });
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
  gsap.set(['.hero__tag', '.hero__lede', '.hero__cta', '.hero__thumbs', '.nav'], { autoAlpha: 0 });
  root.classList.add('is-ready');
  gsap.timeline({ defaults: { ease: 'power3.out' } })
    .fromTo('.hero__media', { scale: 1.18 }, { scale: 1, duration: 2.6, ease: 'power2.out' })
    .to(title.chars, { yPercent: 0, autoAlpha: 1, duration: 1.3, stagger: 0.07 }, 0.25)
    .to('.nav', { autoAlpha: 1, duration: 0.9 }, 0.4)
    .to(['.hero__tag', '.hero__lede', '.hero__cta', '.hero__thumbs'], { autoAlpha: 1, duration: 1, stagger: 0.12 }, 0.9);
}

// ───────────── arranque ─────────────
async function start() {
  initIntro();
  initUI();
  initHero();
  setScene($('#top'));
  try {
    const gl = await import('./gl.js?v=6');
    gl.initAtmosphere($('#atmos'), air, { still: reduce });
    if (!reduce) gl.initHeroWater($('.hero__gl'), $('.hero__media img'), $('.hero'));
  } catch (err) {
    console.warn('WebGL no disponible; la página sigue sin la capa de atmósfera.', err);
  }
  const go = () => {
    initScroll();
    // Si la dirección trae un apartado (#reserve…), se abre ahí.
    const target = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
    if (target) scrollTo(0, window.__topOf(target));
  };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(go); else go();
}
start();
