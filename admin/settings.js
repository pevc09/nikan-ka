// Tarifas y ajustes.
import * as store from '../js/store.js?v=20';
import { toSpanish } from '../js/translate.js?v=20';
import { today, SOCIAL } from '../js/content.js?v=20';
import { download } from '../js/plan.js?v=20';
import { h, S, keep, ask, run, toast, btn, input, choice, check, head, render, VIEWS, when, HOUSE } from './ui.js?v=20';
import { merge, touched } from './site.js?v=20';

// ───────────── tarifas ─────────────
VIEWS.rates = () => {
  const r = { show: false, currency: 'USD', whole: 0, fuego: 0, tierra: 0, agua: 0, min: 0, ...structuredClone(S.settings.rates || {}) };
  r.extras = { ...r.extras };
  const num = (label, obj, key, props = {}) => input(label, { type: 'number', min: 0, step: 'any', value: obj[key] || '', oninput: (e) => { obj[key] = +e.target.value || 0; }, ...props });
  const things = ['practices', 'spaces'].flatMap((sec) => S.content[sec].items.filter((i) => i.at).map((i) => ({ id: `${sec}:${i.id}`, name: i.title.en })));
  return [
    head('Rates', 'With your rates here, the cost of each inquiry is filled in for you. You decide whether guests also see an estimate on the website.'),
    h('form', { class: 'card form', onsubmit: (e) => {
      e.preventDefault();
      const ready = r.whole || Object.keys(HOUSE).every((k) => r[k]);
      if (r.show && !ready) return toast('To show estimates, write the rate of the whole sanctuary or of the three buildings.', true);
      keep({ rates: r }, r.show ? 'Saved. Guests now see an estimate.' : 'Saved. Guests do not see prices.');
    } },
    check('Show guests an estimate while they design their stay', r.show, (v) => { r.show = v; }),
    h('h2', { text: 'Per night' }),
    h('div', { class: 'cols' }, choice('Currency', ['USD', 'MXN', 'EUR', 'CAD'].map((x) => [x, x]), r.currency, (v) => { r.currency = v; }), num('Whole sanctuary', r, 'whole'), Object.entries(HOUSE).map(([k, n]) => num(`${n} building`, r, k)), num('Shortest stay, in nights', r, 'min', { step: 1, max: 30 })),
    h('h2', { text: 'Experiences' }), h('p', { class: 'hint', text: 'Leave empty the ones you prefer to quote each time.' }),
    h('div', { class: 'lines' }, things.map(({ id, name }) => { const x = r.extras[id] = { price: 0, per: 'person', ...r.extras[id] }; return h('div', { class: 'line line--rate' }, h('span', { text: name }), h('input', { type: 'number', min: 0, step: 'any', value: x.price || '', 'aria-label': `Price of ${name}`, oninput: (e) => { x.price = +e.target.value || 0; } }), h('select', { 'aria-label': `How ${name} is charged`, onchange: (e) => { x.per = e.target.value; } }, [['person', 'per person'], ['group', 'per group']].map(([v, text]) => h('option', { value: v, selected: v === x.per, text })))); })),
    h('button', { class: 'btn btn--solid' }, 'Save the rates')),
  ];
};

