/* Lugares reais: Parque Ipanema (Ipatinga) e Pico da Ibituruna (Governador Valadares). Pontos marcantes, paisagem ao longe e o que se mexe. */
'use strict';
const RAIL = 10, STREAM = 22; // distância lateral da ferrovia e do ribeirão até o eixo da ciclovia
TRACKS.push(
  { id: 'ipanema', name: 'Parque Ipanema', info: 'Ipatinga: lago, ipês e maria-fumaça', seed: 61, len: 1300, slope: .026, curve: .8, gap: [48, 70], kinds: ['roller', 'kicker', 'table', 'roller', 'kicker', 'log'], size: .8, place: 'parque', pave: 1, relief: .1, wave: .3, lakes: [300], lakeSide: -1, water: 1, rail: 1, fog: .0026, flora: { pine: 'palm' },
    pads: [{ id: 'letreiro', d: 62, o: -9, r: 5 }, { id: 'estacao', d: 560, o: 15.4, r: 7 }, { id: 'ciencia', d: 720, o: -17, r: 11 }, { id: 'anfi', d: 930, o: -24, r: 15 }],
    sun: [-.5, .66, -.56], sunCol: 0xfff2dc, sunI: 3.6, top: 0x2b70c0, hor: 0xbdd6e6, grass: 0x86ad48, exp: 1, vol: .3, wet: .3, sh: [.45, .52, .56], hi: [.57, .52, .43] },
  { id: 'ibituruna', name: 'Pico da Ibituruna', info: 'Valadares: pedra negra e voo livre', seed: 73, len: 1800, slope: .175, curve: 1, gap: [48, 74], kinds: ['kicker', 'roller', 'table', 'drop', 'log', 'kicker', 'double'], size: 1.05, place: 'pico', ridge: 1, dark: 1, bald: [120, 620], fog: .0021, flora: { pine: 'tree' },
    pads: [{ id: 'santa', d: 52, o: -14, r: 8 }, { id: 'torre', d: 92, o: -25, r: 6 }, { id: 'rampa', d: 128, o: 11, r: 6.5 }],
    sun: [.5, .4, -.77], sunCol: 0xffe2b8, sunI: 3.6, top: 0x2f66ad, hor: 0xb3c8d8, grass: 0xa08a48, exp: 1, vol: .24, wet: .34, sh: [.43, .51, .58], hi: [.6, .52, .4] });

