// Mide el volumen de los tres cuartos a partir de su foto y lo guarda como textura para js/rooms.js.
// Cada foto se describe con dos puntos de fuga y unas cuantas superficies (muros, piso, cama, muebles) en píxeles de la foto.
// Uso: node herramientas/cuartos.mjs [carpeta para imágenes de revisión]     (necesita ffmpeg)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const EYE = 1.5; // altura de la cámara, en metros
// Superficies: ['piso'|'techo'|'h', alto] horizontales; ['muro', eje, ancla] verticales; ['frente', ancla] de cara a la cámara.
// El ancla es [x, y, superficie donde apoya]. Orden: de atrás hacia adelante.
export const ROOMS = {
  'fuego-bed': {
    size: [933, 1400], v1: [-192, 657], v2: [1254, 640], ceil: 1.4,
    parts: [
      ['wall', 'muro', 1, [880, 270, 'techo'], [[405, 440], [880, 268], [933, 250], [933, 1010], [405, 1010]]],
      ['win', 'muro', 2, [60, 885, 'piso'], [[0, 405], [255, 450], [407, 447], [407, 900], [0, 900]]],
      ['techo', 'techo', 0, 0, [[0, 0], [933, 0], [933, 252], [880, 270], [407, 442], [255, 452], [0, 407]]],
      ['piso', 'piso', 0, 0, [[0, 885], [130, 870], [430, 870], [933, 990], [933, 1400], [0, 1400]]],
      ['head', 'muro', 1, [600, 690, 'wall', 0.10], [[423, 682], [806, 695], [790, 730], [780, 880], [425, 760]]],
      ['bed', 'h', -0.86, 0, [[132, 848], [200, 825], [360, 800], [420, 735], [720, 765], [747, 850], [747, 912], [600, 985], [350, 1005]]],
      ['pillow', 'muro', 1, [560, 850, 'bed'], [[362, 800], [385, 740], [540, 738], [720, 765], [722, 850], [560, 868], [440, 825], [370, 820]]],
      ['side', 'muro', 2, [380, 1235, 'piso'], [[347, 1003], [600, 983], [747, 908], [752, 1015], [400, 1208], [360, 1238]]],
      ['stand', 'muro', 1, [866, 1072, 'piso'], [[745, 895], [915, 892], [908, 1042], [868, 1076], [745, 1036]]],
      ['standtop', 'h', -0.72, 0, [[745, 884], [800, 868], [916, 888], [872, 912], [750, 900]]],
      ['plant', 'frente', 0, [875, 890, 'standtop'], [[832, 850], [840, 812], [930, 806], [925, 860], [890, 893], [850, 880]]],
      ['bench', 'h', -1.0, 0, [[12, 905], [30, 880], [132, 850], [356, 984], [343, 1052], [165, 1105], [140, 1085]]],
    ],
    windows: [[[28, 508], [172, 522], [172, 800], [32, 822]], [[362, 555], [405, 560], [405, 770], [362, 778]]], cloth: [[[5, 500], [30, 505], [32, 860], [8, 880]], [[168, 522], [192, 522], [192, 826], [172, 826]]],
    lamps: [[879, 694, 34], [400, 682, 18]],
  },
  'tierra-bed': {
    size: [1393, 1013], v1: [-726, 442], v2: [1237, 437], ceil: 1.33,
    parts: [
      ['wall', 'muro', 1, [1200, 145, 'techo'], [[590, 238], [1366, 119], [1366, 900], [590, 900]]],
      ['left', 'muro', 2, [200, 803, 'piso'], [[0, 58], [592, 240], [600, 640], [396, 735], [0, 868]]],
      ['right', 'muro', 2, [1364, 121, 'techo'], [[1364, 120], [1393, 60], [1393, 1013], [1364, 872]]],
      ['techo', 'techo', 0, 0, [[0, 0], [1393, 0], [1393, 60], [1366, 120], [592, 238], [0, 58]]],
      ['piso', 'piso', 0, 0, [[0, 866], [396, 733], [600, 640], [1366, 870], [1393, 1013], [0, 1013]]],
      ['fan', 'h', 0.98, 0, [[318, 104], [372, 0], [660, 0], [792, 96], [782, 126], [610, 172], [575, 172]]],
      ['curtain', 'muro', 1, [608, 260, 'wall', 0.15], [[592, 238], [634, 246], [630, 600], [602, 625]]],
      ['head', 'muro', 1, [900, 500, 'wall', 0.12], [[742, 488], [1192, 508], [1194, 660], [742, 600]]],
      ['bed', 'h', -0.90, 0, [[398, 712], [545, 645], [692, 596], [1165, 640], [1184, 668], [1105, 862], [990, 905], [610, 800]]],
      ['pillow', 'muro', 1, [900, 632, 'bed'], [[688, 600], [722, 530], [870, 520], [1130, 545], [1164, 568], [1160, 645], [1088, 680], [935, 652], [805, 640], [688, 622]]],
      ['foot', 'muro', 1, [985, 900, 'bed'], [[398, 712], [610, 800], [990, 903], [1105, 862], [1100, 1013], [600, 1013], [398, 750]]],
      ['side', 'muro', 2, [1184, 670, 'bed'], [[1184, 664], [1182, 800], [1101, 1000], [1103, 862]]],
      ['stand', 'muro', 1, [1340, 868, 'piso'], [[1180, 668], [1354, 690], [1350, 872], [1180, 805]]],
      ['standtop', 'h', -0.92, 0, [[1180, 656], [1240, 648], [1355, 672], [1352, 692], [1180, 672]]],
      ['mask', 'frente', 0, [1280, 682, 'standtop'], [[1247, 625], [1280, 608], [1314, 628], [1306, 680], [1255, 682]]],
      ['stool1', 'h', -1.05, 0, [[288, 805], [420, 742], [606, 798], [604, 840], [452, 893]]],
      ['stool2', 'h', -1.05, 0, [[512, 915], [668, 824], [976, 924], [976, 1013], [520, 1013]]],
    ],
    windows: [[[630, 330], [712, 325], [712, 521], [630, 516]]], cloth: [[[594, 238], [632, 246], [630, 600], [604, 624]]],
    lamps: [[726, 414, 26], [1296, 414, 42]],
  },
  'agua-bed2': {
    size: [1400, 933], v1: [2100, 260], v2: [175, 258], ceil: 1.6,
    parts: [
      ['wall', 'muro', 1, [300, 492, 'piso'], [[165, 0], [716, 0], [716, 560], [165, 560]]],
      ['right', 'muro', 2, [1120, 632, 'piso'], [[715, 0], [1400, 0], [1400, 745], [1120, 636], [830, 500], [715, 420]]],
      ['left', 'muro', 2, [236, 525, 'piso'], [[0, 0], [168, 0], [240, 520], [228, 545], [0, 640]]],
      ['piso', 'piso', 0, 0, [[0, 640], [236, 525], [300, 495], [716, 420], [830, 500], [1120, 634], [1400, 742], [1400, 933], [0, 933]]],
      ['curtain', 'muro', 2, [900, 300, 'right', 0.18], [[742, 0], [780, 0], [765, 395], [722, 392]]],
      ['curtain2', 'muro', 2, [900, 300, 'right', 0.18], [[880, 0], [942, 0], [914, 468], [838, 478]]],
      ['stand', 'muro', 1, [300, 492, 'piso', 0.4], [[232, 392], [338, 390], [340, 486], [246, 456]]],
      ['bed', 'h', -0.90, 0, [[338, 395], [640, 368], [742, 386], [806, 436], [560, 462], [342, 446]]],
      ['pillow', 'muro', 1, [500, 384, 'bed'], [[338, 385], [338, 325], [640, 320], [640, 372], [500, 385], [375, 392]]],
      ['foot', 'muro', 1, [560, 455, 'bed'], [[342, 440], [560, 458], [806, 434], [832, 474], [640, 500], [380, 582], [345, 540]]],
      ['stool1', 'h', -1.04, 0, [[420, 492], [596, 474], [624, 508], [500, 534]]],
      ['stool2', 'h', -1.04, 0, [[622, 470], [768, 453], [822, 480], [650, 503]]],
      ['chair2', 'frente', 0, [962, 778, 'piso', -0.35], [[820, 520], [838, 478], [935, 458], [1060, 500], [1155, 580], [1132, 632], [1115, 690], [980, 780], [955, 780], [830, 640]]],
      ['chair1', 'frente', 0, [745, 850, 'piso', -0.25], [[572, 570], [590, 520], [760, 496], [780, 540], [910, 604], [904, 800], [712, 908], [685, 905], [580, 738]]],
      ['table', 'h', -1.02, 0, [[1028, 740], [1110, 704], [1260, 690], [1400, 745], [1400, 933], [1190, 905], [1060, 820]]],
      ['lamp', 'frente', 0, [262, 540, 'piso'], [[16, 142], [235, 150], [252, 270], [190, 280], [272, 540], [240, 540], [170, 330], [185, 555], [160, 555], [130, 280], [38, 270]]],
      ['desk', 'h', -0.76, 0, [[0, 640], [90, 565], [350, 534], [396, 802], [398, 850], [0, 925]]],
      ['deskfront', 'muro', 1, [200, 885, 'desk'], [[0, 922], [398, 848], [402, 933], [0, 933]]],
      ['chair', 'frente', 0, [440, 920, 'piso', -0.1], [[415, 490], [450, 486], [510, 560], [480, 700], [475, 933], [405, 933], [385, 720], [415, 700]]],
    ],
    windows: [[[782, 0], [878, 0], [838, 470], [766, 395]]], cloth: [[[715, 0], [942, 0], [914, 470], [838, 480], [722, 394]]],
    lamps: [[272, 231, 22], [660, 236, 18], [134, 206, 96]],
  },
};

