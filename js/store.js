// Capa de datos del sitio y del panel.
// Con servidor (api/index.php, en el hosting) todo se guarda allí. Sin él —la vista previa estática—
// trabaja en «modo demostración»: los datos viven solo en este navegador (localStorage).
const API = new URL('../api/index.php', import.meta.url).href;
const KEY = 'nk-demo';
let csrf = '';
/** 'api' con servidor, 'demo' sin él. Se decide en connect() o publicData(). */
export let mode = null;

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
/** Clave secreta con la que un huésped abre su página: 32 caracteres al azar. */
const newKey = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
/** Código corto para hablar de una solicitud: NK-7F3K2. Sin letras que se confundan. */
const codeOf = (key) => `NK-${[...key.slice(0, 10).matchAll(/../g)].map(([h]) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[parseInt(h, 16) % 32]).join('')}`;
const nowISO = () => new Date().toISOString();
const DAY0 = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

async function call(route, body, form) {
  const init = { credentials: 'same-origin', headers: {} };
  if (form || body !== undefined) {
    init.method = 'POST';
    if (csrf) init.headers['X-CSRF'] = csrf;
    if (form) init.body = form;
    else { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(body); }
  }
  let res, data;
  try { res = await fetch(`${API}?r=${route}`, init); data = await res.json(); } catch { throw Object.assign(new Error('Could not reach the server'), { offline: true }); }
  if (!res.ok || data.error) throw Object.assign(new Error(data.error || 'Server error'), { status: res.status });
  return data;
}

const demo = {
  read() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } },
  patch(fn) {
    const d = this.read();
    fn(d);
    try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { throw new Error('The demo ran out of space in this browser. Use lighter photos or reset the demo in Settings.'); }
  },
};

// ───────────── sitio público ─────────────
/** Contenido editado y fechas ocupadas. Nunca falla: sin servidor usa lo que haya en este navegador. */
export async function publicData(ms = 2500) {
  const data = await fetchPublic(ms);
  // Vista previa desde el panel: los cambios sin publicar, solo en el navegador de quien los hizo.
  if (new URLSearchParams(location.search).has('preview')) try { const c = JSON.parse(localStorage.getItem('nk-preview')); if (c) return { ...data, content: c, preview: true }; } catch { /* nada que previsualizar */ }
  return data;
}
async function fetchPublic(ms) {
  try {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), ms);
    const res = await fetch(`${API}?r=public`, { signal: stop.signal });
    const data = await res.json();
    clearTimeout(timer);
    mode = 'api';
    return { ...data, comments: withMine(data.comments || []) };
  } catch {
    mode = 'demo';
    const d = demo.read();
    return {
      content: d.content || null,
      busy: (d.calendar || []).map(({ from, to, houses }) => ({ from, to, houses: houses || [] })),
      ...outside(d),
      comments: (d.comments || []).filter((c) => c.status !== 'hidden').map((c) => ({ ...c, pending: c.status !== 'approved' })),
    };
  }
}

/** Lo que el sitio puede enseñar de ajustes y retiros. El servidor hace la misma cuenta en api/index.php. */
function outside(d) {
  const s = d.settings || {}, { show, ...rates } = s.rates || {};
  return {
    samples: s.samples !== false,
    events: (d.events || []).filter((e) => e.live && e.to > DAY0() && (e.type !== 'special' || ((!e.showFrom || e.showFrom <= DAY0()) && (!e.showTo || e.showTo >= DAY0())))).map(({ block, ...e }) => {
      const taken = (d.inquiries || []).filter((q) => q.event === e.id && q.status === 'confirmed').reduce((n, q) => n + q.guests, 0);
      return { ...e, left: e.spots ? Math.max(0, e.spots - taken) : null };
    }),
    contact: s.contact || {}, notice: s.notice?.on ? { en: s.notice.en, es: s.notice.es } : null, rates: show ? rates : null,
  };
}
const remember = (key) => { try { localStorage.setItem('nk-stays', JSON.stringify([key, ...(JSON.parse(localStorage.getItem('nk-stays')) || []).filter((k) => k !== key)].slice(0, 5))); } catch { /* sin almacenamiento */ } };

/** Solicitud desde el sitio: una estancia, un lugar en un retiro o una pregunta. Devuelve { key, code }. */
export async function sendInquiry(q) {
  if (mode === 'api') { const res = await call('inquiry', q); if (res.key) remember(res.key); return res; }
  const key = newKey(), code = codeOf(key), { website, ...rest } = q;
  if (website) return { ok: true, demo: true, key, code };
  demo.patch((d) => { (d.inquiries ||= []).unshift({ guests: 1, arrival: '', departure: '', kind: '', phone: '', houses: [], items: [], ...rest, id: uid(), key, code, at: nowISO(), status: 'new', note: '', thread: [], log: [] }); });
  remember(key);
  return { ok: true, demo: true, key, code };
}

