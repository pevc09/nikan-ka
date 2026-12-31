// Álbumes: cada tarjeta (.card) es la portada de un álbum de fotos y videos.
// Las fotos se listan en data-album; la portada siempre es la primera.
import { mediaOf } from './content.js?v=15';

/** Qué se ve en cada foto que solo aparece dentro de un álbum: [inglés, español]. */
const CAPTIONS = {
  'yoga-terrace': ['Yoga mats on the covered terrace, open to the garden', 'Tapetes de yoga en la terraza techada, abierta al jardín'],
  'gym-terrace': ['The exercise terrace in the shade', 'La terraza de ejercicio a la sombra'],
  gym: ['Exercise room with mats and weights', 'Sala de ejercicio con tapetes y pesas'],
  'garden-chairs': ['Two chairs in a sunlit corner of the garden', 'Dos sillas en un rincón soleado del jardín'],
  'torch-ginger': ['A red torch ginger flower', 'Una flor roja de bastón del emperador'],
  pool: ['The pool at dusk, with the lounge lit above it', 'La alberca al atardecer, con el lounge encendido arriba'],
  'pool-night': ['The pool lit at night, seen from the terrace', 'La alberca iluminada de noche, desde la terraza'],
  'pool-serpent': ['A carved stone serpent at the edge of the pool', 'Una serpiente de piedra tallada al borde de la alberca'],
  'hero-fire': ['The fire pit lit, circled by wooden chairs and organ cactus', 'La fogata encendida, rodeada de sillas de madera y órganos'],
  'firepit-aerial': ['The ring of chairs from above', 'El círculo de sillas desde arriba'],
  firepit: ['The fire pit by day', 'La fogata de día'],
  lilypond: ['Lily pads cover the pond', 'Los nenúfares cubren el estanque'],
  'statue-seated': ['A seated clay figure among palms', 'Una figura de barro sentada entre palmas'],
  'clay-cups': ['Carved black clay cups', 'Vasos de barro negro calado'],
  'clay-vessel': ['A painted clay vessel with a face, against bamboo', 'Una vasija de barro pintada con un rostro, frente al bambú'],
  'gather-ceremony': ['A night ceremony in the garden', 'Una ceremonia nocturna en el jardín'],
  temazcal: ['The temazcal at night, with a path of petals', 'El temazcal de noche, con un camino de pétalos'],
  'temazcal-garden': ['The temazcal among bamboo and palms', 'El temazcal entre bambúes y palmas'],
  guardian: ['A clay figure watches over the dining terrace', 'Una figura de barro vigila la terraza del comedor'],
  herbs: ['Fresh herbs from the garden', 'Hierbas frescas del jardín'],
  airplant: ['An air plant on a tree trunk', 'Una planta aérea sobre un tronco'],
  jars: ['Jars of chillies and spices', 'Frascos de chiles y especias'],
  flowers: ['Heliconias and beehive ginger just cut', 'Heliconias y maracas recién cortadas'],
  'chef-plating': ['Chef Iván Escalante prepares a dish', 'El chef Iván Escalante prepara un plato'],
  'pan-flame': ['Flames under the pan', 'Llamas bajo el sartén'],
  molcajete: ['A volcanic stone molcajete', 'Un molcajete de piedra volcánica'],
  'kitchen-bar': ['The kitchen seen through the flowers', 'La cocina entre las flores'],
  fountain: ['The lotus fountain, with the temazcal behind it', 'La fuente de loto, con el temazcal al fondo'],
  'waterfall-idol': ['A stone figure watches over the waterfall', 'Una figura de piedra cuida la cascada'],
  stela: ['A carved stela among the plants', 'Una estela tallada entre las plantas'],
  'clay-shelf': ['Clay figures on a shelf', 'Figuras de barro en una repisa'],
  'dining-long': ['A table for twenty', 'Una mesa para veinte'],
  dining: ['The table under woven lamps', 'La mesa bajo las lámparas tejidas'],
  'dining-kitchen': ['The table, beside the open kitchen', 'La mesa, junto a la cocina abierta'],
  'dining-table': ['The table dressed with tropical flowers', 'La mesa vestida con flores tropicales'],
  dessert: ['Dessert with mole', 'Postre con mole'],
  lounge: ['The lounge at night', 'El lounge de noche'],
  bar: ['The bar and its library', 'El bar y su biblioteca'],
  masks: ['Painted masks and a lantern', 'Máscaras pintadas y un farol'],
  'pond-bar': ['The bar above the pond and its waterfall', 'El bar sobre el estanque y su cascada'],
  cards: ['One card reads: leave room for miracles you cannot explain', 'Una tarjeta dice: deja espacio para milagros que no puedes explicar'],
  'pond-idol': ['A stone idol overlooks the pond', 'Un ídolo de piedra mira el estanque'],
  'planter-skulls': ['A clay planter in the garden', 'Una maceta de barro en el jardín'],
  'svc-cooking': ['A cooking class at the counter', 'Una clase de cocina en la barra'],
  'room-fuego': ['The Air building from outside', 'El edificio Aire por fuera'],
  'room-tierra': ['The Earth building from outside', 'El edificio Tierra por fuera'],
  'room-agua': ['The Water building from outside', 'El edificio Agua por fuera'],
  works: ['The new building, under construction among the trees', 'El nuevo edificio, en obra entre los árboles'],
  'aire-front': ['The Air building among the palms', 'El edificio Aire entre las palmas'], 'aire-patio': ['The covered terrace of the Air building', 'La terraza techada del edificio Aire'],
  'xochipilli-bed': ['The bed and its framed paintings', 'La cama y sus cuadros'], 'xochipilli-living': ['The sitting room', 'La sala'], 'xochipilli-terrace': ['The private terrace', 'La terraza privada'],
  'itztli-bed': ['The bedroom', 'La recámara'], 'itztli-living': ['The sitting room and its sofa bed', 'La sala y su sofá cama'], 'itztli-bath': ['The bathroom', 'El baño'],
  'tlaloc-bed': ['The bedroom', 'La recámara'], 'tlaloc-living': ['The living area', 'La sala'], 'tlaloc-pond': ['The balcony over the pond', 'El balcón sobre el estanque'], 'tlaloc-bath': ['The bathroom', 'El baño'],
  'cipactli-bed': ['The bedroom', 'La recámara'], 'cipactli-desk': ['The desk by the window', 'El escritorio junto a la ventana'], 'cipactli-terrace': ['The private terrace', 'La terraza privada'], 'cipactli-bath': ['The bathroom', 'El baño'],
  'petecatl-pond': ['The balcony among the treetops', 'El balcón entre las copas de los árboles'], 'petecatl-bath': ['The bathroom', 'El baño'],
  'chimalma-pond': ['The view from the balcony', 'La vista desde el balcón'], 'chimalma-bath': ['The bathroom', 'El baño'],
  'omecatl-garden': ['The stairs down to the garden', 'La escalera hacia el jardín'], 'omecatl-terrace': ['The terrace', 'La terraza'],
  'mayahuel-bed': ['The bedroom', 'La recámara'], 'mayahuel-garden': ['The garden outside the room', 'El jardín frente a la habitación'], 'mayahuel-bath': ['The bathroom', 'El baño'],
  'gym-mats': ['Weights, mats and exercise balls', 'Pesas, tapetes y pelotas'], 'studio-shade': ['The rooftop studio, in the shade', 'El estudio de la azotea, a la sombra'],
  'studio-wide': ['The studio from end to end', 'El estudio de lado a lado'], 'studio-mats': ['Yoga mats ready for a class', 'Tapetes listos para una clase'], 'yoga-deck': ['The wooden deck above the palms', 'La tarima de madera sobre las palmas'], 'studio-deck': ['The open terrace of the studio', 'La terraza abierta del estudio'],
  day: ['A day at Nikan Ká', 'Un día en Nikan Ká'], gardens: ['Carved stones and cacti beside the ponds', 'Piedras talladas y cactus junto a los estanques'], 'pool-day': ['The pool and the reflections of the garden', 'La alberca y los reflejos del jardín'],
  cat: ['The cat of the house', 'El gato de la casa'], 'ducks-swim': ['The ducks, out for a swim', 'Los patos, de paseo'], 'chef-flame': ['Chef Iván Escalante and his pan', 'El chef Iván Escalante y su sartén'], 'hero-lilypond': ['The lily pond at nightfall', 'El estanque al anochecer'], circle: ['The ring of chairs around the fire pit', 'El círculo de sillas alrededor de la fogata'],
  'drone-pool': ['The pool from above', 'La alberca desde arriba'], 'drone-ponds': ['The ponds and the fire circle from above', 'Los estanques y el círculo de fuego desde arriba'], 'drone-circle': ['The fire circle from above', 'El círculo de fuego desde arriba'], 'drone-temazcal': ['The pond and its stone figures', 'El estanque y sus figuras de piedra'],
  'fire-night': ['Night around the fire', 'La noche alrededor del fuego'], 'fire-cactus': ['Fire in front of the organ cactus', 'El fuego frente a los órganos'], 'fire-stones': ['The fire pit and its stones', 'La fogata y sus piedras'],
  'fuego-living': ['A living room', 'Una sala'], 'fuego-tv': ['A sitting room with built-in shelves', 'Una sala con libreros'],
  'fuego-kitchen': ['The full kitchen', 'La cocina completa'], 'fuego-terrace': ['The terrace, open to the garden', 'La terraza, abierta al jardín'],
  'fuego-suns': ['A table under a wall of suns', 'Una mesa bajo un muro de soles'], 'fuego-bed2': ['A bedroom in warm tones', 'Una recámara en tonos cálidos'],
  'tierra-bed2': ['A bedroom with a slatted wood wall', 'Una recámara con muro de duelas'], 'tierra-window': ['Desk and window to the garden', 'Escritorio y ventana al jardín'],
  'tierra-desk': ['A desk facing the trees', 'Un escritorio frente a los árboles'], 'tierra-bath': ['An en-suite bathroom', 'Un baño privado'],
  'agua-bed': ['A bedroom with its sitting area', 'Una recámara con su sala de estar'], 'agua-window': ['Windows onto the treetops', 'Ventanales hacia las copas de los árboles'],
  'agua-deck': ['A wooden deck with a hanging chair', 'Una terraza de madera con silla colgante'], 'agua-sofa': ['Armchairs by the bed', 'Sillones junto a la cama'],
  // galería: aquí el texto es el título de cada foto
  heliconia: ['Red heliconia and beehive ginger', 'Heliconia roja y maraca amarilla'], 'blue-statue': ['The blue figure among the palms', 'La figura azul entre las palmas'],
  aerial: ['The sanctuary among the treetops', 'El santuario entre las copas de los árboles'], 'dog-sun': ['A nap in the sun', 'Una siesta al sol'],
  'waterfall-close': ['Water beneath a stone face', 'Agua bajo un rostro de piedra'], 'mask-stairs': ['Masks along the stairway', 'Máscaras en la escalera'],
  'spider-lily': ['A spider lily in bloom', 'Un lirio araña en flor'], ducks: ['The ducks, at the top of the waterfall', 'Los patos, en lo alto de la cascada'],
};

