// Contenido del sitio: textos, fotos y listas de cada apartado, vista previa y publicación.
import * as store from '../js/store.js?v=18';
import { toSpanish } from '../js/translate.js?v=18';
import { SCHEMA, VERSION, srcOf, upgrade } from '../js/content.js?v=18';
import { $, h, S, uid, toast, ask, run, render, go, head, VIEWS } from './ui.js?v=18';

/** Lo publicado, completado con el original: si el sitio estrena un campo, los textos guardados antes no lo pierden. */
export const merge = (def, saved) => {
  const out = structuredClone(def);
  saved = upgrade(saved);
  if (saved && saved.v === VERSION) for (const k of Object.keys(def)) if (saved[k]) {
    const items = saved[k].items?.map((it) => ({ ...structuredClone(def[k].items?.find((d) => d.id === it.id) || {}), ...structuredClone(it) }));
    out[k] = { ...out[k], ...structuredClone(saved[k]), ...(items && { items }) };
  }
  out.v = VERSION;
  return out;
};
export const dirty = () => JSON.stringify(S.content) !== S.saved;
export function touched() { $('#savebar').hidden = !dirty(); }
/** Recorre a la vez los textos de `content` y los de otra versión suya; las listas se emparejan por id. */
function eachText(content, other, fn) {
  for (const [name, sec] of Object.entries(SCHEMA)) {
    const val = content[name], old = other[name] || {};
    sec.texts.forEach((f) => { if (val[f.key]) fn(val[f.key], old[f.key]); });
    if (sec.list) val.items.forEach((it) => { const o = (old.items || []).find((x) => x.id === it.id) || {}; sec.list.texts.forEach((f) => { if (it[f.key]) fn(it[f.key], o[f.key]); }); });
  }
}
/**
 * Se escribe en inglés y aquí se pone al día el español que verá el visitante.
 * Un texto igual al original recupera su traducción cuidada; uno cambiado se traduce solo, salvo que su español
 * también se haya corregido a mano: entonces se respeta. Si el español se deja vacío, se vuelve a traducir.
 * Si el traductor falla, ese texto se queda sin español (el sitio muestra el inglés) y se reintenta al volver a publicar.
 */
async function syncSpanish() {
  const jobs = [];
  eachText(S.content, JSON.parse(S.saved), (v, old) => { if (v.es !== null && (!v.es?.trim() || (old && old.en !== v.en && old.es === v.es))) jobs.push(v); });
  jobs.forEach((v) => { v.es = ''; });
  eachText(S.content, S.defaults, (v, orig) => { if (orig && orig.es && v.en.trim() === orig.en && !v.es) v.es = orig.es; });
  const todo = jobs.filter((v) => !v.es && v.en.trim());
  const done = await toSpanish(todo.map((v) => v.en.trim()));
  todo.forEach((v, i) => { v.es = done[i] || ''; });
  return done.every(Boolean);
}
/** Primer elemento de una lista que se quedó sin nombre: en el sitio saldría una tarjeta vacía. */
function unnamed() {
  for (const [name, { list }] of Object.entries(SCHEMA)) {
    const it = list && S.content[name].items.find((x) => x.title && !x.title.en.trim());
    if (it) return { name, it, one: list.one };
  }
  return null;
}
export async function publish() {
  const blank = unnamed();
  if (blank) {
    S.open.add(blank.it.id);
    go(blank.name);
    document.getElementById(`item-${blank.it.id}`)?.scrollIntoView({ block: 'center' });
    return toast(`Write the name of this ${blank.one}, or remove it, before publishing.`, true);
  }
  const save = $('#save'), label = save.textContent, view = $('#view');
  save.disabled = $('#discard').disabled = view.inert = true;
  save.textContent = 'Publishing…';
  const translated = await syncSpanish();
  if (await run(() => store.saveContent(S.content, { ...S.defaults, v: VERSION }))) {
    S.saved = JSON.stringify(S.content);
    const where = store.mode === 'demo' ? 'Saved in this browser' : 'Published on the website';
    toast(translated ? where : `${where}. Some new texts could not be translated, so Spanish visitors will see them in English.`, !translated);
  }
  touched();
  if (SCHEMA[S.view]) render(); // para que se vea el español recién traducido
  save.textContent = label;
  save.disabled = $('#discard').disabled = view.inert = false;
}

