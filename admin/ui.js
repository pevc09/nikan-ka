// Piezas comunes del panel: crear elementos, avisos, diálogos, estado y navegación.
// Todo el texto que viene de fuera (consultas, contenido) se pinta con textContent, nunca como HTML.
import * as store from '../js/store.js?v=20';
import { fmtRange, SOCIAL } from '../js/content.js?v=20';
import { clashOf, download } from '../js/plan.js?v=20';

export const $ = (s, c = document) => c.querySelector(s);
export const $$ = (s, c = document) => [...c.querySelectorAll(s)];
/** Crea un elemento: h('p', { class, text, onclick, … }, ...hijos). */
export const h = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k in n && k !== 'list') n[k] = v;
    else n.setAttribute(k, v);
  }
  n.append(...kids.flat(3).filter((x) => x != null && x !== false && x !== ''));
  return n;
};
export const { uid } = store;
export const nights = (a, b) => Math.round((new Date(`${b}T12:00`) - new Date(`${a}T12:00`)) / 864e5);
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const when = (iso) => new Date(iso).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });

export const STATUS = { new: 'New', replied: 'In conversation', confirmed: 'Confirmed', declined: 'Declined' };
export const KIND = { booked: 'Booked', hold: 'On hold', blocked: 'Blocked' };
export const HOUSE = { fuego: 'Air', tierra: 'Earth', agua: 'Water' }; // «fuego» es el id de siempre del edificio Aire (ver js/plan.js)
export const housesText = (list) => (list?.length ? list.map((x) => HOUSE[x]).join(' + ') : 'Whole sanctuary');
const now = new Date();
export const S = {
  view: 'overview', defaults: null, content: null, saved: '', inquiries: [], calendar: [], comments: [], events: [], subscribers: [], history: [], settings: {},
  filter: 'open', find: '', voices: 'new', month: { y: now.getFullYear(), m: now.getMonth() }, pick: null, open: new Set(), drafts: {},
};

