// Panel de administración de Nikan Ká: arranque, acceso y menú. Cada apartado vive en su módulo.
import * as store from '../js/store.js?v=20';
import { readContent } from '../js/content.js?v=20';
import { $, S, go, ask, render, closeMenu } from './ui.js?v=20';
import { merge, dirty, touched, publish, preview } from './site.js?v=20';
import './inquiries.js?v=20';
import './desk.js?v=20';
import { historyCard } from './settings.js?v=20';

async function boot() {
  let st;
  try { st = await store.connect(); } catch (e) { $('#boot').textContent = `The admin could not be opened: ${e.message}`; return; }
  $('#boot').hidden = true;
  $('#demo').hidden = st.mode !== 'demo';
  if (st.authed) return start();
  const form = $('#gate-form'), msg = $('#gate-msg');
  $('#gate').hidden = false;
  $('#gate-lede').textContent = st.setup ? 'This is the first time the admin is opened. Create its password: at least 10 characters.' : 'Enter the password to sign in.';
  $('#gate-repeat').hidden = !st.setup;
  if (st.setup) { form.password.autocomplete = 'new-password'; form.password.minLength = 10; $('#gate-go').textContent = 'Create password and sign in'; }
  form.password.focus();
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (st.setup && form.password.value !== form.repeat.value) { msg.textContent = 'The two passwords do not match.'; return; }
    $('#gate-go').disabled = true;
    try { await (st.setup ? store.setup : store.login)(form.password.value); form.reset(); $('#gate').hidden = true; await start(); } catch (err) { msg.textContent = err.message; }
    $('#gate-go').disabled = false;
  });
}

async function start() {
  const [data, html] = await Promise.all([store.load(), fetch('../index.html').then((r) => r.text())]);
  const { content, ...rest } = data;
  S.defaults = readContent(new DOMParser().parseFromString(html, 'text/html'));
  S.content = merge(S.defaults, content);
  S.saved = JSON.stringify(S.content);
  Object.assign(S, rest);
  $('#app').hidden = false;
  $('#tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-view]'); if (b) go(b.dataset.view); });
  $('#menu').addEventListener('click', () => { const on = document.body.classList.toggle('menu-open'); $('#menu').setAttribute('aria-expanded', String(on)); });
  $('#shade').addEventListener('click', closeMenu);
  addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });
  $('#save').addEventListener('click', async () => { await publish(); S.history = (await store.load()).history; $('#history')?.replaceWith(historyCard()); });
  $('#preview').addEventListener('click', preview);
  $('#discard').addEventListener('click', async () => { if (!await ask('Discard all your unpublished changes? This cannot be undone.', 'Yes, discard')) return; S.content = JSON.parse(S.saved); render(); touched(); });
  addEventListener('popstate', () => { if ($('#dlg').open) $('#dlg').close(); go(location.hash.slice(1)); });
  addEventListener('beforeunload', (e) => { if (dirty()) e.preventDefault(); });
  // Lo que llegue mientras el panel está abierto aparece al volver a la pestaña, si no se está escribiendo.
  addEventListener('visibilitychange', async () => {
    if (document.hidden || $('#dlg').open || [...document.querySelectorAll('.talk textarea')].some((x) => x.value) || !['overview', 'inquiries', 'comments'].includes(S.view)) return;
    try { const { content: _, ...fresh } = await store.load(); if (JSON.stringify(fresh.inquiries) + JSON.stringify(fresh.comments) !== JSON.stringify(S.inquiries) + JSON.stringify(S.comments)) { Object.assign(S, fresh); render(); } } catch { /* se intentará la próxima vez */ }
  });
  go(location.hash.slice(1));
}

boot();