const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), mul = (a, k) => a.map((v) => v * k), add = (a, b) => a.map((v, i) => v + b[i]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = (a) => mul(a, 1 / Math.hypot(...a));
const inside = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };

export function solve(r) {
  const [W, H] = r.size, c = [W / 2, H / 2], a = sub(r.v1, c), b = sub(r.v2, c), f = Math.sqrt(-dot(a, b));
  const ray = (x, y) => [(x - c[0]) / f, (c[1] - y) / f, 1];            // x derecha, y arriba, z al fondo
  const e1 = norm([a[0] / f, -a[1] / f, 1]), e2 = norm([b[0] / f, -b[1] / f, 1]);
  let up = norm(cross(e1, e2)); if (up[1] < 0) up = mul(up, -1);
  const S = { piso: { n: up, k: -EYE }, techo: { n: mul(up, -1), k: -r.ceil } };
  const hit = (s, x, y) => { const d = ray(x, y); return mul(d, s.k / dot(s.n, d)); };
  const toward = (n, p) => (dot(n, p) > 0 ? mul(n, -1) : n);             // la normal mira a la cámara
  for (const [name, type, v, anchor] of r.parts) {
    if (S[name]) continue;
    if (type === 'h') { const n = v > 0 ? mul(up, -1) : up; S[name] = { n, k: v > 0 ? -v : v }; continue; }
    const p = hit(S[anchor[2]], anchor[0], anchor[1]);
    let n = type === 'frente' ? [0, 0, -1] : type === 'muro' && v === 1 ? cross(e1, up) : cross(e2, up);
    if (type === 'frente') n = norm(sub(n, mul(up, dot(n, up))));
    n = toward(n, p); S[name] = { n, k: dot(n, add(p, mul(n, anchor[3] || 0))) };
  }
  return { f, c, up, e1, e2, S, hit, ray };
}

