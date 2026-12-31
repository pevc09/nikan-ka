// «Diseña tu estancia»: lo que se elige en la página se vuelve un día completo, y ese día, una solicitud.
import { el, t, lang, locale } from './lang.js?v=19';
import { monthGrid, fmtDay, fmtRange, today as todayISO } from './content.js?v=19';
import { small } from './pics.js?v=19';
import { sendInquiry } from './store.js?v=19';
import { moonEvent } from './astro.js?v=19';
import { dayArc, clock } from './arc.js?v=19';
import { plan, onPlan, setPlan, clearPlan, restorePlan, planLink, nightsOf, daysOf, dayDate, arrange, freeTime, toMin, HOUSES, capacity, MAX_PER_DAY, clashOf, freeHouses, nightState, estimate, money, mealsOf, isMeal } from './plan.js?v=19';

const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];
const KINDS = [['Spiritual retreat', 'Retiro espiritual'], ['Corporate retreat', 'Retiro corporativo'], ['Family reunion', 'Reunión familiar'], ['Creative workshop', 'Taller creativo'], ['Time to rest', 'Unos días de descanso'], ['Something else', 'Otra cosa']];
// Un día de ejemplo por tipo de estancia. Los ids son los de las tarjetas originales; si el panel retira una, se omite.
const IDEAS = {
  'Spiritual retreat': ['practices:o0', 'practices:o6', 'spaces:o2', 'practices:o3', 'spaces:o5'],
  'Corporate retreat': ['practices:o0', 'practices:o9', 'practices:o8', 'practices:o2', 'spaces:o4'],
  'Family reunion': ['practices:o9', 'practices:o8', 'practices:o2', 'spaces:o4', 'spaces:o5'],
  'Creative workshop': ['practices:o9', 'practices:o8', 'practices:o4', 'practices:o10'],
  'Time to rest': ['practices:o9', 'practices:o7', 'practices:o2', 'practices:o1', 'practices:o10'],
};
IDEAS['Something else'] = IDEAS['Time to rest'];
const guestsText = (n) => t(`${n} ${n === 1 ? 'guest' : 'guests'}`, `${n} ${n === 1 ? 'huésped' : 'huéspedes'}`);
const nightsText = (n) => t(`${n} ${n === 1 ? 'night' : 'nights'}`, `${n} ${n === 1 ? 'noche' : 'noches'}`);
const things = (n) => t(`${n} ${n === 1 ? 'experience' : 'experiences'}`, `${n} ${n === 1 ? 'experiencia' : 'experiencias'}`);

