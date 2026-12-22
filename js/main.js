// Nikan Ká — un día, del amanecer a la noche.
// Cada bloque con clase .scene declara su hora, su paleta (data-theme) y su
// ambiente sonoro (data-amb). Al entrar en pantalla, la página entera cambia con él.
import { Soundscape } from './audio.js';
import { buildFacts, animateFacts } from './facts.js';
import { publicData, sendInquiry } from './store.js';
import { applyContent, overlaps, fmtRange, monthGrid, today as todayISO } from './content.js';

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
  en: { dates: 'Choose an arrival and a departure date.', order: 'Departure has to be after arrival.', mail: 'Your email app is opening with the request.', taken: 'Those dates are no longer available: {range} is already taken.', name: 'Tell us your name.', email: 'Write an email address where we can reply.', sending: 'Sending your request…', sent: 'Request received. We will write to you soon to confirm availability.', error: 'The request could not be sent. Try again, or write to info@nikan-ka.com.', free: 'Available', busy: 'Taken', yours: 'Your dates', prev: 'Previous month', next: 'Next month', pick: 'Tap your arrival day, then your departure day.', news: 'The newsletter is not connected yet. Write to info@nikan-ka.com and we will add you.', subject: 'Stay request', soundOn: 'Turn sound off', soundOff: 'Turn sound on' },
  es: { dates: 'Elige una fecha de llegada y una de salida.', order: 'La salida tiene que ser posterior a la llegada.', mail: 'Se está abriendo tu correo con la solicitud.', taken: 'Esas fechas ya no están disponibles: {range} ya está apartado.', name: 'Dinos tu nombre.', email: 'Escribe un correo donde podamos responderte.', sending: 'Enviando tu solicitud…', sent: 'Solicitud recibida. Te escribiremos pronto para confirmar disponibilidad.', error: 'No se pudo enviar la solicitud. Inténtalo de nuevo o escribe a info@nikan-ka.com.', free: 'Disponible', busy: 'Ocupado', yours: 'Tus fechas', prev: 'Mes anterior', next: 'Mes siguiente', pick: 'Toca tu día de llegada y luego el de salida.', news: 'El boletín aún no está conectado. Escribe a info@nikan-ka.com y te añadimos.', subject: 'Solicitud de estancia', soundOn: 'Apagar el sonido', soundOff: 'Encender el sonido' },
}[lang];
if (lang === 'es') {
  root.lang = 'es';
  $$('option[data-es]').forEach((el) => { el.value = el.textContent; }); // el tipo de estancia llega al panel en inglés
  $$('[data-es]').forEach((el) => { el.textContent = el.dataset.es; });
  $('.news__field input').placeholder = 'tu@correo.com';
  $$('.voice__name').forEach((el) => { if (el.textContent === 'Guest name') el.textContent = 'Nombre del huésped'; }); // texto de muestra; los nombres reales no se traducen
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
let spacesTrigger = null;
function buildAnchors() {
  const vh = innerHeight;
  heroEnd = $('.hero').offsetHeight * 0.88;
  anchors = [];
  $$('[data-time]').forEach((el) => {
    if (el.id === 'spaces') {
      const top = spacesTrigger ? spacesTrigger.start : el.getBoundingClientRect().top + scrollY - vh * 0.45;
      const end = spacesTrigger ? spacesTrigger.end : el.getBoundingClientRect().bottom + scrollY - vh;
      anchors.push({ y: top, min: toMin(el.dataset.time) }, { y: end, min: toMin(el.dataset.timeEnd) });
    } else {
      anchors.push({ y: Math.max(0, el.getBoundingClientRect().top + scrollY - vh * 0.45), min: toMin(el.dataset.time) });
    }
  });
  anchors.sort((a, b) => a.y - b.y);
  updateClock();
}
function updateClock() {
  if (!anchors.length) return;
  const y = scrollY;
  let i = 0;
  while (i < anchors.length - 1 && anchors[i + 1].y <= y) i++;
  const a = anchors[i], b = anchors[Math.min(i + 1, anchors.length - 1)];
  const k = b.y > a.y ? gsap.utils.clamp(0, 1, (y - a.y) / (b.y - a.y)) : 0;
  clock.textContent = fmt(a.min + (b.min - a.min) * k);
  root.classList.toggle('on-hero', y < heroEnd);
}

// ───────────── movimiento ligado al scroll ─────────────
function initScroll() {
  const mm = gsap.matchMedia();
  buildFacts();
  const scenes = $$('.scene');
  const panels = $$('.space');
  const sceneTriggers = [];
  let nearestSpace = null;
  const sceneTrigger = (el) => sceneTriggers.push(ScrollTrigger.create({ trigger: el, start: 'top 55%', end: 'bottom 55%', onToggle: (s) => s.isActive && setScene(el) }));
  // Tras un refresh (cambio de tamaño, fuentes) se vuelve a fijar la escena que toca.
  // y al terminar un salto de scroll (enlaces del menú, arrastre de la barra).
  const syncScene = () => {
    const y = scrollY;
    if (spacesTrigger && nearestSpace && y >= spacesTrigger.start && y <= spacesTrigger.end) return nearestSpace();
    const marks = sceneTriggers.map((t) => ({ y: t.start, el: t.trigger }));
    if (spacesTrigger) marks.push({ y: spacesTrigger.start - innerHeight * 0.55, el: panels[0] }, { y: spacesTrigger.end, el: panels[panels.length - 1] });
    const live = marks.filter((m) => m.y <= y).sort((a, b) => a.y - b.y).pop();
    if (live) setScene(live.el);
  };

  // Recorrido horizontal de los espacios (sólo en pantallas anchas y con movimiento permitido).
  mm.add('(min-width: 900px) and (min-height: 560px) and (prefers-reduced-motion: no-preference)', () => {
    const track = $('.spaces__track');
    const dist = () => Math.max(0, track.scrollWidth - innerWidth);
    const nearest = () => {
      const mid = innerWidth / 2;
      let best = panels[0], d = Infinity;
      panels.forEach((p) => { const r = p.getBoundingClientRect(); const dd = Math.abs(r.left + r.width / 2 - mid); if (dd < d) { d = dd; best = p; } });
      setScene(best);
    };
    nearestSpace = nearest;
    const tween = gsap.to(track, {
      x: () => -dist(), ease: 'none',
      onUpdate: () => spacesTrigger && spacesTrigger.isActive && nearest(), // sigue al movimiento suavizado, no al scroll
      // scrub directo: el recorrido va pegado al scroll. Con retardo, la sección se soltaba mientras las fotos seguían deslizándose.
      scrollTrigger: { trigger: '#spaces', pin: true, scrub: true, anticipatePin: 1, start: 'top top', end: () => '+=' + dist(), invalidateOnRefresh: true, onToggle: (s) => s.isActive && nearest() },
    });
    spacesTrigger = tween.scrollTrigger;
    ScrollTrigger.create({ trigger: '#spaces', start: 'top 55%', end: 'top top', onEnter: () => setScene(panels[0]) });
    $$('.space__big img').forEach((img) => {
      gsap.fromTo(img, { xPercent: -5 }, { xPercent: 5, ease: 'none', scrollTrigger: { trigger: img.parentNode, containerAnimation: tween, start: 'left right', end: 'right left', scrub: true } });
    });
    return () => { spacesTrigger = null; nearestSpace = null; };
  });
  mm.add('(max-width: 899px), (max-height: 559px), (prefers-reduced-motion: reduce)', () => { panels.forEach(sceneTrigger); });

  // Las fotos del recorrido se piden antes de llegar, para que no entren en blanco.
  new IntersectionObserver((entries, io) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    $$('#spaces img').forEach((img) => { img.loading = 'eager'; });
    io.disconnect();
  }, { rootMargin: '150% 0px' }).observe($('#spaces'));

  scenes.filter((el) => !el.classList.contains('space')).forEach(sceneTrigger);
  ScrollTrigger.create({ start: 0, end: 'max', onUpdate: updateClock });
  ScrollTrigger.addEventListener('refresh', () => { buildAnchors(); requestAnimationFrame(syncScene); });
  ScrollTrigger.addEventListener('scrollEnd', syncScene);

  mm.add('(prefers-reduced-motion: no-preference)', () => {
    // Inicio: el texto se retira y la foto se acerca.
    gsap.to(['.hero__copy', '.hero__cue'], { yPercent: -14, autoAlpha: 0, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom 35%', scrub: true } });
    gsap.to('.hero__media img', { scale: 1.12, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
    if (heroGL) gsap.to(heroGL.zoom, { value: 1.12, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });

    // La frase del santuario se enciende línea a línea. Si va a traducir el navegador, las frases
    // quedan enteras: partidas en trozos se traducirían palabra por palabra.
    if (!browserTranslates) SplitText.create('.statement', { type: 'lines', linesClass: 'line', autoSplit: true, onSplit: (self) => gsap.from(self.lines, { opacity: 0.14, stagger: 0.4, ease: 'none', scrollTrigger: { trigger: '.statement', start: 'top 85%', end: 'bottom 48%', scrub: true } }) });
    if (!browserTranslates) SplitText.create('.quote blockquote', { type: 'words', wordsClass: 'word', autoSplit: true, onSplit: (self) => gsap.from(self.words, { opacity: 0.1, stagger: 0.3, ease: 'none', scrollTrigger: { trigger: '.quote', start: 'top 60%', end: 'center 45%', scrub: true } }) });

    // Los tres datos del santuario: cada ilustración se arma y su número cuenta con el scroll.
    const resetFacts = animateFacts(sound);

    $$('[data-parallax]').forEach((el) => {
      const v = parseFloat(el.dataset.parallax);
      gsap.fromTo(el, { yPercent: v }, { yPercent: -v, ease: 'none', scrollTrigger: { trigger: el.parentNode, start: 'top bottom', end: 'bottom top', scrub: true } });
    });

    // Galería: dos filas que derivan en sentidos opuestos.
    $$('.gallery__row').forEach((row) => {
      const d = () => Math.max(0, row.scrollWidth - innerWidth);
      const dir = parseFloat(row.dataset.drift);
      gsap.fromTo(row, { x: () => (dir < 0 ? 0 : -d()) }, { x: () => (dir < 0 ? -d() : 0), ease: 'none', scrollTrigger: { trigger: '.gallery', start: 'top bottom', end: 'bottom top', scrub: 0.6, invalidateOnRefresh: true } });
    });

    // Testimonios: cada voz se enciende al acercarse, como quien toma la palabra junto al fuego.
    $$('.voice').forEach((v) => gsap.from(v, { opacity: 0.18, y: 26, ease: 'none', scrollTrigger: { trigger: v, start: 'top 90%', end: 'top 58%', scrub: true } }));

    // Mapa: el camino desde la Ciudad de México se dibuja al llegar.
    gsap.fromTo('.map__route', { strokeDashoffset: 1 }, { strokeDashoffset: 0, autoRound: false, ease: 'none', scrollTrigger: { trigger: '.find__map', start: 'top 78%', end: 'top 22%', scrub: true } });
    gsap.from('.map__star', { scale: 0, rotate: -90, transformOrigin: '50% 50%', duration: 1, ease: 'back.out(1.6)', scrollTrigger: { trigger: '.find__map', start: 'top 30%' } });

    // La estrella del menú gira con el día.
    gsap.to('.nav__star', { rotate: 360, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: 1 } });
    return resetFacts;
  });

  ScrollTrigger.sort();
  ScrollTrigger.refresh();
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

  // Enlaces internos: se deslizan hasta su apartado. Los espacios, que quedan fijos durante su recorrido, usan el inicio de ese recorrido.
  const topOf = (el) => (el.id === 'top' ? 0 : el.id === 'spaces' && spacesTrigger ? spacesTrigger.start : el.getBoundingClientRect().top + scrollY);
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

  // Prácticas: cada fila hace sonar un cuenco y muestra su imagen junto al cursor.
  const NOTES = [146.83, 164.81, 196, 220, 246.94, 293.66, 329.63, 392, 440, 493.88, 587.33, 659.25];
  const index = $('#index'), prev = $('#preview'), pimg = $('img', prev);
  if (matchMedia('(hover: none), (pointer: coarse)').matches) {
    // Táctil: la fila que cruza el centro de la pantalla suena al desplazar, y también al tocarla.
    const rows = $$('li', index);
    let last = 0;
    const ring = (li) => {
      rows.forEach((x) => x.classList.toggle('is-active', x === li));
      const now = performance.now();
      if (now - last < 70) return;
      last = now;
      const i = rows.indexOf(li);
      sound.bowl(NOTES[i % NOTES.length], 0.2, (i / rows.length) * 1.2 - 0.6);
    };
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && ring(e.target)), { rootMargin: '-50% 0px -50% 0px' });
    rows.forEach((li) => { io.observe(li); li.addEventListener('pointerdown', () => ring(li)); });
  } else {
    gsap.set(prev, { xPercent: 0, scale: 0.9 });
    const xTo = gsap.quickTo(prev, 'x', { duration: 0.6, ease: 'power3' }), yTo = gsap.quickTo(prev, 'y', { duration: 0.6, ease: 'power3' });
    index.addEventListener('pointermove', (e) => {
      xTo(Math.min(e.clientX + 32, innerWidth - prev.offsetWidth - 16));
      yTo(gsap.utils.clamp(80, innerHeight - prev.offsetHeight - 16, e.clientY - prev.offsetHeight / 2));
    });
    $$('li', index).forEach((li, i) => li.addEventListener('pointerenter', (e) => {
      pimg.src = $('img', li).src;
      gsap.to(prev, { autoAlpha: 1, scale: 1, duration: 0.45, ease: 'power3.out', overwrite: 'auto' });
      sound.bowl(NOTES[i % NOTES.length], 0.13, (e.clientX / innerWidth) * 1.2 - 0.6);
    }));
    index.addEventListener('pointerleave', () => gsap.to(prev, { autoAlpha: 0, scale: 0.9, duration: 0.35, overwrite: 'auto' }));
  }

  // Casas: cada elemento responde con su sonido.
  const ELEMENT = { fire: () => sound.flare(), earth: () => sound.drum(0.3), water: () => sound.splash() };
  $$('.house').forEach((h) => {
    const on = () => { if (h.classList.contains('is-active')) return; $$('.house').forEach((x) => x.classList.toggle('is-active', x === h)); ELEMENT[h.dataset.element](); };
    h.addEventListener('pointerenter', on);
    h.addEventListener('focus', on);
    h.addEventListener('pointerleave', () => h.classList.remove('is-active'));
    h.addEventListener('blur', () => h.classList.remove('is-active'));
  });

  $$('[data-hover-sound]').forEach((el) => el.addEventListener('pointerenter', () => sound.play(el.dataset.hoverSound)));
  $$('.btn, .nav__links a').forEach((el) => el.addEventListener('pointerenter', () => sound.knock(0.05)));
  $$('.space__arch, .space__ring').forEach((el) => el.addEventListener('pointerenter', () => { const s = el.closest('.space'); if (s.dataset.foley) sound.play(s.dataset.foley); }));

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
let heroGL = null;
function initIntro() {
  history.scrollRestoration = 'manual';
  scrollTo(0, 0);
  root.classList.add('on-hero');
  const old = $('#gate'); // una copia en caché del HTML anterior aún trae la pantalla de entrada
  if (old) old.remove();
  const title = SplitText.create('.hero__title', { type: 'chars', charsClass: 'char' });
  if (reduce) return root.classList.add('is-ready');
  gsap.set(title.chars, { yPercent: 45, autoAlpha: 0 });
  gsap.set(['.hero__tag', '.hero__lede', '.hero__cue', '.nav'], { autoAlpha: 0 });
  root.classList.add('is-ready');
  gsap.timeline({ defaults: { ease: 'power3.out' } })
    .fromTo('.hero__media', { scale: 1.18 }, { scale: 1, duration: 2.6, ease: 'power2.out' })
    .to(title.chars, { yPercent: 0, autoAlpha: 1, duration: 1.3, stagger: 0.07 }, 0.25)
    .to('.nav', { autoAlpha: 1, duration: 0.9 }, 0.4)
    .to(['.hero__tag', '.hero__lede', '.hero__cue'], { autoAlpha: 1, duration: 1, stagger: 0.12 }, 0.9);
}

// ───────────── arranque ─────────────
async function start() {
  initIntro();
  initUI();
  setScene($('#top'));
  try {
    const gl = await import('./gl.js');
    gl.initAtmosphere($('#atmos'), air, { still: reduce });
    if (!reduce) heroGL = gl.initHeroWater($('.hero__gl'), $('.hero__media img'), $('.hero'));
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
