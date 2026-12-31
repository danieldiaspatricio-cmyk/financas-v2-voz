/* Mundo: ruído, texturas procedurais, percurso, terreno, vegetação, céu. */
'use strict';
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
function hash2(x, y) { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; }
/* ruído de valor; per > 0 torna-o repetível (para texturas) */
function vnoise(x, y, per) {
  const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const w = per ? (v => ((v % per) + per) % per) : (v => v);
  const x0 = w(xi), x1 = w(xi + 1), y0 = w(yi), y1 = w(yi + 1);
  const a = hash2(x0, y0), b = hash2(x1, y0), c = hash2(x0, y1), d = hash2(x1, y1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
function fbm(x, y, oct, per) { let s = 0, a = .5, n = 0; for (let i = 0; i < oct; i++) { s += a * vnoise(x, y, per); n += a; a *= .5; x *= 2; y *= 2; if (per) per *= 2; } return s / n; }

/* ---------- Percursos ---------- */
const TRACKS = [
  { id: 'serra', name: 'Serra Verde', info: 'Manhã clara, rampas suaves', seed: 11, len: 1400, slope: .125, curve: .85, gap: [52, 80], kinds: ['roller', 'kicker', 'table', 'kicker', 'roller', 'drop'], size: .85,
    sun: [-.55, .62, -.56], sunCol: 0xfff0d8, sunI: 3.6, top: 0x2f6fb8, hor: 0xb4cfe2, grass: 0x7f9a4c, exp: 1, vol: .8, wet: .5, sh: [.44, .52, .57], hi: [.58, .52, .42] },
  { id: 'pedra', name: 'Pedra Alta', info: 'Sol da tarde, saltos altos', seed: 29, len: 1900, slope: .15, curve: 1.05, gap: [46, 72], kinds: ['kicker', 'table', 'drop', 'roller', 'double', 'table', 'log'], size: 1.05,
    sun: [.62, .42, -.66], sunCol: 0xffdfb4, sunI: 3.7, top: 0x3a6da6, hor: 0xd3cbb6, grass: 0x969650, exp: 1, vol: .68, wet: .42, sh: [.43, .52, .57], hi: [.6, .52, .4] },
  { id: 'poente', name: 'Poente', info: 'Pôr do sol, só para experientes', seed: 53, len: 2400, slope: .17, curve: 1.2, gap: [40, 64], kinds: ['double', 'table', 'kicker', 'drop', 'log', 'double', 'roller'], size: 1.2,
    sun: [-.42, .2, -.88], sunCol: 0xffb070, sunI: 3.9, top: 0x40598c, hor: 0xe8a877, grass: 0x8f8448, exp: 1.02, vol: .62, wet: .56, sh: [.45, .48, .6], hi: [.62, .52, .38] },
  { id: 'noite', name: 'Lua Cheia', info: 'Noite, farol e lanternas', seed: 84, len: 1700, slope: .14, curve: 1, gap: [48, 74], kinds: ['kicker', 'table', 'roller', 'drop', 'double', 'kicker'], size: 1, night: 1,
    sun: [.5, .5, -.7], sunCol: 0x9fbcff, sunI: .95, top: 0x0b111d, hor: 0x1f2a38, grass: 0x7f9a4c, exp: 1.5, vol: .8, wet: .62, sh: [.44, .49, .6], hi: [.58, .52, .42] },
  { id: 'neve', name: 'Neve no Lago', info: 'Fim de tarde, gelo e lago espelhado', seed: 37, len: 1600, slope: .135, curve: .9, gap: [50, 76], kinds: ['kicker', 'table', 'roller', 'kicker', 'drop', 'double'], size: .95, snow: 1, lakes: [250, 800, 1330],
    sun: [-.6, .3, -.74], sunCol: 0xffb988, sunI: 3.5, top: 0x3c5f9a, hor: 0xdcc2b8, grass: 0x8f8448, exp: .66, vol: .5, wet: .55, sh: [.42, .5, .62], hi: [.62, .52, .4] }
];
const HALF = 2.4; // meia largura da trilha

class Course {
  constructor(t) {
    this.t = t; this.len = t.len; const r = this.r = rng(t.seed);
    this.ph = [r() * TAU, r() * TAU, r() * TAU, r() * TAU, r() * TAU];
    // trechos quase planos onde ficam os lagos
    this.lakes = (t.lakes || []).map((d, i) => ({ d, s: (i % 2 ? -1 : 1) * (t.lakeSide || 1) })); this.run = new Float32Array(t.len + 1100); for (let i = 1; i < this.run.length; i++) this.run[i] = this.run[i - 1] + 1 - .88 * this.flat(i - .5);
    this.lakes.forEach(l => { l.x = this.C(l.d) + l.s * 53; l.y = this.base(l.d) - 2.3; });
    this.pads = []; for (const p of t.pads || []) { const x = this.C(p.d) + p.o; this.pads.push({ ...p, x, y: this.H0(x, p.d) }); }
    this.feats = []; this.bucket = new Map();
    let d = 75, i = 0;
    while (d < t.len - 90) {
      const lk = this.lakes.find(l => Math.abs(d - l.d) < 62); if (lk) { d = lk.d + 64; continue; }
      const type = t.kinds[i % t.kinds.length], s = t.size * (.9 + r() * .25); i++;
      const f = { type, d: Math.round(d), s };
      if (type === 'roller') { f.a = f.d - 14; f.b = f.d + 14; }
      if (type === 'kicker') { f.L = 5.5; f.h = 1.25 * s; f.a = f.d - f.L; f.b = f.d + 1; }
      if (type === 'table') { f.L = 6.5; f.h = 1.55 * s; f.top = 6; f.a = f.d - f.L; f.b = f.d + 16; }
      if (type === 'double') { f.L = 7; f.h = 1.75 * s; f.gap = 7; f.a = f.d - f.L; f.b = f.d + 21; }
      if (type === 'drop') { f.h = 1.7 * s; f.a = f.d - 32; f.b = f.d + 1; }
      if (type === 'log') { f.a = f.d - 1; f.b = f.d + 1; }
      this.feats.push(f);
      for (let k = Math.floor(f.a / 10); k <= Math.floor(f.b / 10); k++) { if (!this.bucket.has(k)) this.bucket.set(k, []); this.bucket.get(k).push(f); }
      d += t.gap[0] + r() * (t.gap[1] - t.gap[0]) + (type === 'double' || type === 'table' ? 14 : 0);
    }
  }
  C(d) { const p = this.ph, k = this.t.curve * sstep(-10, 90, d); return k * (Math.sin(d / 58 + p[0]) * 13 + Math.sin(d / 24 + p[1]) * 3.4) - 0; }
  yaw(d) { return Math.atan((this.C(d + .5) - this.C(d - .5))); }
  flat(d) { let w = 0; for (const l of this.lakes) w = Math.max(w, 1 - sstep(52, 88, Math.abs(d - l.d))); return w; }
  side(d) { let s = clamp(Math.sin(d / 170 + this.ph[2]) * 1.8, -1, 1); for (const l of this.lakes) s = lerp(s, -l.s, 1 - sstep(60, 110, Math.abs(d - l.d))); return s; }
  base(d) { let q = d, k = 1; if (this.lakes.length && d > 0) { const i = Math.min(d | 0, this.run.length - 2); q = lerp(this.run[i], this.run[i + 1], d - i); k = 1 - this.flat(d) * .92; } return -this.t.slope * q + (Math.sin(d / 31 + this.ph[3]) * 1.1 + Math.sin(d / 73 + this.ph[4]) * 2.2) * k * (this.t.wave || 1); }
  feat(d) {
    const l = this.bucket.get(Math.floor(d / 10)); if (!l) return 0; let h = 0;
    for (const f of l) {
      if (d < f.a || d > f.b) continue; const u = d - f.d;
      if (f.type === 'roller') h += .62 * f.s * Math.pow(Math.sin((d - f.a) / 28 * Math.PI * 3), 2);
      else if (f.type === 'kicker') h += u <= 0 ? f.h * Math.pow((u + f.L) / f.L, 1.8) : f.h * Math.max(0, 1 - u / .5);
      else if (f.type === 'table') h += u <= 0 ? f.h * Math.pow((u + f.L) / f.L, 1.7) : u < f.top ? f.h * .97 : f.h * .97 * (1 - sstep(f.top, f.top + 10, u));
      else if (f.type === 'double') h += u <= 0 ? f.h * Math.pow((u + f.L) / f.L, 1.7) : u < 1 ? f.h * (1 - u) : u < f.gap - 2 ? 0 : u < f.gap ? f.h * .75 * sstep(f.gap - 2, f.gap, u) : f.h * .75 * (1 - sstep(f.gap + 1, f.b - f.d, u));
      else if (f.type === 'drop') h += u <= 0 ? f.h * sstep(-32, -4, u) : f.h * Math.max(0, 1 - u / .5);
    }
    return h;
  }
  /* 0 = seco, 1 = poça */
  wet(x, d) { const l = Math.abs(x - this.C(d)); if (l > 2.6 || d < 0) return 0; return sstep(1 - this.t.wet * .62, 1.04 - this.t.wet * .5, vnoise(x * .42 + 40, d * .17 + this.t.seed) * .75 + vnoise(x * 1.1, d * .6 + 9) * .25) * (1 - sstep(1.7, 2.5, l)) * (1 - sstep(.03, .15, Math.abs(this.feat(d)))); }
  /* altura do terreno em (x, d); d = -z */
  H(x, d) {
    let h = this.H0(x, d); const lat = x - this.C(d), al = Math.abs(lat); if (al < 4) return h;
    if (this.t.rail) { h = lerp(h, this.base(d) + .22, 1 - sstep(1.6, 3.6, Math.abs(lat - RAIL))); h = lerp(h, this.base(d) - 2.3, 1 - sstep(2.6, 5.6, Math.abs(lat - STREAM))); }
    for (const p of this.pads) { const q = Math.hypot(x - p.x, d - p.d); if (q < p.r * 1.7) h = lerp(h, p.y, (1 - sstep(p.r, p.r * 1.7, q)) * sstep(4, 6, al)); }
    if (this.t.water) for (const l of this.lakes) { const q = Math.hypot(x - l.x, d - l.d); if (q < 12) h = lerp(h, l.y + .7, 1 - sstep(7, 12, q)); }
    return h;
  }
  /* lugar livre para plantar? */
  free(x, d) { const lat = x - this.C(d); if (this.pads.some(p => d > p.d - 22 && d < p.d + p.r && lat * p.o > 0 && Math.abs(lat) < Math.abs(p.o))) return false; // visão livre para os pontos marcantes
    if (this.t.rail && (Math.abs(lat - RAIL) < 3 || Math.abs(lat - STREAM) < 5.2)) return false; return !this.pads.some(p => Math.hypot(x - p.x, d - p.d) < p.r + 1.5) && !(this.t.water && this.lakes.some(l => Math.hypot((x - l.x) / 62, (d - l.d) / 84) < 1)); }
  H0(x, d) {
    const lat = x - this.C(d), al = Math.abs(lat), out = Math.max(0, al - HALF), sg = lat < 0 ? -1 : 1;
    let h = this.base(d) + (this.bucket ? this.feat(d) : 0) * (1 - sstep(HALF, HALF + 1.3, al));
    // curva inclinada (berma) e leve concavidade
    const bend = (this.C(d + 3) - 2 * this.C(d) + this.C(d - 3)) / 9;
    h += clamp(-bend * sg * 28, 0, .9) * sstep(.9, HALF + .3, al) * (1 - sstep(HALF + .6, HALF + 3, al));
    h += .035 * al * al * (al < HALF ? 1 : 0) + (al >= HALF ? .2 * (1 - sstep(0, 5, out)) : 0);
    if (out > 0) {
      const e = sstep(0, 9, out), rl = this.t.relief || 1, far = Math.min(out, 130), s = this.t.ridge ? (sg > 0 ? -1.35 : lerp(-.8, 1.25, sstep(110, 560, d))) : this.side(d) * sg * rl;
      h += s * (.10 * far + .30 * Math.max(0, far - 3) * sstep(3, 26, far));
      h += e * (fbm(x * .045 + 90, d * .045 + this.t.seed, 4) - .46) * (4 + far * .11) * rl;
      for (const l of this.lakes) { const e = Math.hypot((x - l.x) / 38, (d - l.d) / 58); if (e < 1.75) h = lerp(h, l.y - 1.3 + 2.7 * sstep(.86, 1.1, e) + (fbm(x * .07, d * .07, 3) - .5) * 3 * sstep(1, 1.3, e), (1 - sstep(1.15, 1.75, e)) * sstep(0, 8, out)); }
      h += sstep(0, 1.5, out) * (vnoise(x * .9, d * .9) - .4) * .28 * (rl < 1 ? .3 : 1);
    } else h += (vnoise(x * 1.7, d * 1.7) - .5) * .045;
    return h;
  }
}

/* ---------- Texturas ---------- */
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c, srgb = true, rep = true) { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }
/* fn(u,v) -> [r,g,b,altura]; devolve cor + normais */
function material2(n, strength, fn, r0 = .7, r1 = 1) {
  const c = canvas(n, n), g = c.getContext('2d'), im = g.createImageData(n, n), H = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = fn(x / n, y / n), i = y * n + x; im.data[i * 4] = o[0]; im.data[i * 4 + 1] = o[1]; im.data[i * 4 + 2] = o[2]; im.data[i * 4 + 3] = 255; H[i] = o[3]; }
  g.putImageData(im, 0, 0);
  const c2 = canvas(n, n), g2 = c2.getContext('2d'), im2 = g2.createImageData(n, n), q = (x, y) => H[((y + n) % n) * n + (x + n) % n];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (q(x - 1, y) - q(x + 1, y)) * strength, dy = (q(x, y - 1) - q(x, y + 1)) * strength, l = 1 / Math.hypot(dx, dy, 1), i = (y * n + x) * 4;
    im2.data[i] = 127.5 + dx * l * 127.5; im2.data[i + 1] = 127.5 + dy * l * 127.5; im2.data[i + 2] = 127.5 + l * 127.5; im2.data[i + 3] = 255;
  }
  g2.putImageData(im2, 0, 0);
  // R = oclusão, G = rugosidade, a partir da altura
  let lo = 1e9, hi = -1e9; for (const h of H) { lo = Math.min(lo, h); hi = Math.max(hi, h); }
  const c3 = canvas(n, n), g3 = c3.getContext('2d'), im3 = g3.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, h = H[i], av = (q(x - 4, y) + q(x + 4, y) + q(x, y - 4) + q(x, y + 4)) / 4, k = (h - lo) / (hi - lo); im3.data[i * 4] = 255 * clamp(.5 + k * .55 + (h - av) * 1.1, .25, 1); im3.data[i * 4 + 1] = 255 * clamp(lerp(r1, r0, k), 0, 1); im3.data[i * 4 + 2] = 0; im3.data[i * 4 + 3] = 255; }
  g3.putImageData(im3, 0, 0); return { map: tex(c), nor: tex(c2, false), orm: tex(c3, false) };
}
function cells(u, v, k, seed) { // distância à pedra mais próxima
  const x = u * k, y = v * k, xi = Math.floor(x), yi = Math.floor(y); let best = 9, id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = xi + i, cy = yi + j, wx = ((cx % k) + k) % k + seed, wy = ((cy % k) + k) % k;
    const px = cx + .2 + .6 * hash2(wx, wy), py = cy + .2 + .6 * hash2(wx + 71, wy + 13), r = .12 + .42 * hash2(wx + 5, wy + 99);
    const d = Math.hypot(x - px, y - py) / r; if (d < best) { best = d; id = hash2(wx + 3, wy + 7); }
  }
  return [best, id];
}
function makeTextures() {
  const T = {};
  T.dirt = material2(512, 5, (u, v) => {
    const a = fbm(u * 6, v * 6, 5, 6), b = fbm(u * 40 + 3, v * 40, 3, 40), s1 = cells(u, v, 22, 1), s2 = cells(u, v, 9, 40);
    let h = a * .8 + b * .45, k = .62 + a * .5 + (b - .5) * .5, r = 146 * k, g = 104 * k, l = 70 * k;
    for (const [s, cut, amp] of [[s1, .3, .3], [s2, .1, .5]]) if (s[0] < 1 && s[1] < cut) { const m = Math.sqrt(1 - s[0] * s[0]), q = .75 + s[1] * .7 + b * .3; h += m * amp; const f = Math.min(1, m * 1.6); r = lerp(r, 140 * q, f); g = lerp(g, 122 * q, f); l = lerp(l, 101 * q, f); }
    return [r, g, l, h];
  });
  T.grass = material2(512, 4, (u, v) => {
    const a = fbm(u * 5, v * 5, 5, 5), b = fbm(u * 60, v * 26, 3, 0), c = fbm(u * 90 + 9, v * 90, 2, 90), k = .5 + a * .55 + (c - .5) * .9;
    const dry = sstep(.5, .72, fbm(u * 8 + 4, v * 8, 4, 8));
    return [lerp(88, 142, dry) * k, lerp(110, 124, dry) * k, lerp(46, 72, dry) * k, a * .6 + c * .9 + b * 0];
  });
  T.rock = material2(512, 7, (u, v) => {
    const a = fbm(u * 4, v * 4, 6, 4), cr = Math.abs(fbm(u * 5 + 7, v * 5, 5, 5) - .5) * 2, b = fbm(u * 50, v * 50, 2, 50), f = sstep(0, .09, cr), k = (.55 + a * .6 + (b - .5) * .3) * (.6 + .4 * f);
    return [150 * k, 144 * k, 134 * k, a * 1.2 + f * .5 + b * .2];
  });
  T.bark = material2(128, 4, (u, v) => { const a = fbm(u * 14, v * 3, 4, 0), k = .5 + a * .8; return [104 * k, 82 * k, 64 * k, a * 2]; });
  T.wood = material2(256, 3, (u, v) => { const a = fbm(u * 3 + Math.sin(v * 9) * .1, v * 60, 4, 0), b = fbm(u * 4, v * 6, 3, 0), k = .55 + a * .5 + b * .25; return [176 * k, 140 * k, 98 * k, a]; });
  T.fabric = material2(256, 2.2, (u, v) => { const a = fbm(u * 5, v * 3, 4, 0), w = Math.sin(u * TAU * 64) * Math.sin(v * TAU * 64); return [255, 255, 255, a * 9 + w * .1]; });

  // ramo de pinheiro
  let c = canvas(256, 256), g = c.getContext('2d'), r = rng(4); g.lineCap = 'round';
  const needle = (x, y, a, l, col) => { g.strokeStyle = col; g.lineWidth = 2.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); };
  const pcol = () => { const k = .65 + r() * .6; return `rgb(${82 * k | 0},${112 * k | 0},${56 * k | 0})`; };
  g.strokeStyle = '#4b3a28'; g.lineWidth = 5; g.beginPath(); g.moveTo(128, 256); g.lineTo(128, 20); g.stroke();
  for (let s = 0; s < 34; s++) { const y = 246 - s * 6.8, side = s % 2 ? 1 : -1, L = (110 * (1 - s / 40)) * (.75 + r() * .3), a = -Math.PI / 2 + side * (1.05 - s * .008); g.strokeStyle = '#46402a'; g.lineWidth = 2; for (let q = 0; q < L; q += 3) { const x = 128 + Math.cos(a) * q, yy = y + Math.sin(a) * q + q * q * .0018; needle(x, yy, a + .65, 13 + r() * 7, pcol()); needle(x, yy, a - .65, 13 + r() * 7, pcol()); } }
  T.pine = tex(c, true, false);
  // cacho de folhas
  c = canvas(256, 256); g = c.getContext('2d'); r = rng(8);
  for (let i = 0; i < 720; i++) { const a = r() * TAU, q = Math.sqrt(r()) * 114, k = .55 + r() * .75; g.save(); g.translate(128 + Math.cos(a) * q, 128 + Math.sin(a) * q); g.rotate(r() * TAU); g.fillStyle = `rgb(${84 * k | 0},${116 * k | 0},${44 * k | 0})`; g.beginPath(); g.ellipse(0, 0, 10, 4.6, 0, 0, TAU); g.fill(); g.strokeStyle = 'rgba(30,45,15,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-9, 0); g.lineTo(9, 0); g.stroke(); g.restore(); }
  T.leaf = tex(c, true, false);
  // capim
  c = canvas(256, 256); g = c.getContext('2d'); r = rng(15);
  for (let i = 0; i < 74; i++) { const x = 40 + r() * 176, h = 90 + r() * 155, b = (r() - .5) * 110, k = .62 + r() * .55, dry = r() < .28; g.fillStyle = dry ? `rgb(${172 * k | 0},${152 * k | 0},${88 * k | 0})` : `rgb(${108 * k | 0},${132 * k | 0},${54 * k | 0})`; g.beginPath(); g.moveTo(x - 4, 256); g.quadraticCurveTo(x + b * .2 - 2, 256 - h * .6, x + b, 256 - h); g.quadraticCurveTo(x + b * .2 + 4, 256 - h * .6, x + 4, 256); g.fill(); }
  T.tuft = tex(c, true, false);
  // samambaia
  c = canvas(128, 256); g = c.getContext('2d'); r = rng(16); g.strokeStyle = '#56682f'; g.lineWidth = 4; g.beginPath(); g.moveTo(64, 256); g.lineTo(64, 8); g.stroke();
  for (let i = 0; i < 30; i++) for (const s of [-1, 1]) { const y = 236 - i * 7.6, L = 58 * Math.sin(Math.PI * (.18 + i / 30 * .8)), k = .7 + r() * .45; g.fillStyle = `rgb(${84 * k | 0},${122 * k | 0},${46 * k | 0})`; g.beginPath(); g.moveTo(64, y); g.quadraticCurveTo(64 + s * L * .5, y - 13, 64 + s * L, y - 13); g.quadraticCurveTo(64 + s * L * .5, y + 2, 64, y + 5); g.fill(); }
  T.fern = tex(c, true, false);
  // folha de palmeira
  c = canvas(128, 256); g = c.getContext('2d'); r = rng(21); g.strokeStyle = '#8a8a4a'; g.lineWidth = 5; g.beginPath(); g.moveTo(64, 256); g.lineTo(64, 6); g.stroke();
  for (let i = 0; i < 58; i++) for (const s of [-1, 1]) { const y = 236 - i * 3.95, L = 60 * Math.sin(Math.PI * (.12 + i / 58 * .8)), k = .7 + r() * .5; g.strokeStyle = `rgb(${92 * k | 0},${128 * k | 0},${50 * k | 0})`; g.lineWidth = 3.4; g.beginPath(); g.moveTo(64, y); g.quadraticCurveTo(64 + s * L * .6, y - 13, 64 + s * L, y + 5 + r() * 6); g.stroke(); }
  T.palm = tex(c, true, false);
  // copa florida do ipê-rosa
  c = canvas(256, 256); g = c.getContext('2d'); r = rng(33);
  for (let i = 0; i < 620; i++) { const a = r() * TAU, q = Math.sqrt(r()) * 112, k = .7 + r() * .45; g.fillStyle = r() < .08 ? `rgb(${90 * k | 0},${110 * k | 0},50)` : `rgb(${226 * k | 0},${104 * k | 0},${168 * k | 0})`; g.beginPath(); g.ellipse(128 + Math.cos(a) * q, 128 + Math.sin(a) * q, 5 + r() * 6, 4 + r() * 4, r() * 3, 0, TAU); g.fill(); }
  T.ipe = tex(c, true, false);
  // poeira
  c = canvas(64, 64); g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); T.puff = tex(c, false, false);
  return T;
}