Object.assign(World.prototype, {
  /* material liso, reaproveitado por cor */
  tint(color, rough = .8, metal = 0, glow = 0) { const k = [color, rough, metal, glow].join(), C = this.tints || (this.tints = new Map()); if (!C.has(k)) { const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, side: THREE.DoubleSide }); if (glow) { m.emissive.set(color); m.emissiveIntensity = glow; } m.userData.simple = true; C.set(k, m); } return C.get(k); },
  /* material do que está longe: luz simples e névoa pela distância */
  farMat(o = {}) { const t = this.course.t; return new THREE.ShaderMaterial({ vertexColors: !!o.vc, side: o.side || THREE.FrontSide, fog: false, defines: { ...(o.map ? { MP: 1 } : {}), ...(o.win ? { WN: 1 } : {}) }, uniforms: { map: { value: o.map || null }, hz: { value: new THREE.Color(t.hor) }, kH: { value: o.haze || .00036 }, sun: { value: this.sunDir }, sc: { value: new THREE.Color(t.sunCol) } },
    vertexShader: `varying vec3 vW,vN,vK; varying vec2 vU; void main(){ vec4 p=vec4(position,1.); vec3 n=normal; vK=vec3(1.);
      #ifdef USE_COLOR
      vK=color;
      #endif
      #ifdef USE_INSTANCING
      p=instanceMatrix*p; n=mat3(instanceMatrix)*n;
      #ifdef USE_INSTANCING_COLOR
      vK*=instanceColor;
      #endif
      #endif
      vU=uv; p=modelMatrix*p; vW=p.xyz; vN=normalize(mat3(modelMatrix)*n); gl_Position=projectionMatrix*viewMatrix*p; }`,
    fragmentShader: `varying vec3 vW,vN,vK; varying vec2 vU; uniform sampler2D map; uniform vec3 hz,sun,sc; uniform float kH; void main(){ vec3 c=vK, n=normalize(vN)*(gl_FrontFacing?1.:-1.); float D=distance(vW,cameraPosition);
      #ifdef MP
      c*=texture2D(map,vU).rgb;
      #endif
      #ifdef WN
      if(abs(n.y)<.5){ float w=step(.38,fract(vW.y/3.1))*step(.35,fract((vW.x+vW.z)/2.7)); c*=mix(1.-.45*w,.8,smoothstep(150.,600.,D)); }
      #endif
      c*=vec3(.42,.47,.54)+sc*max(dot(n,sun),0.)*1.15; gl_FragColor=vec4(mix(c,hz,min(.95,1.-exp(-D*kH))),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }); },
  /* serras do horizonte, em anel fixo */
  hills(R0, R1, base, amp, cor, seed) { const NA = 200, NR = 14, P = [], I = [], K = [], a = new THREE.Color(cor), b = new THREE.Color(0x6e6a58), c = new THREE.Color(); for (let j = 0; j <= NR; j++) { const t = j / NR, R = lerp(R0, R1, t); for (let i = 0; i <= NA; i++) { const q = (i % NA) / NA * TAU, x = Math.cos(q) * R, z = Math.sin(q) * R, h = fbm(x / 900 + 50 + seed, z / 900 + 50, 5); P.push(x, base + amp * sstep(0, .55, t) * Math.pow(h * 1.6, 2), z); c.copy(a).lerp(b, sstep(.5, .75, vnoise(x / 130 + 9, z / 130 + 9)) * .5); K.push(c.r, c.g, c.b); } } for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) { const q = j * (NA + 1) + i, r = q + NA + 1; I.push(q, q + 1, r, r, q + 1, r + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setIndex(I); g.computeVertexNormals(); return new THREE.Mesh(g, this.farMat({ vc: true, side: THREE.DoubleSide, haze: .00034 })); },
  /* prédios: um só desenho para a cidade toda */
  city(list, win, haze) { const g = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), m = new THREE.InstancedMesh(g, this.farMat({ win, haze }), list.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), U = new THREE.Vector3(0, 1, 0), c = new THREE.Color(); list.forEach(([x, y, z, w, h, l, a, k], i) => { m.setMatrixAt(i, M.compose(new THREE.Vector3(x, y, z), Q.setFromAxisAngle(U, a), new THREE.Vector3(w, h, l))); m.setColorAt(i, c.set(k)); }); m.frustumCulled = false; return m; },

  makeScape() {
    const C = this.course, t = C.t, G = new THREE.Group(), r = rng(t.seed + 900), WALL = [0xe9e2d4, 0xd9cdb8, 0xc9b79c, 0xe3d9c9, 0xb9c1c6, 0xd8b99a, 0xf1ede4, 0xa9b4bd], ROOF = [0xb5633f, 0xa8573a, 0xc47a52, 0x9a5136]; this.mv = [];
    const S = this.fast ? 1024 : 2048, cv = canvas(S, S), g = cv.getContext('2d'); g.lineJoin = g.lineCap = 'round';
    const map = () => { const m = tex(cv, true, false); m.anisotropy = this.fast ? 2 : 8; return m; };
    if (t.place === 'parque') {
      // a planície inteira acompanha a leve inclinação da ciclovia
      const W = 5200, k = S / W, X = x => (x + W / 2) * k, Z = z => (z + W / 2) * k, zc = -650; g.fillStyle = '#6f7f4a'; g.fillRect(0, 0, S, S);
      for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(${90 + r() * 70 | 0},${100 + r() * 50 | 0},${62 + r() * 40 | 0},.4)`; const q = 20 + r() * 90; g.fillRect(X((r() - .5) * W), Z((r() - .5) * W), q * k, q * k * (.5 + r())); }
      g.strokeStyle = '#8d8a84'; g.lineWidth = 9 * k; for (let a = -W / 2; a < W / 2; a += 95) { g.beginPath(); g.moveTo(X(a), 0); g.lineTo(X(a + 160), S); g.moveTo(0, Z(a)); g.lineTo(S, Z(a - 120)); g.stroke(); }
      g.fillStyle = '#66823c'; g.beginPath(); g.ellipse(X(0), Z(0), 300 * k, 1050 * k, 0, 0, TAU); g.fill();
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(W, W).rotateX(-Math.PI / 2), this.farMat({ map: map() })); pl.position.y = -2.2; G.add(pl);
      const L = []; for (let i = 0; i < 1500; i++) { const a = r() * TAU, q = r(), R = 330 + 1900 * q * q, x = Math.cos(a) * R * (.8 + .2 * r()), z = Math.sin(a) * (R + 650), tall = r() < .16; if (Math.abs(x) < 290 && Math.abs(z) < 1000) continue; if (Math.hypot(x + 400, z - 150) < 190) continue; const h = tall ? 18 + r() * 34 : 4 + r() * 7, w = tall ? 13 + r() * 8 : 9 + r() * 9; L.push([x, -2.5, z, w, h, w * (.7 + r() * .6), .1 + (r() < .5 ? 0 : 1.57), WALL[r() * 8 | 0]]); if (!tall) L.push([x, h - 2.6, z, w * 1.06, .9, w * .95, .1, ROOF[r() * 4 | 0]]); }
      // a siderúrgica no horizonte
      const ux = 900, uz = -1250; for (let i = 0; i < 16; i++) L.push([ux + (r() - .5) * 620, -2.5, uz + (r() - .5) * 240, 60 + r() * 90, 16 + r() * 22, 40 + r() * 30, .2, 0x8b9196]); const ch = []; for (let i = 0; i < 7; i++) { const x = ux - 260 + i * 85, z = uz + (r() - .5) * 90, h = 70 + r() * 45; L.push([x, 0, z, 6, h, 6, .4, i % 2 ? 0xb9b2a8 : 0xa8553c]); ch.push([x, h, z]); }
      G.add(this.city(L, true, .00055)); G.add(this.hills(1500, 2550, -8, 300, 0x4f6a34, 3));
      const sm = new THREE.SpriteMaterial({ map: this.T.puff, color: 0xdfe2e4, transparent: true, opacity: .4, depthWrite: false, fog: false }); for (const [x, h, z] of ch.slice(0, 4)) for (let j = 0; j < 4; j++) { const s = new THREE.Sprite(sm); s.scale.setScalar(26 + j * 20); s.position.set(x + j * 26, h + 10 + j * 14, z); G.add(s); }
      G.add(this.stadium()); G.rotation.x = -Math.atan(t.slope); // y = inclinação × z
      G.position.set(0, t.slope * zc, zc); return G;
    }
    /* Vale do Rio Doce visto de cima */
    const W = 8400, k = S / W, cx = 900, cz = -2100, X = x => (x - cx + W / 2) * k, Z = z => (z - cz + W / 2) * k, floor = this.floor = -t.slope * t.len - 260;
    g.fillStyle = '#7d8250'; g.fillRect(0, 0, S, S); for (let i = 0; i < 2600; i++) { const q = 60 + r() * 260, dry = r() < .45; g.fillStyle = dry ? `rgba(${150 + r() * 30 | 0},${138 + r() * 20 | 0},84,.34)` : `rgba(${66 + r() * 34 | 0},${88 + r() * 30 | 0},48,.38)`; g.beginPath(); g.ellipse(r() * S, r() * S, q * k, q * k * (.4 + r() * .6), r() * 3, 0, TAU); g.fill(); }
    // o rio passa entre o pico e a cidade
    const riv = x => -1750 - (x - 600) * .16 + Math.sin(x / 620) * 190 + Math.sin(x / 260 + 1) * 45, path = (w, c) => { g.strokeStyle = c; g.lineWidth = w * k; g.beginPath(); for (let x = cx - W / 2; x <= cx + W / 2; x += 40) g.lineTo(X(x), Z(riv(x))); g.stroke(); };
    path(330, '#5f7040'); path(236, '#a99870'); path(205, '#8d8f78'); path(130, '#9a9d88');
    const L = [], isl = [1050, riv(1050)]; const house = (x, z) => { const tall = r() < .06, h = tall ? 24 + r() * 42 : 5 + r() * 8, w = tall ? 16 + r() * 9 : 12 + r() * 14; L.push([x, floor, z, w, h, w * (.7 + r() * .6), -.16 + (r() < .5 ? 0 : 1.57), r() < .5 ? WALL[r() * 8 | 0] : tall ? 0xe6e2da : ROOF[r() * 4 | 0]]); };
    g.save(); g.translate(X(isl[0]), Z(isl[1])); g.rotate(-.16); g.fillStyle = '#62743f'; g.beginPath(); g.ellipse(0, 0, 420 * k, 78 * k, 0, 0, TAU); g.fill(); g.strokeStyle = '#b3aca0'; g.lineWidth = 7 * k; for (let q = -330; q < 340; q += 70) { const e = 66 * Math.sqrt(1 - (q / 420) ** 2) * k; g.beginPath(); g.moveTo(q * k, -e); g.lineTo(q * k, e); g.stroke(); } g.restore();
    g.fillStyle = '#a89e90'; for (let i = 0; i < 9000; i++) { const x = 200 + (r() + r() + r() - 1.5) * 2300 + 500, z = riv(x) - 190 - Math.pow(r(), 1.5) * 1500; if (vnoise(x / 260 + 30, z / 260 + 90) < .34) continue; const q = r(); g.fillStyle = q < .5 ? '#a9694a' : q < .75 ? '#c9c1b2' : q < .9 ? '#8f8a80' : '#5f7142'; const w = (14 + r() * 16) * k; g.fillRect(X(x), Z(z), w, w * (.7 + r() * .5)); if (i % (this.fast ? 14 : 6) === 0) house(x, z); }
    for (let i = 0; i < 90; i++) { const q = (r() - .5) * 740, e = 60 * Math.sqrt(1 - (q / 420) ** 2) * (r() * 2 - 1); house(isl[0] + q * .987 + e * .16, isl[1] - q * .16 + e); }
    g.strokeStyle = '#cfc8bb'; g.lineWidth = 15 * k; for (const x of [350, 1420]) { g.beginPath(); g.moveTo(X(x), Z(riv(x) + 330)); g.lineTo(X(x + 40), Z(riv(x) - 900)); g.stroke(); L.push([x + 5, floor + 5, riv(x), 15, 5, 260, -.04, 0xd8d2c6]); }
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(W, W).rotateX(-Math.PI / 2), this.farMat({ map: map(), haze: .00011 })); pl.position.set(cx, floor, cz); G.add(pl, this.city(L, false, .00011)); const hl = this.hills(3300, 4300, floor - 10, 420, 0x55663c, 8); hl.material.uniforms.kH.value = .0002; hl.position.set(cx, 0, cz); G.add(hl, this.mountain(floor)); this.gliders(G); return G;
  },
  /* corpo da montanha: malha simples por baixo da trilha detalhada, até o vale */
  mountain(floor) {
    const C = this.course, t = C.t, LX = [-1100, -800, -560, -400, -290, -210, -145, -105, -72, -46, -26, -12, 0, 12, 26, 46, 72, 105, 145, 210, 290, 400, 560, 800, 1100], P = [], K = [], I = [], D = []; for (let d = -700; d <= t.len + 900; d += 25) D.push(d);
    for (const d of D) for (const l of LX) { const e = clamp(d, -40, t.len + 40), x = C.C(d) + l, al = Math.abs(l), q = clamp(l, -145, 145); let y = C.H(C.C(e) + q, e) - C.feat(e) - 3 - Math.min(al, 145) * .07; y -= Math.max(0, al - 145) * .62 + Math.abs(d - e) * .55; y += (fbm(x / 130 + 40, d / 130 + 40, 4) - .5) * Math.min(90, Math.max(0, al - 120) * .4 + Math.abs(d - e) * .3); P.push(x, Math.max(floor - 14, y), -d); }
    const n = LX.length; for (let i = 0; i < D.length - 1; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = a + n; I.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); const N = g.attributes.normal, c = new THREE.Color(), mata = new THREE.Color(0x3c5226), seco = new THREE.Color(0x5c573a), pedra = new THREE.Color(0x3b3b3e);
    for (let i = 0; i < N.count; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], v = vnoise(x / 60 + 90, z / 60 + 300); c.copy(seco).lerp(mata, sstep(-20, -130, y + (v - .5) * 90)).lerp(pedra, sstep(.88, .72, N.getY(i) + (v - .5) * .22)); c.multiplyScalar(.8 + v * .4); K.push(c.r, c.g, c.b); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(N.count * 2), 2)); return new THREE.Mesh(g, this.farMat({ vc: true, haze: .0003, side: THREE.DoubleSide }));
  },
  /* parapentes voando sobre o vale */
  gliders(G) {
    const n = 9, P = [], I = [], seg = 12; for (let i = 0; i <= seg; i++) { const a = lerp(-1.05, 1.05, i / seg), w = 1.35 * Math.cos(a * .9) + .25; P.push(Math.sin(a) * 5.4, Math.cos(a) * 5.4 + 1.6, -w, Math.sin(a) * 5.2, Math.cos(a) * 5.2 + 1.45, w); } for (let i = 0; i < seg; i++) { const a = i * 2; I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    const c = new THREE.BufferGeometry(); c.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); c.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); c.setIndex(I); c.computeVertexNormals(); const li = []; for (const a of [-.95, -.5, .5, .95]) { const l = new THREE.CylinderGeometry(.018, .018, 6, 3).translate(0, 3, 0); l.rotateZ(-a * .83); li.push(l.toNonIndexed()); }
    const m = new THREE.InstancedMesh(mergeGeos([c, new THREE.BoxGeometry(.6, 1.1, .8), ...li]), this.farMat({ side: THREE.DoubleSide, haze: .0004 }), n), col = [0xe8421c, 0xf2b21a, 0x1f7fd1, 0xe9e9e4, 0xd6246e, 0x37a34a, 0xf07a1a, 0x6b3fb0, 0x19a7a0]; col.forEach((k, i) => m.setColorAt(i, new THREE.Color(k))); m.frustumCulled = false; G.add(m);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), one = new THREE.Vector3(1.25, 1.25, 1.25), V = new THREE.Vector3();
    this.mv.push(T => { for (let i = 0; i < n; i++) { const z0 = 190 + i * 185, R = 45 + (i * 37 % 60), w = 8.5 / R, a = T * w * (i % 2 ? 1 : -1) + i * 2.1; V.set(this.course.C(z0) + 85 + (i * 53 % 130) + Math.cos(a) * R, this.course.base(z0) + 16 + (i * 29 % 34) + Math.sin(T * .13 + i) * 7, -z0 + Math.sin(a) * R); E.set(0, -a + (i % 2 ? Math.PI : 0), (i % 2 ? 1 : -1) * .32, 'YXZ'); m.setMatrixAt(i, M.compose(V, Q.setFromEuler(E), one)); } m.instanceMatrix.needsUpdate = true; });
  },
  stadium() { const g = new THREE.Group(), con = 0xc9c6be, L = [], N = 36; const prof = [[74, 0], [80, 1.5], [104, 13], [107, 13], [107, -2]].map(p => new THREE.Vector2(p[0], p[1])); const bowl = new THREE.LatheGeometry(prof, 48); const K = new Float32Array(bowl.attributes.position.count * 3); for (let i = 0; i < K.length / 3; i++) { const c = new THREE.Color([0xd9d6cc, 0xc64b2c, 0xd9d6cc][(i / 5 | 0) % 3]); K.set([c.r, c.g, c.b], i * 3); } bowl.setAttribute('color', new THREE.BufferAttribute(K, 3)); const b = new THREE.Mesh(bowl, this.farMat({ vc: true, side: THREE.DoubleSide, haze: .0005 })); b.scale.set(.86, 1.25, 1.1); g.add(b);
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { L.push([x * 88, 0, z * 108, 1.6, 44, 1.6, 0, 0x9aa0a4], [x * 88, 42, z * 108, 12, 6, 1.4, x * z * .7, 0xeef0f0]); } g.add(this.city(L, false, .0005)); g.position.set(-400, -2, 150); return g; },

  /* ---------- Pontos marcantes ao lado da pista ---------- */
  marks(G) {
    const C = this.course, t = C.t, M = this.M; this.solids = []; if (!t.place) return; const w = (c, ...a) => this.tint(c, ...a), H = Math.PI / 2;
    const at = (x, y, d, ry, f) => { const g = new THREE.Group(); g.position.set(x, y, -d); g.rotation.y = ry; const box = (sx, sy, sz, px, py, pz, m, rx = 0, ry2 = 0, rz = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); b.position.set(px, py, pz); b.rotation.set(rx, ry2, rz); g.add(b); return b; }, cyl = (r0, r1, h, px, py, pz, m, n = 12) => { const b = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, n), m); b.position.set(px, py, pz); g.add(b); return b; }, add = (geo, m, px = 0, py = 0, pz = 0) => { const b = new THREE.Mesh(geo, m); b.position.set(px, py, pz); g.add(b); return b; }; f({ box, cyl, add, g }); const B = bake(Object.assign(new THREE.Group(), {}).add(g)); G.add(B); return B; };
    const pad = id => C.pads.find(p => p.id === id), solid = (x, d, r, h) => this.solids.push([x, d, r, h]);
    const label = (txt, W, Hh, bg, fg, font) => { const c = canvas(1024, Math.round(1024 * Hh / W)), g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; txt.forEach((s, i) => g.fillText(s, 512, c.height * (i + .5) / txt.length)); const m = new THREE.MeshStandardMaterial({ map: tex(c, true, false), roughness: .6 }); m.userData.own = true; return m; };
    if (t.place === 'pico') {
      let p = pad('santa'); const wh = w(0xf4f2ec, .55), cap = w(0xe9e4d8, .85), blue = w(0x9fc0dd, .6);
      // imagem de Nossa Senhora das Graças sobre a capela-pedestal
      at(p.x, p.y, p.d, .6, ({ box, cyl, add }) => {
        box(9, .5, 9, 0, .1, 0, w(0x8d8a84, .95)); box(5.4, 4.4, 5.4, 0, 2.4, 0, cap); box(6, .35, 6, 0, 4.75, 0, wh); box(4, .8, 4, 0, 5.3, 0, cap); box(1.5, 2.6, .1, 0, 1.6, 2.72, w(0x4a3524, .7)); for (const s of [-1, 1]) box(.7, 1.5, .1, s * 1.8, 2.6, 2.72, w(0x32465c, .3)); box(.16, 1, .1, 0, 3.8, 2.76, wh); box(.6, .16, .1, 0, 3.95, 2.76, wh);
        const robe = [[1.15, 0], [1.2, .4], [.98, 1.6], [.82, 3], [.86, 3.9], [.74, 4.7], [.42, 5.2], [.3, 5.4]].map(q => new THREE.Vector2(...q)); add(new THREE.LatheGeometry(robe, 20), wh, 0, 5.7, 0);
        const veil = [[1.32, .5], [1.12, 2], [1.04, 3.8], [.9, 4.8], [.56, 5.5], [.5, 6.05], [.3, 6.4], [0, 6.52]].map(q => new THREE.Vector2(...q)); add(new THREE.LatheGeometry(veil, 18, Math.PI * .3, Math.PI * 1.4), blue, 0, 5.7, 0); add(new THREE.SphereGeometry(.4, 16, 12).scale(.9, 1.15, .95), w(0xf0dcc8, .6), 0, 11.65, .06);
        for (const s of [-1, 1]) { const a = cyl(.17, .3, 2.3, s * 1.12, 9.35, .5, wh); a.rotation.set(-.5, 0, s * .62); add(new THREE.SphereGeometry(.2, 10, 8), w(0xf0dcc8, .6), s * 1.78, 8.42, 1.02); }
      }); solid(p.x, p.d, 3.6, 12);
      p = pad('torre'); at(p.x, p.y, p.d, .3, ({ box, cyl }) => { const red = w(0xc8371f, .6), Ht = 42, W0 = 3.2; const wd = y => lerp(W0, .5, y / Ht); for (let k = 0; k < 14; k++) { const y = k * 3, a = wd(y), b = wd(y + 3), m = k % 4 < 2 ? red : wh; for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const s = box(.14, 3.02, .14, sx * (a + b) / 4, y + 1.5, sz * (a + b) / 4, m); s.rotation.set(sz * -(a - b) / 6, 0, sx * (a - b) / 6); } for (const s of [-1, 1]) { box(a, .09, .09, 0, y, s * a / 2, m); box(.09, .09, a, s * a / 2, y, 0, m); const q = Math.atan2(3, a); box(Math.hypot(3, a), .07, .07, 0, y + 1.5, s * (a + b) / 4, m, 0, 0, s * q); box(.07, .07, Math.hypot(3, a), s * (a + b) / 4, y + 1.5, 0, m, s * q); } } for (const [y, s] of [[30, 1], [25, -1], [35, -1]]) { const c = cyl(1, .8, .5, s * 1.1, y, .7, wh, 18); c.rotation.x = H; } cyl(.06, .1, 7, 0, 45, 0, red, 8); box(4.6, 2.8, 3.6, 4.6, 1.2, 0, cap); box(5, .2, 4, 4.6, 2.7, 0, w(0x8d8a84, .9)); }); solid(p.x, p.d, 2.4, 40);
      // rampa de voo livre apontada para o vale, com biruta e asa-delta
      p = pad('rampa'); at(p.x, p.y, p.d, 0, ({ box, cyl, add }) => { for (let i = 0; i < 26; i++) box(.29, .07, 6.4, 1.2 + i * .3, .55 - i * .062, 0, M.wood, 0, 0, -.2); for (const x of [2.5, 5.5, 8.4]) for (const s of [-1, 1]) box(.18, 5, .18, x, -2.25 - (x - 1.2) * .2 + .4, s * 2.9, M.wood); cyl(.05, .06, 6, -1.5, 3, -4.3, wh, 8); const b = cyl(.34, .16, 1.9, -.5, 5.7, -4.3, w(0xf0641e, .8), 14); b.rotation.z = 1.35; const v = new THREE.BufferGeometry(); v.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -2.6, .25, 4.8, 0, .1, 2, 0, 0, 0, 0, .1, 2, -2.6, .25, -4.8].flatMap((q, i, A) => i % 3 ? [] : [A[i], A[i + 1], A[i + 2]]), 3)); v.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(12), 2)); const wing = (s, m) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([1.3, 0, 0, -1.2, .15, s * 4.8, -.9, .05, 0], 3)); q.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(6), 2)); q.computeVertexNormals(); add(q, m, 0, 1.75, 0).rotation.z = .12; }; wing(1, w(0xf2c21a, .7)); wing(-1, w(0x1f7fd1, .7)); cyl(.03, .03, 1.7, .25, .85, .5, wh, 6).rotation.x = .3; cyl(.03, .03, 1.7, .25, .85, -.5, wh, 6).rotation.x = -.3; });
      return;
    }
    /* Parque Ipanema */
    const dk = w(0x3a3f44, .6), wood = M.wood, l = C.lakes[0]; let p = pad('letreiro');
    at(p.x, p.y, p.d, .75, ({ box }) => { const m = label(['EU ♥', 'IPATINGA'], 5.5, 3, '#c8331c', '#fff', '900 190px "Arial Narrow",Roboto,sans-serif'); const b = box(5.5, 3, .22, 0, 1.75, 0, m); b.userData.k = 1; box(5.9, .3, .9, 0, .12, 0, w(0xbdb9b0, .9)); }); solid(p.x, p.d, 2.2, 3);
    // ilha com cata-vento e duas passarelas de madeira
    const dir = Math.sign(C.C(l.d) - l.x); at(l.x, l.y, l.d, 0, ({ box, cyl }) => {
      for (const s of [-1, 1]) { for (let i = 0; i < 46; i++) box(2.1, .08, .62, 0, .75, s * (7.5 + i * .68 * 1.12), wood); for (let i = 0; i < 12; i++) for (const q of [-1, 1]) { cyl(.07, .07, 2.6, q * 1.05, .4, s * (8 + i * 2.95), wood, 6); } for (const q of [-1, 1]) box(.07, .08, 35, q * 1.05, 1.62, s * 25, wood); }
      for (let i = 0; i < 14; i++) box(.55, .1, 6, dir * (6.5 + i * .57), .8, 0, wood); // palco
      for (let k = 0; k < 5; k++) for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const a = lerp(1.5, .3, k / 5) / 2, s = box(.1, 2.2, .1, sx * a, 1.7 + k * 2.1, sz * a, dk); s.rotation.set(-sz * .06, 0, sx * .06); if (sx === sz) { box(a * 2, .06, .06, 0, 1 + k * 2.1, sz * a, dk); box(.06, .06, a * 2, sx * a, 1 + k * 2.1, 0, dk); } } });
    const vane = new THREE.Group(); { const V = new THREE.Group(); for (let i = 0; i < 14; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(.34, 1.25, .03), i % 2 ? w(0xe9ecec, .4, .5) : w(0xc8331c, .5, .3)); b.position.y = 1; b.rotation.y = .5; const h = new THREE.Group(); h.rotation.z = i / 14 * TAU; h.add(b); V.add(h); } const B = bake(V); vane.add(B); vane.position.set(l.x + dir * .6, l.y + 11.6, -l.d); vane.rotation.y = dir * H; G.add(vane); this.mv.push(T => { B.rotation.z = T * 1.7; }); }
    // seis quiosques em volta do lago
    for (let i = 0; i < 6; i++) { const a = (i + .5) / 6 * TAU, x = l.x + Math.cos(a) * 52, d = l.d + Math.sin(a) * 74; if (Math.abs(x - C.C(d)) < 9) continue; at(x, C.H(x, d), d, a + H, ({ box }) => { for (const q of [-1, 0, 1]) { box(4.6, 2.7, 4, q * 5.2, 1.3, 0, w([0xe8dcc2, 0xd98f4a, 0xe8dcc2][q + 1], .85)); box(4, 1.1, .1, q * 5.2, 1.7, 2.02, w(0x33393d, .4)); box(5.1, .22, 6.4, q * 5.2, 2.95 + (q ? 0 : .5), .7, w(q ? 0xb5532f : 0x7c8a4a, .7)); } for (const q of [-7.4, -2.6, 2.6, 7.4]) box(.14, 2.9, .14, q, 1.4, 3.6, dk); }); solid(x, d, 5, 3); }
    // estação
    p = pad('estacao'); const yw = w(0xe9c46a, .85), br = w(0x7a3b24, .7); at(p.x, p.y, p.d, -H - C.yaw(p.d), ({ box }) => { box(15, .7, 4, 0, .2, .4, w(0xb9b4aa, .95)); box(9, 3.3, 2.8, 0, 2.1, -.3, yw); for (const q of [-3, 0, 3]) { box(1.1, 2.1, .1, q, 1.75, 1.12, br); } for (const s of [-1, 1]) { box(13, .14, 3.1, 0, 4.35, s * 1.35 + .3, w(0xa9492b, .85), s * .42); for (const q of [-6, -2, 2, 6]) if (s > 0) box(.16, 3.4, .16, q, 2.2, 2.2, br); } const m = label(['POUSO DE ÁGUA LIMPA'], 6, .7, '#5a2a1a', '#fff', '900 84px "Arial Narrow",Roboto,sans-serif'); box(6, .7, .08, 0, 3.45, 2.4, m); }); solid(p.x, p.d, 4, 4);
    // Parque da Ciência: relógio de sol, luneta, esferas e balanço
    p = pad('ciencia'); at(p.x, p.y, p.d, .8, ({ box, cyl, add }) => { cyl(3, 3.1, .3, 0, .15, 0, w(0xd8d3c6, .9), 32); for (let i = 0; i < 12; i++) box(.12, .06, .7, Math.sin(i / 12 * TAU) * 2.5, .33, Math.cos(i / 12 * TAU) * 2.5, dk, 0, i / 12 * TAU); box(.12, 3, .5, 0, 1.2, 0, w(0xc8331c, .5), .75); [[5, 1.5, 0xe8a51a], [6.8, .8, 0x2f7fd0], [8, .5, 0xd6503a], [8.9, .35, 0x57a04a]].forEach(([x, q, c]) => { add(new THREE.SphereGeometry(q, 20, 14), w(c, .4), x, q + .9, -3); cyl(.08, .1, 1.2, x, .5, -3, dk, 8); }); for (const x of [-8, -4.4]) for (const s of [-1, 1]) { const b = cyl(.06, .06, 3.1, x, 1.4, s * .8, w(0xe8a51a, .5), 8); b.rotation.x = -s * .52; } box(3.7, .1, .1, -6.2, 2.75, 0, w(0xe8a51a, .5)); for (const x of [-7.2, -5.2]) { box(.6, .06, .3, x, .7, 0, w(0x2f7fd0, .6)); for (const s of [-.28, .28]) box(.02, 2.05, .02, x + s, 1.7, 0, dk); } });
    // anfiteatro
    p = pad('anfi'); at(p.x, p.y, p.d, H - .2, ({ box, add }) => { for (let i = 0; i < 6; i++) { const R = 6 + i * 1.25; add(new THREE.CylinderGeometry(R + 1.25, R + 1.25, .5 + i * .45, 40, 1, true, H, Math.PI), w(0xc9c4b8, .95), 0, (.5 + i * .45) / 2, 0); add(new THREE.RingGeometry(R, R + 1.25, 40, 1, Math.PI, Math.PI).rotateX(-H), w(i % 2 ? 0xd8d3c8 : 0xb8b2a6, .95), 0, .5 + i * .45, 0); } box(9, .8, 4.5, 0, .3, -3.4, w(0x9a8f80, .9)); });
    // ribeirão e maria-fumaça
    { const n = Math.ceil((t.len + 460) / 8), P = [], U = [], I = []; for (let i = 0; i <= n; i++) { const d = -60 + i * 8, x = C.C(d) + STREAM, y = C.base(d) - 1.25; P.push(x - 4.6, y, -d, x + 4.6, y, -d); U.push(0, d / 9, 1, d / 9); if (i < n) { const a = i * 2; I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); const m = new THREE.Mesh(g, this.strM || (this.strM = new THREE.MeshStandardMaterial({ color: 0x3f4a2c, roughness: .2, metalness: 0, envMapIntensity: .55, normalMap: this.T.fabric.nor, normalScale: new THREE.Vector2(.35, .35) }))); m.receiveShadow = true; G.add(m); }
    this.train(G);
  },
  train(G) {
    const w = (...a) => this.tint(...a), bk = w(0x17181a, .45, .5), rd = w(0xb3261b, .55), gd = w(0xc9a23a, .35, .8), cr = w(0xefe3c4, .8), gn = w(0x24583a, .6), H = Math.PI / 2, parts = [];
    const mk = f => { const g = new THREE.Group(), box = (x, y, z, px, py, pz, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(x, y, z), m); b.position.set(px, py, pz); g.add(b); }, tube = (r0, r1, h, px, py, pz, m, ax) => { const b = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, 18), m); b.position.set(px, py, pz); if (ax === 'z') b.rotation.x = H; if (ax === 'x') b.rotation.z = H; g.add(b); }; f(box, tube); const B = bake(g); B.rotation.order = 'YXZ'; G.add(B); parts.push(B); };
    mk((box, tube) => { box(1.5, .25, 6.4, 0, .85, 0, rd); tube(.62, .62, 3.6, 0, 1.65, -1.1, bk, 'z'); for (const z of [-2.6, -1.4, -.2]) tube(.635, .635, .07, 0, 1.65, z, gd, 'z'); tube(.5, .5, .12, 0, 1.65, -2.95, rd, 'z'); tube(.24, .15, .95, 0, 2.6, -2.4, bk); tube(.3, .24, .16, 0, 3.1, -2.4, gd); tube(.24, .24, .5, 0, 2.4, -1, gd); box(1.8, .5, 2, 0, 1.2, 1.9, bk); box(1.8, 1.5, .1, 0, 2.1, .95, bk); for (const s of [-1, 1]) { box(.09, 1.8, .1, s * .86, 2.3, 1, bk); box(.09, 1.8, .1, s * .86, 2.3, 2.8, bk); } box(2.1, .12, 2.4, 0, 3.2, 1.9, rd); for (const s of [-1, 1]) { for (const z of [-1.9, -.7, .5]) tube(.48, .48, .1, s * .62, .55, z, rd, 'x'); tube(.3, .3, .1, s * .62, .4, 2.3, bk, 'x'); box(.06, .1, 2.6, s * .7, .55, -.7, gd); } box(1.7, .5, .15, 0, .6, -3.25, rd); tube(.16, .16, .16, 0, 2.45, -2.95, gd, 'z'); });
    for (const c of [gn, rd]) mk((box, tube) => { box(1.9, .2, 6.6, 0, .85, 0, bk); for (const s of [-1, 1]) { box(.08, .8, 6.4, s * .92, 1.35, 0, c); box(.1, .1, 6.4, s * .92, 1.8, 0, cr); for (let i = 0; i < 6; i++) box(.09, 1.2, .09, s * .92, 2.35, -3.15 + i * 1.26, cr); for (const z of [-2.4, 2.4]) tube(.34, .34, .1, s * .62, .45, z, bk, 'x'); } for (let i = 0; i < 5; i++) { box(1.6, .1, .5, 0, 1.35, -2.4 + i * 1.2, this.M.wood); box(1.6, .6, .07, 0, 1.65, -2.15 + i * 1.2, this.M.wood); } box(2.2, .14, 6.9, 0, 3, 0, cr); });
    const pf = []; for (let i = 0; i < 9; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.T.puff, color: 0xe6e6e4, transparent: true, depthWrite: false })); G.add(s); pf.push(s); }
    this.mv.push(T => { const C = this.course, d0 = 70 + (T * 6.5) % (C.len + 40), on = (d, o, y) => { o.position.set(C.C(d) + RAIL, C.base(d) + .42 + y, -d); }; parts.forEach((p, i) => { const d = d0 - i * 7.3; on(d, p, 0); p.rotation.y = -C.yaw(d); p.rotation.x = Math.atan(C.base(d + 1) - C.base(d - 1)) * .5 * 2 / 2; }); pf.forEach((s, i) => { const a = ((T * .55 + i / 9) % 1), d = d0 + 2.4 - a * 9; on(d, s, 3.2 + a * 4.5); s.scale.setScalar(.6 + a * 3.4); s.material.opacity = .55 * (1 - a); }); });
  },
  /* trilhos e dormentes de cada trecho */
  rails(ci, tmp, M4) {
    const C = this.course; if (!C.t.rail) return; const d0 = ci * CH, st = this.fast ? 1.6 : .8, box = (w, h, l, x, y, d, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), m); b.position.set(x, y, -d); b.rotation.set(Math.atan((C.base(d + 1) - C.base(d - 1)) / 2), -C.yaw(d), 0, 'YXZ'); tmp.add(b); };
    for (let d = d0 + st / 2; d < d0 + CH; d += st) box(1.9, .12, .24, C.C(d) + RAIL, C.base(d) + .3, d, this.M.bark); const steel = this.tint(0x8b8d90, .35, .8); for (let d = d0 + 1; d < d0 + CH; d += 2) for (const s of [-1, 1]) box(.07, .13, 2.04, C.C(d) + RAIL + s * .5 * Math.cos(C.yaw(d)), C.base(d) + .42, d + s * .5 * Math.sin(C.yaw(d)) * -1, steel);
  }
});
