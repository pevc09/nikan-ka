// Versiones ligeras de las fotos. Se usa cada vez que se agrega o se cambia una foto en assets/img:
//   node herramientas/fotos.mjs            (hace falta ffmpeg)
//  · assets/img/s/foto.webp    la misma foto con el lado corto a 600 px: tarjetas, miniaturas y celulares
//  · assets/img/foto-p.webp    solo las cinco de la portada: el centro, en vertical y sin reducir, para el celular
//  · assets/img/sanctuary-map-m.webp   el plano a 1340 px
// La original no se toca: es la que se abre en grande.
import { execFile } from 'node:child_process';
import { readdirSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { promisify } from 'node:util';
const run = promisify(execFile), dir = new URL('../assets/img/', import.meta.url), p = (n) => decodeURIComponent(new URL(n, dir).pathname.replace(/^\/(?=\w:)/, ''));
const HERO = ['pool', 'hero-fire', 'dining', 'temazcal-garden', 'hero-lilypond'], SKIP = /^(jardin|garden-mask|room-cream|sanctuary-map)|-p\.webp$/;
mkdirSync(p('s'), { recursive: true });
const jobs = [];
const job = (from, to, vf, q) => { if (!existsSync(p(to)) || statSync(p(to)).mtimeMs < statSync(p(from)).mtimeMs) jobs.push(['-v', 'error', '-y', '-i', p(from), '-vf', vf, '-c:v', 'libwebp', '-preset', 'photo', '-q:v', q, p(to)]); };
for (const f of readdirSync(dir).filter((n) => n.endsWith('.webp') && !SKIP.test(n))) job(f, `s/${f}`, "scale='if(gt(iw,ih),-2,min(iw,600))':'if(gt(iw,ih),min(ih,600),-2)':flags=lanczos", '80');
for (const n of HERO) job(`${n}.webp`, `${n}-p.webp`, 'crop=trunc(ih*3/8)*2:ih', '80');
job('sanctuary-map.webp', 'sanctuary-map-m.webp', 'scale=1340:-2:flags=lanczos', '80');
console.log(`${jobs.length} fotos por hacer`);
await Promise.all(Array.from({ length: 4 }, async () => { while (jobs.length) await run('ffmpeg', jobs.shift()); }));