/* ---------- Geometria auxiliar ---------- */
function mergeGeos(list) {
  let n = 0; const gs = list.map(g => g.index ? g.toNonIndexed() : g); gs.forEach(g => n += g.attributes.position.count);
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2); let o = 0;
  for (const g of gs) { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); if (g.attributes.uv) U.set(g.attributes.uv.array, o * 2); o += g.attributes.position.count; }
  const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.BufferAttribute(P, 3)); r.setAttribute('normal', new THREE.BufferAttribute(N, 3)); r.setAttribute('uv', new THREE.BufferAttribute(U, 2)); return r;
}
/* junta as malhas de um grupo por material para reduzir chamadas de desenho */
function bake(group) {
  group.updateMatrixWorld(true); const inv = group.matrixWorld.clone().invert(), by = new Map();
  group.traverse(m => { if (!m.isMesh) return; const g = m.geometry.clone(); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)); if (!by.has(m.material)) by.set(m.material, []); by.get(m.material).push(g); });
  const out = new THREE.Group(); by.forEach((gs, mat) => { const m = new THREE.Mesh(mergeGeos(gs), mat); m.castShadow = true; m.receiveShadow = true; out.add(m); }); return out;
}
function card(w, h, bend = 0) { // folha com base na origem, comprimento em +y
  const g = new THREE.PlaneGeometry(w, h, 1, bend ? 2 : 1); g.translate(0, h / 2, 0);
  if (bend) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getY(i) / h; p.setZ(i, -bend * t * t); } } return g;
}
function radialNormals(g, cy, up) { const p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.set(p.getX(i), (p.getY(i) - cy) * up + .25, p.getZ(i)).normalize(); n.setXYZ(i, v.x, v.y, v.z); } }

