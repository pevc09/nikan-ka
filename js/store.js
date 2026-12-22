// Capa de datos del sitio y del panel.
// Con servidor (api/index.php, en el hosting) todo se guarda allí. Sin él —la vista previa estática—
// trabaja en «modo demostración»: los datos viven solo en este navegador (localStorage).
const API = new URL('../api/index.php', import.meta.url).href;
const KEY = 'nk-demo';
let csrf = '';
/** 'api' con servidor, 'demo' sin él. Se decide en connect() o publicData(). */
export let mode = null;

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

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
      busy: (d.calendar || []).map(({ from, to }) => ({ from, to })),
      comments: (d.comments || []).filter((c) => c.status !== 'hidden').map((c) => ({ ...c, pending: c.status !== 'approved' })),
    };
  }
}

/** Solicitud de fechas desde el sitio. */
export async function sendInquiry(q) {
  if (mode === 'api') return call('inquiry', q);
  demo.patch((d) => { (d.inquiries ||= []).unshift({ ...q, id: uid(), at: new Date().toISOString(), status: 'new', note: '' }); });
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
  const d = mode === 'api' ? await call('state') : demo.read();
  return { content: d.content || null, inquiries: d.inquiries || [], calendar: d.calendar || [], comments: d.comments || [], settings: d.settings || { email: '' } };
}
export const saveContent = async (content) => (mode === 'api' ? call('content', { content }) : demo.patch((d) => { d.content = content; }));
export const saveCalendar = async (entries) => (mode === 'api' ? call('calendar', { entries }) : demo.patch((d) => { d.calendar = entries; }));
export const saveSettings = async (settings) => (mode === 'api' ? call('settings', settings) : demo.patch((d) => { d.settings = settings; }));
export const updateInquiry = async ({ id, status, note }) => (mode === 'api'
  ? call('inquiry-update', { id, status, note })
  : demo.patch((d) => { const q = (d.inquiries || []).find((x) => x.id === id); if (q) Object.assign(q, { status, note }); }));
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