// ───────────── ajustes ─────────────
/** Tarjeta de versiones anteriores. Se pinta sola al publicar, sin tocar las demás tarjetas. */
export const historyCard = () => h('div', { class: 'card form', id: 'history' }, h('h2', { text: 'Earlier versions of the website' }), S.history.length ? [h('p', { class: 'hint', text: 'Bring one back to review it. It goes live only when you save and publish.' }), h('ul', { class: 'stays' }, S.history.map((at) => h('li', { class: 'row' }, h('span', { text: `Before the changes of ${when(at)}` }), btn('Bring back', async () => { await run(async () => { S.content = merge(S.defaults, await store.versionAt(at)); }, 'Ready. Review it and publish it.'); touched(); }))))] : h('p', { class: 'hint', text: 'Every time you publish, the version before it is kept here.' }));
/** Las tarjetas de Ajustes guardan sin repintar y con copias: lo que siga sin guardar no se pierde ni se cuela en otra. */
const keepCard = (patch, done) => keep(patch, done, false);
VIEWS.settings = () => {
  const api = store.mode === 'api', s = S.settings, c = { whatsapp: '', ...SOCIAL, ...s.contact }, n = { on: false, en: '', es: '', ...s.notice };
  let email = s.email || '', auto = s.autoReply !== false;
  const set = (o, k) => (e) => { o[k] = e.target.value.trim(); };
  return [
    head('Settings'),
    h('form', { class: 'card form', onsubmit: (e) => {
      e.preventDefault();
      const phone = c.whatsapp.replace(/\D/g, '');
      if (c.whatsapp && (/[^\d\s()+.-]/.test(c.whatsapp) || phone.length < 8 || phone.length > 15)) return toast('Write the WhatsApp number with its country code, only in numbers.', true);
      keepCard({ contact: { ...c, whatsapp: phone } });
    } }, h('h2', { text: 'Contact and social media' }), h('p', { class: 'hint', text: 'Each one appears on the website only if you fill it in.' }),
      input('WhatsApp number, with country code', { type: 'tel', value: c.whatsapp, placeholder: '52 777 000 0000', oninput: set(c, 'whatsapp') }), input('Instagram user or link', { value: c.instagram, oninput: set(c, 'instagram') }), input('Facebook page or link', { value: c.facebook, oninput: set(c, 'facebook') }), h('button', { class: 'btn btn--solid' }, 'Save')),
    h('form', { class: 'card form', onsubmit: async (e) => {
      e.preventDefault();
      if (n.on && !n.en) return toast('Write the notice first.', true);
      if (n.en !== S.settings.notice?.en || !n.es) { [n.es] = n.en ? await toSpanish([n.en]) : ['']; n.es ||= ''; }
      keepCard({ notice: { ...n } }, n.on ? 'The notice is on the website' : 'Saved. The notice is off');
    } }, h('h2', { text: 'Notice at the top of the website' }), h('p', { class: 'hint', text: 'For something visitors should know now: a special date, a change, a closed season.' }),
      input('Text', { value: n.en, maxLength: 300, oninput: set(n, 'en') }), check('Show it', n.on, (v) => { n.on = v; }), h('button', { class: 'btn btn--solid' }, 'Save')),
    h('form', { class: 'card form', onsubmit: (e) => { e.preventDefault(); keepCard({ email, autoReply: auto }); } }, h('h2', { text: 'Email alerts' }),
      input('Where you want to receive each inquiry and message', { type: 'email', value: email, placeholder: 'you@email.com', autocomplete: 'email', oninput: (e) => { email = e.target.value.trim(); } }), check('Send guests an email with the link to their page', auto, (v) => { auto = v; }),
      h('p', { class: 'hint', text: api ? 'Leave the address empty if you prefer to see them only here.' : 'Emails work once the website is on its hosting.' }), h('button', { class: 'btn btn--solid' }, 'Save')),
    historyCard(),
    h('div', { class: 'card form' }, h('h2', { text: 'Backup' }), h('p', { class: 'hint', text: 'A file with your texts, inquiries, dates, retreats, comments and subscribers. It contains personal data: keep it somewhere safe.' }),
      btn('Download the backup', async () => { await run(async () => { const { feed, ...settings } = S.settings; download(`nikan-ka-backup-${today()}.json`, JSON.stringify({ ...await store.load(), settings }, null, 1), 'application/json'); }); })),
    api && h('form', { class: 'card form', onsubmit: async (e) => {
      e.preventDefault();
      const f = e.target;
      if (f.next.value !== f.repeat.value) return toast('The two new passwords do not match.', true);
      if (await run(() => store.changePassword(f.current.value, f.next.value), 'Password changed')) f.reset();
    } }, h('h2', { text: 'Admin password' }), input('Current password', { type: 'password', name: 'current', required: true, autocomplete: 'current-password' }), input('New password (at least 10 characters)', { type: 'password', name: 'next', required: true, minLength: 10, autocomplete: 'new-password' }), input('Repeat the new password', { type: 'password', name: 'repeat', required: true, autocomplete: 'new-password' }), h('button', { class: 'btn btn--solid' }, 'Change password')),
    api && h('div', { class: 'card form' }, h('h2', { text: 'Session' }), btn('Sign out', async () => { if (await run(() => store.logout())) location.reload(); })),
    !api && h('div', { class: 'card form' }, h('h2', { text: 'Demo' }), h('p', { class: 'hint', text: 'Clears the test inquiries, dates and changes from this browser and puts the website back as it was.' }),
      btn('Reset the demo', async () => { if (await ask('Delete all the test data in this browser?', 'Yes, delete')) { store.resetDemo(); S.saved = JSON.stringify(S.content); location.reload(); } }, 'btn--danger')),
  ];
};