function textField(f, obj) {
  const v = obj[f.key];
  if (!v) return null;
  const area = (k, label, rows) => h('label', { class: `field text${v.es === null ? ' text--short' : ''}` }, h('span', { text: label }),
    h('textarea', { rows, lang: k, value: v[k] || '', oninput: (e) => { v[k] = e.target.value; touched(); } }));
  if (v.es === null) return area('en', f.label, f.rows);
  return h('div', { class: 'both' }, area('en', f.label, f.rows),
    h('details', { class: 'spanish' }, h('summary', { text: 'Spanish' }), area('es', 'It is translated for you when you publish. Correct it here if you prefer other words', f.rows)));
}

/** Datos cortos que no son texto, como la hora ideal. */
function attrField(f, obj) {
  if (f.options) {
    const all = f.options(S.content);
    if (!all.some(([v]) => v === obj[f.key])) obj[f.key] = all[0][0];
    return h('label', { class: 'field' }, h('span', { text: f.label }), h('select', { onchange: (e) => { obj[f.key] = e.target.value; touched(); } }, all.map(([v, text]) => h('option', { value: v, selected: v === obj[f.key], text }))));
  }
  return h('label', { class: 'field' }, h('span', { text: f.label }), h('input', { type: f.type, class: 'narrow', value: obj[f.key] || '', oninput: (e) => { obj[f.key] = e.target.value; touched(); } }));
}

function imageField(f, obj, withAlt = true) {
  const v = obj[f.key];
  if (!v) return null;
  const img = h('img', { src: srcOf(v.src, '../'), alt: '' });
  const input = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => {
    const file = input.files[0];
    if (!file) return;
    btn.disabled = true; btn.textContent = 'Uploading…';
    if (await run(async () => { Object.assign(v, await store.uploadImage(file)); })) { img.src = srcOf(v.src, '../'); touched(); }
    btn.disabled = false; btn.textContent = 'Change photo'; input.value = '';
  } });
  const btn = h('button', { type: 'button', class: 'btn', onclick: () => input.click() }, 'Change photo');
  return h('div', { class: 'photo' }, h('figure', {}, img),
    h('div', { class: 'photo__side' }, h('p', { class: 'photo__label', text: f.label }), btn, input,
      withAlt && h('label', { class: 'field' }, h('span', { text: 'What the photo shows (for people who cannot see it)' }),
        h('input', { type: 'text', value: v.alt || '', oninput: (e) => { v.alt = e.target.value; touched(); } }))));
}

/** Las demás fotos de un álbum: se ven, se quitan y se añaden varias a la vez. */
function albumField(it) {
  const box = h('div', { class: 'album' });
  const poster = (src) => (src.endsWith('.mp4') ? src.replace('/video/', '/img/').replace('.mp4', '-poster.webp') : src);
  const input = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: async () => {
    const files = [...input.files];
    input.value = '';
    add.disabled = true; add.textContent = 'Uploading…';
    for (const f of files) await run(async () => { it.album.push((await store.uploadImage(f)).src); });
    touched(); draw();
  } });
  let add;
  function draw() {
    add = h('button', { type: 'button', class: 'album__add', onclick: () => input.click() }, 'Add photos');
    box.replaceChildren(...it.album.map((src, i) => h('button', { type: 'button', class: 'album__one', title: 'Remove from the album', 'aria-label': `Remove photo ${i + 1} from the album`, onclick: () => { it.album.splice(i, 1); touched(); draw(); } },
      h('img', { src: srcOf(poster(src), '../'), alt: '' }), h('span', { text: '×' }))), add);
  }
  draw();
  return h('div', { class: 'field' }, h('span', { text: 'More photos in its album (click one to remove it)' }), box, input);
}

