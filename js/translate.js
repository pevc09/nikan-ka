// Traducción automática del inglés al español para los textos que se cambian en el panel.
// Usa MyMemory (api.mymemory.translated.net): gratuito y sin clave, con un tope diario por conexión.
const API = 'https://api.mymemory.translated.net/get';
const MAX = 480; // el servicio admite 500 bytes por consulta
const bytes = (s) => new TextEncoder().encode(s).length;

/** Parte un texto largo por frases (o por palabras, si una frase no cabe) sin pasar del máximo. */
function split(text) {
  const parts = text.match(/[^.!?]+[.!?]*\s*/g) || [text];
  const out = [''];
  for (const piece of parts.flatMap((p) => (bytes(p) > MAX ? p.match(/\S+\s*/g) : [p]))) {
    if (out[out.length - 1] && bytes(out[out.length - 1] + piece) > MAX) out.push('');
    out[out.length - 1] += piece;
  }
  return out.map((s) => s.trim()).filter(Boolean);
}

async function ask(q) {
  const res = await fetch(`${API}?${new URLSearchParams({ q, langpair: 'en|es', mt: '1' })}`, { signal: AbortSignal.timeout(12000) });
  const data = await res.json();
  if (!res.ok || +data.responseStatus !== 200 || data.quotaFinished) throw new Error('Sin traducción');
  // Se prefiere la traducción automática a las frases sueltas que aporta la comunidad.
  const auto = (data.matches || []).find((m) => m['created-by'] === 'MT!');
  const text = (auto ? auto.translation : data.responseData.translatedText || '').replace(/\u00a0/g, ' ').trim();
  if (!text) throw new Error('Sin traducción');
  return text;
}

/** Traduce una lista de textos. Devuelve otra igual de larga, con null donde no se pudo. Nunca falla. */
export async function toSpanish(texts) {
  const out = [];
  for (const text of texts) { // de uno en uno, para no saturar el servicio
    try { // cada renglón se traduce por separado para conservar los saltos
      const parts = [];
      for (const p of text.split(/(\n\s*)/)) parts.push(p.trim() ? (await Promise.all(split(p).map(ask))).join(' ') : p);
      out.push(parts.join(''));
    } catch { out.push(null); }
  }
  return out;
}