// ───────────── avisos y diálogos ─────────────
let toastTimer;
export function toast(text, bad = false) {
  const t = $('#toast');
  t.textContent = text;
  t.className = `toast is-on${bad ? ' is-bad' : ''}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = 'toast'; }, bad ? 6000 : 2600);
}
/** Abre un diálogo; build(close) devuelve su contenido y close(valor) lo cierra. */
export function modal(build, wide = false) {
  const dlg = $('#dlg');
  dlg.classList.toggle('dlg--wide', wide);
  return new Promise((done) => {
    let result = null;
    dlg.replaceChildren(build((v) => { result = v; dlg.close(); }));
    dlg.onclose = () => done(result);
    dlg.showModal();
  });
}
export const ask = (text, ok) => modal((close) => h('form', { class: 'dlg__body', onsubmit: (e) => { e.preventDefault(); close(true); } },
  h('p', { text }),
  h('div', { class: 'dlg__actions' }, h('button', { type: 'button', class: 'btn', onclick: () => close(false) }, 'Cancel'), h('button', { class: 'btn btn--danger' }, ok))));
/** Ejecuta una acción que guarda en el servidor y avisa si falla. */
export async function run(fn, done) {
  try { await fn(); if (done) toast(done); return true; } catch (e) {
    if (e.status === 401) { toast('Your session has ended. Please sign in again.', true); setTimeout(() => location.reload(), 1500); } else toast(e.message, true);
    return false;
  }
}

// ───────────── piezas ─────────────
/** Guarda un cambio en los ajustes. Con `redraw` en false no se vuelve a pintar, para no perder lo escrito en otras tarjetas. */
export const keep = async (patch, done = 'Saved', redraw = true) => {
  const next = { ...S.settings, ...patch };
  // Sin contacto guardado, la web enseña las redes de siempre: se mandan con el primer ajuste para que el servidor no las guarde vacías.
  if (!Object.keys(next.contact || {}).length) next.contact = { whatsapp: '', ...SOCIAL };
  if (await run(() => store.saveSettings(next), done)) S.settings = next;
  if (redraw) render();
};
/** Pasa a la lista recién leída solo lo que cambió aquí (de `before` a `list`): otra pestaña pudo guardar algo mientras tanto. */
export function mergeList(saved, before, list) {
  const old = new Map(before.map((x) => [x.id, JSON.stringify(x)])), now = new Set(list.map((x) => x.id));
  const mine = list.filter((x) => old.get(x.id) !== JSON.stringify(x)), out = new Set([...mine.map((x) => x.id), ...[...old.keys()].filter((id) => !now.has(id))]);
  return { rest: saved.filter((x) => !out.has(x.id)), mine };
}
/** Guarda el calendario sobre lo último que haya guardado. Si otra pestaña ya apartó esas fechas, avisa y enseña el calendario al día. */
export async function saveCalendar(list) {
  const { calendar } = await store.load(), { rest, mine } = mergeList(calendar, S.calendar, list);
  const hit = mine.map((x) => clashOf(rest, x.from, x.to, x.houses || [])).find(Boolean);
  if (hit) { S.calendar = calendar; throw new Error(`Those dates were just taken in another window: ${clashText(hit)}.`); }
  const next = [...rest, ...mine];
  await store.saveCalendar(next);
  S.calendar = next;
}
export const btn = (text, onclick, cls = '') => h('button', { type: 'button', class: `btn ${cls}`, onclick, text });
export const input = (label, props) => h('label', { class: 'field' }, h('span', { text: label }), h(props.rows ? 'textarea' : 'input', props.rows ? props : { type: 'text', ...props }));
export const choice = (label, opts, value, onchange) => h('label', { class: 'field' }, h('span', { text: label }),
  h('select', { onchange: (e) => onchange(e.target.value) }, opts.map(([k, text]) => h('option', { value: k, selected: k === value, text }))));
export const check = (label, checked, onchange) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked, onchange: (e) => onchange(e.target.checked) }), h('span', { text: label }));
/** Baja una tabla para Excel. Las celdas que empiezan con signos de fórmula se neutralizan. */
export function csv(name, rows) {
  const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
  download(name, `\uFEFF${rows.map((r) => r.map(cell).join(',')).join('\r\n')}`, 'text/csv');
}
export async function copy(text, done = 'Copied') { try { await navigator.clipboard.writeText(text); toast(done); } catch { toast('This browser did not allow copying.', true); } }

// ───────────── navegación ─────────────
/** Cada módulo registra aquí sus vistas. */
export const VIEWS = {};
export const head = (title, lede, ...actions) => h('header', { class: 'view__head' }, h('h1', { text: title }), lede && h('p', { text: lede }), actions.some(Boolean) && h('div', { class: 'row' }, actions));
export function render() {
  $('#view').replaceChildren(...[VIEWS[S.view]()].flat(3).filter(Boolean));
  const badge = (id, n) => { $(id).hidden = !n; $(id).textContent = n; };
  badge('#badge', S.inquiries.filter((q) => q.status === 'new' || q.unread).length);
  badge('#badge-comments', S.comments.filter((c) => c.status === 'new').length);
}
export function closeMenu() { document.body.classList.remove('menu-open'); $('#menu').setAttribute('aria-expanded', 'false'); }
export function go(name) {
  S.view = VIEWS[name] ? name : 'overview';
  S.pick = null;
  // Cada apartado queda en el historial del navegador, para que el botón Atrás vuelva al anterior y no saque del panel.
  const at = location.hash.slice(1);
  if (at !== S.view) history[VIEWS[at] ? 'pushState' : 'replaceState'](null, '', `#${S.view}`);
  $$('#tabs [data-view]').forEach((b) => { if (b.dataset.view === S.view) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  closeMenu();
  render();
  scrollTo(0, 0);
}

/** Choque en el calendario, sin contar la propia entrada. */
export const clash = (from, to, houses, ownId) => clashOf(S.calendar.filter((e) => e.id !== ownId), from, to, houses || []);
export const clashText = (e) => `${e.label || KIND[e.status]} (${fmtRange(e.from, e.to)}, ${housesText(e.houses)})`;