// ───────────── la página del huésped ─────────────
const guestView = ({ note, log, id, ...q }) => q; // nunca lleva las notas privadas del panel
export async function loadStay(key) {
  try { const s = await call(`stay&k=${encodeURIComponent(key)}`); mode = 'api'; return s; } catch (e) {
    if (!e.offline) throw e;
    mode = 'demo';
    const d = demo.read(), q = (d.inquiries || []).find((x) => x.key === key);
    if (!q) throw Object.assign(new Error('Not found'), { status: 404 });
    return { stay: guestView(q), contact: d.settings?.contact || {} };
  }
}
/** El huésped escribe o acepta la cotización. */
export async function stayAction(key, action, text = '') {
  if (mode === 'api') return call('stay-action', { k: key, action, text });
  let out;
  demo.patch((d) => {
    const q = (d.inquiries || []).find((x) => x.key === key);
    if (!q) throw new Error('Not found');
    if (action === 'message') { (q.thread ||= []).push({ by: 'guest', at: nowISO(), text }); q.unread = true; }
    if (action === 'accept' && q.quote && !q.quote.accepted) { q.quote.accepted = nowISO(); q.unread = true; (q.log ||= []).push({ at: nowISO(), what: 'Guest accepted the quote' }); }
    out = guestView(q);
  });
  return { stay: out };
}

// ───────────── boletín ─────────────
export async function subscribe(email, lang) {
  if (mode === 'api') return call('subscribe', { email, lang });
  demo.patch((d) => { d.subscribers ||= []; if (!d.subscribers.some((x) => x.email.toLowerCase() === email.toLowerCase())) d.subscribers.unshift({ id: uid(), email, lang, at: nowISO() }); });
  return { ok: true, demo: true };
}

// ───────────── comentarios de la comunidad ─────────────
// Con servidor, quien escribe ve su propio mensaje mientras espera aprobación: se recuerda en su navegador.
const MINE = 'nk-mine';
const mine = () => { try { return (JSON.parse(localStorage.getItem(MINE)) || []).filter((c) => Date.now() - new Date(c.at) < 30 * 864e5); } catch { return []; } };
const withMine = (list) => [...mine().filter((c) => !list.some((x) => x.id === c.id)).map((c) => ({ ...c, pending: true })), ...list];

/** Publica un comentario sin cuenta. Las fotos se reducen aquí, lo que además les quita la ubicación y otros datos ocultos. */
export async function sendComment({ name, text, lang, website, ms, files }) {
  const ready = [];
  for (const f of files) ready.push(await shrink(f, mode === 'api' ? 1600 : 900).catch((e) => { throw Object.assign(e, { photo: true }); }));
  if (mode === 'api') {
    const form = new FormData();
    Object.entries({ name, text, lang, website, ms }).forEach(([k, v]) => form.append(k, v));
    ready.forEach((r, i) => form.append(`photo${i}`, r.blob, r.blob.type === 'image/webp' ? 'foto.webp' : 'foto.jpg'));
    const c = (await call('comment', undefined, form)).comment;
    try { localStorage.setItem(MINE, JSON.stringify([c, ...mine()].slice(0, 5))); } catch { /* sin almacenamiento: solo se ve hasta recargar */ }
    return c;
  }
  const c = { id: uid(), at: new Date().toISOString(), name, text, lang, photos: await Promise.all(ready.map((r) => dataUrl(r.blob))), status: 'new' };
  if (!website) demo.patch((d) => { (d.comments ||= []).unshift(c); });
  return c;
}

// ───────────── panel ─────────────
/** Averigua si hay servidor y en qué estado está el acceso. */
export async function connect() {
  try {
    const p = await call('ping');
    mode = 'api';
    csrf = p.csrf || '';
    return { mode, setup: p.setup, authed: p.authed };
  } catch (e) {
    if (!e.offline) throw e;
    mode = 'demo';
    return { mode, setup: false, authed: true };
  }
}
const enter = (route) => async (password) => { csrf = (await call(route, { password })).csrf; };
export const setup = enter('setup');
export const login = enter('login');
export async function logout() { if (mode === 'api') await call('logout', {}); csrf = ''; }