/** Volumen de cada píxel: cercanía (1/z), normal, ventana y tela. */
export function measure(r, w) {
  const [W, H] = r.size, k = W / w, h = Math.round(H / k), cam = solve(r), N = w * h, disp = new Float32Array(N), nor = new Float32Array(N * 3), win = new Float32Array(N), cloth = new Float32Array(N);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = (i + 0.5) * k, y = (j + 0.5) * k, o = j * w + i; let s = null;
    for (const p of r.parts) if (inside(p[4], x, y)) s = cam.S[p[0]];
    s ||= y > H / 2 ? cam.S.piso : cam.S.techo;
    const z = cam.hit(s, x, y)[2]; disp[o] = z > 0.3 ? 1 / z : 1 / 8; nor.set(s.n, o * 3);
    win[o] = r.windows.some((p) => inside(p, x, y)) ? 1 : 0; cloth[o] = r.cloth.some((p) => inside(p, x, y)) ? 1 : 0;
  }
  const blur = (a, n, rad) => { for (let pass = 0; pass < 2; pass++) for (const [sx, sy] of [[1, 0], [0, 1]]) { const b = a.slice(); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) for (let q = 0; q < n; q++) { let t = 0, m = 0; for (let d = -rad; d <= rad; d++) { const X = i + d * sx, Y = j + d * sy; if (X >= 0 && Y >= 0 && X < w && Y < h) { t += b[(Y * w + X) * n + q]; m++; } } a[(j * w + i) * n + q] = t / m; } } };
  const crisp = disp.slice(); blur(disp, 1, 3); blur(nor, 3, 1); blur(win, 1, 1); blur(cloth, 1, 3);
  return { w, h, cam, disp, crisp, nor, win, cloth };
}

