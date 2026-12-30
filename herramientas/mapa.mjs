// Dibuja el mapa de carreteras de «Cómo llegar»: assets/tex/mapa.webp (fondo) y js/mapdata.js (ruta y lugares).
// Datos: © colaboradores de OpenStreetMap (ODbL), bajados con Overpass a una carpeta: roads.json, prim.json, parks.json, places.json.
// Uso: node mapa.mjs <carpeta de datos> <salida.html>  → abrir el html, el lienzo #c es el fondo.
import fs from 'node:fs';
const [dir, out, routeFile] = process.argv.slice(2);
const W = 1364, H = 1000, TOP = 19.51, BOT = 18.79, MID = -99.17;
const merc = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
const k = H / (merc(TOP) - merc(BOT));
export const xy = (lon, lat) => [W / 2 + ((lon - MID) * Math.PI / 180) * k, (merc(TOP) - merc(lat)) * k];
const read = (f) => JSON.parse(fs.readFileSync(`${dir}/${f}.json`, 'utf8')).elements;
/** Quita puntos que no se notarían a este tamaño. */
const thin = (pts, e = 0.35) => { if (pts.length < 3) return pts; const [a, b] = [pts[0], pts.at(-1)]; let m = 0, n = 0; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6; pts.forEach((p, i) => { const d = Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / l; if (d > m) { m = d; n = i; } }); return m > e ? [...thin(pts.slice(0, n + 1), e).slice(0, -1), ...thin(pts.slice(n), e)] : [a, b]; };
/** Un contorno cerrado se parte en dos: empieza y acaba en el mismo punto. */
const slim = (p) => { const h = p.length >> 1; return p.length > 4 && Math.hypot(p[0][0] - p.at(-1)[0], p[0][1] - p.at(-1)[1]) < 1 ? [...thin(p.slice(0, h + 1)).slice(0, -1), ...thin(p.slice(h))] : thin(p); };
const line = (g) => slim(g.filter(Boolean).map((p) => xy(p.lon, p.lat))).map((p) => p.map((v) => +v.toFixed(1)));
const ways = (f) => read(f).filter((e) => e.geometry).map((e) => ({ t: e.tags?.highway, l: line(e.geometry) }));
/** Une los tramos exteriores de un parque en anillos cerrados. */
function rings(rel) { const parts = rel.members.filter((m) => m.role !== 'inner' && m.geometry).map((m) => m.geometry.filter(Boolean)), done = []; while (parts.length) { let r = parts.shift(), go = true; const same = (a, b) => a.lat === b.lat && a.lon === b.lon; while (go && !same(r[0], r.at(-1))) { go = false; for (let i = 0; i < parts.length; i++) { const p = parts[i]; if (same(p[0], r.at(-1))) r = [...r, ...p.slice(1)]; else if (same(p.at(-1), r.at(-1))) r = [...r, ...[...p].reverse().slice(1)]; else continue; parts.splice(i, 1); go = true; break; } } const l = line(r), e = l.at(-1); if (Math.hypot(e[0] - l[0][0], e[1] - l[0][1]) < 30) done.push(l); } return done; }
const parks = read('parks').filter((e) => !/Hist.rico|Perímetro/.test(e.tags?.name || '')).flatMap((e) => (e.type === 'relation' ? rings(e) : e.geometry ? [line(e.geometry)] : [])).filter((r) => r.length > 3);
const data = { main: ways('roads'), prim: ways('prim'), parks };
const names = read('places').map((e) => [e.tags.name, ...xy(e.lon, e.lat).map(Math.round), +e.tags.population || 0]).filter((p) => p[1] > 0 && p[1] < W && p[2] > 0 && p[2] < H);
console.log(names.sort((a, b) => b[3] - a[3]).slice(0, 45).map((n) => n.join(' ')).join(' | '), 'parques', parks.length);
// La ruta ya medida (OSRM), del dibujo anterior al nuevo.
const old = fs.readFileSync(routeFile, 'utf8').match(/ROUTE = "([^"]+)"/)[1], M0 = merc(19.51), M1 = merc(18.76);
const back = (x, y) => { const m = M0 - (y / 440) * (M0 - M1); return [-99.6 + (x / 600) * 1.08, (2 * Math.atan(Math.exp(m)) - Math.PI / 2) * 180 / Math.PI]; };
const route = [...old.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => xy(...back(+m[1], +m[2])).map((v) => +v.toFixed(1)));
const here = xy(-99.1899938, 18.8710861).map((v) => +v.toFixed(1));
fs.writeFileSync(out.replace('.html', '.js'), `// Mapa de «Cómo llegar» (1364×1000). Archivo generado por herramientas/mapa.mjs: no editar a mano.\n// Carreteras, parques y ruta: © colaboradores de OpenStreetMap.\nexport const ROUTE = "M${route.map((p) => p.join(' ')).join('L')}L${here.join(' ')}";\nexport const FROM = [${route[0]}], HERE = [${here}];\n`);
fs.writeFileSync(out, `<!doctype html><meta charset="utf-8"><body style="margin:0"><canvas id="c" width="${W * 1.5}" height="${H * 1.5}"></canvas><script>
const D=${JSON.stringify(data)},x=c.getContext('2d');x.scale(1.5,1.5);x.lineJoin=x.lineCap='round';
x.fillStyle='#FBF3E4';x.fillRect(0,0,${W},${H});
const P=(l,z)=>{const p=new Path2D();l.forEach(([a,b],i)=>i?p.lineTo(a,b):p.moveTo(a,b));if(z)p.closePath();return p};
// mancha urbana: donde se juntan muchas avenidas
const u=document.createElement('canvas');u.width=${W};u.height=${H};const y=u.getContext('2d');y.lineCap='round';y.strokeStyle='rgba(226,206,180,.09)';y.lineWidth=26;y.filter='blur(9px)';D.prim.forEach(r=>y.stroke(P(r.l)));x.drawImage(u,0,0);
x.fillStyle='#CFE4CF';x.globalAlpha=.55;D.parks.forEach(r=>x.fill(P(r,1)));x.globalAlpha=1;
const S=(l,c,w)=>{x.strokeStyle=c;x.lineWidth=w;l.forEach(r=>x.stroke(P(r.l)))};
S(D.prim,'#E3D3BA',1.7);S(D.prim,'#FFFFFF',1);
const t=D.main.filter(r=>r.t=='trunk'),m=D.main.filter(r=>r.t=='motorway');
S(t,'#D9B98A',3);S(t,'#FFF6E0',1.8);S(m,'#D58F2E',4);S(m,'#F9CF86',2.6);window.listo=true</script>`);