/** Fotos verticales: el álbum abre con una horizontal, que llena la pantalla. */
const TALL = new Set('agua-sofa airplant blue-statue cards clay-vessel dining-kitchen dining-table fuego-bed fuego-bed2 fuego-suns gym-mats gym heliconia lilypond planter-skulls stela studio-shade studio-wide svc-cacao svc-guide svc-massage svc-walks temazcal terrace-stars tierra-bath tierra-bed2 torch-ginger waterfall-close waterfall-idol works yoga-deck'.split(' '));
/** Fotos de baja resolución: se enseñan, pero no abren el álbum. */
const SMALL = /\/(gather-|room-|svc-)/;
const nameOf = (src) => src.split('/').pop().replace(/\.\w+$/, '').replace(/-poster$/, '');
const isVideo = (src) => /\.mp4($|\?)/.test(src);
/** Una portada «algo-poster.webp» es el primer cuadro de assets/video/algo.mp4. */
const clipOf = (src) => (/-poster\.webp$/.test(src) ? src.replace('/img/', '/video/').replace('-poster.webp', '.mp4') : '');
const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };
const clip = (src) => { const v = el('video'); Object.assign(v, { src, muted: true, loop: true, playsInline: true, preload: 'metadata' }); v.setAttribute('playsinline', ''); v.setAttribute('muted', ''); return v; };

