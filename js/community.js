// La comunidad, alrededor del fuego: quien ha estado en Nikan Ká toma asiento y deja su nombre,
// unas palabras y hasta cuatro fotos, sin crear cuenta. Cada mensaje se publica cuando el panel lo aprueba;
// mientras tanto solo lo ve quien lo escribió.
const narrow = matchMedia('(max-width: 760px)');
/** Asiento de cada silla sobre la foto de la fogata (hero-fire.webp), en % de su ancho y de su alto. */
const CHAIRS = [[480, 560], [460, 500], [465, 446], [492, 398], [533, 357], [588, 325], [655, 305], [726, 292], [796, 288], [860, 284], [930, 292], [1003, 304], [1068, 320], [1126, 350], [1178, 394], [1206, 446], [1215, 508]].map(([x, y]) => [x / 16.72, y / 9.41]);
/** En el teléfono, una silla sí y otra no: caben con espacio para el dedo. */
const places = () => (narrow.matches ? CHAIRS.filter((_, i) => i % 2 === 0) : CHAIRS);
let SEATS = places().length;
const MAX_PHOTOS = 4;
const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };
const initials = (name) => name.trim().split(/\s+/).slice(0, 2).map((w) => [...w][0] || '').join('').toUpperCase();

export function initCommunity({ comments, samples = true, send, sound, lang, albums, reduce, T }) {
  const $ = (s) => document.querySelector(s);
  const seats = $('#seats'), list = $('#voices'), note = $('#voices-note'), more = $('#voices-more');
  const dlg = $('#share'), form = $('#share-form'), msg = $('#share-note'), picks = $('#picks'), input = $('#share-files');
  const hello = msg.textContent;
  let all = comments || [], shown = 3, photos = [], openedAt = 0;

  // ───────── asientos ─────────
  function drawSeats(fresh) {
    const people = all.filter((c) => !c.sample).slice(0, SEATS);
    // Se ocupan desde el centro hacia los lados, para que el círculo siempre sea simétrico.
    const order = [...Array(SEATS).keys()].sort((a, b) => Math.abs(a - (SEATS - 1) / 2) - Math.abs(b - (SEATS - 1) / 2) || a - b);
    const at = new Map(people.map((c, i) => [order[i], c]));
    seats.replaceChildren(...[...Array(SEATS).keys()].map((i) => {
      const li = el('li'), b = el('button', 'seat'), c = at.get(i);
      const [x, y] = places()[i];
      li.style.left = `${x.toFixed(2)}%`; li.style.top = `${y.toFixed(2)}%`;
      b.type = 'button';
      if (c) {
        b.classList.add('is-taken');
        if (c === fresh) b.classList.add('is-new');
        b.setAttribute('aria-label', T.read.replace('{name}', c.name));
        b.title = c.name;
        if (c.photos[0]) { const im = el('img'); im.src = c.photos[0]; im.alt = ''; b.append(im); } else b.textContent = initials(c.name);
        b.addEventListener('click', () => { sound.play('flare'); reveal(c); });
      } else {
        b.setAttribute('aria-label', T.seat);
        b.addEventListener('click', openForm);
      }
      b.addEventListener('pointerenter', () => sound.bowl(146.83 * [2, 1.667, 1.5, 1.25, 1.125, 1][Math.round(Math.abs(i - (SEATS - 1) / 2) / ((SEATS - 1) / 2) * 5)], 0.1, (i / (SEATS - 1)) * 1.4 - 0.7));
      li.append(b);
      return li;
    }));
  }

  // ───────── tarjetas ─────────
  function card(c) {
    const li = el('li', 'card voice');
    li.__c = c;
    li.__photos = c.photos.map((src) => ({ src, alt: T.photoBy.replace('{name}', c.name) }));
    if (c.photos.length) {
      const b = el('button', 'shot'), im = el('img');
      b.type = 'button'; im.src = c.photos[0]; im.alt = ''; im.loading = 'lazy';
      b.append(im); li.append(b);
    } else { // sin fotos, sus palabras ocupan el mismo cuadro
      const d = el('div', 'shot shot--ember');
      d.append(el('span', '', initials(c.name)));
      li.append(d);
    }
    if (c.sample || c.pending) li.append(el('p', 'voice__tag', c.sample ? T.sample : T.pending));
    li.append(el('blockquote', '', c.text), el('p', 'voice__name', c.name), el('p', 'voice__from', c.at ? new Date(c.at).toLocaleDateString(lang === 'es' ? 'es-MX' : 'en-US', { month: 'long', year: 'numeric' }) : ''));
    albums.dress(li);
    return li;
  }
  function drawCards() {
    const items = all.length || !samples ? all : T.samples.map((s) => ({ ...s, sample: true }));
    list.closest('.voices').hidden = !items.length;
    list.replaceChildren(...items.slice(0, shown).map(card));
    list.classList.toggle('is-few', items.length < 3);
    list.classList.toggle('is-sample', !all.length); // en el teléfono los ejemplos no se muestran
    more.hidden = items.length <= shown;
    note.textContent = all.length || !samples ? '' : T.empty;
  }
  more.addEventListener('click', () => { const from = shown; shown += 6; drawCards(); list.children[from]?.querySelector('button')?.focus(); dispatchEvent(new Event('nk:resize')); });
  function reveal(c) {
    const i = all.indexOf(c);
    if (i >= shown) { shown = i + 1; drawCards(); }
    const node = [...list.children].find((n) => n.__c === c);
    if (!node) return;
    node.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center', inline: 'center' });
    node.classList.remove('is-lit'); void node.offsetWidth; node.classList.add('is-lit');
  }

  // ───────── formulario ─────────
  function openForm() {
    openedAt = openedAt || Date.now();
    dlg.showModal();
    document.body.classList.add('is-locked');
    sound.knock(0.12);
    form.elements.name.focus();
  }
  const fail = (text, field) => { msg.textContent = text; msg.classList.add('is-error'); if (field) field.focus(); };
  $('#share-open').addEventListener('click', openForm);
  dlg.querySelector('[data-close]').setAttribute('aria-label', T.close);
  dlg.querySelector('[data-close]').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => document.body.classList.remove('is-locked'));

  function drawPicks() {
    const slots = photos.map((p, i) => {
      const b = el('button', 'pick'), im = el('img');
      b.type = 'button'; b.setAttribute('aria-label', T.unpick.replace('{n}', i + 1));
      im.src = p.url; im.alt = '';
      b.append(im, el('span', '', '×'));
      b.addEventListener('click', () => { URL.revokeObjectURL(p.url); photos.splice(i, 1); drawPicks(); });
      return b;
    });
    while (slots.length < MAX_PHOTOS) {
      const b = el('button', 'pick pick--add', '+');
      b.type = 'button'; b.setAttribute('aria-label', T.pick);
      b.addEventListener('click', () => input.click());
      slots.push(b);
    }
    picks.replaceChildren(...slots);
  }
  input.addEventListener('change', () => {
    const files = [...input.files].filter((f) => f.type.startsWith('image/'));
    photos.push(...files.slice(0, MAX_PHOTOS - photos.length).map((file) => ({ file, url: URL.createObjectURL(file) })));
    input.value = '';
    drawPicks();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = form.elements, name = f.name.value.trim(), text = f.message.value.trim();
    if (!name) return fail(T.needName, f.name);
    if (text.length < 3) return fail(T.needText, f.message);
    const go = form.querySelector('[type="submit"]');
    msg.classList.remove('is-error');
    msg.textContent = T.sending;
    go.disabled = true;
    try {
      const c = await send({ name, text, lang, website: f.website.value, ms: Date.now() - openedAt, files: photos.map((p) => p.file) });
      form.reset();
      photos.forEach((p) => URL.revokeObjectURL(p.url));
      photos = []; drawPicks();
      msg.textContent = hello;
      openedAt = 0;
      dlg.close();
      all = [{ ...c, pending: true }, ...all];
      drawSeats(all[0]); drawCards();
      note.textContent = T.thanks;
      sound.play('flare');
      setTimeout(() => reveal(all[0]), 700);
      dispatchEvent(new Event('nk:resize'));
    } catch (err) { fail(err.photo ? T.badPhoto : err.message && err.known ? err.message : T.failed); }
    go.disabled = false;
  });

  narrow.addEventListener('change', () => { SEATS = places().length; drawSeats(); });
  drawSeats(); drawCards(); drawPicks();
}