/* ---------- Mundo ---------- */
const CH = 40, NCH = 11;
const LATS = (() => { const a = []; for (let x = 0; x < 3.01; x += .3) a.push(x); a.push(3.5, 4.1, 5, 6.2, 7.8, 10, 13, 17, 22, 29, 38, 50, 66, 86, 112, 145); return a.slice(1).reverse().map(v => -v).concat(a); })();
const windU = { value: 0 };

class World {
  constructor(scene, renderer, T) {
    this.scene = scene; this.renderer = renderer; this.T = T; this.root = new THREE.Group(); scene.add(this.root);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true; const s = this.sun.shadow; s.mapSize.set(2048, 2048); s.camera.left = s.camera.bottom = -24; s.camera.right = s.camera.top = 24; s.camera.near = 1; s.camera.far = 160; s.bias = -.0004; s.normalBias = .05;
    scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xbfd4ea, 0x6b5a3c, 1.15); scene.add(this.hemi);
    this.makeSky(); this.makeMaterials(); this.makeInstances(); this.chunks = new Map(); this.nch = NCH; this.fast = false;
  }
  makeSky() {
    this.skyU = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, sun: { value: new THREE.Vector3() }, night: { value: 0 } };
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.skyU,
      vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=p.xyww; }',
      fragmentShader: `varying vec3 vD; uniform vec3 top,hor,sunC,sun; uniform float night;
        float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<6;i++){s+=a*n(p);p=p*2.03+7.1;a*=.5;}return s;}
        void main(){ vec3 d=normalize(vD); float y=max(d.y,0.); float sd=max(dot(d,sun),0.);
          vec3 c=mix(hor,top,pow(y,.48)); c+=sunC*(pow(sd,5.)*.16+pow(sd,60.)*.3);
          vec2 q=d.xz/(d.y+.14)*1.15; float a=fb(q+3.7), b=fb(q+sun.xz*.16+3.7);
          float cov=smoothstep(.5,.78,a)*smoothstep(.0,.16,d.y); float lit=clamp(.72+(a-b)*3.2,.35,1.25);
          vec3 cc=mix(hor*.72,vec3(1.)*.55+sunC*.5,lit*.85); cc+=sunC*pow(sd,12.)*.35; c=mix(c,cc,cov*.88);
          if(night>.5){ vec3 g=mix(hor,top,pow(y,.48))+sunC*(pow(sd,6.)*.03+pow(sd,90.)*.13); g=mix(g,hor*.7+sunC*(.05+.13*lit*pow(sd,3.)),cov*.8);
            vec3 q3=d*160.; vec3 id=floor(q3); float hs=h(id.xy+id.z*17.3); float st=step(.9965,hs)*smoothstep(.5,.1,length(fract(q3)-.5)); g+=vec3(.8,.9,1.)*st*(1.-cov)*smoothstep(.02,.3,d.y)*1.6*fract(hs*911.);
            float m=smoothstep(.99935,.9995,sd); c=mix(g,vec3(2.6,2.7,2.9)*(.72+.4*n(d.xy*170.)),m); } else c+=sunC*smoothstep(.9994,.9998,sd)*22.; gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 24), m); this.sky.frustumCulled = false; this.sky.renderOrder = -1; this.scene.add(this.sky);
  }
  makeMaterials() {
    const T = this.T, M = this.M = {}; this.sunV = { value: new THREE.Vector3() }; this.trans = { value: new THREE.Color() }; this.amb = { value: 1 }; this.ssr = { tHist: { value: null }, uHVP: { value: new THREE.Matrix4() }, uSSR: { value: 0 } }; this.snowU = { uSnow: { value: 0 }, uPave: { value: 0 }, uDark: { value: 0 }, uSunW: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color() }, uUpV: { value: new THREE.Vector3(0, 1, 0) } };
    this.track = new Float32Array(2048 * 4); this.trackTex = new THREE.DataTexture(this.track, 2048, 1, THREE.RGBAFormat, THREE.FloatType); this.trackTex.needsUpdate = true; this.grassU = { value: new THREE.Color() };
    M.ground = new THREE.MeshStandardMaterial({ roughness: .96, metalness: 0 });
    M.ground.onBeforeCompile = s => {
      Object.assign(s.uniforms, { tD: { value: T.dirt.map }, tG: { value: T.grass.map }, tR: { value: T.rock.map }, nD: { value: T.dirt.nor }, nG: { value: T.grass.nor }, nR: { value: T.rock.nor }, oD: { value: T.dirt.orm }, oG: { value: T.grass.orm }, oR: { value: T.rock.orm }, uGr: this.grassU, tTk: { value: this.trackTex } }, this.ssr, this.snowU);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 lat; varying vec4 vLat; varying vec3 vWp, vWn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLat=lat; vWp=(modelMatrix*vec4(position,1.)).xyz; vWn=normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vLat; varying vec3 vWp, vWn; uniform sampler2D tTk; uniform float uSnow,uPave,uDark; uniform vec3 uSunW,uSunCol; float kT, kTn; float hh(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } uniform sampler2D tD,tG,tR,nD,nG,nR,oD,oG,oR,tHist; uniform vec3 uGr; uniform mat4 uHVP; uniform float uSSR; float kD,kR,kP; vec3 orm; vec2 uvA;')
        .replace('#include <map_fragment>', `
          uvA=vWp.xz; float mac=texture2D(tG,uvA*.013).g; float mid=texture2D(tD,uvA*.09).g; float al=abs(vLat.x);
          kD=1.-smoothstep(${(HALF - .5).toFixed(1)},${(HALF + 1.1).toFixed(1)},al+(mid-.32)*4.2+(mac-.3)*1.5);
          kR=smoothstep(.86,.74,vWn.y+(mid-.3)*.35)*(1.-kD);
          vec3 dc=texture2D(tD,uvA*.42).rgb*mix(.75,1.3,texture2D(tD,uvA*.083).g*2.2);
          float wob=(mid-.35)*.9; float rut=exp(-pow((al-.42+wob*.5)*4.2,2.)); dc*=1.-.26*rut; dc=mix(dc,dc*vec3(1.13,1.08,1.),smoothstep(1.7,.5,al)*.8);
          vec3 gc=texture2D(tG,uvA*.33).rgb*mix(.7,1.35,texture2D(tG,uvA*.05).g*2.); gc*=uGr*2.; gc=mix(gc,dc*.72,smoothstep(.36,.62,mid+mac*.4)*.55);
          vec3 rc=texture2D(tR,(abs(vWn.x)>abs(vWn.z)?vWp.zy:vWp.xy)*.16).rgb;
          if(uDark>.5){ rc*=vec3(.42,.43,.46); kR=max(kR,smoothstep(.95,.84,vWn.y+(mid-.3)*.5)*(1.-kD)); dc=mix(dc,rc*1.5,smoothstep(.3,.42,mac+mid*.25)*.75); }
          // ciclovia: piso liso com faixas pintadas
          if(uPave>.5){ kD=1.-smoothstep(${HALF.toFixed(1)}-.16,${HALF.toFixed(1)}-.1,al); dc=vec3(.29,.105,.07)*(.82+mid*.5+texture2D(tG,uvA*1.7).g*.25); float ln=max(1.-smoothstep(.04,.06,abs(al-2.05)),(1.-smoothstep(.04,.06,al))*step(.5,fract(vWp.z/3.))); dc=mix(dc,vec3(.62,.6,.55),ln*.85); }
          orm=mix(mix(texture2D(oG,uvA*.33).rgb,texture2D(oD,uvA*.42).rgb,kD),texture2D(oR,vWp.xz*.16).rgb,kR);
          float damp=smoothstep(.02,.5,vLat.y)*kD; kP=smoothstep(.3,.62,vLat.y-(orm.r-.75)*.55)*kD;
          diffuseColor.rgb=mix(mix(gc,dc,kD),rc,kR); diffuseColor.rgb*=mix(1.,.5,damp); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.035,.026,.018),kP*.8);
          // sulco do pneu: a posição lateral das duas rodas fica gravada por distância
          { float D=-vWp.z*10., i0=floor(D), f=D-i0; vec4 a=texelFetch(tTk,ivec2(int(mod(i0,2048.)),0),0), b=texelFetch(tTk,ivec2(int(mod(i0+1.,2048.)),0),0); kT=0.; kTn=0.;
            if(a.w>.5&&b.w>.5&&abs(a.z-D*.1)<1.&&abs(b.z-D*.1)<1.){ for(int j=0;j<2;j++){ float dx=vWp.x-(j==0?mix(a.x,b.x,f):mix(a.y,b.y,f)); float w=mix(.03,.045,uSnow), q=1.-smoothstep(w*.75,w*1.35,abs(dx)); float s=sign(dx)*smoothstep(w*.6,w,abs(dx))*(1.-smoothstep(w,w*2.,abs(dx))); kT=max(kT,q*(.78+.22*step(0.,sin(-vWp.z*150.+abs(dx)*60.)))); kTn+=s; } kT*=mix(max(damp,.35)*kD,1.,uSnow)*(1.-kP); kTn*=mix(.35,1.,uSnow); } }
          if(uSnow>.5){ float pk=smoothstep(2.6,1.1,al), m2=texture2D(tG,uvA*.11).g; vec3 sn=mix(vec3(.80,.86,.95),vec3(.93,.95,.98),smoothstep(.05,.3,m2+mid*.3)); sn=mix(sn,mix(vec3(.66,.72,.8),dc*1.6+.2,smoothstep(.5,.78,mid*1.3+orm.r*.25)*.55),pk*.6);
            diffuseColor.rgb=mix(sn,rc*.8,kR*smoothstep(.3,.6,mid*1.3)); vec3 ice=mix(vec3(.16,.27,.36),vec3(.55,.68,.78),smoothstep(.55,1.,orm.r)*.35); diffuseColor.rgb=mix(diffuseColor.rgb,ice,kP); orm=vec3(mix(1.,orm.r,.35),mix(.78,.6,pk),0.); }
          diffuseColor.rgb*=mix(vec3(1.),mix(vec3(.5),vec3(.6,.68,.82),uSnow),kT); diffuseColor.rgb*=1.+abs(kTn)*.1; diffuseColor.rgb*=mix(.72,1.,smoothstep(.0,.5,abs(al-${(HALF + .5).toFixed(1)})));`)
        .replace('#include <normal_fragment_maps>', `
          { vec2 a=mix(texture2D(nG,uvA*.33).xy,texture2D(nD,uvA*.42).xy,kD); a=mix(a,texture2D(nR,vWp.xz*.16).xy,kR)*2.-1.; a*=1.-kP*.97; a*=mix(1.,.55,uSnow)*(1.-.85*uPave*kD); a.x+=kTn*.95; float f=exp(-length(vViewPosition)*.03)*1.15;
            normal=normalize(normal+(viewMatrix*vec4(a.x*f,0.,-a.y*f,0.)).xyz); }`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(mix(orm.g,orm.g*.55,smoothstep(.02,.5,vLat.y)*kD),.06,kP); roughnessFactor=mix(roughnessFactor,.95,kT*.7);')
        .replace('#include <aomap_fragment>', 'float ao=mix(orm.r,1.,kP)*vLat.w*(1.-kT*.35); reflectedLight.indirectDiffuse*=ao; reflectedLight.directDiffuse*=mix(1.,ao,.4);')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.5,.17)*vLat.z*2.6;
          // neve: luz espalhada por dentro e cristais que cintilam
          if(uSnow>.5){ vec3 I=normalize(vWp-cameraPosition), N=normalize(vWn+vec3(-kTn*.5,0.,0.)); float bk=pow(clamp(dot(I,uSunW)*.5+.5,0.,1.),3.), nl=dot(N,uSunW), wr=clamp((nl+.6)/1.6,0.,1.)-clamp(nl,0.,1.); totalEmissiveRadiance+=(uSunCol*vec3(.55,.62,.95)*wr*.13+uSunCol*vec3(.9,.72,.6)*bk*.075)*(1.-kP)*vLat.w*(1.-kR);
            vec2 g=floor(vWp.xz*70.); float r1=hh(g), tw=step(.9965,r1)*pow(max(0.,sin(r1*900.+dot(I,vec3(37.,61.,43.))*3.)),8.); totalEmissiveRadiance+=uSunCol*tw*1.6*exp(-length(vViewPosition)*.13)*(1.-kP); }`)
        // reflexos no espaço da tela: percorre a imagem do quadro anterior
        .replace('#include <opaque_fragment>', `#include <opaque_fragment>
          if(kP>.04&&uSSR>.5){ vec3 I=normalize(vWp-cameraPosition), Nw=normalize(vec3(0.,1.,0.)+(vWn-vec3(0.,1.,0.))*.25), R=reflect(I,Nw); float F=.1+.9*pow(1.-max(dot(-I,Nw),0.),4.); float t=.25, hit=0.; vec3 hc=vec3(0.); float pt=0.;
            for(int i=0;i<18;i++){ vec4 q=uHVP*vec4(vWp+R*t,1.); vec2 u=q.xy/q.w*.5+.5; if(q.w<.1||u.x<0.||u.x>1.||u.y>1.||u.y<0.) break; vec4 s=texture2D(tHist,u); float df=q.w-s.a; if(df>.04&&df<.6+(t-pt)*1.6){ hc=s.rgb; hit=smoothstep(0.,.08,u.x)*smoothstep(1.,.92,u.x)*smoothstep(1.,.9,u.y); break; } pt=t; t*=1.34; }
            gl_FragColor.rgb=mix(gl_FragColor.rgb,hc,hit*kP*clamp(F*1.25,0.,.92)); }`);
    };
    const wind = (m, amp, keep) => { m.onBeforeCompile = s => { s.uniforms.uT = windU; s.uniforms.uSunV = this.sunV; s.uniforms.uTr = this.trans; s.uniforms.uAmb = this.amb; Object.assign(s.uniforms, this.snowU); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', `#include <begin_vertex>\n#ifdef USE_INSTANCING\n{float ph=instanceMatrix[3].x*.7+instanceMatrix[3].z*.4; float w=${amp}*position.y; transformed.x+=(sin(uT*1.9+ph)+.5*sin(uT*4.3+ph*2.+position.x))*w; transformed.z+=cos(uT*1.6+ph)*w*.6;}\n#endif`);
      if (keep) s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSunV,uTr,uUpV; uniform float uAmb,uSnow;').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal); if(uSnow>.5){ vec3 ng=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition))); float s=.24+.76*smoothstep(-.25,.45,dot(ng,uUpV)); diffuseColor.rgb=mix(diffuseColor.rgb*.8,vec3(.86,.9,.96),smoothstep(.3,.62,s*.72+diffuseColor.g*1.6)*.93); }').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*(uAmb*.13+uTr*pow(max(dot(-normalize(vViewPosition),uSunV),0.),5.)*vec3(1.15,1.1,.5));'); }; m.customProgramCacheKey = () => 'w' + amp + keep; return m; };
    const fol = (map, amp) => wind(new THREE.MeshStandardMaterial({ map, alphaTest: .42, side: THREE.DoubleSide, roughness: .85 }), amp, true);
    M.pine = fol(T.pine, '.008'); M.leaf = fol(T.leaf, '.012'); M.tuft = fol(T.tuft, '.09'); M.fern = fol(T.fern, '.05'); M.palm = fol(T.palm, '.006'); M.palmT = new THREE.MeshStandardMaterial({ color: 0x8f8778, roughness: .95 }); M.palmT.userData.simple = true; M.ipe = fol(T.ipe, '.011');
    M.bark = new THREE.MeshStandardMaterial({ map: T.bark.map, normalMap: T.bark.nor, roughnessMap: T.bark.orm, aoMap: T.bark.orm });
    M.rock = new THREE.MeshStandardMaterial({ map: T.rock.map, normalMap: T.rock.nor, normalScale: new THREE.Vector2(1.3, 1.3), roughnessMap: T.rock.orm, aoMap: T.rock.orm, vertexColors: true });
    M.rock.onBeforeCompile = s => { Object.assign(s.uniforms, this.snowU); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSnow; uniform vec3 uUpV;').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(.88,.92,.97),uSnow*smoothstep(.3,.55,dot(normalize(vNormal),uUpV)));'); };
    M.wood = new THREE.MeshStandardMaterial({ map: T.wood.map, normalMap: T.wood.nor, roughnessMap: T.wood.orm, aoMap: T.wood.orm });
    M.led = new THREE.MeshStandardMaterial({ color: 0x331405, emissive: 0xff5a14, emissiveIntensity: 3.2, roughness: .4 });
    M.lamp = new THREE.MeshStandardMaterial({ color: 0x3a2a14, emissive: 0xffa040, emissiveIntensity: 7 });
    M.dark = new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: .6 });
  }
  makeInstances() {
    const r = rng(77), M = this.M; this.inst = {};
    const add = (name, geo, mat, per, cast) => { const o = this.inst[name] = this.inst[name] || { per, parts: [] }; o.parts.push({ geo, low: null, mat, cast }); return o.parts[o.parts.length - 1]; };
    // pinheiro
    let gs = [], g; const pine = L => { gs = [];
    for (let i = 0; i < L; i++) { const t = i / (L - 1), y = 1.7 + t * 8.1, len = lerp(2.75, .55, Math.pow(t, .85)), k = Math.round(lerp(8, 4, t)); for (let j = 0; j < k; j++) { const g = card(len * (L < 10 ? 1.3 : .95), len * (.85 + r() * .3), len * .3); g.rotateX(-(1.72 - t * .75) + (r() - .5) * .22); g.rotateY(j / k * TAU + i * 1.9 + r() * .4); g.translate(0, y + (r() - .5) * .3, 0); gs.push(g); } }
    gs.push(card(.8, 1.3).translate(0, 9.3, 0), card(.8, 1.3).rotateY(1.57).translate(0, 9.3, 0));
    const q = mergeGeos(gs); radialNormals(q, 4.6, .35); return q; }; add('pine', pine(13), M.pine, 28, true).low = pine(7);
    add('pine', new THREE.CylinderGeometry(.05, .24, 10, 7, 1).translate(0, 4.6, 0), M.bark, 28, true);
    // árvore de folhas largas
    gs = []; for (let i = 0; i < 64; i++) { const a = r() * TAU, u = r() * 1.7 - .7, q = Math.sqrt(1 - Math.min(1, u * u)), R = .7 + r() * .35, s = 1.7 + r() * 1.1; const c = new THREE.PlaneGeometry(s, s); c.rotateX((r() - .5) * 2.4); c.rotateY(r() * TAU); c.translate(Math.cos(a) * q * 2.1 * R, 5.2 + u * 1.9 * R, Math.sin(a) * q * 2.1 * R); gs.push(c); }
    g = mergeGeos(gs); radialNormals(g, 5, 1); add('tree', g, M.leaf, 10, true);
    gs = [new THREE.CylinderGeometry(.13, .27, 4.8, 7).translate(0, 2.1, 0)]; for (let i = 0; i < 5; i++) gs.push(new THREE.CylinderGeometry(.03, .09, 2.4, 5).translate(0, 1.2, 0).rotateZ(.75).rotateY(i * 1.3).translate(0, 3.4 + i * .16, 0)); add('tree', mergeGeos(gs), M.bark, 10, true);
    // ipê-rosa: a mesma árvore, florida; palmeira: tronco reto e folhas em arco
    { const [cp, tr] = this.inst.tree.parts; add('ipe', cp.geo, M.ipe, 10, true); add('ipe', tr.geo, M.bark, 10, true);
      const crown = n => { const a = []; for (let i = 0; i < n; i++) { const g = card(1.3, 3.7, 1.5 + r() * .7); g.rotateX(-(.3 + (i % 3) * .42 + r() * .15)); g.rotateY(i * 2.4); g.translate(0, 8.2, 0); a.push(g); } const q = mergeGeos(a); radialNormals(q, 7.4, 1); return q; };
      add('palm', crown(15), M.palm, 28, true).low = crown(9); add('palm', new THREE.CylinderGeometry(.13, .24, 8.6, 8, 1).translate(0, 4, 0), M.palmT, 28, true); }
    // arbusto
    gs = []; for (let i = 0; i < 16; i++) { const c = new THREE.PlaneGeometry(.95, .95), a = r() * TAU, q = r() * .55; c.rotateX((r() - .5) * 1.8); c.rotateY(r() * TAU); c.translate(Math.cos(a) * q, .3 + r() * .5, Math.sin(a) * q); gs.push(c); }
    g = mergeGeos(gs); radialNormals(g, .2, 1); add('bush', g, M.leaf, 40, true);
    // capim e samambaia
    gs = []; for (let i = 0; i < 3; i++) gs.push(card(.75, .55, .08).rotateY(i * 1.05)); g = mergeGeos(gs); radialNormals(g, -2, 1); add('tuft', g, M.tuft, 850, false);
    gs = []; for (let i = 0; i < 7; i++) gs.push(card(.3, .8, -.35).rotateX(.75 + r() * .3).rotateY(i / 7 * TAU + r() * .3)); g = mergeGeos(gs); radialNormals(g, -.6, 1); add('fern', g, M.fern, 50, false);
    // pedras
    [['rockA', 30, 3], ['rockB', 26, 8]].forEach(([n, per, sd]) => {
      const [hi, lo] = [2, 1].map(det => {
      const ge = new THREE.IcosahedronGeometry(1, det), p = ge.attributes.position, uv = ge.attributes.uv, col = new Float32Array(p.count * 3), v = new THREE.Vector3(), q = rng(sd), planes = []; for (let i = 0; i < 13; i++) planes.push([new THREE.Vector3(q() - .5, q() - .5, q() - .5).normalize(), .58 + q() * .3]);
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); for (const [pn, pd] of planes) { const e = v.dot(pn) - pd; if (e > 0) v.addScaledVector(pn, -e * .93); } v.multiplyScalar(1 + (fbm(v.x * 3 + v.z * 2 + 20, v.y * 3 + 20, 3) - .5) * .16); v.y *= .72; p.setXYZ(i, v.x, v.y, v.z); uv.setXY(i, v.x * .5 + v.z * .35, v.y * .6 + v.z * .4); }
      ge.computeVertexNormals(); const nn = ge.attributes.normal; // suaviza normais entre vértices iguais
      const map = new Map(); for (let i = 0; i < p.count; i++) { const k = (p.getX(i) * 500 | 0) + ',' + (p.getY(i) * 500 | 0) + ',' + (p.getZ(i) * 500 | 0); let a = map.get(k); if (!a) map.set(k, a = [0, 0, 0, []]); a[0] += nn.getX(i); a[1] += nn.getY(i); a[2] += nn.getZ(i); a[3].push(i); }
      map.forEach(a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; a[3].forEach(i => nn.setXYZ(i, a[0] / l, a[1] / l, a[2] / l)); });
      for (let i = 0; i < p.count; i++) { const m = sstep(.55, .95, nn.getY(i)) * sstep(.4, .6, fbm(p.getX(i) * 3 + 9, p.getZ(i) * 3 + 9, 3)), b = .62 + .38 * sstep(-.5, .2, p.getY(i)); col[i * 3] = lerp(.95, .42, m) * b; col[i * 3 + 1] = lerp(.92, .5, m) * b; col[i * 3 + 2] = lerp(.86, .22, m) * b; }
      ge.setAttribute('color', new THREE.BufferAttribute(col, 3)); return ge; }); add(n, hi, M.rock, per, n === 'rockA').low = lo;
    });
  }
  /* ---------- Modo rápido, para aparelhos simples ----------
     Mesma trilha e mesma física; muda só o desenho: luz simples sem mapa de sombras, chão com 4 leituras de textura
     em vez de umas 20, céu gravado em cubo, menos capim, pedras e pinheiros simplificados e vista mais curta. */
  makeFast() {
    const M = this.M, F = this.FM = new Map(), L = THREE.MeshLambertMaterial; this.fastU = { uSkA: { value: new THREE.Color() }, uGnA: { value: new THREE.Color() } };
    // luz do céu: troca o mapa de ambiente por duas cores
    const amb = (m, frag) => { m.onBeforeCompile = s => { Object.assign(s.uniforms, this.fastU, this.snowU, { uGr: this.grassU, uT: windU, uSunV: this.sunV, uTr: this.trans, tG: { value: this.T.grass.map }, tR: { value: this.T.rock.map } }); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSkA,uGnA,uUpV,uSunV,uTr,uGr; uniform float uSnow,uPave,uDark; uniform sampler2D tG,tR;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*mix(uGnA,uSkA,dot(normal,uUpV)*.5+.5);'); if (frag) frag(s); }; return m; };
    const g = amb(new L({ map: this.T.dirt.map }), s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 lat; varying vec4 vLat; varying vec3 vWp; varying float vNy;').replace('#include <uv_vertex>', '').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLat=lat; vWp=(modelMatrix*vec4(position,1.)).xyz; vNy=normal.y;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vLat; varying vec3 vWp; varying float vNy; float kP;').replace('#include <map_fragment>', `
        float al=abs(vLat.x), mid=texture2D(map,vWp.xz*.09).g; vec3 dc=texture2D(map,vWp.xz*.42).rgb*mix(.75,1.3,mid*2.2), gc=texture2D(tG,vWp.xz*.33).rgb*uGr*2.2, rc=texture2D(tR,vWp.xz*.16).rgb;
        float kD=1.-smoothstep(${(HALF - .5).toFixed(1)},${(HALF + 1.1).toFixed(1)},al+(mid-.32)*4.2), kR=smoothstep(.86,.74,vNy+(mid-.3)*.35)*(1.-kD);
        dc*=1.-.22*exp(-pow((al-.42)*4.2,2.)); gc=mix(gc,dc*.72,smoothstep(.36,.62,mid*1.3)*.5);
        if(uDark>.5){ rc*=vec3(.42,.43,.46); kR=max(kR,smoothstep(.95,.84,vNy+(mid-.3)*.5)*(1.-kD)); dc=mix(dc,rc*1.5,smoothstep(.3,.5,mid*1.2)*.6); }
        if(uPave>.5){ kD=1.-smoothstep(${HALF.toFixed(1)}-.16,${HALF.toFixed(1)}-.1,al); dc=vec3(.29,.105,.07)*(.85+mid*.8); float ln=max(1.-smoothstep(.04,.06,abs(al-2.05)),(1.-smoothstep(.04,.06,al))*step(.5,fract(vWp.z/3.))); dc=mix(dc,vec3(.62,.6,.55),ln*.85); }
        float damp=smoothstep(.02,.5,vLat.y)*kD; kP=smoothstep(.34,.6,vLat.y)*kD; vec3 c=mix(mix(gc,dc,kD),rc,kR)*(1.-.5*damp); c=mix(c,vec3(.035,.026,.018),kP*.8);
        if(uSnow>.5){ c=mix(vec3(.84,.88,.95),mix(vec3(.66,.72,.8),dc*1.6+.2,smoothstep(.3,.6,mid)*.5),smoothstep(2.6,1.1,al)*.6); c=mix(c,rc*.8,kR*smoothstep(.3,.6,mid*1.3)); c=mix(c,vec3(.2,.32,.42),kP); }
        diffuseColor.rgb=c*mix(1.,vLat.w*vLat.w,.8)*mix(.72,1.,smoothstep(0.,.5,abs(al-${(HALF + .5).toFixed(1)})));`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.5,.17)*vLat.z*2.6; totalEmissiveRadiance+=uSkA*kP*(.12+.8*pow(1.-clamp(dot(normalize(vViewPosition),uUpV),0.,1.),4.));`);
    }); F.set(M.ground, g);
    const fol = (m, amp) => { const f = amb(new L({ map: m.map, alphaTest: .42, side: THREE.DoubleSide }), s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', `#include <begin_vertex>\n#ifdef USE_INSTANCING\ntransformed.x+=sin(uT*1.9+instanceMatrix[3].x*.7+instanceMatrix[3].z*.4)*${amp}*position.y;\n#endif`);
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal); if(uSnow>.5) diffuseColor.rgb=mix(diffuseColor.rgb*.8,vec3(.86,.9,.96),smoothstep(.35,.75,dot(normal,uUpV)*.6+diffuseColor.g*1.6)*.9);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*uTr*pow(max(dot(-normalize(vViewPosition),uSunV),0.),5.)*vec3(1.15,1.1,.5);'); }); f.customProgramCacheKey = () => 'ff' + amp; F.set(m, f); };
    fol(M.pine, '.008'); fol(M.leaf, '.012'); fol(M.tuft, '.09'); fol(M.fern, '.05'); fol(M.palm, '.006'); fol(M.ipe, '.011'); g.customProgramCacheKey = () => 'fg';
    F.set(M.rock, amb(new L({ map: M.rock.map, vertexColors: true }), s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(.88,.92,.97),uSnow*smoothstep(.3,.55,dot(normal,uUpV)));'); })); F.get(M.rock).customProgramCacheKey = () => 'fr'; this.ambM = amb;
    for (const k of ['bark', 'wood', 'dark']) { const m = amb(new L({ map: M[k].map, color: M[k].color })); m.customProgramCacheKey = () => 'fs'; F.set(M[k], m); }
    F.set(M.led, new THREE.MeshBasicMaterial({ color: 0xff6a24 })); F.set(M.lamp, new THREE.MeshBasicMaterial({ color: 0xffc070 }));
    this.skyM = this.sky.material; this.skyF = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { t: { value: null } }, vertexShader: this.skyM.vertexShader, fragmentShader: 'varying vec3 vD; uniform samplerCube t; void main(){ gl_FragColor=vec4(textureCube(t,vD).rgb,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
  }
  setFast(on) {
    if (on === this.fast) return; this.fast = on; if (on && !this.FM) this.makeFast(); this.nch = on ? 7 : NCH; this.sun.castShadow = !on; this.lodAt = null;
    if (on) for (const k in this.T) for (const q of ['map', 'nor', 'orm']) if (this.T[k] && this.T[k][q]) this.T[k][q].anisotropy = 2;
    if (this.course) { this.look(); this.swap(this.root); }
  }
  swap(o) { o.traverse(m => { if (!m.isMesh) return; const b = m.userData.m0 || m.material; if (this.fast) { let f = this.FM.get(b); if (!f && b.userData.simple) { f = this.ambM(new THREE.MeshLambertMaterial({ color: b.color, side: b.side })); f.customProgramCacheKey = () => 'fs'; this.FM.set(b, f); } if (f) { m.userData.m0 = b; m.material = f; } } else if (m.userData.m0) m.material = b; }); }
  look() {
    const t = this.course.t; this.scene.fog.density = t.fog ? t.fog * (this.fast ? 1.25 : 1) : this.fast ? .0076 : .0046; if (!this.fast) { if (this.skyM) this.sky.material = this.skyM; this.sky.renderOrder = -1; return; }
    const h = new THREE.Color(t.hor), k = new THREE.Color(t.top); this.fastU.uSkA.value.copy(h).lerp(k, .4).multiplyScalar(t.night ? 1.1 : 1.05); this.fastU.uGnA.value.set(t.snow ? 0x8a94a0 : 0x4c4630).multiplyScalar(t.night ? .12 : 1);
    if (!this.cube) this.cube = new THREE.WebGLCubeRenderTarget(640, { type: THREE.HalfFloatType, generateMipmaps: false }); const s = new THREE.Scene(), q = new THREE.Mesh(this.sky.geometry, this.skyM); q.frustumCulled = false; s.add(q); new THREE.CubeCamera(.1, 1000, this.cube).update(this.renderer, s); this.skyF.uniforms.t.value = this.cube.texture; this.sky.material = this.skyF; this.sky.renderOrder = 9;
  }
  load(track) {
    this.job = null; this.chunks.forEach((c, i) => this.drop(i)); this.course = new Course(track); const t = track;
    const sd = this.sunDir = new THREE.Vector3(...t.sun).normalize(); this.skyU.top.value.set(t.top); this.skyU.hor.value.set(t.hor); this.skyU.sunC.value.set(t.sunCol); this.skyU.sun.value.copy(sd); this.skyU.night.value = t.night || 0; this.snowU.uSnow.value = t.snow || 0; this.snowU.uPave.value = t.pave || 0; this.snowU.uDark.value = t.dark || 0; for (const m of [this.M.rock, this.FM && this.FM.get(this.M.rock)]) if (m) m.color.set(t.dark ? 0x62646a : 0xffffff); this.snowU.uSunW.value.copy(sd); this.snowU.uSunCol.value.set(t.sunCol).multiplyScalar(t.sunI); this.track.fill(0); this.trackTex.needsUpdate = true; this.hemi.intensity = t.night ? .5 : 1.15; this.amb.value = t.night ? .05 : 1; this.trans.value.set(t.sunCol).multiplyScalar(t.night ? .12 : t.snow ? .4 : 1.5);
    this.sun.color.set(t.sunCol); this.sun.intensity = t.sunI; this.grassU.value.set(t.grass);
    const haze = new THREE.Color(t.hor); this.scene.fog = new THREE.FogExp2(haze, .0046);
    const pm = new THREE.PMREMGenerator(this.renderer), es = new THREE.Scene(), sk = this.sky.clone(); if (this.skyM) sk.material = this.skyM; es.add(sk); const gnd = new THREE.Mesh(new THREE.CircleGeometry(90, 24).rotateX(-Math.PI / 2).translate(0, -8, 0), new THREE.MeshBasicMaterial({ color: 0x4c4630 })); es.add(gnd);
    if (this.envR) this.envR.dispose(); this.envR = pm.fromScene(es, .02); this.env = this.envR.texture; gnd.geometry.dispose(); gnd.material.dispose(); this.scene.environment = this.env; pm.dispose();
    this.look(); this.makeMountains(haze); this.makeProps(); this.swap(this.root);
    for (let i = -1; i < this.nch - 1; i++) this.buildNow(i);
  }
  makeMountains(haze) {
    if (this.mt) { this.scene.remove(this.mt); this.mt.traverse(m => { if (m.isInstancedMesh) m.dispose(); if (m.geometry) m.geometry.dispose(); if (m.isMesh) { const u = m.material.uniforms; if (u && u.map && u.map.value) u.map.value.dispose(); m.material.dispose(); } }); }
    this.mv = []; this.fixed = !!this.course.t.place; if (this.fixed) { this.mt = this.makeScape(); this.scene.add(this.mt); return; }
    const nt = this.course.t.night ? .1 : 1, NA = this.fast ? 180 : 360, NR = this.fast ? 30 : 48, P = [], I = [], s = this.course.t.seed;
    for (let j = 0; j <= NR; j++) { const t = j / NR, R = 210 + 2300 * t * t; for (let i = 0; i <= NA; i++) { const a = i / NA * TAU, x = Math.cos(a) * R, z = Math.sin(a) * R; let rg = 0, am = 1, f = 1 / 520; for (let o = 0; o < 7; o++) { rg += am * (1 - Math.abs(vnoise(x * f + 50 + s, z * f + 50) * 2 - 1)); am *= .48; f *= 2.1; } P.push(x, -95 + 520 * sstep(.12, .95, t) * Math.pow(rg / 1.7, 2.1), z); } }
    for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i, b = a + NA + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
    const n = g.attributes.normal, C = new Float32Array(P.length), sd = this.sunDir, sc = new THREE.Color(this.course.t.sunCol).lerp(new THREE.Color(1, 1, 1), this.course.t.snow ? .55 : 0), c = new THREE.Color(), forest = new THREE.Color(0x2c3d1e), rock = new THREE.Color(0x6d665c);
    for (let i = 0; i < n.count; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], ny = n.getY(i), l = Math.max(0, n.getX(i) * sd.x + ny * sd.y + n.getZ(i) * sd.z); c.copy(forest).lerp(rock, clamp(sstep(.86, .66, ny) + sstep(150, 300, y) * .7, 0, 1)); const v = .8 + .5 * vnoise(x * .05 + 500, z * .05 + 500); if (this.course.t.snow) { c.setRGB(.62, .7, .82).lerp(rock, sstep(.6, .36, ny) * .8); c.lerp(forest, (1 - sstep(-40, 90, y)) * .5); } c.r *= v * (.3 + 1.5 * l * sc.r); c.g *= v * (.34 + 1.5 * l * sc.g); c.b *= v * (.44 + 1.5 * l * sc.b); c.multiplyScalar(nt); const D = Math.hypot(x, z); c.lerp(haze, clamp((1 - Math.exp(-D * .0008)) + (1 - sstep(-95, 40, y)) * .34, 0, .97)); C.set([c.r, c.g, c.b], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(C, 3)); this.mt = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide })); this.mt.frustumCulled = false; this.scene.add(this.mt);
  }
  /* lago congelado: espelho com reflexo planar de verdade (a cena é desenhada de novo, refletida) */
  makeLakes() {
    if (this.lakes) this.lakes.forEach(m => { this.root.remove(m); m.geometry.dispose(); });
    if (!this.lakeM) { this.lakeU = { tRef: { value: null }, uRef: { value: new THREE.Matrix4() }, uOn: { value: 0 }, uIce: { value: 1 } }; const m = this.lakeM = new THREE.MeshStandardMaterial({ color: 0x1c3442, roughness: .07, metalness: 0 });
      m.onBeforeCompile = s => { Object.assign(s.uniforms, this.lakeU, { tG: { value: this.T.grass.map }, tR: { value: this.T.rock.map } }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp=(modelMatrix*vec4(position,1.)).xyz;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; uniform sampler2D tRef,tG,tR; uniform mat4 uRef; uniform float uOn,uIce; float kS;')
          .replace('#include <map_fragment>', 'float n1=texture2D(tG,vWp.xz*.017).g, n2=texture2D(tG,vWp.xz*.09).g; kS=smoothstep(.17,.3,n1+n2*.35)*.8*uIce; float cr=1.-smoothstep(.0,.16,texture2D(tR,vWp.xz*.035).g)*uIce; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.5,.68,.78),cr*.35*uIce); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.9,.96),kS*.75);')
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.07,.7,kS);')
          .replace('#include <opaque_fragment>', `#include <opaque_fragment>
            if(uOn>.5){ vec4 q=uRef*vec4(vWp,1.); vec2 u=q.xy/q.w+(vec2(n2,texture2D(tG,vWp.zx*.11).g)-.15)*.012; vec3 I=normalize(vWp-cameraPosition); float F=.3+.7*pow(1.-max(-I.y,0.),3.); gl_FragColor.rgb=mix(gl_FragColor.rgb,texture2D(tRef,u).rgb,F*(1.-kS*.85)); }`); }; }
    this.lakeU.uIce.value = this.course.t.water ? 0 : 1; this.lakeM.color.set(this.course.t.water ? 0x26361f : 0x1c3442);
    this.lakes = this.course.lakes.map(l => { const m = new THREE.Mesh(new THREE.CircleGeometry(1, 64).scale(40.5, 61.5, 1).rotateX(-Math.PI / 2), this.lakeM); m.position.set(l.x, l.y, -l.d); m.receiveShadow = true; m.userData.l = l; this.root.add(m); return m; });
  }
  /* desenha o reflexo; só quando há um lago à vista */
  mirror(cam, scene, full) {
    const U = this.lakeU; if (!U) return; U.uOn.value = 0; if (!full || !this.lakes.length) return; const D = -cam.position.z, near = this.lakes.filter(m => Math.abs(m.userData.l.d - D) < 210).sort((a, b) => Math.abs(a.userData.l.d - D - 30) - Math.abs(b.userData.l.d - D - 30))[0]; if (!near) return;
    const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); if (!fr.intersectsObject(near)) return;
    const r = this.renderer, y = near.position.y, W = Math.max(64, r.domElement.width * .45 | 0), H = Math.max(64, r.domElement.height * .45 | 0); if (!this.mrt || this.mrt.width !== W || this.mrt.height !== H) { if (this.mrt) this.mrt.dispose(); this.mrt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType }); }
    const c = this.mcam || (this.mcam = new THREE.PerspectiveCamera()); c.layers.set(0); c.matrixAutoUpdate = false; const F = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion); cam.getWorldDirection(F);
    c.position.set(cam.position.x, 2 * y - cam.position.y, cam.position.z); c.up.set(up.x, -up.y, up.z).negate(); c.up.set(-up.x, up.y, -up.z); c.lookAt(c.position.x + F.x, c.position.y - F.y, c.position.z + F.z); c.updateMatrix(); c.updateMatrixWorld(true); c.projectionMatrix.copy(cam.projectionMatrix);
    U.uRef.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    // plano de corte oblíquo na superfície do lago
    const p = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y + .05).applyMatrix4(c.matrixWorldInverse), e = c.projectionMatrix.elements, cp = new THREE.Vector4(p.normal.x, p.normal.y, p.normal.z, p.constant), q = new THREE.Vector4((Math.sign(cp.x) + e[8]) / e[0], (Math.sign(cp.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); cp.multiplyScalar(2 / cp.dot(q)); e[2] = cp.x; e[6] = cp.y; e[10] = cp.z + 1; e[14] = cp.w; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    const s = this.ssr.uSSR.value, au = r.shadowMap.autoUpdate; this.ssr.uSSR.value = 0; this.lakes.forEach(m => m.visible = false); r.shadowMap.autoUpdate = false; r.setRenderTarget(this.mrt); r.render(scene, c); r.shadowMap.autoUpdate = au; this.lakes.forEach(m => m.visible = true); this.ssr.uSSR.value = s; U.tRef.value = this.mrt.texture; U.uOn.value = 1; this.frame(cam);
  }
  /* grava a passagem das rodas: x da frente e de trás a cada 10 cm */
  mark(d, x, rear, on) { if (this.fast) return; const i = Math.round(d * 10), k = (((i % 2048) + 2048) % 2048) * 4, T = this.track; if (Math.abs(T[k + 2] - i / 10) > .05) { T[k] = T[k + 1] = x; T[k + 2] = i / 10; } T[k + (rear ? 1 : 0)] = x; T[k + 3] = on ? 1 : 0; this.trackTex.needsUpdate = true; }
  makeProps() {
    this.makeLakes(); if (this.props) { this.root.remove(this.props); this.props.traverse(m => { if (m.isSprite) m.material.dispose(); if (!m.isMesh) return; m.geometry.dispose(); const q = m.userData.m0 || m.material; if (q.userData.own) { if (q.map) q.map.dispose(); q.dispose(); } }); } const G = this.props = new THREE.Group(), C = this.course; this.root.add(G); this.marks(G);
    for (const [d, txt, col] of [[4, 'LARGADA', '#d8401f'], [C.len, 'CHEGADA', '#16181b']]) {
      const c = canvas(1024, 160), g = c.getContext('2d'); g.fillStyle = col; g.fillRect(0, 0, 1024, 160); if (d > 10) for (let i = 0; i < 64; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#fff' : '#111'; g.fillRect(i * 16, j ? 144 : 0, 16, 16); }
      g.fillStyle = '#fff'; g.font = 'italic 900 100px "Arial Narrow",Roboto,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 512, 84);
      const A = new THREE.Group(), x = C.C(d), y = C.H(x, d); A.position.set(x, y, -d); A.rotation.y = -C.yaw(d);
      const b = new THREE.Mesh(new THREE.BoxGeometry(7.4, 1.1, .12), new THREE.MeshStandardMaterial({ map: tex(c, true, false), roughness: .7, emissive: 0xffffff, emissiveIntensity: C.t.night ? .9 : .25 })); b.material.emissiveMap = b.material.map; b.material.userData.own = true; b.position.y = 3.9; b.castShadow = true; A.add(b);
      for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, 5.4, 10), this.M.dark); p.position.set(s * 3.6, 2, 0); p.castShadow = true; A.add(p); const l = new THREE.Mesh(new THREE.BoxGeometry(.05, 3.3, .05), this.M.led); l.position.set(s * 3.48, 1.6, .08); A.add(l); } G.add(A);
    }
  }
  drop(i) { const c = this.chunks.get(i); if (!c) return; this.root.remove(c.g); c.g.traverse(m => { if (m.isInstancedMesh) m.dispose(); else if (m.isMesh) m.geometry.dispose(); }); this.chunks.delete(i); }
  /* monta um trecho em fatias: cada yield é um ponto em que o quadro pode seguir */
  buildNow(ci) { const g = this.build(ci); while (!g.next().done); }
  *build(ci) {
    const C = this.course, grp = new THREE.Group(), d0 = ci * CH, nr = CH * 2, nc = LATS.length, P = new Float32Array((nr + 3) * nc * 3), ox = C.C(d0), oy = C.base(d0);
    for (let r = -1; r <= nr + 1; r++) { const d = d0 + r * .5, cx = C.C(d); for (let c = 0; c < nc; c++) { const i = ((r + 1) * nc + c) * 3, x = cx + LATS[c]; P[i] = x - ox; P[i + 1] = C.H(x, d) - oy; P[i + 2] = -r * .5; } if (r % 6 === 0) yield; }
    const n = (nr + 1) * nc, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), lat = new Float32Array(n * 4), lan = this.lanterns(ci), idx = new Uint16Array(nr * (nc - 1) * 6);
    const at = (r, c, k) => P[((r + 1) * nc + c) * 3 + k];
    for (let r = 0; r <= nr; r++) { if (r % 6 === 0) yield; for (let c = 0; c < nc; c++) {
      const i = r * nc + c, a = Math.max(0, c - 1), b = Math.min(nc - 1, c + 1); for (let k = 0; k < 3; k++) pos[i * 3 + k] = at(r, c, k); { const x = pos[i * 3] + ox, d = d0 + r * .5; lat[i * 4] = LATS[c]; lat[i * 4 + 1] = C.wet(x, d); let gl = 0; for (const o of lan) { const e = (x - o[0]) ** 2 + (d - o[1]) ** 2; if (e < 90) gl += 1 / (1 + e * .55) * (1 - e / 90); } lat[i * 4 + 2] = gl; }
      const ux = at(r, b, 0) - at(r, a, 0), uy = at(r, b, 1) - at(r, a, 1), sx = uy / ux, vx = at(r + 1, c, 0) - at(r - 1, c, 0), vy = at(r + 1, c, 1) - at(r - 1, c, 1), sd = vy - sx * vx, l = 1 / Math.hypot(sx, 1, sd);
      nor[i * 3] = -sx * l; nor[i * 3 + 1] = l; nor[i * 3 + 2] = sd * l;
    } }
    let q = 0; const e = this.fast ? 2 : 1; const rows = (f, k) => { for (let r = 0; r < nr; r += k) for (let c = 0; c < nc - 1; c++) { const a = r * nc + c, b = a + nc * k; f[q++] = a; f[q++] = a + 1; f[q++] = b; f[q++] = b; f[q++] = a + 1; f[q++] = b + 1; } }; rows(idx, 1); let far = null; if (e > 1) { q = 0; rows(far = new Uint16Array(idx.length / 2), 2); far = new THREE.BufferAttribute(far, 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('lat', new THREE.BufferAttribute(lat, 4)); g.setIndex(new THREE.BufferAttribute(idx, 1)); yield;
    const m = new THREE.Mesh(g, this.M.ground); m.receiveShadow = true; m.position.set(ox, oy, -d0); if (far) m.userData.ix = [g.index, far]; grp.add(m);
    const chunk = { g: grp, col: [], occ: [] }; this.features(ci, chunk); yield; yield* this.plant(ci, chunk);
    // oclusão de ambiente assada: o chão escurece debaixo de árvores, arbustos e pedras
    for (let i = 0; i < n; i++) { if (i % 300 === 0) yield; const x = pos[i * 3] + ox, d = d0 - pos[i * 3 + 2]; let o = 1; for (const [a, b, R, k] of chunk.occ) { const dx = x - a, dd = d - b, q = (dx * dx + dd * dd) / (R * R); if (q < 1) o *= 1 - k * (1 - q) * (1 - q); } lat[i * 4 + 3] = Math.max(.25, o); }
    this.swap(grp); this.root.add(grp); this.chunks.set(ci, chunk); this.lodAt = null;
  }
  /* lanternas da pista noturna, a cada 20 m, em lados alternados */
  lanterns(ci) { const C = this.course, a = []; if (!C.t.night) return a; for (let k = ci * 2 - 1; k <= ci * 2 + 2; k++) { const d = k * 20 + 10, s = k % 2 ? 1 : -1; if (d > 0 && d < C.len) a.push([C.C(d) + s * (HALF + .75), d, s]); } return a; }
  features(ci, ch) {
    const C = this.course, d0 = ci * CH, tmp = new THREE.Group();
    const box = (w, h, l, x, y, z, ry, rx, mat) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), mat); b.position.set(x, y, z); b.rotation.set(rx, ry, 0, 'YXZ'); tmp.add(b); };
    for (const f of C.feats) {
      if (f.d < d0 || f.d >= d0 + CH) continue; const yaw = -C.yaw(f.d);
      if (f.type === 'kicker' || f.type === 'drop') {
        const L = f.type === 'kicker' ? f.L : 5, k = Math.round(L / .24);
        for (let i = 0; i < k; i++) { const d = f.d - .1 - i * .24, x = C.C(d), y = C.H(x, d), sl = Math.atan((C.H(C.C(d), d) - C.H(C.C(d - .4), d - .4)) / .4); box(3.7 + hash2(i, f.d) * .16, .05, .215, x, y + .07, -d, -C.yaw(d), sl, this.M.wood); }
        const x = C.C(f.d), y = C.H(x, f.d); for (const s of [-1, 1]) { const cx = x + s * 1.7 * Math.cos(yaw), cz = -f.d - s * 1.7 * Math.sin(yaw); box(.14, f.h + 1, .14, cx, y - f.h / 2 - .45, cz, yaw, 0, this.M.wood); box(.09, .09, 2.4, x + s * 1.75, y - f.h * .55, -f.d + 1.1, yaw, .3, this.M.wood); }
        for (let i = 0; i < 4; i++) box(3.5, .2, .06, x, y - .18 - i * .34, -f.d - .1 - i * .02, yaw, 0, this.M.wood);
      }
      if (f.type === 'log') { const x = C.C(f.d), y = C.H(x, f.d); const b = new THREE.Mesh(new THREE.CylinderGeometry(.17, .21, 6.6, 12), this.M.bark); b.rotation.set(0, yaw, Math.PI / 2, 'YXZ'); b.position.set(x, y + .1, -f.d); tmp.add(b); }
      if (f.type !== 'roller' && f.type !== 'log') { const x = C.C(f.d), y = C.H(x, f.d); for (const s of [-1, 1]) box(.06, .05, 1.6, x + s * (HALF - .3) * Math.cos(yaw), y + .1, -f.d + .8 - s * (HALF - .3) * Math.sin(yaw), yaw, .42, this.M.led); }
      if (f.type !== 'roller') for (const s of [-1, 1]) { const dd = f.d - (f.type === 'log' ? 6 : 1), x = C.C(dd) + s * (HALF + .55), y = C.H(x, dd); const p = new THREE.Mesh(new THREE.CylinderGeometry(.025, .03, 1.7, 6), this.M.wood); p.position.set(x, y + .7, -dd); tmp.add(p); box(.5, .3, .015, x + .26, y + 1.35, -dd, .3, 0, this.flagM || (this.flagM = new THREE.MeshStandardMaterial({ color: 0xe0451e, roughness: .8, side: THREE.DoubleSide }))); }
    }
    for (const [x, d] of this.lanterns(ci)) if (d >= d0 && d < d0 + CH) { const y = C.H(x, d); const p = new THREE.Mesh(new THREE.CylinderGeometry(.03, .04, 1.5, 7), this.M.wood); p.position.set(x, y + .6, -d); const l = new THREE.Mesh(new THREE.CylinderGeometry(.075, .06, .2, 10), this.M.lamp); l.position.set(x, y + 1.42, -d); const h = new THREE.Mesh(new THREE.ConeGeometry(.13, .1, 10), this.M.dark); h.position.set(x, y + 1.57, -d); tmp.add(p, l, h); }
    this.rails(ci, tmp); for (const q of this.solids) if (q[1] >= d0 && q[1] < d0 + CH) ch.col.push(q);
    if (tmp.children.length) ch.g.add(bake(tmp));
  }
  *plant(ci, ch) {
    // cada espécie tem o próprio sorteio: menos capim não muda árvores e pedras de lugar
    const C = this.course; let r; const seed = C.t.seed * 1000 + ci + 50, SP = ['pine', 'tree', 'bush', 'fern', 'tuft', 'rockA', 'rockB'], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), col = new THREE.Color();
    const FL = C.t.flora || {}, key = n => FL[n] || (n === 'tree' && C.t.place === 'parque' && ci % 2 ? 'ipe' : n);
    // no alto do pico quase não há árvores; a mata aparece na descida
    const wild = p => { if (C.t.bald && r() > sstep(C.t.bald[0], C.t.bald[1], p[2])) { p[1] -= 60; p[3] = 99; } return p; };
    const put = (name, i, x, y, z, s, ry, sy = 1, tilt = 0) => { const R = { pine: 2.9, tree: 2.7, bush: 1.1, rockA: 1.5, rockB: 1.5 }[name]; if (R && s > .3) { const e = Math.min(1, (-z - ci * CH) / 2, (ci * CH + CH + z) / 2); ch.occ.push([x, -z, R * s, (name === 'bush' ? .5 : .72) * Math.max(0, e)]); } const o = this.inst[key(name)]; E.set(tilt, ry, tilt * .6); Q.setFromEuler(E); M.compose(V.set(x, y, z), Q, S.set(s, s * sy, s)); for (const m of o.cur) { m.setMatrixAt(i, M); if (name !== 'rockA' && name !== 'rockB') m.setColorAt(i, col.setHSL(.2 + r() * .06, .12, .72 + r() * .28)); } };
    const spot = (min, max, pw) => { for (let k = 0; ; k++) { const p = spot0(min, max, pw); if (C.free(p[0], p[2]) && !C.lakes.some(l => Math.abs(p[2] - l.d) < 66 && Math.hypot((p[0] - l.x) / 40, (p[2] - l.d) / 61) < 1.04)) return p; if (k > 5) { p[1] -= 60; p[3] = 99; return p; } } };
    const spot0 = (min, max, pw) => { const d = (ci + r()) * CH, s = r() < .5 ? -1 : 1, o = HALF + min + Math.pow(r(), pw) * (max - min), x = C.C(d) + s * o; return [x, C.H(x, d), d, o - HALF]; };
    const self = this, each = function* (name, fn) { r = rng(seed + SP.indexOf(name) * 77777); const o = self.inst[key(name)], per = self.fast && name === 'tuft' ? 260 : self.inst[name].per; o.cur = o.parts.map(p => { const m = new THREE.InstancedMesh(p.geo, p.mat, per); m.castShadow = p.cast && !(self.isLite && name !== 'pine'); m.receiveShadow = true; m.userData = { name, p, per }; ch.g.add(m); return m; }); if (C.t.snow && name === 'tree') { o.cur.forEach(m => m.visible = false); return; } if (name === 'tuft' || name === 'fern') o.cur.forEach(m => m.layers.set(1)); for (let i = 0; i < per; i++) { fn(i); if (i % 24 === 23) yield; } o.cur.forEach(m => m.computeBoundingSphere()); };
    yield* each('pine', i => { const [x, y, d, o] = wild(spot(3.2, 95, 1.5)), s = .65 + r() * .85; put('pine', i, x, y - .2, -d, s, r() * TAU, .95 + r() * .3, (r() - .5) * .06); if (o < 14) ch.col.push([x, d, .3 * s, 9]); });
    yield* each('tree', i => { const [x, y, d, o] = wild(spot(3.6, 50, 1.4)), s = .75 + r() * .7; put('tree', i, x, y - .2, -d, s, r() * TAU, .9 + r() * .3, (r() - .5) * .1); if (o < 14) ch.col.push([x, d, .3 * s, 9]); });
    yield* each('bush', i => { const [x, y, d] = spot(1.3, 30, 1.8); put('bush', i, x, y - .1, -d, .6 + r() * 1, r() * TAU, .7 + r() * .5); });
    yield* each('fern', i => { const [x, y, d] = spot(.8, 16, 1.7); put('fern', i, x, y, -d, .6 + r() * .7, r() * TAU); });
    yield* each('tuft', i => { const [x, y, d] = spot(.15, 26, 2.2); put('tuft', i, x, y - .03, -d, .4 + r() * .8, r() * TAU, .7 + r() * .7); });
    for (const n of ['rockA', 'rockB']) yield* each(n, i => {
      if (C.t.pave && i < 24) { r(); r(); r(); r(); put(n, i, 0, -999, -ci * CH - 20, .05, 0); return; } // ciclovia limpa
      if (i < 9) { const d = (ci + r()) * CH, x = C.C(d) + (r() - .5) * 2 * (HALF + .5), s = .04 + r() * .075; put(n, i, x, C.H(x, d), -d, s, r() * TAU, .8); return; } // pedriscos na trilha
      const [x, y, d, o] = spot(i < 20 ? .5 : 5, i < 20 ? 5 : 50, 1.6); let s = i < 20 ? .12 + r() * r() * .75 : .4 + r() * r() * 2.6; s = Math.min(s, .12 + o * .3); put(n, i, x, y - s * .12, -d, s, r() * TAU, .7 + r() * .6, (r() - .5) * .5); if (o < 14 && s > .4) ch.col.push([x, d, s * .65, s * .6]);
    });
  }
  /* nível de detalhe por distância; o three.js descarta blocos fora da tela e da sombra */
  lod(ci) { this.lodAt = ci; this.chunks.forEach((c, i) => { const k = i - ci; c.g.children.forEach(m => { const u = m.userData; if (u.ix) m.geometry.setIndex(u.ix[this.fast && k > 2 ? 1 : 0]); if (!u.p) return; if (u.p.low) m.geometry = (this.fast ? u.name !== 'pine' || k > 1 : k > 3) ? u.p.low : u.p.geo; if (u.name === 'tuft' || u.name === 'fern') m.count = Math.round((this.fast ? Math.min(u.per, 260) : u.per) * (k < 3 ? 1 : k < 4 ? .5 : k < 6 ? .22 : .08) * (this.isLite && !this.fast ? .5 : 1) * (this.course.t.snow ? (u.name === 'fern' ? 0 : .22) : this.course.t.pave ? (u.name === 'fern' ? 0 : .3) : 1)); }); }); }
  frame(cam) { this.snowU.uUpV.value.set(0, 1, 0).transformDirection(cam.matrixWorldInverse); this.sunV.value.copy(this.sunDir).transformDirection(cam.matrixWorldInverse); }
  update(d, x, y, budget = 1) {
    const ci = Math.floor(d / CH) - 1; this.chunks.forEach((c, i) => { if (i < ci || i >= ci + this.nch) this.drop(i); });
    // poucos milissegundos por quadro; só espera o trecho inteiro se ele já estiver em cima da bike
    const t0 = performance.now(), max = budget > 1 ? 1e9 : 2.5; if (this.job && (this.job.i < ci || this.job.i >= ci + this.nch)) this.job = null;
    for (;;) { if (!this.job) { let i = ci; while (i < ci + this.nch && this.chunks.has(i)) i++; if (i === ci + this.nch) break; this.job = { i, g: this.build(i) }; } const need = this.job.i < ci + 3; let end = false; while (!(end = this.job.g.next().done) && (need || performance.now() - t0 < max)); if (end) this.job = null; if (performance.now() - t0 >= max) break; }
    if (this.lodAt !== ci) this.lod(ci);
    if (this.mt && !this.fixed) this.mt.position.set(x, y, -d); for (const f of this.mv) f(windU.value);
    const k = 48 / 2048, sx = Math.round(x / k) * k, sz = Math.round(-(d + 7) / k) * k; this.sun.target.position.set(sx, y, sz); this.sun.position.copy(this.sun.target.position).addScaledVector(this.sunDir, 75);
  }
  /* modo leve: só pinheiros, bike e ciclista projetam sombra */
  lite(on) { this.isLite = on; this.lodAt = null; if (this.chunks) this.chunks.forEach(c => c.g.children.forEach(m => { const u = m.userData; if (u.p) m.castShadow = u.p.cast && !(on && u.name !== 'pine'); })); }
  hit(x, d, y, rad) { const c = Math.floor(d / CH); for (const i of [c - 1, c, c + 1]) { const ch = this.chunks.get(i); if (!ch) continue; for (const o of ch.col) { const dx = x - o[0], dd = d - o[1], R = o[2] + rad; if (dx * dx + dd * dd < R * R && y < this.course.H(o[0], o[1]) + o[3]) return [dx, dd, o]; } } return null; }
}