function listEditor(name, def, val) {
  const wrap = h('div', { class: 'list' });
  const nameOf = (it, i) => `${i + 1}. ${it.title?.en || it.img?.alt || 'Untitled'}`;
  const move = (i, d) => { const [it] = val.items.splice(i, 1); val.items.splice(i + d, 0, it); touched(); draw(); };
  const add = () => {
    const t = S.defaults[name].items[def.template], it = { id: `n${uid()}` };
    def.texts.forEach((f) => { if (t[f.key]) it[f.key] = f.key === 'time' ? { ...t[f.key] } : { en: '', es: t[f.key].es === null ? null : '' }; });
    def.images.forEach((f) => { if (t[f.key]) it[f.key] = { ...t[f.key], alt: '' }; });
    if (def.album) it.album = [];
    (def.attrs || []).forEach((f) => { it[f.key] = ''; });
    val.items.push(it); S.open.add(it.id); touched(); draw();
    wrap.querySelector('details[open]:last-of-type :is(textarea, .photo .btn)')?.focus();
  };
  const remove = async (i) => {
    if (val.items.length < 2) return toast(`At least one ${def.one} has to stay.`, true);
    if (!await ask(`Remove “${nameOf(val.items[i], i).replace(/^\d+\. /, '')}” from the website?`, 'Yes, remove')) return;
    val.items.splice(i, 1); touched(); draw();
  };
  function draw() {
    wrap.replaceChildren(...val.items.map((it, i) => {
      const title = h('span', { class: 'item__name', text: nameOf(it, i) });
      const thumb = it.img && h('img', { src: srcOf(it.img.src, '../'), alt: '' });
      const item = h('details', { class: 'card item', id: `item-${it.id}`, open: S.open.has(it.id), ontoggle: (e) => { S.open[e.target.open ? 'add' : 'delete'](it.id); } },
        h('summary', {}, thumb, title),
        h('div', { class: 'item__body' },
          def.texts.map((f) => textField(f, it)),
          (def.attrs || []).map((f) => attrField(f, it)),
          def.images.map((f) => imageField(f, it)),
          def.album && albumField(it),
          h('div', { class: 'item__tools' },
            h('button', { type: 'button', class: 'btn', disabled: i === 0, onclick: () => move(i, -1) }, 'Move up'),
            h('button', { type: 'button', class: 'btn', disabled: i === val.items.length - 1, onclick: () => move(i, 1) }, 'Move down'),
            h('button', { type: 'button', class: 'btn btn--quiet', onclick: () => remove(i) }, 'Remove'))));
      item.addEventListener('input', () => { title.textContent = nameOf(it, i); });
      return item;
    }), h('button', { type: 'button', class: 'btn btn--solid list__add', onclick: add }, `Add ${def.one}`));
  }
  draw();
  return wrap;
}

/** Abre el sitio con los cambios sin publicar, solo en este navegador. */
export function preview() {
  try { localStorage.setItem('nk-preview', JSON.stringify(S.content)); } catch { return toast('There are too many new photos to preview. Publish them to see them.', true); }
  open('../?preview=1', 'nk-preview');
}

function viewContent(name) {
  const sec = SCHEMA[name], val = S.content[name];
  return [
    head(sec.label, 'Write in English; under each text you can check its Spanish. Your changes appear on the website when you save.'),
    sec.texts.length > 0 && h('div', { class: 'card form' }, sec.texts.map((f) => textField(f, val)), (sec.images || []).map((f) => imageField(f, val))),
    sec.list && h('h2', { class: 'sub', text: `${sec.label} shown on the website` }),
    sec.list && listEditor(name, sec.list, val),
    h('button', { type: 'button', class: 'btn btn--quiet restore', onclick: async () => {
      if (!await ask(`Go back to the original texts and photos of “${sec.label}”? It takes effect when you save.`, 'Yes, restore')) return;
      S.content[name] = structuredClone(S.defaults[name]); render(); touched();
    } }, 'Restore the original content of this section'),
  ];
}

for (const k of Object.keys(SCHEMA)) VIEWS[k] = () => viewContent(k);
