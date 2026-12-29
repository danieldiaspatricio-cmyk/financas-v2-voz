/* Bicicleta Viking X Tuff 25 e ciclista com cinemática inversa. Frente = -z, chão em y = 0. */
'use strict';
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V3(0, 1, 0);
const PAINTS = [['Azul original', 0x1ba9ea], ['Preto', 0x101114], ['Laranja', 0xe8480c], ['Verde', 0x3fa51e], ['Branco', 0xe6e8ea], ['Vermelho', 0xb80d14]];
const WR = .335, REAR = V3(0, WR, .5), FRONT = V3(0, WR, -.625), BB = V3(0, .33, .09), CRANK = .17;

function tube(a, b, r1, r2, mat, seg = 14) { const d = b.clone().sub(a), l = d.length(), m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, l, seg), mat); m.position.copy(a).addScaledVector(d, .5); m.quaternion.setFromUnitVectors(UP, d.normalize()); return m; }
function ball(p, r, mat, sx = 1, sy = 1, sz = 1) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), mat); m.position.copy(p); m.scale.set(sx, sy, sz); return m; }
/* sólido por seções elípticas; u = .5 fica nas costas (+z). ring: [y, rx, rz, x0, z0] */
function loft(rings, seg = 24, pow = 1, cap = true) {
  const P = [], U = [], I = [], n = rings.length, sp = v => Math.sign(v) * Math.pow(Math.abs(v), pow);
  rings.forEach((r, j) => { for (let i = 0; i <= seg; i++) { const a = (i / seg - .5) * TAU; P.push((r[3] || 0) + sp(Math.sin(a)) * r[1], r[0], (r[4] || 0) + sp(Math.cos(a)) * r[2]); U.push(i / seg, j / (n - 1)); } });
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
  const N = g.attributes.normal, v = V3(); for (let j = 0; j < n; j++) { const a = j * (seg + 1), b = a + seg; v.set(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z); }
  if (!cap) return g;
  const caps = [g]; [[0, 1], [n - 1, 0]].forEach(([j, dn]) => { const r = rings[j]; if (r[1] < .004) return; const c = new THREE.CircleGeometry(1, seg); c.rotateX(dn ? Math.PI / 2 : -Math.PI / 2); c.scale(r[1], 1, r[2]); c.translate(r[3] || 0, r[0], r[4] || 0); caps.push(c); }); return mergeGeos(caps);
}
function curveTube(pts, r, mat, seg = 28) { return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, 10), mat); }

/* sulcos ondulados do pneu liso, como na bicicleta de referência */
function tireTexture() { return material2(256, 5, (u, v) => { const x = u * 4 % 1, y = Math.abs(v - .5) * 2; let g = 0; for (let k = 0; k < 3; k++) { const c = .12 + k * .24 + .05 * Math.sin(x * TAU + k * 2.1) + .03 * Math.sin(x * TAU * 3 + k); if ((x * 2 + k * .37) % 1 < .72) g = Math.max(g, 1 - sstep(.012, .034, Math.abs(y - c))); } const t = 30 - g * 16; return [t, t, t + 1, 1 - g]; }, .72, .95); }

