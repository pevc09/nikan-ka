// Empaqueta las casitas: STL por material (exportados de 3D Builds, en mm, Z hacia arriba, frente hacia -Y)
// a un .bin ligero por casa que lee js/orb-world.js. Uso: node herramientas/casitas.mjs <carpeta-stl> assets/models
import fs from 'node:fs';
import path from 'node:path';
const [src, out] = process.argv.slice(2), SCALE = 1 / 212;
for (const id of ['fuego', 'tierra', 'agua']) {
  const dir = path.join(src, id), slots = [], min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.stl')).sort()) {
    const b = fs.readFileSync(path.join(dir, f)), n = b.readUInt32LE(80), map = new Map(), v = [], idx = [];
    for (let t = 0; t < n; t++) {
      const tri = [];
      for (let k = 0; k < 3; k++) {
        const o = 84 + t * 50 + 12 + k * 12, p = [b.readFloatLE(o) * SCALE, b.readFloatLE(o + 8) * SCALE, -b.readFloatLE(o + 4) * SCALE];
        const key = p.map((x) => Math.round(x * 2e4)).join();
        let i = map.get(key);
        if (i === undefined) { i = v.length; map.set(key, i); v.push(p); p.forEach((x, a) => { min[a] = Math.min(min[a], x); max[a] = Math.max(max[a], x); }); }
        tri.push(i);
      }
      if (new Set(tri).size === 3) idx.push(...tri);
    }
    if (v.length > 65535) throw new Error(`${id}/${f}: demasiados vértices`);
    if (idx.length) slots.push({ n: f.replace('.stl', ''), v, idx });
  }
  const size = max.map((x, a) => x - min[a] || 1), parts = []; let at = 0;
  const head = { min, size, slots: slots.map((s) => {
    const p = new Uint16Array(s.v.flatMap((q) => q.map((x, a) => Math.round(((x - min[a]) / size[a]) * 65535)))), i = new Uint16Array(s.idx), e = { n: s.n, v: s.v.length, t: i.length / 3, p: at, i: at + p.byteLength };
    parts.push(Buffer.from(p.buffer), Buffer.from(i.buffer)); at += p.byteLength + i.byteLength;
    return e;
  }) };
  let j = JSON.stringify(head); while (Buffer.byteLength(j) % 4) j += ' ';
  const len = Buffer.alloc(4); len.writeUInt32LE(Buffer.byteLength(j));
  fs.writeFileSync(path.join(out, `${id}.bin`), Buffer.concat([len, Buffer.from(j), ...parts]));
  console.log(id, 'tamaño', size.map((x) => x.toFixed(2)).join(' x '), slots.map((s) => `${s.n}:${s.idx.length / 3}`).join(' '), `${(fs.statSync(path.join(out, `${id}.bin`)).size / 1024).toFixed(0)} KB`);
}