export function initAlbums({ sound, lang, reduce, T, onClose }) {
  const dlg = document.querySelector('#album'), q = (s) => dlg.querySelector(s);
  const track = q('.album__track'), thumbs = q('.album__thumbs');
  const caption = (src) => (CAPTIONS[nameOf(src)] || [])[lang === 'es' ? 1 : 0] || '';
  q('.album__close').setAttribute('aria-label', T.close);
  q('.album__nav--prev').setAttribute('aria-label', T.before);
  q('.album__nav--next').setAttribute('aria-label', T.after);
  let at = 0, captions = null, opener = null;

  /** Fotos de una tarjeta: su portada (o el video de su portada) y las de data-album. */
  function photosOf(card) {
    const img = card.querySelector('.shot img');
    const cover = img ? [{ src: img.dataset.full || clipOf(img.getAttribute('src')) || img.getAttribute('src'), poster: img.getAttribute('src'), alt: img.alt }] : [];
    const seen = new Set(cover.map((c) => c.src));
    const rest = (card.dataset.album || '').split(/\s+/).filter(Boolean).map((t) => ({ src: mediaOf(t) })).filter((m) => !seen.has(m.src));
    const all = [...cover, ...rest], first = all.findIndex((p) => !TALL.has(nameOf(p.src)) && !SMALL.test(p.src));
    return first > 0 ? [all[first], ...all.slice(0, first), ...all.slice(first + 1)] : all;
  }

  const mark = (i) => {
    at = i;
    [...thumbs.children].forEach((b, k) => { if (k === i) { b.setAttribute('aria-current', 'true'); b.scrollIntoView({ block: 'nearest', inline: 'center' }); } else b.removeAttribute('aria-current'); });
    [...track.children].forEach((s, k) => { const v = s.querySelector('video'); if (v) { if (k === i && (!reduce || v.controls)) v.play().catch(() => {}); else v.pause(); } });
    q('.album__nav--prev').disabled = i === 0;
    q('.album__nav--next').disabled = i === track.children.length - 1;
    if (captions) q('#album-title').textContent = captions[i];
  };
  const show = (i, smooth = true) => {
    const n = Math.max(0, Math.min(track.children.length - 1, i));
    track.scrollTo({ left: n * track.clientWidth, behavior: smooth && !reduce ? 'smooth' : 'auto' });
    mark(n);
  };

  function open(photos, { title = '', text = '', start = 0, titles = null, foley = '', action = null } = {}) {
    if (!photos.length) return;
    opener = document.activeElement;
    captions = titles;
    q('#album-title').textContent = titles ? titles[start] : title;
    q('.album__text').textContent = text;
    q('.album__text').hidden = !text;
    q('.album__act').replaceChildren(...(action ? [action] : []));
    track.replaceChildren(...photos.map((p, i) => {
      const f = el('figure', `album__slide${SMALL.test(p.src) ? ' is-small' : ''}`);
      const m = isVideo(p.src) ? clip(p.src) : el('img');
      if (m.tagName === 'IMG') { m.loading = Math.abs(i - start) < 2 ? 'eager' : 'lazy'; m.src = p.src; m.alt = p.alt || caption(p.src) || title; f.style.setProperty('--pic', `url("${new URL(p.src, document.baseURI).href}")`); } else { m.setAttribute('aria-label', p.alt || caption(p.src) || title); m.controls = reduce || /\/day\.mp4/.test(p.src); if (m.controls) { m.muted = reduce && !/\/day\.mp4/.test(p.src); m.removeAttribute('muted'); m.loop = false; f.classList.add('is-film'); } }
      f.append(m);
      return f;
    }));
    thumbs.hidden = photos.length < 2;
    thumbs.replaceChildren(...photos.map((p, i) => {
      const b = el('button');
      b.type = 'button';
      b.setAttribute('aria-label', `${i + 1} / ${photos.length}`);
      const im = el('img');
      im.src = isVideo(p.src) ? p.poster || p.src.replace('/video/', '/img/').replace('.mp4', '-poster.webp') : p.src;
      im.alt = ''; im.loading = 'lazy';
      b.append(im);
      b.addEventListener('click', () => show(i));
      return b;
    }));
    dlg.classList.toggle('is-film', photos.some((p) => /\/day\.mp4/.test(p.src)));
    if (dlg.classList.contains('is-film')) sound.scene({}); // la película trae su propio sonido
    dlg.showModal();
    document.body.classList.add('is-locked');
    show(start, false);
    if (foley) sound.play(foley);
  }

  let t;
  track.addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(() => { const i = Math.round(track.scrollLeft / track.clientWidth); if (i !== at) { mark(i); sound.knock(0.05); } }, 90); }, { passive: true });
  q('.album__nav--prev').addEventListener('click', () => show(at - 1));
  q('.album__nav--next').addEventListener('click', () => show(at + 1));
  dlg.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') { e.preventDefault(); show(at - 1); } if (e.key === 'ArrowRight') { e.preventDefault(); show(at + 1); } });
  addEventListener('resize', () => { if (dlg.open) show(at, false); });
  q('.album__close').addEventListener('click', () => dlg.close());
  // Tocar fuera de la foto cierra el álbum.
  dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.classList.contains('album__slide')) dlg.close(); });
  dlg.addEventListener('close', () => { document.body.classList.remove('is-locked'); track.replaceChildren(); onClose?.(); if (opener) opener.focus({ preventScroll: true }); });

  // El nombre accesible dice cuántas fotos guarda cada portada; las que tienen video lo reproducen al estar a la vista.
  const eye = new IntersectionObserver((es) => es.forEach(({ target, isIntersecting }) => { if (isIntersecting) target.play().catch(() => {}); else target.pause(); }), { rootMargin: '120px' });
  function dress(card) {
    const btn = card.querySelector('.shot');
    if (!btn) return;
    const n = card.closest('#photos, #chef, #film') ? 1 : (card.__photos || photosOf(card)).length;
    const name = card.querySelector('h3, .voice__name');
    const label = name ? name.textContent : caption(card.querySelector('img')?.getAttribute('src') || '');
    btn.setAttribute('aria-label', n > 1 ? `${label}. ${T.photos.replace('{n}', n)}` : label);
    const img = btn.querySelector('img'), src = img && (img.dataset.clip || clipOf(img.getAttribute('src'))); // data-clip: un adelanto corto, distinto del video del álbum
    if (src && !reduce && !navigator.connection?.saveData) {
      const v = clip(src);
      v.setAttribute('aria-hidden', 'true');
      v.preload = 'none';
      v.addEventListener('playing', () => v.classList.add('is-on'), { once: true });
      img.after(v);
      eye.observe(v);
    }
  }
  document.querySelectorAll('.card').forEach(dress);

  document.addEventListener('click', (e) => {
    const card = e.target.closest('.card');
    if (!card || e.target.closest('a, .pickit, .btn')) return;
    if (card.__open) return card.__open();
    if (card.closest('#photos, #chef')) {
      const all = [...card.parentNode.children], photos = [...all.map((c) => photosOf(c)[0]), ...(card.parentNode.__more || [])];
      return open(photos, { start: all.indexOf(card), titles: photos.map((p) => caption(p.src) || p.alt) });
    }
    if (card.__photos && !card.__photos.length) return; // comentario sin fotos
    const text = card.querySelector('.card__text, blockquote');
    open(card.__photos || photosOf(card), { title: (card.querySelector('h3, .voice__name') || {}).textContent, text: text ? text.textContent : '', foley: card.dataset.foley, action: card.__act && card.__act(() => dlg.close()) });
  });
  return { open, dress, photosOf, caption };
}