if (process.argv[1]?.endsWith('cuartos.mjs')) {
  const out = process.argv[2], meta = {};
  for (const [name, r] of Object.entries(ROOMS)) {
    const m = measure(r, r.size[0] > r.size[1] ? 384 : 288), { w, h, cam } = m, MAX = 0.9, buf = Buffer.alloc(w * 2 * h * 3), q = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const o = j * w + i, a = (j * w * 2 + i) * 3, b = a + w * 3; buf.set([q(m.disp[o] / MAX), q(m.win[o]), q(m.cloth[o])], a); buf.set([0, 1, 2].map((c) => q(m.nor[o * 3 + c] * 0.5 + 0.5)), b); }
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${w * 2}x${h}`, '-i', '-', '-c:v', 'libwebp', '-lossless', '1', '-compression_level', '6', `assets/tex/cuarto-${name}.webp`], { input: buf });
    const k = r.size[0] / w, at = (x, y) => { const o = Math.floor(y / k) * w + Math.floor(x / k), z = 1 / m.crisp[o]; return add(mul(cam.ray(x, y), z), mul([0, 1, 2].map((c) => m.nor[o * 3 + c]), 0.16)); };
    meta[name] = { f: +(cam.f / r.size[1]).toFixed(4), ratio: +(r.size[0] / r.size[1]).toFixed(4), up: cam.up.map((v) => +v.toFixed(4)), e1: cam.e1.map((v) => +v.toFixed(4)), e2: cam.e2.map((v) => +v.toFixed(4)), lamps: r.lamps.map(([x, y, R]) => ({ uv: [+(x / r.size[0]).toFixed(4), +(1 - y / r.size[1]).toFixed(4)], r: +(R / r.size[1]).toFixed(4), p: at(x, y).map((v) => +v.toFixed(3)) })) };
    if (out) { // revisión: retícula de medio metro sobre la foto
      const [W, H] = r.size, img = execFileSync('ffmpeg', ['-v', 'error', '-i', `assets/img/${name}.webp`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e8 }), big = measure(r, W);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = y * W + x, z = 1 / big.crisp[o], p = mul(cam.ray(x, y), z), n = [0, 1, 2].map((c) => big.nor[o * 3 + c]); let g = 0; for (const e of [cam.up, cross(cam.e1, cam.up), cross(cam.e2, cam.up)]) if (Math.abs(dot(n, e)) < 0.7) { const t = dot(p, e) * 2, d = Math.abs(t - Math.round(t)); if (d < 0.004 * z * 2) g = 1; } if (g) img.set([255, 60, 60], o * 3); else for (let c = 0; c < 3; c++) img[o * 3 + c] = img[o * 3 + c] * 0.7 + (n[c] * 0.5 + 0.5) * 255 * 0.3; }
      execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-i', '-', `${out}/geo-${name}.jpg`], { input: img });
    }
  }
  console.log(JSON.stringify(meta, null, 1).replace(/\n\s+(-?[\d.]+,?)/g, ' $1').replace(/\n\s+\]/g, ' ]'));
}