class Bike {
  constructor() {
    const S = (color, roughness, metalness, x = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...x }), tt = tireTexture(); for (const k in tt) { tt[k].repeat.set(12, 1); }
    const m = this.m = { paint: new THREE.MeshPhysicalMaterial({ color: PAINTS[0][1], roughness: .26, metalness: .15, clearcoat: 1, clearcoatRoughness: .03 }), orange: new THREE.MeshPhysicalMaterial({ color: 0xf07c12, roughness: .28, metalness: .12, clearcoat: 1, clearcoatRoughness: .04 }), black: S(0x101113, .3, .45), rubber: S(0xffffff, 1, 0, { map: tt.map, normalMap: tt.nor, roughnessMap: tt.orm }), alu: S(0x9da1a6, .3, 1), dark: S(0x26282b, .35, .9), gold: S(0x17181a, .3, .8), grip: S(0x17181a, .95, 0), red: S(0x1b1c1f, .5, .4), hot: S(0xc01235, .35, .5), white: S(0xe8eaec, .5, 0) };
    this.g = new THREE.Group(); const F = new THREE.Group(), add = (...a) => F.add(...a);
    const seatT = V3(0, .605, .218), headT = V3(0, .852, -.398), headB = V3(0, .735, -.44), hd = headT.clone().sub(headB).normalize(); this.axis = hd; this.headT = headT;
    const dA = headB.clone().addScaledVector(hd, .036).add(V3(0, 0, .012)), tA = headT.clone().addScaledVector(hd, -.026), tB = V3(0, .572, .212), mixp = (a, b, t) => a.clone().lerp(b, t);
    // quadro azul: tubo inferior largo, superior bem inclinado que segue até a roda
    add(tube(headB, headT, .031, .028, m.paint, 24), tube(dA, BB, .036, .033, m.paint, 24), tube(tA, tB, .028, .0205, m.paint, 22), tube(BB, seatT, .0185, .0185, m.paint, 20));
    const gus = new THREE.Shape([[0, 0], [.13, -.056], [.105, -.1], [0, -.082]].map(p => new THREE.Vector2(...p))), gg = new THREE.ExtrudeGeometry(gus, { depth: .036, bevelEnabled: true, bevelSize: .009, bevelThickness: .009, bevelSegments: 4 }), gm = new THREE.Mesh(gg, m.paint); gm.rotation.y = -Math.PI / 2; gm.position.set(.018, .838, -.395); add(gm);
    // base laranja em volta do movimento central
    add(tube(mixp(dA, BB, .83), BB, .0341, .0338, m.orange, 24), tube(BB, mixp(BB, seatT, .3), .0195, .0192, m.orange, 20), tube(V3(-.044, .33, .09), V3(.044, .33, .09), .031, .031, m.orange, 24));
    for (const s of [-1, 1]) {
      const ax = V3(s * .068, WR, .5), c1 = V3(s * .034, .332, .13), c2 = V3(s * .056, .327, .24); add(curveTube([c1, c2, V3(s * .066, .33, .38), ax], .0125, m.paint), curveTube([V3(s * .026, .332, .1), c1, V3(s * .047, .329, .19), c2], .0132, m.orange, 12), curveTube([V3(s * .012, .572, .205), V3(s * .046, .53, .28), V3(s * .064, .44, .39), ax], .0108, m.paint));
      const dp = new THREE.Mesh(new THREE.BoxGeometry(.008, .06, .055), m.paint); dp.position.copy(ax); add(dp);
    }
    add(tube(V3(-.047, .52, .295), V3(.047, .52, .295), .008, .008, m.paint));
    for (const p of [headT, headB]) add(tube(p.clone().addScaledVector(hd, -.004), p.clone().addScaledVector(hd, .007), .0325, .0325, m.black, 24));
    // selim baixo e grosso
    add(tube(seatT, V3(0, .70, .25), .0145, .0145, m.black), tube(seatT.clone().add(V3(0, -.012, 0)), seatT.clone().add(V3(0, .012, .003)), .022, .022, m.black));
    const sd = new THREE.Mesh(loft([[-.13, .014, .014], [-.115, .026, .024], [-.03, .037, .03], [.04, .062, .036], [.09, .076, .038], [.115, .07, .033], [.128, .044, .018]], 22), m.grip); sd.rotation.x = Math.PI / 2 - .1; sd.position.set(0, .742, .255); add(sd);
    for (const s of [-1, 1]) add(curveTube([V3(s * .012, .728, .15), V3(s * .02, .706, .21), V3(s * .02, .706, .29), V3(s * .028, .728, .35)], .0035, m.dark, 12));
    // freio a disco só na traseira, cabos, câmbio e corrente
    add(curveTube([V3(.012, .81, -.37), V3(.031, .735, -.2), V3(.024, .6, .1), V3(.035, .54, .28), V3(-.05, .47, .4), V3(-.056, .42, .43)], .0026, m.black), curveTube([V3(-.012, .81, -.37), V3(-.031, .735, -.2), V3(-.024, .6, .1), V3(.045, .5, .33), V3(.078, .38, .52)], .0024, m.black));
    const cal = new THREE.Mesh(new THREE.BoxGeometry(.03, .05, .04), m.black); cal.position.set(-.054, .405, .455); add(cal);
    add(tube(V3(.074, .335, .505), V3(.08, .25, .535), .011, .009, m.black), tube(V3(.056, .255, .53), V3(.066, .255, .53), .022, .022, m.black), tube(V3(.056, .3, .518), V3(.066, .3, .518), .018, .018, m.hot));
    add(tube(V3(.05, .397, .1), V3(.05, .372, .5), .0042, .0042, m.dark, 6), tube(V3(.05, .263, .1), V3(.06, .234, .53), .0042, .0042, m.dark, 6)); this.g.add(bake(F));
    // grafismos curvados sobre os tubos
    this.shiny = [m.paint, m.orange, m.alu, m.dark, m.gold, m.black];
    const decal = (W, H, draw, w, h, p, d, r, flat) => { const c = canvas(W, H), g = c.getContext('2d'); g.textBaseline = 'middle'; g.lineJoin = 'round'; draw(g, W, H); const t = tex(c, true, false); for (const s of [-1, 1]) { const ge = new THREE.PlaneGeometry(w, h, 1, 12), q = ge.attributes.position; if (!flat) for (let i = 0; i < q.count; i++) { const a = q.getY(i) / r; q.setXYZ(i, q.getX(i), Math.sin(a) * r, Math.cos(a) * r - r); } ge.computeVertexNormals(); const me = new THREE.Mesh(ge, new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: .3, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false })); me.position.copy(p); me.position.x = s * r; const x = d.clone().normalize().multiplyScalar(s > 0 ? -1 : 1), z = V3(s, 0, 0), y = z.clone().cross(x); me.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); this.g.add(me); } };
    const FT = (px, st = '') => `${st} 900 ${px}px Impact,"Roboto Condensed","sans-serif-condensed","Arial Narrow",sans-serif`, fit = (g, tx, x0, w, px, y) => { g.font = FT(px); const k = w / g.measureText(tx).width; g.save(); g.translate(x0, y); g.scale(k, 1); g.fillText(tx, 0, 0); g.restore(); };
    const cut = (g, W, H, n, sd) => { const r = rng(sd); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < n; i++) { const x = r() * W, y = r() * H; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 26 + r() * 40, y - 7); g.lineTo(x + 10, y + 7); g.fill(); } g.globalCompositeOperation = 'source-over'; };
    decal(1024, 190, (g, W, H) => { g.fillStyle = '#f6e81a'; fit(g, 'VIKING', 20, 760, 205, H * .54); cut(g, 780, H, 16, 5); g.fillStyle = '#f2811a'; fit(g, 'X', 800, 200, 235, H * .54); }, .46, .078, mixp(dA, BB, .44), dA.clone().sub(BB).negate(), .0358);
    decal(512, 330, (g, W, H) => { g.fillStyle = '#c4124e'; fit(g, 'TUFF', 30, 400, 175, H * .28); fit(g, '25', 215, 240, 175, H * .74); cut(g, W, H, 14, 9); }, .118, .076, V3(0, .795, -.335), V3(0, -.35, 1), .0285, true);
    decal(640, 128, (g, W, H) => { g.fillStyle = '#f2811a'; for (let i = 0; i < 9; i++) { g.save(); g.translate(60 + i * 62, H / 2); g.transform(1, 0, -.45, 1, 0, 0); g.fillRect(-15, -54 + i % 3 * 12, 30, 108 - i % 3 * 24); g.restore(); } cut(g, W, H, 14, 3); }, .2, .036, mixp(tA, tB, .68), tB.clone().sub(tA), .0238);
    decal(512, 90, (g, W, H) => { g.fillStyle = '#c4124e'; fit(g, 'TUFF 25', 20, 460, 92, H * .54); }, .1, .017, V3(0, .331, .345), V3(0, .02, 1), .0775);
    // rodas
    this.rw = this.wheel(true); this.rw.position.copy(REAR); this.g.add(this.rw);
    // conjunto dianteiro: garfo rígido preto, espaçadores, mesa e guidão alto
    this.st = new THREE.Group(); this.st.position.copy(headT); this.g.add(this.st); const K = new THREE.Group(), o = p => p.clone().sub(headT), crown = headB.clone().addScaledVector(hd, -.012);
    K.add(tube(o(crown.clone().addScaledVector(hd, -.012)), o(headB), .027, .031, m.black, 20));
    for (const s of [-1, 1]) { const k1 = V3(s * .058, .685, -.462), k2 = V3(s * .066, .6, -.492), end = V3(s * .066, WR, -.625); K.add(curveTube([o(crown.clone().setX(s * .008)), o(V3(s * .04, .714, -.452)), o(k1), o(k2)], .0175, m.black, 20), tube(o(k2), o(end), .0172, .0125, m.black, 18)); const dp = new THREE.Mesh(new THREE.BoxGeometry(.008, .05, .035), m.black); dp.position.copy(o(end)); K.add(dp); }
    const stk = new THREE.Mesh(new THREE.BoxGeometry(.002, .085, .012), m.white); stk.position.copy(o(V3(.0815, .43, -.578))); stk.rotation.x = .46; K.add(stk);
    for (let i = 0; i < 3; i++) K.add(tube(o(headT.clone().addScaledVector(hd, .01 + i * .02)), o(headT.clone().addScaledVector(hd, .027 + i * .02)), .0225, .0225, m.black, 20));
    const cl = V3(0, .935, -.435); K.add(tube(o(headT.clone().addScaledVector(hd, .062)), o(cl), .021, .024, m.black, 18), tube(o(V3(-.028, .935, -.435)), o(V3(.028, .935, -.435)), .024, .024, m.black, 18));
    K.add(curveTube([[-.39, 1.03, -.385], [-.24, 1.022, -.4], [-.13, .96, -.424], [-.05, .935, -.435], [.05, .935, -.435], [.13, .96, -.424], [.24, 1.022, -.4], [.39, 1.03, -.385]].map(p => o(V3(...p))), .0125, m.black, 64));
    this.grips = [-1, 1].map(s => o(V3(s * .33, 1.028, -.392)));
    for (const s of [-1, 1]) K.add(tube(o(V3(s * .262, 1.023, -.398)), o(V3(s * .395, 1.031, -.385)), .0165, .0165, m.grip), tube(o(V3(s * .262, 1.023, -.398)), o(V3(s * .267, 1.0235, -.3975)), .027, .027, m.grip), tube(o(V3(s * .391, 1.03, -.385)), o(V3(s * .398, 1.031, -.385)), .0185, .0185, m.grip));
    K.add(tube(o(V3(.225, 1.012, -.425)), o(V3(.345, .992, -.462)), .006, .0045, m.black, 8), ball(o(V3(.225, 1.012, -.41)), .017, m.black), curveTube([o(V3(.215, 1.01, -.42)), o(V3(.09, 1.02, -.54)), o(V3(.0, .86, -.55)), o(V3(.012, .79, -.42))], .0028, m.black, 24));
    // farol e lanterna traseira
    this.lampM = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xfff2d8, emissiveIntensity: .6 }); this.tailM = new THREE.MeshStandardMaterial({ color: 0x300404, emissive: 0xff1408, emissiveIntensity: 5 });
    K.add(tube(o(V3(0, .967, -.45)), o(V3(0, .967, -.505)), .019, .025, m.black), tube(o(V3(0, .967, -.505)), o(V3(0, .967, -.508)), .021, .021, this.lampM));
    const tail = new THREE.Mesh(new THREE.BoxGeometry(.034, .018, .012), this.tailM); tail.position.set(0, .672, .268); this.g.add(tail);
    this.st.add(bake(K)); this.fw = this.wheel(false); this.fw.position.copy(o(FRONT)); this.st.add(this.fw);
    // pedivela
    this.cr = new THREE.Group(); this.cr.position.copy(BB); const X = new THREE.Group(), ring = new THREE.Mesh(new THREE.TorusGeometry(.064, .0048, 6, 44), m.black); ring.rotation.y = Math.PI / 2; ring.position.x = .05; X.add(ring); for (let i = 0; i < 32; i++) { const a = i / 32 * TAU, b = new THREE.Mesh(new THREE.BoxGeometry(.004, .009, .006), m.black); b.position.set(.05, Math.cos(a) * .07, Math.sin(a) * .07); b.rotation.x = a; X.add(b); }
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; X.add(tube(V3(.05, 0, 0), V3(.05, Math.cos(a) * .064, Math.sin(a) * .064), .009, .006, m.black, 8)); }
    X.add(tube(V3(-.075, 0, 0), V3(.075, 0, 0), .016, .016, m.black), tube(V3(.07, 0, 0), V3(.082, -CRANK, 0), .0165, .012, m.black), tube(V3(-.07, 0, 0), V3(-.082, CRANK, 0), .0165, .012, m.black)); this.cr.add(bake(X)); this.g.add(this.cr);
    this.pd = [1, -1].map(s => { const p = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(.095, .017, .1), m.red); b.position.x = s * .135; p.add(b, tube(V3(s * .08, 0, 0), V3(s * .14, 0, 0), .006, .006, m.alu)); const q = bake(p); this.g.add(q); return q; });
    this.setCrank(0);
  }
  /* aro alto preto, pneu largo e liso, 36 raios */
  wheel(rear) {
    const m = this.m, w = new THREE.Group(), t = new THREE.Mesh(new THREE.TorusGeometry(.303, .032, 18, 84), m.rubber); t.rotation.y = Math.PI / 2; t.scale.z = 1.02; w.add(t);
    const rim = new THREE.Mesh(new THREE.LatheGeometry([[.287, -.02], [.281, -.0205], [.262, -.0165], [.247, -.008], [.244, 0], [.247, .008], [.262, .0165], [.281, .0205], [.287, .02]].map(p => new THREE.Vector2(...p)), 84), m.black.clone()); rim.material.side = THREE.DoubleSide; this.shinyRim = rim.material; rim.rotation.z = Math.PI / 2; w.add(rim);
    for (let i = 0; i < 36; i++) { const a = i / 36 * TAU, b = a + (i % 4 < 2 ? .6 : -.6), s = i % 2 ? 1 : -1; w.add(tube(V3(s * .028, Math.cos(b) * .025, Math.sin(b) * .025), V3(0, Math.cos(a) * .247, Math.sin(a) * .247), .0011, .0011, m.alu, 4)); }
    w.add(tube(V3(-.056, 0, 0), V3(.056, 0, 0), .016, .016, m.black), tube(V3(-.034, 0, 0), V3(-.027, 0, 0), .029, .029, m.black), tube(V3(.027, 0, 0), V3(.034, 0, 0), .029, .029, m.black), tube(V3(-.076, 0, 0), V3(.076, 0, 0), .0055, .0055, m.alu));
    if (rear) { const disc = new THREE.Mesh(new THREE.RingGeometry(.058, .08, 40), new THREE.MeshStandardMaterial({ color: 0xc9ccd0, metalness: 1, roughness: .28, side: THREE.DoubleSide })); disc.rotation.y = Math.PI / 2; disc.position.x = -.046; w.add(disc); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; w.add(tube(V3(-.046, 0, 0), V3(-.046, Math.cos(a + .3) * .06, Math.sin(a + .3) * .06), .005, .003, m.dark, 6)); } for (let i = 0; i < 7; i++) w.add(tube(V3(.036 + i * .004, 0, 0), V3(.038 + i * .004, 0, 0), .05 - i * .0045, .05 - i * .0045, m.alu, 28)); }
    return bake(w);
  }
  setCrank(a) { this.ca = a; this.cr.rotation.x = -a; [1, -1].forEach((s, i) => { this.pd[i].position.copy(this.pedal(i)); this.pd[i].position.x = 0; }); }
  /* i = 0 direita, 1 esquerda; ângulo 0 = pedal direito embaixo */
  pedal(i) { const s = i ? -1 : 1, a = -this.ca; return V3(s * .135, BB.y - s * Math.cos(a) * CRANK, BB.z - s * Math.sin(a) * CRANK); }
}