export function initPlanner({ site, sound, reduce, again }) {
  const busy = site.busy || [], rates = site.rates || null, today = todayISO();
  const box = $('#stay'), bar = $('#planbar');

  // ───────── lo que se puede elegir: las tarjetas que tienen hora ─────────
  const catalog = new Map();
  for (const [sec, sel] of [['practices', '#index'], ['spaces', '#places']]) $$(`${sel} > [data-at]`).forEach((card) => {
    const h = $('h3', card);
    catalog.set(`${sec}:${card.dataset.id}`, { card, name: h.textContent, en: h.dataset.en || h.textContent, es: h.dataset.es || h.textContent, img: $('.shot img', card).getAttribute('src'), at: card.dataset.at });
  });
  const bestOf = (id) => catalog.get(id)?.at;
  const has = (id) => plan.items.some((i) => i.id === id);
  const full = () => plan.items.length >= daysOf() * MAX_PER_DAY;
  function toggle(id, from) {
    if (has(id)) { setPlan({ items: plan.items.filter((i) => i.id !== id) }); sound.knock(0.08); return; }
    if (full()) return toast(t('That is a full day. Choose your dates and there will be room for more.', 'El día ya está lleno. Elige tus fechas y habrá espacio para más.'));
    const days = daysOf(), at = bestOf(id);
    setPlan({ items: days === 1 ? [...plan.items, { id, day: 0, at: freeTime(plan.items, 0, at) }] : arrange([...plan.items, { id }], days, bestOf) });
    sound.bowl(220 + 36 * plan.items.length, 0.28);
    if (from) fly(from, catalog.get(id).img);
  }
  /** La foto vuela hasta la barra: se entiende a dónde fue a parar. */
  function fly(from, src) {
    if (reduce || !from.isConnected) return;
    const a = from.getBoundingClientRect(), im = el('img', { class: 'fly', src, alt: '' });
    document.body.append(im);
    im.animate([{ transform: `translate(${a.left}px, ${a.top}px) scale(1)`, opacity: 1 }, { transform: `translate(${innerWidth / 2 - 24}px, ${innerHeight - 70}px) scale(.5)`, opacity: 0.2 }], { duration: 750, easing: 'cubic-bezier(.4, 0, .2, 1)' }).onfinish = () => im.remove();
  }
  let toastTimer;
  function toast(text) {
    let n = $('.hint');
    if (!n) { n = el('p', { class: 'hint', role: 'status' }); document.body.append(n); }
    n.textContent = text; n.classList.add('is-on');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => n.classList.remove('is-on'), 3800);
  }

  // ───────── botones «+» en las tarjetas y acciones dentro de cada álbum ─────────
  const marks = [];
  function markable(card, isOn, press, names) {
    const b = el('button', { type: 'button', class: 'pickit', onclick: () => press(b) });
    card.append(b);
    card.__act = (close) => el('button', { type: 'button', class: 'btn btn--cream', onclick: () => { press(null); close(); }, text: isOn() ? names.off : names.on });
    marks.push(() => { const on = isOn(); b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', `${on ? names.off : names.on}: ${$('h3', card).textContent}`); });
  }
  catalog.forEach((c, id) => markable(c.card, () => has(id), (b) => toggle(id, b && $('.shot', c.card)), { on: t('Add to my day', 'Agregar a mi día'), off: t('Remove from my day', 'Quitar de mi día') }));
  const houseCard = Object.fromEntries($$('#houses [data-house]').filter((c) => HOUSES.some((h) => h.id === c.dataset.house)).map((c) => [c.dataset.house, c])); // el edificio en obra aún no se reserva
  const houseName = (id) => { const c = houseCard[id]; return c ? $('h3', c).textContent : id; };
  const toggleHouse = (id) => { const on = plan.houses.includes(id), next = on ? plan.houses.filter((h) => h !== id) : [...plan.houses, id]; setPlan({ houses: next.length === HOUSES.length ? [] : next }); sound.play({ fuego: 'steam', tierra: 'drum', agua: 'splash' }[id]); };
  $$('#events [data-kind]').forEach((card) => {
    const start = (close) => { idea(card.dataset.kind); if (close) close(); go(2, true); };
    const label = t('Design this stay', 'Diseñar esta estancia');
    card.append(el('button', { type: 'button', class: 'btn card__go', onclick: () => start(), text: label }));
    card.__act = (close) => el('button', { type: 'button', class: 'btn btn--cream', onclick: () => start(close), text: label });
  });
  $('#see-day')?.addEventListener('click', () => { openDay = busiest(); go(2, true); });
  function idea(kind) {
    const ids = (IDEAS[kind] || IDEAS['Something else']).filter((id) => catalog.has(id));
    setPlan({ kind, items: arrange(ids.map((id) => ({ id })), daysOf(), bestOf) });
    openDay = busiest();
    drawDay(); sound.bowl(196, 0.4); sound.bowl(293.66, 0.2, 0.3);
  }
  const busiest = () => { const n = {}; plan.items.forEach((i) => { n[i.day] = (n[i.day] || 0) + 1; }); return +(Object.keys(n).sort((a, b) => n[b] - n[a] || a - b)[0] || 0); };

  // ───────── estructura ─────────
  let step = 0, openDay = 0, sentAlready = false;
  const STEPS = [t('Dates', 'Fechas'), t('Building', 'Edificio'), t('Your day', 'Tu día'), t('Your details', 'Tus datos')];
  const tabs = el('ol', { class: 'stay__steps' }, STEPS.map((name, i) => el('li', {}, el('button', { type: 'button', onclick: () => (i === 3 && !dated() ? askDates() : go(i)) }, el('span', { text: name }), el('small')))));
  const panels = STEPS.map((name) => el('section', { class: 'stay__panel', 'aria-label': name }));
  const back = el('button', { type: 'button', class: 'btn', onclick: () => go(step - 1), text: t('Back', 'Atrás') });
  const next = el('button', { type: 'button', class: 'btn btn--solid', onclick: () => (step === 3 ? submit() : step !== 1 && !dated() ? askDates() : go(step + 1)) });
  const note = el('p', { class: 'stay__note', role: 'status' });
  const foot = el('div', { class: 'stay__foot' }, back, note, next);
  box.replaceChildren(tabs, ...panels, foot);
  const say = (msg = '', bad = false) => { note.textContent = msg; note.classList.toggle('is-error', bad); };

  const dated = () => nightsOf() > 0;
  /** Sin fechas no se sigue: vuelve al calendario y lo dice ahí mismo. */
  function askDates() {
    if (step) go(0);
    say();
    calNote.classList.add('is-error');
    calNote.textContent = plan.arrival ? t('Now tap your departure day.', 'Ahora toca tu día de salida.') : t('Choose your arrival and departure days. If they can move, tick “My dates are flexible”.', 'Elige tu día de llegada y el de salida. Si pueden moverse, marca «Mis fechas son flexibles».');
    months.classList.remove('is-missing'); void months.offsetWidth; months.classList.add('is-missing');
    const r = months.getBoundingClientRect();
    if (r.top < 90 || r.top > innerHeight * 0.6) scrollTo({ top: scrollY + r.top - 170, behavior: reduce ? 'auto' : 'smooth' });
  }

  function go(i, scroll = false) {
    step = Math.max(0, Math.min(3, i));
    panels.forEach((p, k) => { p.hidden = k !== step; });
    [...tabs.children].forEach((li, k) => { const b = li.firstChild; if (k === step) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
    back.style.visibility = step ? '' : 'hidden';
    next.textContent = [t('Choose the building', 'Elegir el edificio'), t('Design the day', 'Diseñar el día'), t('Finish', 'Terminar'), t('Send my request', 'Enviar mi solicitud')][step];
    say();
    if (step === 2) drawDay();
    dispatchEvent(new Event('nk:resize'));
    const top = box.getBoundingClientRect().top;
    if (scroll || top < 90) scrollTo({ top: scrollY + top - 110, behavior: reduce ? 'auto' : 'smooth' });
  }

  // ───────── 1 · fechas ─────────
  const view = new Date(); view.setDate(1);
  const thisMonth = new Date(view.getFullYear(), view.getMonth(), 1);
  const count = el('output', { class: 'step__n' });
  const guest = (d) => el('button', { type: 'button', class: 'step__b', 'aria-label': d > 0 ? t('One more guest', 'Un huésped más') : t('One guest less', 'Un huésped menos'), onclick: () => { setPlan({ guests: Math.min(capacity([]), Math.max(1, plan.guests + d)) }); sound.knock(0.05); }, text: d > 0 ? '+' : '−' });
  const kindSel = el('select', { onchange: (e) => setPlan({ kind: e.target.value }) }, [el('option', { value: '', text: t('Choose one (optional)', 'Elige una (opcional)') }), ...KINDS.map(([en, es]) => el('option', { value: en, text: t(en, es) }))]);
  const flex = el('input', { type: 'checkbox', onchange: (e) => setPlan({ flexible: e.target.checked }) });
  const months = el('div', { class: 'avail__months' });
  const prev = el('button', { type: 'button', class: 'avail__nav', 'aria-label': t('Previous month', 'Mes anterior'), onclick: () => turn(-1), text: '←' });
  const calNote = el('p', { class: 'avail__hint', 'aria-live': 'polite' });
  const key = (cls, name, moon) => { const d = el('i', { class: `cal__day ${cls}` }); if (moon) d.dataset.moon = moon; return el('span', {}, d, name); };
  panels[0].append(
    el('div', { class: 'stay__row' },
      el('div', { class: 'stay__field' }, el('span', { text: t('Guests', 'Huéspedes') }), el('div', { class: 'step' }, guest(-1), count, guest(1))),
      el('label', { class: 'stay__field' }, el('span', { text: t('Kind of stay', 'Tipo de estancia') }), kindSel)),
    el('div', { class: 'avail__bar' }, prev, calNote, el('button', { type: 'button', class: 'avail__nav', 'aria-label': t('Next month', 'Mes siguiente'), onclick: () => turn(1), text: '→' })),
    months,
    el('p', { class: 'avail__legend' }, key('', t('Free', 'Libre')), busy.some((b) => b.houses?.length) && key('is-some', t('Some buildings free', 'Quedan edificios libres')), key('is-busy', t('Taken', 'Ocupado')), key('', t('Full moon', 'Luna llena'), 'full'), key('', t('New moon', 'Luna nueva'), 'new')),
    el('label', { class: 'stay__check' }, flex, t('My dates are flexible', 'Mis fechas son flexibles')));
  function turn(n) { view.setMonth(view.getMonth() + n); drawMonths(); sound.knock(0.05); }
  function drawMonths() {
    const { arrival: a, departure: d } = plan;
    prev.disabled = view <= thisMonth;
    const info = (day) => {
      const moon = moonEvent(day), moonText = moon === 'full' ? t('full moon', 'luna llena') : moon ? t('new moon', 'luna nueva') : '';
      if (day < today) return { cls: 'is-past', disabled: true, moon };
      const mine = a && (day === a || (d && day >= a && day <= d)), st = nightState(busy, day);
      // El día en que otro llega sirve como día de salida: solo se bloquea si no se está eligiendo salida.
      const leaving = a && !d && day > a && freeHouses(busy, a, day).length;
      if (st === 'busy' && !mine && !leaving) return { cls: 'is-busy', title: t('Taken', 'Ocupado'), disabled: true, moon };
      const edge = mine ? `${day === a ? ' is-from' : ''}${day === d || !d ? ' is-to' : ''}` : '';
      return { cls: mine ? `is-mine${edge}` : st === 'some' ? 'is-some' : '', title: [mine ? t('Your dates', 'Tus fechas') : st === 'some' ? t('Some buildings free', 'Quedan edificios libres') : t('Free', 'Libre'), moonText].filter(Boolean).join(', '), moon };
    };
    const n = new Date(view.getFullYear(), view.getMonth() + 1, 1);
    months.replaceChildren(monthGrid(view.getFullYear(), view.getMonth(), info, lang), monthGrid(n.getFullYear(), n.getMonth(), info, lang));
    calNote.classList.remove('is-error');
    calNote.textContent = !a ? t('Tap your arrival day.', 'Toca tu día de llegada.') : !d ? t(`Arrival: ${fmtDay(a, lang)}. Now tap your departure day.`, `Llegada: ${fmtDay(a, lang)}. Ahora toca tu día de salida.`) : `${fmtRange(a, d, lang)}, ${nightsText(nightsOf())}`;
  }
  months.addEventListener('click', (e) => {
    const b = e.target.closest('.cal__day[data-day]');
    if (!b) return;
    const day = b.dataset.day, a = plan.arrival;
    sound.drop();
    if (!a || plan.departure || day <= a) { setPlan({ arrival: day, departure: '' }); say(); return focusDay(day); }
    setDates(a, day);
    focusDay(day);
  });
  const focusDay = (day) => $(`[data-day="${day}"]`, months)?.focus({ preventScroll: true });
  function setDates(arrival, departure) {
    const free = freeHouses(busy, arrival, departure);
    if (!free.length) { const hit = clashOf(busy, arrival, departure); return say(t(`Those dates are not available: ${fmtRange(hit.from, hit.to, lang)} is already taken.`, `Esas fechas no están disponibles: ${fmtRange(hit.from, hit.to, lang)} ya está apartado.`), true); }
    const nights = Math.round((new Date(`${departure}T12:00`) - new Date(`${arrival}T12:00`)) / 864e5);
    if (rates?.min > nights) return say(t(`The shortest stay is ${rates.min} nights.`, `La estancia mínima es de ${rates.min} noches.`), true);
    // Si alguna casa está ocupada, la estancia se queda con las que sí.
    let houses = plan.houses.filter((h) => free.includes(h)), msg = '';
    if (free.length < HOUSES.length && !houses.length) { houses = free; msg = t(`On those dates, ${free.map(houseName).join(' and ')} ${free.length > 1 ? 'are' : 'is'} free.`, `En esas fechas ${free.length > 1 ? 'están libres' : 'está libre'} ${free.map(houseName).join(' y ')}.`); }
    plan.arrival = arrival; plan.departure = departure;
    setPlan({ houses, items: arrange(plan.items, nights + 1, bestOf) });
    say(msg);
  }

  // ───────── 2 · casa ─────────
  const tiles = el('div', { class: 'homes' }), roomNote = el('p', { class: 'stay__hint', role: 'status' });
  panels[1].append(tiles, roomNote);
  function drawHouses() {
    const free = nightsOf() ? freeHouses(busy, plan.arrival, plan.departure) : HOUSES.map((h) => h.id);
    const price = (n) => (rates && +n ? el('small', { text: t(`${money(+n, rates.currency, locale)} a night`, `${money(+n, rates.currency, locale)} por noche`) }) : null);
    const tile = ({ name, img, cap, on, off, press, rate }) => el('button', { type: 'button', class: 'home', 'aria-pressed': String(on), disabled: off, onclick: press },
      el('span', { class: 'home__pic' }, el('img', { src: small(img), alt: '', loading: 'lazy' })), el('strong', { text: name }), el('span', { text: off ? t('Taken on those dates', 'Ocupado en esas fechas') : t(`Up to ${cap} guests`, `Hasta ${cap} huéspedes`) }), !off && price(rate));
    tiles.replaceChildren(
      tile({ name: t('The whole sanctuary', 'Todo el santuario'), img: 'assets/img/drone-ponds.webp', cap: capacity([]), on: !plan.houses.length, off: free.length < HOUSES.length, rate: rates?.whole, press: () => { setPlan({ houses: [] }); sound.bowl(146.83, 0.35); } }),
      ...HOUSES.map((h) => tile({ name: houseName(h.id), img: $('.shot img', houseCard[h.id])?.getAttribute('src') || 'assets/img/drone-pool.webp', cap: h.rooms * 2, on: plan.houses.includes(h.id), off: !free.includes(h.id), rate: rates?.[h.id], press: () => toggleHouse(h.id) })));
    const cap = capacity(plan.houses), lots = plan.guests > cap;
    roomNote.textContent = lots ? t(`You are ${plan.guests} and here ${cap} fit. Add another building or choose the whole sanctuary.`, `Son ${plan.guests} y aquí caben ${cap}. Agrega otro edificio o elige todo el santuario.`) : plan.houses.length ? t('You can choose more than one building.', 'Puedes elegir más de un edificio.') : t('Eight rooms, the gardens, the pool and the table, only for your group.', 'Ocho habitaciones, los jardines, la alberca y la mesa, solo para tu grupo.');
    roomNote.classList.toggle('is-error', lots);
  }

  // ───────── 3 · tu día ─────────
  const dayTabs = el('div', { class: 'days', role: 'group', 'aria-label': t('Days', 'Días') }), arcBox = el('div', { class: 'arc__box' }), rows = el('ul', { class: 'hours' }), shelf = el('div', { class: 'shelf' });
  const shelfTitle = el('p', { class: 'stay__hint' });
  const mealBox = el('input', { type: 'checkbox', onchange: (e) => { setPlan({ meals: e.target.checked }); sound.knock(0.05); } });
  const mealCheck = el('label', { class: 'stay__check hours__meals' }, mealBox, t('Include breakfast, lunch and dinner', 'Incluir desayuno, almuerzo y cena'));
  panels[2].append(dayTabs, arcBox, rows, mealCheck, el('div', { class: 'stay__tools' },
    el('button', { type: 'button', class: 'btn', onclick: () => idea(plan.kind), text: t('Suggest a stay', 'Sugerir una estancia') }),
    el('button', { type: 'button', class: 'btn', onclick: async (e) => share(e.currentTarget), text: t('Share with my group', 'Compartir con mi grupo') }),
    el('button', { type: 'button', class: 'btn', onclick: () => { setPlan({ items: [] }); openDay = 0; drawDay(); }, text: t('Start over', 'Empezar de nuevo') })),
  shelfTitle, shelf);
  /** Todo lo de un día, en orden: lo que se eligió y las comidas incluidas. */
  const dayPlan = (d) => [...plan.items.filter((i) => i.day === d && catalog.has(i.id)).map((i) => ({ ...i, name: catalog.get(i.id).name, img: catalog.get(i.id).img })),
    ...mealsOf(d).map((m) => ({ id: m.id, day: d, at: m.at, name: t(m.en, m.es), img: m.img, meal: true }))].sort((a, b) => toMin(a.at) - toMin(b.at));
  let drawn = '', touched = false;
  function drawDay() {
    const days = daysOf();
    openDay = Math.min(openDay, days - 1);
    const mine = dayPlan(openDay);
    mealBox.checked = plan.meals;
    dayTabs.hidden = days < 2;
    dayTabs.replaceChildren(...Array.from({ length: days }, (_, d) => {
      const n = plan.items.filter((i) => i.day === d).length;
      return el('button', { type: 'button', class: 'day', 'aria-pressed': String(d === openDay), onclick: () => { openDay = d; drawDay(); sound.knock(0.05); } },
        el('strong', { text: fmtDay(dayDate(d), lang, { weekday: 'short', day: 'numeric' }) }), el('small', { text: d === 0 ? t('Arrival', 'Llegada') : d === days - 1 ? t('Departure', 'Salida') : n ? things(n) : t('Free', 'Libre') }));
    }));
    const date = dayDate(openDay) || today, sig = JSON.stringify([date, mine]);
    if (sig !== drawn) { // solo se vuelve a dibujar (y a animar) si el día cambió
      drawn = sig;
      const list = mine;
      const scroll = $('.sky__view', arcBox)?.scrollLeft;
      arcBox.replaceChildren(dayArc({ day: date, items: list, sound, still: touched, label: list.length ? list.map((i) => `${clock(toMin(i.at))}, ${i.name}`).join('; ') : t('An empty day, from dawn to night', 'Un día vacío, del amanecer a la noche'),
        onpick: (k) => rows.children[k]?.querySelector('input')?.focus(),
        onmove: (k, at) => { const { id, meal } = mine[k]; if (meal) return; touched = true; setPlan({ items: plan.items.map((x) => (x.id === id ? { ...x, at } : x)) }); touched = false; } }));
      if (touched && scroll != null) requestAnimationFrame(() => requestAnimationFrame(() => { const v = $('.sky__view', arcBox); if (v) v.scrollLeft = scroll; }));
      rows.replaceChildren(...mine.map((it) => {
        if (it.meal) return el('li', { class: 'is-meal' }, el('time', { text: clock(toMin(it.at)) }), el('span', { class: 'hours__name', text: it.name }), el('span', { class: 'hours__in', text: t('Included', 'Incluido') }));
        const c = catalog.get(it.id), change = (patch) => { setPlan({ items: plan.items.map((x) => (x.id === it.id ? { ...x, ...patch } : x)) }); };
        return el('li', {}, el('input', { type: 'time', value: it.at, min: '06:00', max: '22:30', 'aria-label': t(`Time for ${c.name}`, `Hora de ${c.name}`), onchange: (e) => { if (e.target.value) change({ at: e.target.value }); } }),
          el('span', { class: 'hours__name', text: c.name }),
          days > 1 && el('select', { 'aria-label': t(`Day for ${c.name}`, `Día de ${c.name}`), onchange: (e) => { const d = +e.target.value; change({ day: d, at: freeTime(plan.items.filter((x) => x.id !== it.id), d, it.at) }); } }, Array.from({ length: days }, (_, d) => el('option', { value: d, selected: d === it.day, text: fmtDay(dayDate(d), lang, { weekday: 'short', day: 'numeric' }) }))),
          el('button', { type: 'button', class: 'hours__x', 'aria-label': t(`Remove ${c.name}`, `Quitar ${c.name}`), onclick: () => toggle(it.id), text: '×' }));
      }));
    }
    const rest = [...catalog].filter(([id]) => !has(id));
    shelfTitle.textContent = !plan.items.length ? t('Your day is empty. Tap what calls you, or let us suggest a stay.', 'Tu día está vacío. Toca lo que te llame, o deja que te sugiramos una estancia.') : rest.length ? t('Tap to add something else to this day', 'Toca para agregar algo más a este día') : '';
    const keep = shelf.scrollLeft;
    shelf.replaceChildren(...rest.map(([id, c]) => el('button', { type: 'button', class: 'shelf__one', onclick: () => {
      if (plan.items.filter((i) => i.day === openDay).length >= MAX_PER_DAY) return say(t('This day is full. Choose another one.', 'Este día ya está lleno. Elige otro.'), true);
      say(); setPlan({ items: [...plan.items, { id, day: openDay, at: freeTime(plan.items, openDay, c.at) }] }); sound.bowl(220 + 36 * plan.items.length, 0.28);
    } }, el('img', { src: small(c.img), alt: '', loading: 'lazy' }), el('span', { text: c.name }))));
    shelf.scrollLeft = keep;
  }
  async function share(btn) {
    const url = planLink(), text = t('This is the stay I am planning at Nikan Ká', 'Esta es la estancia que estoy planeando en Nikan Ká');
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) return await navigator.share({ title: 'Nikan Ká', text, url });
      await navigator.clipboard.writeText(url);
      const was = btn.textContent; btn.textContent = t('Link copied', 'Enlace copiado'); setTimeout(() => { btn.textContent = was; }, 2200);
    } catch (e) { if (e.name !== 'AbortError') prompt(t('Copy this link', 'Copia este enlace'), url); }
  }

  // ───────── 4 · tus datos ─────────
  const field = (name, label, props = {}) => el('label', { class: `field${props.wide ? ' field--wide' : ''}` }, el('span', { text: label }), el(props.rows ? 'textarea' : 'input', { name, ...props, wide: null }));
  const summary = el('div', { class: 'sum' });
  const form = el('form', { class: 'details', noValidate: true, onsubmit: (e) => { e.preventDefault(); submit(); } },
    field('name', t('Your name', 'Tu nombre'), { autocomplete: 'name', maxLength: 120, required: true }),
    field('email', t('Email', 'Correo'), { type: 'email', autocomplete: 'email', maxLength: 160, required: true }),
    field('phone', t('Phone or WhatsApp (optional)', 'Teléfono o WhatsApp (opcional)'), { type: 'tel', autocomplete: 'tel', maxLength: 40, wide: true }),
    field('message', t('Tell us about your group: diets, ages, anything we should know (optional)', 'Cuéntanos de tu grupo: dietas, edades, lo que debamos saber (opcional)'), { rows: 4, maxLength: 2000, wide: true }),
    el('input', { class: 'booking__trap', type: 'text', name: 'website', tabIndex: -1, autocomplete: 'off', 'aria-hidden': 'true' }),
    el('p', { class: 'stay__fine field--wide' }, t('Sending it is free and does not commit you. We use your details only to answer you: ', 'Enviarla es gratis y no te compromete. Usamos tus datos solo para responderte: '), el('a', { href: 'privacy.html', target: '_blank', text: t('privacy notice', 'aviso de privacidad') }), '.'),
    el('button', { hidden: true }));
  panels[3].append(el('div', { class: 'finish' }, summary, form));
  const line = (label, value, i) => el('button', { type: 'button', class: 'sum__line', onclick: () => go(i) }, el('span', { text: label }), el('strong', { text: value }));
  const houseText = () => (plan.houses.length ? plan.houses.map(houseName).join(', ') : t('The whole sanctuary', 'Todo el santuario'));
  /** El itinerario completo, día por día, con las comidas. */
  function itinerary() {
    const days = Array.from({ length: daysOf() }, (_, d) => [d, dayPlan(d)]).filter(([, list]) => list.length);
    return el('div', { class: 'sum__trip' }, el('button', { type: 'button', class: 'sum__line', onclick: () => go(2) }, el('span', { text: t('Your itinerary', 'Tu itinerario') }), !plan.items.length && el('strong', { text: t('No experiences yet; we can design them together', 'Aún sin experiencias; las diseñamos juntos') })),
      days.length > 0 && el('div', { class: 'sum__days', tabIndex: days.length > 3 ? 0 : -1 }, days.map(([d, list]) => el('div', {}, nightsOf() > 0 && el('h4', { text: fmtDay(dayDate(d), lang, { weekday: 'long', day: 'numeric', month: 'long' }) }),
        el('ul', {}, list.map((i) => el('li', { class: i.meal ? 'is-meal' : '' }, el('time', { text: clock(toMin(i.at)) }), el('span', { text: i.name }), i.meal && el('small', { text: t('Included', 'Incluido') }))))))));
  }
  function drawSummary() {
    const est = estimate(plan, rates), kind = plan.kind && (KINDS.find((k) => k[0] === plan.kind) || KINDS[5]);
    summary.replaceChildren(
      line(STEPS[0], nightsOf() ? `${fmtRange(plan.arrival, plan.departure, lang)}, ${nightsText(nightsOf())}${plan.flexible ? t(', flexible', ', flexibles') : ''}` : t('Choose your dates', 'Elige tus fechas'), 0),
      line(t('Group', 'Grupo'), [guestsText(plan.guests), kind && t(...kind)].filter(Boolean).join(', '), 0),
      line(STEPS[1], houseText(), 1),
      itinerary(),
      est ? el('div', { class: 'sum__cost' }, el('span', { text: t('Estimate', 'Estimado') }), el('strong', { text: money(est.total, est.currency, locale) }), el('small', { text: [est.open && t(`Without ${things(est.open)} that we will quote for you.`, `Sin ${things(est.open)} que te cotizamos aparte.`), t('We confirm the final cost with you.', 'Te confirmamos el costo final.')].filter(Boolean).join(' ') }))
        : el('p', { class: 'sum__cost sum__cost--ask', text: t('We will send you the cost with our answer.', 'Te enviaremos el costo con nuestra respuesta.') }));
  }

  // ───────── envío ─────────
  async function submit() {
    if (sentAlready) return;
    const f = form.elements, bad = (i, msg, input) => { go(i); say(msg, true); input?.focus(); };
    if (!dated()) return askDates();
    if (clashOf(busy, plan.arrival, plan.departure, plan.houses)) return bad(1, t('That option is taken on your dates. Choose another building.', 'Esa opción está ocupada en tus fechas. Elige otro edificio.'));
    if (plan.guests > capacity(plan.houses)) return bad(1, roomNote.textContent);
    if (!f.name.value.trim()) return bad(3, t('Tell us your name.', 'Dinos tu nombre.'), f.name);
    if (!f.email.value.trim() || !f.email.validity.valid) return bad(3, t('Write an email address where we can reply.', 'Escribe un correo donde podamos responderte.'), f.email);
    next.disabled = true;
    say(t('Sending your request…', 'Enviando tu solicitud…'));
    const items = plan.items.filter((i) => catalog.has(i.id)).map((i) => { const c = catalog.get(i.id); return { ...i, name: { en: c.en, es: c.es }, img: c.img }; });
    // las comidas viajan con la solicitud, para que el itinerario llegue completo
    for (let d = 0; d < daysOf(); d++) items.push(...mealsOf(d).map((m) => ({ id: m.id, day: d, at: m.at, name: { en: m.en, es: m.es }, img: m.img })));
    items.sort((a, b) => a.day - b.day || toMin(a.at) - toMin(b.at));
    const q = { type: 'stay', name: f.name.value.trim(), email: f.email.value.trim(), phone: f.phone.value.trim(), message: f.message.value.trim(), website: f.website.value, lang, arrival: plan.arrival, departure: plan.departure, guests: plan.guests, kind: plan.kind, flexible: plan.flexible, houses: plan.houses, items };
    try {
      const res = await sendInquiry(q);
      sentAlready = true;
      done(q, res);
    } catch (e) {
      say(e.status === 409 ? t('Someone has just taken those dates. Choose others, please.', 'Alguien acaba de apartar esas fechas. Elige otras, por favor.') : e.status === 429 ? t('You have sent several requests already. Try again later, or write to info@nikan-ka.com.', 'Ya enviaste varias solicitudes. Inténtalo más tarde o escribe a info@nikan-ka.com.') : t('The request could not be sent. Try again, or write to info@nikan-ka.com.', 'No se pudo enviar la solicitud. Inténtalo de nuevo o escribe a info@nikan-ka.com.'), true);
    }
    next.disabled = false;
  }
  function done(q, res) {
    const link = `stay.html#k=${res.key}`;
    const es = lang === 'es', mail = [`${q.name}, ${q.email} ${q.phone}`, ...(q.kind ? [q.kind] : []), `${q.arrival} → ${q.departure}`, `${guestsText(q.guests)}, ${houseText()}`, ...q.items.map((i) => `${dayDate(i.day)} ${i.at} ${i.name[lang]}`), '', q.message].join('\n');
    box.replaceChildren(el('div', { class: 'sent' },
      el('svg-star'), el('h3', { text: t(`Thank you, ${q.name.split(' ')[0]}`, `Gracias, ${q.name.split(' ')[0]}`) }),
      el('p', { text: res.demo ? t('This is a preview of the site, so your request was saved only in this browser. To make it reach us today, send it by email too.', 'Esta es una vista previa del sitio, así que tu solicitud quedó guardada solo en este navegador. Para que nos llegue hoy, envíala también por correo.') : t('Your request is with us. We will write to you to confirm the dates and the cost.', 'Ya tenemos tu solicitud. Te escribiremos para confirmar las fechas y el costo.') }),
      el('p', { class: 'sent__code' }, el('span', { text: t('Your request', 'Tu solicitud') }), el('strong', { text: res.code })),
      el('p', { class: 'stay__tools' }, el('a', { class: 'btn btn--solid', href: link, text: t('Follow my request', 'Seguir mi solicitud') }),
        res.demo && el('a', { class: 'btn', href: `mailto:info@nikan-ka.com?subject=${encodeURIComponent(`${es ? 'Solicitud de estancia' : 'Stay request'} ${res.code}`)}&body=${encodeURIComponent(mail)}`, text: t('Send it by email', 'Enviarla por correo') })),
      el('p', { class: 'stay__fine', text: t('Keep that page: there you will see our answer, the cost and your days.', 'Guarda esa página: ahí verás nuestra respuesta, el costo y tus días.') })));
    const star = $('svg-star', box), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    svg.setAttribute('viewBox', '0 0 200 200'); svg.setAttribute('class', 'sent__star'); svg.setAttribute('aria-hidden', 'true'); use.setAttribute('href', '#star'); svg.append(use); star.replaceWith(svg);
    clearPlan(); mine();
    sound.bowl(146.83, 0.5); sound.bowl(220, 0.3, 0.3); sound.bowl(293.66, 0.2, -0.3);
    box.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    dispatchEvent(new Event('nk:resize'));
  }
  /** Si ya hubo una solicitud desde este navegador, su seguimiento queda a la vista. */
  function mine() { try { const k = JSON.parse(localStorage.getItem('nk-stays')) || [], a = $('#my-stay'); a.hidden = !k.length; if (k.length) a.href = `stay.html#k=${k[0]}`; } catch { /* sin almacenamiento */ } }

  // ───────── barra con la estancia en curso ─────────
  const thumbs = el('span', { class: 'planbar__pics', 'aria-hidden': 'true' }), sum = el('p');
  bar.append(thumbs, sum, el('button', { type: 'button', class: 'btn btn--cream', onclick: () => go(plan.items.length ? 2 : 0, true), text: t('See my booking', 'Ver mi reserva') }));
  bar.setAttribute('aria-label', t('My stay', 'Mi estancia'));
  let inReserve = false;
  new IntersectionObserver(([e]) => { inReserve = e.isIntersecting; drawBar(); if (!inReserve) again?.(); }, { rootMargin: '-20% 0px -15% 0px' }).observe($('#reserve'));
  function drawBar() {
    const n = plan.items.length;
    bar.hidden = inReserve || !(n || plan.arrival || plan.houses.length);
    thumbs.replaceChildren(...plan.items.slice(-3).map((i) => el('img', { src: small(catalog.get(i.id)?.img), alt: '' })));
    sum.textContent = [n && things(n), nightsOf() ? fmtRange(plan.arrival, plan.departure, lang) : plan.houses.length ? houseText() : ''].filter(Boolean).join(', ') || guestsText(plan.guests);
  }

  function draw() {
    count.textContent = plan.guests;
    kindSel.value = !plan.kind || KINDS.some((k) => k[0] === plan.kind) ? plan.kind : KINDS[5][0];
    flex.checked = plan.flexible;
    marks.forEach((fn) => fn());
    drawBar();
    if (sentAlready) return;
    drawMonths(); drawHouses(); drawSummary();
    if (step === 2) drawDay();
    const done = [nightsOf() ? fmtRange(plan.arrival, plan.departure, lang).replace(/,? (de )?\d{4}$/, '') : '', plan.houses.length || nightsOf() ? houseText() : '', plan.items.length ? things(plan.items.length) : '', ''];
    [...tabs.children].forEach((li, i) => { $('small', li).textContent = done[i]; });
  }
  onPlan(draw);
  const shared = restorePlan(today, (id) => catalog.has(id));
  if (plan.arrival) { view.setFullYear(+plan.arrival.slice(0, 4), +plan.arrival.slice(5, 7) - 1, 1); if (plan.departure && !freeHouses(busy, plan.arrival, plan.departure).length) setPlan({ arrival: '', departure: '' }); }
  draw(); go(0); mine();
  // Un enlace compartido abre directo en el día que armó el grupo.
  if (shared) { openDay = busiest(); step = 2; go(2); history.replaceState(null, '', '#reserve'); }
  /** Un evento especial: la reserva se abre con sus fechas puestas. Devuelve falso si esos días ya no están libres. */
  function forEvent(from, to, title) {
    if (sentAlready || !freeHouses(busy, from, to).length || Math.round((new Date(`${to}T12:00`) - new Date(`${from}T12:00`)) / 864e5) < (rates?.min || 0)) return false;
    view.setFullYear(+from.slice(0, 4), +from.slice(5, 7) - 1, 1);
    setDates(from, to);
    const note = form.elements.message;
    if (!note.value.trim()) note.value = title;
    go(0, true);
    return true;
  }
  return { go, toggleHouse, forEvent };
}
