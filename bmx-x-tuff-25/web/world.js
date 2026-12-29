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
    sun: [-.55, .62, -.56], sunCol: 0xfff0d8, sunI: 3.6, top: 0x2f6fb8, hor: 0xc3d7e4, grass: 0x7f9a4c },
  { id: 'pedra', name: 'Pedra Alta', info: 'Sol da tarde, saltos altos', seed: 29, len: 1900, slope: .15, curve: 1.05, gap: [46, 72], kinds: ['kicker', 'table', 'drop', 'roller', 'double', 'table', 'log'], size: 1.05,
    sun: [.62, .42, -.66], sunCol: 0xffdfb4, sunI: 3.7, top: 0x3a6da6, hor: 0xd9d5c6, grass: 0x969650 },
  { id: 'poente', name: 'Poente', info: 'Pôr do sol, só para experientes', seed: 53, len: 2400, slope: .17, curve: 1.2, gap: [40, 64], kinds: ['double', 'table', 'kicker', 'drop', 'log', 'double', 'roller'], size: 1.2,
    sun: [-.42, .2, -.88], sunCol: 0xffb070, sunI: 3.9, top: 0x40598c, hor: 0xf0b68c, grass: 0x8f8448 }
];
const HALF = 2.4; // meia largura da trilha

class Course {
  constructor(t) {
    this.t = t; this.len = t.len; const r = this.r = rng(t.seed);
    this.ph = [r() * TAU, r() * TAU, r() * TAU, r() * TAU, r() * TAU];
    this.feats = []; this.bucket = new Map();
    let d = 75, i = 0;
    while (d < t.len - 90) {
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
  side(d) { return clamp(Math.sin(d / 170 + this.ph[2]) * 1.8, -1, 1); }
  base(d) { return -this.t.slope * d + Math.sin(d / 31 + this.ph[3]) * 1.1 + Math.sin(d / 73 + this.ph[4]) * 2.2; }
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
  /* altura do terreno em (x, d); d = -z */
  H(x, d) {
    const lat = x - this.C(d), al = Math.abs(lat), out = Math.max(0, al - HALF), sg = lat < 0 ? -1 : 1;
    let h = this.base(d) + this.feat(d) * (1 - sstep(HALF, HALF + 1.3, al));
    // curva inclinada (berma) e leve concavidade
    const bend = (this.C(d + 3) - 2 * this.C(d) + this.C(d - 3)) / 9;
    h += clamp(-bend * sg * 28, 0, .9) * sstep(.9, HALF + .3, al) * (1 - sstep(HALF + .6, HALF + 3, al));
    h += .035 * al * al * (al < HALF ? 1 : 0) + (al >= HALF ? .2 * (1 - sstep(0, 5, out)) : 0);
    if (out > 0) {
      const e = sstep(0, 9, out), s = this.side(d) * sg, far = Math.min(out, 130);
      h += s * (.10 * far + .30 * Math.max(0, far - 3) * sstep(3, 26, far));
      h += e * (fbm(x * .045 + 90, d * .045 + this.t.seed, 4) - .46) * (4 + far * .11);
      h += sstep(0, 1.5, out) * (vnoise(x * .9, d * .9) - .4) * .28;
    } else h += (vnoise(x * 1.7, d * 1.7) - .5) * .045;
    return h;
  }
}

/* ---------- Texturas ---------- */
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c, srgb = true, rep = true) { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }
/* fn(u,v) -> [r,g,b,altura]; devolve cor + normais */
function material2(n, strength, fn) {
  const c = canvas(n, n), g = c.getContext('2d'), im = g.createImageData(n, n), H = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = fn(x / n, y / n), i = y * n + x; im.data[i * 4] = o[0]; im.data[i * 4 + 1] = o[1]; im.data[i * 4 + 2] = o[2]; im.data[i * 4 + 3] = 255; H[i] = o[3]; }
  g.putImageData(im, 0, 0);
  const c2 = canvas(n, n), g2 = c2.getContext('2d'), im2 = g2.createImageData(n, n), q = (x, y) => H[((y + n) % n) * n + (x + n) % n];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (q(x - 1, y) - q(x + 1, y)) * strength, dy = (q(x, y - 1) - q(x, y + 1)) * strength, l = 1 / Math.hypot(dx, dy, 1), i = (y * n + x) * 4;
    im2.data[i] = 127.5 + dx * l * 127.5; im2.data[i + 1] = 127.5 + dy * l * 127.5; im2.data[i + 2] = 127.5 + l * 127.5; im2.data[i + 3] = 255;
  }
  g2.putImageData(im2, 0, 0);
  return { map: tex(c), nor: tex(c2, false) };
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
  for (let i = 0; i < 330; i++) { const a = r() * TAU, q = Math.sqrt(r()) * 108, k = .55 + r() * .75; g.save(); g.translate(128 + Math.cos(a) * q, 128 + Math.sin(a) * q); g.rotate(r() * TAU); g.fillStyle = `rgb(${84 * k | 0},${116 * k | 0},${44 * k | 0})`; g.beginPath(); g.ellipse(0, 0, 15, 6.5, 0, 0, TAU); g.fill(); g.strokeStyle = 'rgba(30,45,15,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-14, 0); g.lineTo(14, 0); g.stroke(); g.restore(); }
  T.leaf = tex(c, true, false);
  // capim
  c = canvas(256, 256); g = c.getContext('2d'); r = rng(15);
  for (let i = 0; i < 74; i++) { const x = 40 + r() * 176, h = 90 + r() * 155, b = (r() - .5) * 110, k = .62 + r() * .55, dry = r() < .28; g.fillStyle = dry ? `rgb(${172 * k | 0},${152 * k | 0},${88 * k | 0})` : `rgb(${108 * k | 0},${132 * k | 0},${54 * k | 0})`; g.beginPath(); g.moveTo(x - 4, 256); g.quadraticCurveTo(x + b * .2 - 2, 256 - h * .6, x + b, 256 - h); g.quadraticCurveTo(x + b * .2 + 4, 256 - h * .6, x + 4, 256); g.fill(); }
  T.tuft = tex(c, true, false);
  // samambaia
  c = canvas(128, 256); g = c.getContext('2d'); r = rng(16); g.strokeStyle = '#56682f'; g.lineWidth = 4; g.beginPath(); g.moveTo(64, 256); g.lineTo(64, 8); g.stroke();
  for (let i = 0; i < 30; i++) for (const s of [-1, 1]) { const y = 236 - i * 7.6, L = 58 * Math.sin(Math.PI * (.18 + i / 30 * .8)), k = .7 + r() * .45; g.fillStyle = `rgb(${84 * k | 0},${122 * k | 0},${46 * k | 0})`; g.beginPath(); g.moveTo(64, y); g.quadraticCurveTo(64 + s * L * .5, y - 13, 64 + s * L, y - 13); g.quadraticCurveTo(64 + s * L * .5, y + 2, 64, y + 5); g.fill(); }
  T.fern = tex(c, true, false);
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
    this.makeSky(); this.makeMaterials(); this.makeInstances(); this.chunks = new Map();
  }
  makeSky() {
    this.skyU = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, sun: { value: new THREE.Vector3() } };
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.skyU,
      vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=p.xyww; }',
      fragmentShader: `varying vec3 vD; uniform vec3 top,hor,sunC,sun;
        float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<6;i++){s+=a*n(p);p=p*2.03+7.1;a*=.5;}return s;}
        void main(){ vec3 d=normalize(vD); float y=max(d.y,0.); float sd=max(dot(d,sun),0.);
          vec3 c=mix(hor,top,pow(y,.48)); c+=sunC*(pow(sd,5.)*.16+pow(sd,60.)*.3);
          vec2 q=d.xz/(d.y+.14)*1.15; float a=fb(q+3.7), b=fb(q+sun.xz*.16+3.7);
          float cov=smoothstep(.5,.78,a)*smoothstep(.0,.16,d.y); float lit=clamp(.72+(a-b)*3.2,.35,1.25);
          vec3 cc=mix(hor*.72,vec3(1.)*.55+sunC*.5,lit*.85); cc+=sunC*pow(sd,12.)*.35; c=mix(c,cc,cov*.88);
          c+=sunC*smoothstep(.9994,.9998,sd)*12.; gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 24), m); this.sky.frustumCulled = false; this.sky.renderOrder = -1; this.scene.add(this.sky);
  }
  makeMaterials() {
    const T = this.T, M = this.M = {}; this.grassU = { value: new THREE.Color() };
    M.ground = new THREE.MeshStandardMaterial({ roughness: .96, metalness: 0 });
    M.ground.onBeforeCompile = s => {
      Object.assign(s.uniforms, { tD: { value: T.dirt.map }, tG: { value: T.grass.map }, tR: { value: T.rock.map }, nD: { value: T.dirt.nor }, nG: { value: T.grass.nor }, nR: { value: T.rock.nor }, uGr: this.grassU });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float lat; varying float vLat; varying vec3 vWp, vWn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLat=lat; vWp=(modelMatrix*vec4(position,1.)).xyz; vWn=normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLat; varying vec3 vWp, vWn; uniform sampler2D tD,tG,tR,nD,nG,nR; uniform vec3 uGr; float kD,kR; vec2 uvA;')
        .replace('#include <map_fragment>', `
          uvA=vWp.xz; float mac=texture2D(tG,uvA*.013).g; float mid=texture2D(tD,uvA*.09).g; float al=abs(vLat);
          kD=1.-smoothstep(${(HALF - .5).toFixed(1)},${(HALF + 1.1).toFixed(1)},al+(mid-.32)*4.2+(mac-.3)*1.5);
          kR=smoothstep(.86,.74,vWn.y+(mid-.3)*.35)*(1.-kD);
          vec3 dc=texture2D(tD,uvA*.42).rgb*mix(.75,1.3,texture2D(tD,uvA*.083).g*2.2);
          float wob=(mid-.35)*.9; float rut=exp(-pow((al-.42+wob*.5)*4.2,2.)); dc*=1.-.26*rut; dc=mix(dc,dc*vec3(1.13,1.08,1.),smoothstep(1.7,.5,al)*.8);
          vec3 gc=texture2D(tG,uvA*.33).rgb*mix(.7,1.35,texture2D(tG,uvA*.05).g*2.); gc*=uGr*2.; gc=mix(gc,dc*.72,smoothstep(.36,.62,mid+mac*.4)*.55);
          vec3 rc=texture2D(tR,(abs(vWn.x)>abs(vWn.z)?vWp.zy:vWp.xy)*.16).rgb;
          diffuseColor.rgb=mix(mix(gc,dc,kD),rc,kR); diffuseColor.rgb*=mix(.72,1.,smoothstep(.0,.5,abs(al-${(HALF + .5).toFixed(1)})));`)
        .replace('#include <normal_fragment_maps>', `
          { vec2 a=mix(texture2D(nG,uvA*.33).xy,texture2D(nD,uvA*.42).xy,kD); a=mix(a,texture2D(nR,vWp.xz*.16).xy,kR)*2.-1.; float f=exp(-length(vViewPosition)*.03)*1.15;
            normal=normalize(normal+(viewMatrix*vec4(a.x*f,0.,-a.y*f,0.)).xyz); }`);
    };
    const wind = (m, amp, keep) => { m.onBeforeCompile = s => { s.uniforms.uT = windU; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', `#include <begin_vertex>\n#ifdef USE_INSTANCING\n{float ph=instanceMatrix[3].x*.7+instanceMatrix[3].z*.4; float w=${amp}*position.y; transformed.x+=(sin(uT*1.9+ph)+.5*sin(uT*4.3+ph*2.+position.x))*w; transformed.z+=cos(uT*1.6+ph)*w*.6;}\n#endif`);
      if (keep) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*.16;'); }; m.customProgramCacheKey = () => 'w' + amp + keep; return m; };
    const fol = (map, amp) => wind(new THREE.MeshStandardMaterial({ map, alphaTest: .42, side: THREE.DoubleSide, roughness: .85 }), amp, true);
    M.pine = fol(T.pine, '.008'); M.leaf = fol(T.leaf, '.012'); M.tuft = fol(T.tuft, '.09'); M.fern = fol(T.fern, '.05');
    M.bark = new THREE.MeshStandardMaterial({ map: T.bark.map, normalMap: T.bark.nor, roughness: .95 });
    M.rock = new THREE.MeshStandardMaterial({ map: T.rock.map, normalMap: T.rock.nor, normalScale: new THREE.Vector2(1.3, 1.3), roughness: .9, vertexColors: true });
    M.wood = new THREE.MeshStandardMaterial({ map: T.wood.map, normalMap: T.wood.nor, roughness: .8 });
    M.dark = new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: .6 });
  }
  makeInstances() {
    const r = rng(77), M = this.M; this.inst = {};
    const add = (name, geo, mat, per, cast) => { const m = new THREE.InstancedMesh(geo, mat, per * NCH); m.frustumCulled = false; m.castShadow = cast; m.receiveShadow = true; m.count = per * NCH; const z = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < m.count; i++) m.setMatrixAt(i, z); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.root.add(m); (this.inst[name] = this.inst[name] || { per, ms: [] }).ms.push(m); };
    // pinheiro
    let gs = []; const L = 13;
    for (let i = 0; i < L; i++) { const t = i / (L - 1), y = 1.7 + t * 8.1, len = lerp(2.75, .55, Math.pow(t, .85)), k = Math.round(lerp(8, 4, t)); for (let j = 0; j < k; j++) { const g = card(len * .95, len * (.85 + r() * .3), len * .3); g.rotateX(-(1.72 - t * .75) + (r() - .5) * .22); g.rotateY(j / k * TAU + i * 1.9 + r() * .4); g.translate(0, y + (r() - .5) * .3, 0); gs.push(g); } }
    gs.push(card(.8, 1.3).translate(0, 9.3, 0), card(.8, 1.3).rotateY(1.57).translate(0, 9.3, 0));
    let g = mergeGeos(gs); radialNormals(g, 4.6, .35); add('pine', g, M.pine, 26, true);
    add('pine', new THREE.CylinderGeometry(.05, .24, 10, 7, 1).translate(0, 4.6, 0), M.bark, 26, true);
    // árvore de folhas largas
    gs = []; for (let i = 0; i < 64; i++) { const a = r() * TAU, u = r() * 1.7 - .7, q = Math.sqrt(1 - Math.min(1, u * u)), R = .7 + r() * .35, s = 1.7 + r() * 1.1; const c = new THREE.PlaneGeometry(s, s); c.rotateX((r() - .5) * 2.4); c.rotateY(r() * TAU); c.translate(Math.cos(a) * q * 2.1 * R, 5.2 + u * 1.9 * R, Math.sin(a) * q * 2.1 * R); gs.push(c); }
    g = mergeGeos(gs); radialNormals(g, 5, 1); add('tree', g, M.leaf, 10, true);
    gs = [new THREE.CylinderGeometry(.13, .27, 4.8, 7).translate(0, 2.1, 0)]; for (let i = 0; i < 5; i++) gs.push(new THREE.CylinderGeometry(.03, .09, 2.4, 5).translate(0, 1.2, 0).rotateZ(.75).rotateY(i * 1.3).translate(0, 3.4 + i * .16, 0)); add('tree', mergeGeos(gs), M.bark, 10, true);
    // arbusto
    gs = []; for (let i = 0; i < 16; i++) { const c = new THREE.PlaneGeometry(.95, .95), a = r() * TAU, q = r() * .55; c.rotateX((r() - .5) * 1.8); c.rotateY(r() * TAU); c.translate(Math.cos(a) * q, .3 + r() * .5, Math.sin(a) * q); gs.push(c); }
    g = mergeGeos(gs); radialNormals(g, .2, 1); add('bush', g, M.leaf, 40, true);
    // capim e samambaia
    gs = []; for (let i = 0; i < 3; i++) gs.push(card(.75, .55, .08).rotateY(i * 1.05)); g = mergeGeos(gs); radialNormals(g, -2, 1); add('tuft', g, M.tuft, 620, false);
    gs = []; for (let i = 0; i < 7; i++) gs.push(card(.3, .8, -.35).rotateX(.75 + r() * .3).rotateY(i / 7 * TAU + r() * .3)); g = mergeGeos(gs); radialNormals(g, -.6, 1); add('fern', g, M.fern, 50, false);
    // pedras
    [['rockA', 30, 3], ['rockB', 26, 8]].forEach(([n, per, sd]) => {
      const ge = new THREE.IcosahedronGeometry(1, 2), p = ge.attributes.position, uv = ge.attributes.uv, col = new Float32Array(p.count * 3), v = new THREE.Vector3(), q = rng(sd), planes = []; for (let i = 0; i < 13; i++) planes.push([new THREE.Vector3(q() - .5, q() - .5, q() - .5).normalize(), .58 + q() * .3]);
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); for (const [pn, pd] of planes) { const e = v.dot(pn) - pd; if (e > 0) v.addScaledVector(pn, -e * .93); } v.multiplyScalar(1 + (fbm(v.x * 3 + v.z * 2 + 20, v.y * 3 + 20, 3) - .5) * .16); v.y *= .72; p.setXYZ(i, v.x, v.y, v.z); uv.setXY(i, v.x * .5 + v.z * .35, v.y * .6 + v.z * .4); }
      ge.computeVertexNormals(); const nn = ge.attributes.normal; // suaviza normais entre vértices iguais
      const map = new Map(); for (let i = 0; i < p.count; i++) { const k = (p.getX(i) * 500 | 0) + ',' + (p.getY(i) * 500 | 0) + ',' + (p.getZ(i) * 500 | 0); let a = map.get(k); if (!a) map.set(k, a = [0, 0, 0, []]); a[0] += nn.getX(i); a[1] += nn.getY(i); a[2] += nn.getZ(i); a[3].push(i); }
      map.forEach(a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; a[3].forEach(i => nn.setXYZ(i, a[0] / l, a[1] / l, a[2] / l)); });
      for (let i = 0; i < p.count; i++) { const m = sstep(.55, .95, nn.getY(i)) * sstep(.4, .6, fbm(p.getX(i) * 3 + 9, p.getZ(i) * 3 + 9, 3)), b = .62 + .38 * sstep(-.5, .2, p.getY(i)); col[i * 3] = lerp(.95, .42, m) * b; col[i * 3 + 1] = lerp(.92, .5, m) * b; col[i * 3 + 2] = lerp(.86, .22, m) * b; }
      ge.setAttribute('color', new THREE.BufferAttribute(col, 3)); add(n, ge, M.rock, per, n === 'rockA');
    });
  }
  load(track) {
    this.chunks.forEach((c, i) => this.drop(i)); this.course = new Course(track); const t = track;
    const sd = this.sunDir = new THREE.Vector3(...t.sun).normalize(); this.skyU.top.value.set(t.top); this.skyU.hor.value.set(t.hor); this.skyU.sunC.value.set(t.sunCol); this.skyU.sun.value.copy(sd);
    this.sun.color.set(t.sunCol); this.sun.intensity = t.sunI; this.grassU.value.set(t.grass);
    const haze = new THREE.Color(t.hor); this.scene.fog = new THREE.FogExp2(haze, .0046);
    const pm = new THREE.PMREMGenerator(this.renderer), es = new THREE.Scene(), sk = this.sky.clone(); es.add(sk); const gnd = new THREE.Mesh(new THREE.CircleGeometry(90, 24).rotateX(-Math.PI / 2).translate(0, -8, 0), new THREE.MeshBasicMaterial({ color: 0x4c4630 })); es.add(gnd);
    if (this.env) this.env.dispose(); this.env = pm.fromScene(es, .02).texture; this.scene.environment = this.env; pm.dispose();
    this.makeMountains(haze); this.makeProps();
    const c0 = -1; for (let i = c0; i < c0 + NCH; i++) this.build(i);
  }
  makeMountains(haze) {
    if (this.mt) { this.scene.remove(this.mt); this.mt.geometry.dispose(); }
    const NA = 260, NR = 34, P = [], I = [], s = this.course.t.seed;
    for (let j = 0; j <= NR; j++) { const t = j / NR, R = 210 + 2300 * t * t; for (let i = 0; i <= NA; i++) { const a = i / NA * TAU, x = Math.cos(a) * R, z = Math.sin(a) * R; let rg = 0, am = 1, f = 1 / 520; for (let o = 0; o < 6; o++) { rg += am * (1 - Math.abs(vnoise(x * f + 50 + s, z * f + 50) * 2 - 1)); am *= .48; f *= 2.1; } P.push(x, -95 + 520 * sstep(.12, .95, t) * Math.pow(rg / 1.7, 2.1), z); } }
    for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i, b = a + NA + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
    const n = g.attributes.normal, C = new Float32Array(P.length), sd = this.sunDir, sc = new THREE.Color(this.course.t.sunCol), c = new THREE.Color(), forest = new THREE.Color(0x2c3d1e), rock = new THREE.Color(0x6d665c);
    for (let i = 0; i < n.count; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], ny = n.getY(i), l = Math.max(0, n.getX(i) * sd.x + ny * sd.y + n.getZ(i) * sd.z); c.copy(forest).lerp(rock, clamp(sstep(.86, .66, ny) + sstep(150, 300, y) * .7, 0, 1)); const v = .8 + .5 * vnoise(x * .05 + 500, z * .05 + 500); c.r *= v * (.3 + 1.5 * l * sc.r); c.g *= v * (.34 + 1.5 * l * sc.g); c.b *= v * (.44 + 1.5 * l * sc.b); const D = Math.hypot(x, z); c.lerp(haze, clamp((1 - Math.exp(-D * .0008)) + (1 - sstep(-95, 40, y)) * .34, 0, .97)); C.set([c.r, c.g, c.b], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(C, 3)); this.mt = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide })); this.mt.frustumCulled = false; this.scene.add(this.mt);
  }
  makeProps() {
    if (this.props) this.root.remove(this.props); const G = this.props = new THREE.Group(), C = this.course; this.root.add(G);
    for (const [d, txt, col] of [[4, 'LARGADA', '#d8401f'], [C.len, 'CHEGADA', '#16181b']]) {
      const c = canvas(1024, 160), g = c.getContext('2d'); g.fillStyle = col; g.fillRect(0, 0, 1024, 160); if (d > 10) for (let i = 0; i < 64; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#fff' : '#111'; g.fillRect(i * 16, j ? 144 : 0, 16, 16); }
      g.fillStyle = '#fff'; g.font = 'italic 900 100px "Arial Narrow",Roboto,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 512, 84);
      const A = new THREE.Group(), x = C.C(d), y = C.H(x, d); A.position.set(x, y, -d); A.rotation.y = -C.yaw(d);
      const b = new THREE.Mesh(new THREE.BoxGeometry(7.4, 1.1, .12), new THREE.MeshStandardMaterial({ map: tex(c, true, false), roughness: .7 })); b.position.y = 3.9; b.castShadow = true; A.add(b);
      for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, 5.4, 10), this.M.dark); p.position.set(s * 3.6, 2, 0); p.castShadow = true; A.add(p); } G.add(A);
    }
  }
  drop(i) { const c = this.chunks.get(i); if (!c) return; this.root.remove(c.g); c.g.traverse(m => { if (m.isMesh) m.geometry.dispose(); }); this.chunks.delete(i); }
  build(ci) {
    const C = this.course, grp = new THREE.Group(), d0 = ci * CH, nr = CH * 2, nc = LATS.length, P = new Float32Array((nr + 3) * nc * 3), ox = C.C(d0), oy = C.base(d0);
    for (let r = -1; r <= nr + 1; r++) { const d = d0 + r * .5, cx = C.C(d); for (let c = 0; c < nc; c++) { const i = ((r + 1) * nc + c) * 3, x = cx + LATS[c]; P[i] = x - ox; P[i + 1] = C.H(x, d) - oy; P[i + 2] = -r * .5; } }
    const n = (nr + 1) * nc, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), lat = new Float32Array(n), idx = new Uint16Array(nr * (nc - 1) * 6);
    const at = (r, c, k) => P[((r + 1) * nc + c) * 3 + k];
    for (let r = 0; r <= nr; r++) for (let c = 0; c < nc; c++) {
      const i = r * nc + c, a = Math.max(0, c - 1), b = Math.min(nc - 1, c + 1); for (let k = 0; k < 3; k++) pos[i * 3 + k] = at(r, c, k); lat[i] = LATS[c];
      const ux = at(r, b, 0) - at(r, a, 0), uy = at(r, b, 1) - at(r, a, 1), sx = uy / ux, vx = at(r + 1, c, 0) - at(r - 1, c, 0), vy = at(r + 1, c, 1) - at(r - 1, c, 1), sd = vy - sx * vx, l = 1 / Math.hypot(sx, 1, sd);
      nor[i * 3] = -sx * l; nor[i * 3 + 1] = l; nor[i * 3 + 2] = sd * l;
    }
    let q = 0; for (let r = 0; r < nr; r++) for (let c = 0; c < nc - 1; c++) { const a = r * nc + c, b = a + nc; idx[q++] = a; idx[q++] = a + 1; idx[q++] = b; idx[q++] = b; idx[q++] = a + 1; idx[q++] = b + 1; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('lat', new THREE.BufferAttribute(lat, 1)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    const m = new THREE.Mesh(g, this.M.ground); m.receiveShadow = true; m.position.set(ox, oy, -d0); grp.add(m);
    const chunk = { g: grp, col: [] }; this.features(ci, chunk); this.plant(ci, chunk); this.root.add(grp); this.chunks.set(ci, chunk);
  }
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
      if (f.type !== 'roller') for (const s of [-1, 1]) { const dd = f.d - (f.type === 'log' ? 6 : 1), x = C.C(dd) + s * (HALF + .55), y = C.H(x, dd); const p = new THREE.Mesh(new THREE.CylinderGeometry(.025, .03, 1.7, 6), this.M.wood); p.position.set(x, y + .7, -dd); tmp.add(p); box(.5, .3, .015, x + .26, y + 1.35, -dd, .3, 0, this.flagM || (this.flagM = new THREE.MeshStandardMaterial({ color: 0xe0451e, roughness: .8, side: THREE.DoubleSide }))); }
    }
    if (tmp.children.length) ch.g.add(bake(tmp));
  }
  plant(ci, ch) {
    const C = this.course, r = rng(C.t.seed * 1000 + ci + 50), slot = ((ci % NCH) + NCH) % NCH, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), col = new THREE.Color();
    const put = (name, i, x, y, z, s, ry, sy = 1, tilt = 0) => { const o = this.inst[name]; E.set(tilt, ry, tilt * .6); Q.setFromEuler(E); M.compose(V.set(x, y, z), Q, S.set(s, s * sy, s)); for (const m of o.ms) { m.setMatrixAt(slot * o.per + i, M); if (name !== 'rockA' && name !== 'rockB') m.setColorAt(slot * o.per + i, col.setHSL(.2 + r() * .06, .12, .72 + r() * .28)); } };
    const spot = (min, max, pw) => { const d = (ci + r()) * CH, s = r() < .5 ? -1 : 1, o = HALF + min + Math.pow(r(), pw) * (max - min), x = C.C(d) + s * o; return [x, C.H(x, d), d, o - HALF]; };
    const each = (name, fn) => { const o = this.inst[name]; for (let i = 0; i < o.per; i++) fn(i); for (const m of o.ms) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } };
    each('pine', i => { const [x, y, d, o] = spot(3.2, 95, 1.5), s = .65 + r() * .85; put('pine', i, x, y - .2, -d, s, r() * TAU, .95 + r() * .3, (r() - .5) * .06); if (o < 14) ch.col.push([x, d, .3 * s, 9]); });
    each('tree', i => { const [x, y, d, o] = spot(3.6, 50, 1.4), s = .75 + r() * .7; put('tree', i, x, y - .2, -d, s, r() * TAU, .9 + r() * .3, (r() - .5) * .1); if (o < 14) ch.col.push([x, d, .3 * s, 9]); });
    each('bush', i => { const [x, y, d] = spot(1.3, 30, 1.8); put('bush', i, x, y - .1, -d, .6 + r() * 1, r() * TAU, .7 + r() * .5); });
    each('fern', i => { const [x, y, d] = spot(.8, 16, 1.7); put('fern', i, x, y, -d, .6 + r() * .7, r() * TAU); });
    each('tuft', i => { const [x, y, d] = spot(.25, 24, 2.1); put('tuft', i, x, y - .03, -d, .5 + r() * .8, r() * TAU, .7 + r() * .7); });
    for (const n of ['rockA', 'rockB']) each(n, i => {
      if (i < 9) { const d = (ci + r()) * CH, x = C.C(d) + (r() - .5) * 2 * (HALF + .5), s = .04 + r() * .075; put(n, i, x, C.H(x, d), -d, s, r() * TAU, .8); return; } // pedriscos na trilha
      const [x, y, d, o] = spot(i < 20 ? .5 : 5, i < 20 ? 5 : 50, 1.6); let s = i < 20 ? .12 + r() * r() * .75 : .4 + r() * r() * 2.6; s = Math.min(s, .12 + o * .3); put(n, i, x, y - s * .12, -d, s, r() * TAU, .7 + r() * .6, (r() - .5) * .5); if (o < 14 && s > .4) ch.col.push([x, d, s * .65, s * .6]);
    });
  }
  update(d, x, y, budget = 1) {
    const ci = Math.floor(d / CH) - 1; this.chunks.forEach((c, i) => { if (i < ci || i >= ci + NCH) this.drop(i); });
    for (let i = ci; i < ci + NCH && budget > 0; i++) if (!this.chunks.has(i)) { this.build(i); budget--; }
    if (this.mt) this.mt.position.set(x, y, -d);
    const k = 48 / 2048, sx = Math.round(x / k) * k, sz = Math.round(-(d + 7) / k) * k; this.sun.target.position.set(sx, y, sz); this.sun.position.copy(this.sun.target.position).addScaledVector(this.sunDir, 75);
  }
  /* modo leve: só pinheiros, bike e ciclista projetam sombra */
  lite(on) { for (const n of ['tree', 'bush', 'rockA']) for (const m of this.inst[n].ms) m.castShadow = !on; }
  hit(x, d, y, rad) { const c = Math.floor(d / CH); for (const i of [c - 1, c, c + 1]) { const ch = this.chunks.get(i); if (!ch) continue; for (const o of ch.col) { const dx = x - o[0], dd = d - o[1], R = o[2] + rad; if (dx * dx + dd * dd < R * R && y < this.course.H(o[0], o[1]) + o[3]) return [dx, dd, o]; } } return null; }
}