class Rider {
  constructor(T) {
    const fab = (color, x = {}) => new THREE.MeshStandardMaterial({ color, roughness: .82, metalness: 0, normalMap: T.fabric.nor, normalScale: new THREE.Vector2(1.1, 1.1), ...x });
    const m = this.m = { pants: fab(0x1c1e22), jersey: fab(0xffffff), sleeve: fab(0xffffff), armor: new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: .38, metalness: .15 }), shell: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .3, clearcoat: 1, clearcoatRoughness: .05 }), glove: fab(0x24262a), shoe: new THREE.MeshStandardMaterial({ color: 0x232428, roughness: .7 }), sole: new THREE.MeshStandardMaterial({ color: 0x4a4640, roughness: .8 }), lens: new THREE.MeshPhysicalMaterial({ color: 0xff8a2a, roughness: .06, metalness: .9, clearcoat: 1 }), acc: new THREE.MeshStandardMaterial({ color: 0xe8480c, roughness: .5 }), skin: new THREE.MeshStandardMaterial({ color: 0x9c6a4b, roughness: .6 }) };
    this.g = new THREE.Group(); this.paint(PAINTS[0][1]);
    // tronco: origem no quadril, +y até o pescoço
    this.torso = new THREE.Group(); const tr = new THREE.Mesh(loft([[-.05, .13, .1, 0, .01], [.0, .162, .118, 0, .015], [.07, .163, .116, 0, .01], [.17, .155, .108], [.28, .172, .116, 0, .004], [.38, .192, .125, 0, .01], [.45, .196, .118, 0, .014], [.505, .155, .095, 0, .012], [.54, .09, .075, 0, .004], [.58, .062, .064]], 36, .86), m.jersey); tr.castShadow = tr.receiveShadow = true; this.torso.add(tr);
    const pel = new THREE.Mesh(loft([[-.13, .09, .1, 0, .02], [-.09, .148, .13, 0, .025], [-.02, .17, .128, 0, .02], [.045, .166, .12, 0, .013]], 28, .9), m.pants); pel.castShadow = true; this.torso.add(pel);
    const nb = new THREE.Mesh(new THREE.TorusGeometry(.098, .026, 10, 30), m.armor); nb.rotation.x = Math.PI / 2 + .1; nb.position.set(0, .548, .004); nb.castShadow = true; this.torso.add(nb); this.g.add(this.torso);
    this.makeHead();
    // membros: comprimento unitário em +y
    const limb = (rs, mat, seg = 18) => { const me = new THREE.Mesh(loft(rs.map((r, i) => [i / (rs.length - 1), r, r]), seg), mat); me.castShadow = me.receiveShadow = true; this.g.add(me); return me; }, jo = (r, mat) => { const b = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), mat); b.castShadow = true; this.g.add(b); return b; };
    this.leg = [0, 1].map(() => ({ hip: jo(.094, m.pants), th: limb([.093, .098, .092, .081, .071, .066], m.pants), kn: jo(.067, m.pants), sh: limb([.066, .07, .068, .058, .051, .053], m.pants), pad: this.pad(.074, .2), foot: this.shoe() }));
    this.arm = [0, 1].map(() => ({ s: jo(.074, m.sleeve), up: limb([.072, .069, .062, .056, .053], m.sleeve), el: jo(.053, m.sleeve), fo: limb([.053, .055, .049, .04, .036], m.sleeve), pad: this.pad(.057, .15), hand: this.hand() }));
    this.t = { crouch: 0, lean: 0, superman: 0, hands: 0, table: 0, crash: 0 };
  }
  paint(c) {
    const css = '#' + new THREE.Color(c).getHexString(), W = 1024, k = canvas(W, W), g = k.getContext('2d'), lum = new THREE.Color(c).getHSL({}).l; const ac = lum < .06 ? '#c9ced4' : css;
    g.fillStyle = '#23262b'; g.fillRect(0, 0, W, W); g.fillStyle = ac; g.beginPath(); g.moveTo(0, 250); g.lineTo(W * .28, 330); g.lineTo(W / 2, 250); g.lineTo(W * .72, 330); g.lineTo(W, 250); g.lineTo(W, 470); g.lineTo(W * .72, 560); g.lineTo(W / 2, 470); g.lineTo(W * .28, 560); g.lineTo(0, 470); g.fill();
    g.fillStyle = '#f1f2f3'; for (const y of [486, 236]) { g.beginPath(); g.moveTo(0, y); g.lineTo(W * .28, y + 86); g.lineTo(W / 2, y); g.lineTo(W * .72, y + 86); g.lineTo(W, y); g.lineTo(W, y + 12); g.lineTo(W * .72, y + 98); g.lineTo(W / 2, y + 12); g.lineTo(W * .28, y + 98); g.lineTo(0, y + 12); g.fill(); }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.strokeStyle = '#111316'; g.lineWidth = 16; g.lineJoin = 'round'; g.font = 'italic 900 200px "Arial Narrow",Roboto,sans-serif'; g.strokeText('25', W / 2, 405); g.fillText('25', W / 2, 405); g.font = 'italic 900 62px "Arial Narrow",Roboto,sans-serif'; g.fillText('VIKING', W / 2, 640);
    const t = tex(k); if (this.m.jersey.map) this.m.jersey.map.dispose(); this.m.jersey.map = t; this.m.jersey.needsUpdate = true;
    const a = canvas(64, 256), q = a.getContext('2d'); q.fillStyle = '#23262b'; q.fillRect(0, 0, 64, 256); q.fillStyle = ac; q.fillRect(0, 60, 64, 70); q.fillStyle = '#f1f2f3'; q.fillRect(0, 54, 64, 6); this.m.sleeve.map = tex(a); this.m.sleeve.needsUpdate = true;
    this.m.acc.color.set(lum < .06 ? 0xc9ced4 : c);
  }
  pad(r, len) { const g = new THREE.Group(), s = new THREE.Mesh(loft([[-len * .55, r * .9, r * .9], [-len * .3, r * 1.08, r * 1.12], [0, r * 1.16, r * 1.24], [len * .3, r * 1.08, r * 1.12], [len * .5, r * .95, r * .95]], 18, 1, false), this.m.armor), c = new THREE.Mesh(new THREE.SphereGeometry(r * .92, 16, 12), this.m.acc); c.scale.set(.75, len * 4.2, .42); c.position.z = -r * .96; s.castShadow = true; g.add(s, c); this.g.add(g); return g; }
  shoe() { const g = new THREE.Group(), up = new THREE.Mesh(loft([[-.105, .03, .032, 0, .0], [-.09, .04, .05, 0, .012], [-.03, .042, .06, 0, .02], [.05, .047, .045, 0, .008], [.12, .05, .035, 0, -.002], [.165, .042, .026, 0, -.008], [.185, .02, .012, 0, -.01]], 18), this.m.shoe); up.rotation.x = -Math.PI / 2; up.position.y = .02; up.castShadow = true; const so = new THREE.Mesh(loft([[-.11, .025, .012], [-.09, .042, .013], [0, .04, .013], [.1, .053, .013], [.16, .046, .013], [.19, .02, .01]], 18, .8), this.m.sole); so.rotation.x = -Math.PI / 2; so.position.y = -.024; g.add(up, so); this.g.add(g); return g; }
  hand() { const g = new THREE.Group(); g.add(ball(V3(0, .012, .022), .038, this.m.glove, 1.15, .72, 1.05)); for (let i = 0; i < 4; i++) { const x = -.03 + i * .02; g.add(ball(V3(x, .02, -.014), .0135, this.m.glove, .8, 1, 1.4), ball(V3(x, .002, -.028), .0125, this.m.glove, .8, 1.4, 1)); } g.add(ball(V3(0, .022, -.012), .02, this.m.armor, 1.9, .5, .7)); const b = bake(g); this.g.add(b); return b; }
  /* casco em superfície única: seções por altura, janelas afundadas e grafismo na textura */
  helmet(kind) {
    const mx = kind === 1, NT = 144, NY = 64, P = [], U = [], I = [], m = this.m, H = new THREE.Group();
    //            y     lado  trás  frente
    const R = mx ? [[-.15, .07, .06, .215], [-.135, .098, .1, .262], [-.1, .117, .137, .275], [-.062, .125, .152, .25], [-.03, .129, .163, .19], [.02, .134, .17, .172], [.06, .134, .17, .166], [.1, .118, .152, .142], [.13, .087, .115, .1], [.15, .045, .06, .05], [.156, .002, .002, .002]]
      : [[-.145, .078, .075, .19], [-.13, .1, .108, .232], [-.09, .117, .143, .244], [-.052, .126, .158, .226], [-.025, .13, .168, .178], [.03, .136, .178, .172], [.068, .134, .178, .164], [.105, .115, .158, .14], [.132, .083, .118, .1], [.15, .043, .062, .05], [.155, .002, .002, .002]];
    const ring = y => { let k = 0; while (k < R.length - 2 && y > R[k + 1][0]) k++; const a = R[k], b = R[k + 1], t = clamp((y - a[0]) / (b[0] - a[0]), 0, 1), e = lerp(t, t * t * (3 - 2 * t), .35); return [1, 2, 3].map(q => lerp(a[q], b[q], e)); };
    // janelas: ângulo a partir da frente, altura, meia largura, meia altura, inclinação
    const W = mx ? [[.36, -.1, .13, .017, 3], [2.55, .09, .1, .013, 2]] : [[.27, -.092, .13, .02, -3], [.72, -.09, .16, .023, 4], [1.2, -.086, .12, .018, 4], [1.12, .083, .17, .019, 5], [1.62, .088, .15, .02, 5], [2.12, .092, .14, .017, 5], [1.9, -.03, .17, .014, 4], [2.35, -.06, .13, .016, 4], [2.75, .03, .14, .016, 0]];
    const win = (a, y, soft) => { let k = 0; for (const w of W) { const da = Math.abs(a - (w[1] - y) * -w[4] * .55 - w[0]) / w[2], dy = Math.abs(y - w[1]) / w[3]; k = Math.max(k, 1 - sstep(1 - soft, 1 + soft, Math.max(da, dy))); } return k; };
    const lo = mx ? -.052 : -.04, port = (a, y, s) => (1 - sstep(1.12 - s, 1.12 + s, a + (y - .01) * 2.2)) * sstep(lo - s * .1, lo + s * .1, y - a * .012) * (1 - sstep(.066 - s * .1, .066 + s * .1, y));
    for (let q = 0; q <= NY; q++) { const v = q / NY, y = lerp(R[0][0], .156, v < .8 ? v * .9 : .72 + (1 - Math.pow(1 - (v - .8) / .2, 2)) * .28), [rx, rb, rf] = ring(y); for (let k = 0; k <= NT; k++) { const th = (k / NT - .5) * TAU, a = Math.abs(th), c = Math.cos(th), sn = Math.sin(th), jaw = 1 - sstep(-.06, .0, y); let x = Math.sign(sn) * Math.pow(Math.abs(sn), c > 0 ? lerp(.92, 1.05, jaw) : .84) * rx, z = c > 0 ? -Math.pow(c, lerp(.95, 1.35, jaw)) * rf : Math.pow(-c, .86) * rb; const ridge = 1 + .022 * (1 - sstep(0, .012, Math.abs(y - .045 - (a - 1.5) * .02))) * sstep(1.2, 1.5, a), d = (1 - .17 * win(a, y, .14) - .4 * port(a, y, .05)) * ridge; P.push(x * d, y, z * d); U.push(k / NT, (y + .15) / .306); } }
    for (let q = 0; q < NY; q++) for (let k = 0; k < NT; k++) { const a = q * (NT + 1) + k, b = a + NT + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
    // textura do casco
    const TW = 1024, TH = 512, cv = canvas(TW, TH), x2 = cv.getContext('2d'), im = x2.createImageData(TW, TH); for (let q = 0; q < TH; q++) for (let k = 0; k < TW; k++) { const a = Math.abs((k + .5) / TW - .5) * TAU, y = (1 - (q + .5) / TH) * .306 - .15, dk = Math.max(win(a, y, .1), port(a, y, .03)); let c = [30, 31, 33];
      if (mx) { const u = a - (y + .02) * 5; if (u > 1.45 && u < 1.85 && y > -.052 && y < .045 && !(u > 1.58 && u < 1.72 && y < .012)) c = [44, 214, 52]; else if (a > .5 && a < 1.5 && y < -.066 && y > -.118 && (u * 6 % 1 + 1) % 1 < .62) c = [92, 95, 99]; } else if (y < -.118) c = [20, 20, 22]; else if (Math.abs(y - .045 - (a - 1.5) * .02) < .0022 && a > 1.25) c = [58, 60, 63];
      const i = (q * TW + k) * 4; for (let b = 0; b < 3; b++) im.data[i + b] = lerp(c[b], 5, dk); im.data[i + 3] = 255; } x2.putImageData(im, 0, 0);
    x2.fillStyle = '#f2f3f4'; x2.textAlign = 'center'; x2.textBaseline = 'middle'; for (const s of [-1, 1]) { x2.save(); x2.translate(TW * (.5 + s * (mx ? .355 : .25)), TH * (mx ? .57 : .53)); x2.rotate(s * -.1); x2.scale(-1, 1); x2.font = 'italic 900 34px "Arial Narrow",Roboto,sans-serif'; x2.fillText(mx ? '25' : 'VIKING', 0, 0); x2.restore(); }
    const sm = new THREE.MeshPhysicalMaterial({ map: tex(cv, true, false), roughness: mx ? .3 : .5, metalness: .05, clearcoat: mx ? .8 : .25, clearcoatRoughness: mx ? .1 : .45, side: THREE.DoubleSide }); m.shells.push(sm); H.add(new THREE.Mesh(g, sm));
    // pala longa com aberturas
    const vc = canvas(512, 512), vx = vc.getContext('2d'); vx.fillStyle = '#1f2022'; vx.fillRect(0, 0, 512, 512); vx.strokeStyle = '#3a3c3f'; vx.lineWidth = 5; vx.beginPath(); vx.moveTo(196, 512); vx.lineTo(222, 40); vx.moveTo(316, 512); vx.lineTo(290, 40); vx.stroke(); if (mx) { vx.fillStyle = '#2cd634'; vx.fillRect(90, 30, 70, 46); vx.fillRect(352, 30, 70, 46); }
    vx.globalCompositeOperation = 'destination-out'; for (const s of [-1, 1]) for (const [a, b, w, h] of mx ? [[118, 300, 44, 150]] : [[96, 330, 40, 96], [92, 180, 30, 76]]) { vx.beginPath(); vx.moveTo(256 + s * (a - w), b + h / 2); vx.lineTo(256 + s * (a + w), b + h / 2 - 12); vx.lineTo(256 + s * (a + w * .55), b - h / 2); vx.lineTo(256 + s * (a - w * .8), b - h / 2 + 8); vx.fill(); }
    const pg = new THREE.PlaneGeometry(2, 1, 28, 16), pp = pg.attributes.position, L = mx ? .3 : .25; for (let k = 0; k < pp.count; k++) { const u = pp.getX(k), t = pp.getY(k) + .5, au = Math.abs(u); pp.setXYZ(k, u * lerp(.143, mx ? .088 : .1, Math.pow(t, .8)), (mx ? .122 : .128) + t * (mx ? .062 : .03) - Math.pow(au, 2.6) * lerp(.075, .02, t) - .012 * t * t + (1 - sstep(0, .1, Math.abs(au - .23))) * .004, -.045 - t * L + au * au * lerp(.0, .06, t)); } pg.computeVertexNormals();
    const vm = new THREE.MeshStandardMaterial({ map: tex(vc, true, false), alphaTest: .5, roughness: .5, side: THREE.DoubleSide }); H.add(new THREE.Mesh(pg, vm)); const under = pg.clone().translate(0, -.006, .002); H.add(new THREE.Mesh(under, vm));
    for (const s of [-1, 1]) H.add(tube(V3(s * .13, .055, -.055), V3(s * .148, .055, -.057), .009, .008, m.sole, 14), tube(V3(s * .118, -.05, -.085), V3(s * .131, -.05, -.088), .006, .006, m.sole, 12));
    // óculos: aro, lente espelhada e tira
    const lens = new THREE.Mesh(new THREE.SphereGeometry(.128, 28, 10, Math.PI * 1.5 - .8, 1.6, 1.3, .5), m.lens); lens.material.side = THREE.DoubleSide; lens.scale.set(.86, 1.05, 1.12); lens.position.set(0, .008, 0); H.add(lens);
    for (const y of [.043, -.026]) { const f = new THREE.Mesh(new THREE.TorusGeometry(.124, .009, 8, 40, 1.9), m.armor); f.rotation.set(Math.PI / 2, 0, -Math.PI / 2 - .95); f.scale.set(.89, 1.13, 1.1); f.position.y = y; H.add(f); }
    const st = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, .03, 48, 1, true, -1.95, 3.9), m.strap); st.scale.set(.1395, 1, .183); st.position.y = .026; H.add(st);
    return bake(H);
  }
  makeHead() { this.m.shells = []; this.m.strap = new THREE.MeshStandardMaterial({ color: 0x0d0e10, roughness: .8, side: THREE.DoubleSide }); this.head = new THREE.Group(); this.helmets = [this.helmet(0), this.helmet(1)]; this.head.add(...this.helmets); this.g.add(this.head); this.setHelmet(0); }
  setHelmet(i) { this.helmets.forEach((h, k) => h.visible = k === i); }
  between(me, a, b) { const d = this._d || (this._d = V3()); d.copy(b).sub(a); const l = d.length() || 1e-4; me.position.copy(a); me.quaternion.setFromUnitVectors(UP, d.multiplyScalar(1 / l)); me.scale.set(1, l, 1); }
  ik(a, b, l1, l2, pole) { const d = b.clone().sub(a); let l = d.length(); const mx = (l1 + l2) * .998; if (l > mx) { b.copy(a).addScaledVector(d, mx / l); l = mx; } d.normalize(); const x = (l1 * l1 - l2 * l2 + l * l) / (2 * l), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), n = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(); return a.clone().addScaledVector(d, x).addScaledVector(n, h); }
  /* s: {crouch, steer, lean, superman, hands, table, crash, time, look} */
  pose(bike, s) {
    bike.g.updateMatrix(); bike.st.updateMatrix(); const W = Math.sin(s.time * 17), su = s.superman, cr = s.crash, bob = s.pedal * Math.sin(bike.ca * 2) * .012;
    const pel = V3(s.lean * .05 + s.pedal * Math.sin(bike.ca) * .018, .965 - s.crouch * .17 + bob, .33 + s.crouch * .07);
    const che = V3(s.lean * .1, 1.335 - s.crouch * .2 + bob, -.035 + s.crouch * .0);
    if (s.table) { pel.x += s.table * .1; che.x += s.table * .06; }
    if (su) { pel.lerp(V3(0, 1.36, .56), su); che.lerp(V3(0, 1.4, .06), su); }
    if (s.hands) { che.lerp(V3(0, 1.46, .1), s.hands); }
    if (cr) { pel.lerp(V3(0, .95, .2), cr); che.lerp(V3(.05, 1.38, .02), cr); }
    const ax = che.clone().sub(pel).normalize(), rt = V3(1, 0, 0).addScaledVector(ax, -ax.x).normalize(), bk = rt.clone().cross(ax); this.torso.position.copy(pel); this.torso.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(rt, ax, bk));
    const L = (x, y, z) => pel.clone().addScaledVector(rt, x).addScaledVector(ax, y).addScaledVector(bk, z);
    this.head.position.copy(L(0, .69, -.02)).add(V3(0, .0, -.025)); this.head.rotation.set(-.12 - s.crouch * .05 + su * .25 + s.look * .6, -s.steer * .35, -s.lean * .1, 'YXZ');
    for (const i of [0, 1]) {
      const sg = i ? -1 : 1, l = this.leg[i], a = this.arm[i];
      const hip = L(sg * .088, -.035, .01), foot = bike.pedal(i).applyMatrix4(bike.g.matrix).add(V3(0, .035, .015));
      if (su) foot.lerp(V3(sg * .13, 1.3 + W * .01 * sg, 1.42), su); if (cr) foot.lerp(V3(sg * .3, .3 + .15 * Math.sin(s.time * 9 + i * 2), .25 + .35 * Math.cos(s.time * 8 + i * 3)), cr);
      const ank = foot.clone().add(V3(0, .075, .045)); const kn = this.ik(hip, ank, .435, .435, V3(sg * .42, .25, -1)); foot.copy(ank).add(V3(0, -.075, -.045));
      l.hip.position.copy(hip); this.between(l.th, hip, kn); l.kn.position.copy(kn); this.between(l.sh, kn, ank); l.foot.position.copy(foot); l.foot.rotation.set(su * 1.2 + (s.pedal ? .12 * Math.sin(bike.ca) * sg : -.08), -sg * .12, 0); this.orientPad(l.pad, kn, hip, ank);
      const sho = L(sg * .185, .452, .0), hd = bike.grips[i ? 0 : 1].clone().applyMatrix4(bike.st.matrix).applyMatrix4(bike.g.matrix), grip = hd.clone(); hd.add(V3(0, .012, .03));
      if (s.hands) hd.lerp(V3(sg * .74, 1.62 + W * .012, .0), s.hands); if (cr) hd.lerp(V3(sg * .5, 1.5 + .2 * Math.sin(s.time * 11 + i * 2), -.35 + .2 * Math.cos(s.time * 10)), cr);
      const el = this.ik(sho, hd, .3, .29, V3(sg * 1, .28 - s.hands, .35)); a.s.position.copy(sho); this.between(a.up, sho, el); a.el.position.copy(el); this.between(a.fo, el, hd); this.orientPad(a.pad, el, sho, hd, true);
      a.hand.position.copy(hd).add(V3(0, 0, -.022)); a.hand.quaternion.copy(bike.g.quaternion).multiply(bike.st.quaternion); if (s.hands > .1 || cr) a.hand.quaternion.setFromUnitVectors(V3(0, 0, -1), hd.clone().sub(el).normalize());
    }
  }
  orientPad(p, j, a, b, back) { const up = a.clone().sub(b).normalize(), out = j.clone().multiplyScalar(2).sub(a).sub(b); if (out.lengthSq() < 1e-6) out.set(0, 0, -1); out.addScaledVector(up, -out.dot(up)).normalize(); const z = out.negate(), x = up.clone().cross(z); p.position.copy(j); p.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, up, z)); }
}