export async function load() {
  // El servidor manda del historial solo las fechas; la demostración guarda las versiones enteras.
  const d = mode === 'api' ? await call('state') : demo.read();
  return { content: d.content || null, inquiries: d.inquiries || [], calendar: d.calendar || [], comments: d.comments || [], events: d.events || [], subscribers: d.subscribers || [], history: (d.history || []).map((x) => (typeof x === 'string' ? x : x.at)), settings: { email: '', ...d.settings } };
}
/** Publica los textos y guarda la versión anterior, por si hay que volver. En la primera publicación, esa versión es `original`. */
export const saveContent = async (content, original) => (mode === 'api' ? call('content', { content, original }) : demo.patch((d) => {
  const old = d.content || original;
  if (old && JSON.stringify(old).length < 400000) d.history = [{ at: nowISO(), content: old }, ...(d.history || [])].slice(0, 4);
  d.content = content;
}));
export const versionAt = async (at) => (mode === 'api' ? (await call(`version&at=${encodeURIComponent(at)}`)).content : (demo.read().history || []).find((x) => x.at === at)?.content);
export const saveEvents = async (events) => (mode === 'api' ? call('events', { events }) : demo.patch((d) => { d.events = events; }));
export const deleteSubscriber = async (id) => (mode === 'api' ? call('subscriber-delete', { id }) : demo.patch((d) => { d.subscribers = (d.subscribers || []).filter((x) => x.id !== id); }));
export const saveCalendar = async (entries) => (mode === 'api' ? call('calendar', { entries }) : demo.patch((d) => { d.calendar = entries; }));
export const saveSettings = async (settings) => (mode === 'api' ? call('settings', settings) : demo.patch((d) => { d.settings = settings; }));
/** Cambia una solicitud desde el panel: { status, note, quote, paid, unread, log }. Devuelve la solicitud al día. */
export async function updateInquiry(id, patch) {
  if (mode === 'api') return (await call('inquiry-update', { id, ...patch })).inquiry;
  let out;
  demo.patch((d) => {
    const q = (d.inquiries || []).find((x) => x.id === id);
    if (!q) throw new Error('That inquiry no longer exists');
    const { log, ...rest } = patch;
    Object.assign(q, rest);
    if (log) (q.log ||= []).push({ at: nowISO(), what: log });
    out = q;
  });
  return structuredClone(out);
}
/** Responde al huésped: lo ve en su página y, con servidor, le llega un correo. */
export async function replyInquiry(id, text) {
  if (mode === 'api') return (await call('inquiry-reply', { id, text })).inquiry;
  let out;
  demo.patch((d) => { const q = d.inquiries.find((x) => x.id === id); (q.thread ||= []).push({ by: 'host', at: nowISO(), text }); if (q.status === 'new') q.status = 'replied'; q.unread = false; out = q; });
  return structuredClone(out);
}
/** Datos de muestra, solo en modo demostración. */
export const seedDemo = (fn) => { if (mode === 'demo') demo.patch(fn); };
export const feedUrl = (key) => `${API}?r=ical&key=${key}`;
export { uid, newKey, codeOf };
export const deleteInquiry = async (id) => (mode === 'api' ? call('inquiry-delete', { id }) : demo.patch((d) => { d.inquiries = (d.inquiries || []).filter((x) => x.id !== id); }));
export const updateComment = async (id, status) => (mode === 'api'
  ? call('comment-update', { id, status })
  : demo.patch((d) => { const c = (d.comments || []).find((x) => x.id === id); if (c) c.status = status; }));
export const deleteComment = async (id) => (mode === 'api' ? call('comment-delete', { id }) : demo.patch((d) => { d.comments = (d.comments || []).filter((x) => x.id !== id); }));
export const changePassword = async (current, next) => call('password', { current, next });
export const resetDemo = () => localStorage.removeItem(KEY);

/** Reduce una foto y la pasa a WebP (o JPG si el navegador no escribe WebP). */
async function shrink(file, max) {
  const bmp = await createImageBitmap(file).catch(() => { throw new Error('That file is not a photo this browser can read.'); });
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const cv = Object.assign(document.createElement('canvas'), { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
  cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
  const blobOf = (type, q) => new Promise((ok) => cv.toBlob(ok, type, q));
  let blob = await blobOf('image/webp', 0.82);
  if (!blob || blob.type !== 'image/webp') blob = await blobOf('image/jpeg', 0.85);
  return { blob, w: cv.width, h: cv.height };
}
const dataUrl = (blob) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); });

/** Prepara una foto y la sube. Devuelve { src, w, h }. En modo demostración la guarda dentro del navegador. */
export async function uploadImage(file) {
  const { blob, w, h } = await shrink(file, mode === 'api' ? 2000 : 1100);
  if (mode !== 'api') return { src: await dataUrl(blob), w, h };
  const form = new FormData();
  form.append('file', blob, blob.type === 'image/webp' ? 'foto.webp' : 'foto.jpg');
  return call('upload', undefined, form);
}
