/* Bicicleta Viking X Tuff 25 e ciclista com cinemática inversa. Frente = -z, chão em y = 0. */
'use strict';
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V3(0, 1, 0);
const PAINTS = [['Laranja', 0xe8480c], ['Preto', 0x101114], ['Azul', 0x0b4fc4], ['Verde', 0x3fa51e], ['Branco', 0xe6e8ea], ['Vermelho', 0xb80d14]];
const WR = .335, REAR = V3(0, WR, .5), FRONT = V3(0, WR, -.63), BB = V3(0, .33, .09), CRANK = .17;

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

class Bike {
  constructor() {
    const S = (color, roughness, metalness, x = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...x });
    const m = this.m = { paint: new THREE.MeshPhysicalMaterial({ color: PAINTS[0][1], roughness: .34, metalness: .25, clearcoat: 1, clearcoatRoughness: .06 }), black: S(0x141517, .42, .5), rubber: S(0x1a1a1b, .92, 0), alu: S(0xb9bdc2, .3, 1), dark: S(0x33363a, .35, .9), gold: S(0xc99a3a, .25, 1), grip: S(0x202124, .95, 0), red: S(0xc41d12, .4, .3) };
    this.g = new THREE.Group(); const F = new THREE.Group();
    const seatT = V3(0, .70, .245), headT = V3(0, .90, -.395), headB = V3(0, .775, -.445), hd = headT.clone().sub(headB).normalize(); this.axis = hd; this.headT = headT;
    // quadro de alumínio: tubos grossos com reforços
    F.add(tube(headB, headT, .029, .027, m.paint, 20), tube(headB.clone().addScaledVector(hd, .03).add(V3(0, 0, .01)), BB, .034, .029, m.paint, 20), tube(headT.clone().addScaledVector(hd, -.028), seatT.clone().add(V3(0, -.045, -.012)), .025, .02, m.paint, 18), tube(BB, seatT, .021, .018, m.paint, 18));
    F.add(ball(headB.clone().add(V3(0, .012, .035)), .04, m.paint, .75, 1, 1.5));
    const bbs = tube(V3(-.042, .33, .09), V3(.042, .33, .09), .029, .029, m.paint, 20); F.add(bbs);
    for (const s of [-1, 1]) {
      const ax = V3(s * .068, WR, .5); F.add(curveTube([V3(s * .03, .332, .13), V3(s * .05, .325, .24), V3(s * .064, .33, .38), ax], .0115, m.paint), curveTube([V3(s * .014, .665, .235), V3(s * .048, .58, .31), V3(s * .064, .45, .41), ax], .0095, m.paint));
      const dp = new THREE.Mesh(new THREE.BoxGeometry(.007, .07, .06), m.paint); dp.position.copy(ax); F.add(dp); F.add(tube(headT, headB, .001, .001, m.black));
    }
    F.add(tube(V3(-.05, .57, .315), V3(.05, .57, .315), .007, .007, m.paint));
    for (const p of [headT, headB]) F.add(tube(p.clone().addScaledVector(hd, -.006), p.clone().addScaledVector(hd, .008), .032, .032, m.gold, 20));
    // canote e selim baixo de freeride
    F.add(tube(seatT, V3(0, .80, .28), .0145, .0145, m.black), tube(seatT.clone().add(V3(0, -.008, 0)), seatT.clone().add(V3(0, .012, .003)), .023, .023, m.dark));
    const sd = new THREE.Mesh(loft([[-.15, .012, .012], [-.13, .021, .017], [-.03, .03, .02], [.05, .056, .024], [.1, .073, .026], [.13, .068, .023], [.142, .045, .012]], 20), m.black); sd.rotation.x = Math.PI / 2 - .12; sd.position.set(0, .825, .285); F.add(sd);
    for (const s of [-1, 1]) F.add(curveTube([V3(s * .012, .815, .16), V3(s * .022, .797, .23), V3(s * .022, .797, .31), V3(s * .03, .815, .39)], .0035, m.alu, 12));
    // cabos, gancheira, pinça de freio traseiro
    F.add(curveTube([V3(.02, .86, -.38), V3(.037, .68, -.24), V3(.037, .4, .02), V3(.05, .345, .2), V3(.075, .35, .44)], .0028, m.black), curveTube([V3(-.02, .86, -.38), V3(-.037, .68, -.24), V3(-.037, .42, .03), V3(-.055, .345, .2), V3(-.07, .4, .42)], .0028, m.black));
    const cal = new THREE.Mesh(new THREE.BoxGeometry(.03, .055, .04), m.dark); cal.position.set(-.052, .41, .455); F.add(cal);
    F.add(tube(V3(.072, .335, .5), V3(.078, .235, .53), .012, .012, m.dark), tube(V3(.055, .245, .53), V3(.066, .245, .53), .027, .027, m.black), tube(V3(.055, .3, .515), V3(.066, .3, .515), .022, .022, m.black));
    // corrente
    F.add(tube(V3(.05, .407, .1), V3(.05, .378, .5), .0045, .0045, m.dark, 6), tube(V3(.05, .253, .1), V3(.06, .22, .53), .0045, .0045, m.dark, 6));
    this.g.add(bake(F));
    // adesivos
    const decal = (txt, w, h, a, b, off, px) => { for (const s of [-1, 1]) { const c = canvas(1024, 128), g = c.getContext('2d'); g.font = `italic 900 ${px}px "Arial Narrow",Roboto,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 12; g.strokeStyle = 'rgba(10,10,12,.85)'; g.lineJoin = 'round'; g.strokeText(txt, 512, 68); g.fillStyle = '#fff'; g.fillText(txt, 512, 68); const me = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex(c, true, false), transparent: true, roughness: .4, polygonOffset: true, polygonOffsetFactor: -2 })); const d = b.clone().sub(a).normalize(); me.position.copy(a).lerp(b, .5); me.position.x = s * off; const x = d.clone().multiplyScalar(s > 0 ? -1 : 1), z = V3(s, 0, 0), y = z.clone().cross(x); me.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); this.g.add(me); } };
    decal('VIKING', .42, .054, headB, BB, .0345, 118); decal('X TUFF 25', .3, .036, headT.clone().add(V3(0, -.028, 0)), seatT.clone().add(V3(0, -.045, 0)), .025, 112);
    // rodas
    this.rw = this.wheel(true); this.rw.position.copy(REAR); this.g.add(this.rw);
    // conjunto dianteiro gira no eixo da direção
    this.st = new THREE.Group(); this.st.position.copy(headT); this.g.add(this.st); const K = new THREE.Group(), o = p => p.clone().sub(headT);
    const crown = headB.clone().addScaledVector(hd, -.035), dir = FRONT.clone().sub(crown).normalize();
    K.add(tube(o(headT), o(headT.clone().addScaledVector(hd, .05)), .017, .017, m.dark)); const cr = new THREE.Mesh(new THREE.BoxGeometry(.17, .04, .055), m.black); cr.position.copy(o(crown)); K.add(cr);
    for (const s of [-1, 1]) { const a = crown.clone().setX(s * .067), b = FRONT.clone().setX(s * .067).add(V3(0, 0, .02)), mid = a.clone().lerp(b, .42); K.add(tube(o(a.clone().addScaledVector(dir, -.03)), o(mid), .0165, .0165, m.alu, 16), tube(o(mid), o(b), .025, .021, m.black, 16), tube(o(mid), o(mid.clone().addScaledVector(dir, .018)), .0275, .0275, m.dark, 16)); }
    K.add(curveTube([o(crown.clone().lerp(FRONT, .45).setX(-.067)), o(crown.clone().lerp(FRONT, .4).add(V3(0, .09, -.05))), o(crown.clone().lerp(FRONT, .45).setX(.067))], .013, m.black));
    const fc = new THREE.Mesh(new THREE.BoxGeometry(.032, .06, .04), m.dark); fc.position.copy(o(V3(-.052, .4, -.57))); K.add(fc);
    // mesa, guidão alto, manoplas, manetes
    const cl = V3(0, .965, -.43); K.add(tube(o(headT.clone().addScaledVector(hd, .035)), o(cl), .02, .022, m.black)); K.add(curveTube([[-.39, 1.03, -.385], [-.22, 1.02, -.405], [-.1, .97, -.428], [0, .965, -.43], [.1, .97, -.428], [.22, 1.02, -.405], [.39, 1.03, -.385]].map(p => o(V3(...p))), .0125, m.black, 60));
    this.grips = [-1, 1].map(s => o(V3(s * .33, 1.028, -.392)));
    for (const s of [-1, 1]) { K.add(tube(o(V3(s * .265, 1.024, -.398)), o(V3(s * .395, 1.031, -.385)), .017, .017, m.grip), tube(o(V3(s * .391, 1.03, -.385)), o(V3(s * .4, 1.031, -.385)), .019, .019, m.red), tube(o(V3(s * .24, 1.018, -.425)), o(V3(s * .345, 1.0, -.46)), .005, .004, m.alu, 8), ball(o(V3(s * .235, 1.02, -.415)), .017, m.dark)); K.add(curveTube([o(V3(s * .225, 1.02, -.42)), o(V3(s * .12, 1.05, -.52)), o(V3(s * .03, .93, -.5)), o(V3(s * .02, .84, -.42))], .003, m.black, 16)); }
    this.st.add(bake(K)); this.fw = this.wheel(false); this.fw.position.copy(o(FRONT)); this.st.add(this.fw);
    // pedivela
    this.cr = new THREE.Group(); this.cr.position.copy(BB); const X = new THREE.Group(); const ring = new THREE.Mesh(new THREE.TorusGeometry(.074, .0045, 6, 44), m.dark); ring.rotation.y = Math.PI / 2; ring.position.x = .05; X.add(ring);
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; X.add(tube(V3(.05, 0, 0), V3(.05, Math.cos(a) * .074, Math.sin(a) * .074), .009, .005, m.dark, 8)); }
    X.add(tube(V3(-.075, 0, 0), V3(.075, 0, 0), .012, .012, m.alu), tube(V3(.07, 0, 0), V3(.08, -CRANK, 0), .015, .011, m.black), tube(V3(-.07, 0, 0), V3(-.08, CRANK, 0), .015, .011, m.black)); this.cr.add(bake(X)); this.g.add(this.cr);
    this.pd = [1, -1].map(s => { const p = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(.095, .017, .1), m.red); b.position.x = s * .135; p.add(b, tube(V3(s * .08, 0, 0), V3(s * .14, 0, 0), .006, .006, m.alu)); const q = bake(p); this.g.add(q); return q; });
    this.setCrank(0);
  }
  wheel(rear) {
    const m = this.m, w = new THREE.Group(), T = (r, t, mat, sx = 1) => { const q = new THREE.Mesh(new THREE.TorusGeometry(r, t, 10, 64), mat); q.rotation.y = Math.PI / 2; q.scale.z = sx; return q; };
    w.add(T(.304, .0275, m.rubber, 1.05), T(.272, .0125, m.black, 1.25)); const kb = new THREE.BoxGeometry(.013, .011, .015);
    for (let i = 0; i < 66; i++) for (let j = -2; j <= 2; j++) { if ((i + j) % 2) continue; const a = i / 66 * TAU, th = j * .42, k = new THREE.Mesh(kb, m.rubber), R = .304 + Math.cos(th) * .0305; k.position.set(Math.sin(th) * .031, Math.cos(a) * R, Math.sin(a) * R); k.rotation.set(a, 0, -th, 'XYZ'); w.add(k); }
    for (let i = 0; i < 32; i++) { const a = i / 32 * TAU, b = a + (i % 4 < 2 ? .55 : -.55), s = i % 2 ? 1 : -1; w.add(tube(V3(s * .028, Math.cos(b) * .024, Math.sin(b) * .024), V3(0, Math.cos(a) * .265, Math.sin(a) * .265), .0011, .0011, m.alu, 4)); }
    w.add(tube(V3(-.05, 0, 0), V3(.05, 0, 0), .015, .015, m.dark), tube(V3(-.032, 0, 0), V3(-.026, 0, 0), .027, .027, m.gold), tube(V3(.026, 0, 0), V3(.032, 0, 0), .027, .027, m.gold));
    const disc = new THREE.Mesh(new THREE.RingGeometry(.058, .08, 40), new THREE.MeshStandardMaterial({ color: 0xc9ccd0, metalness: 1, roughness: .28, side: THREE.DoubleSide })); disc.rotation.y = Math.PI / 2; disc.position.x = -.046; w.add(disc);
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; w.add(tube(V3(-.046, 0, 0), V3(-.046, Math.cos(a + .3) * .06, Math.sin(a + .3) * .06), .005, .003, m.dark, 6)); }
    if (rear) for (let i = 0; i < 7; i++) w.add(tube(V3(.036 + i * .004, 0, 0), V3(.038 + i * .004, 0, 0), .054 - i * .005, .054 - i * .005, m.alu, 28));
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
    this.m.shell.color.set(lum < .06 ? 0x1a1c20 : c); this.m.acc.color.set(lum < .06 ? 0xc9ced4 : c);
  }
  pad(r, len) { const g = new THREE.Group(), s = new THREE.Mesh(loft([[-len * .55, r * .9, r * .9], [-len * .3, r * 1.08, r * 1.12], [0, r * 1.16, r * 1.24], [len * .3, r * 1.08, r * 1.12], [len * .5, r * .95, r * .95]], 18, 1, false), this.m.armor), c = new THREE.Mesh(new THREE.SphereGeometry(r * .92, 16, 12), this.m.acc); c.scale.set(.75, len * 4.2, .42); c.position.z = -r * .96; s.castShadow = true; g.add(s, c); this.g.add(g); return g; }
  shoe() { const g = new THREE.Group(), up = new THREE.Mesh(loft([[-.105, .03, .032, 0, .0], [-.09, .04, .05, 0, .012], [-.03, .042, .06, 0, .02], [.05, .047, .045, 0, .008], [.12, .05, .035, 0, -.002], [.165, .042, .026, 0, -.008], [.185, .02, .012, 0, -.01]], 18), this.m.shoe); up.rotation.x = -Math.PI / 2; up.position.y = .02; up.castShadow = true; const so = new THREE.Mesh(loft([[-.11, .025, .012], [-.09, .042, .013], [0, .04, .013], [.1, .053, .013], [.16, .046, .013], [.19, .02, .01]], 18, .8), this.m.sole); so.rotation.x = -Math.PI / 2; so.position.y = -.024; g.add(up, so); this.g.add(g); return g; }
  hand() { const g = new THREE.Group(); g.add(ball(V3(0, .012, .022), .038, this.m.glove, 1.15, .72, 1.05)); for (let i = 0; i < 4; i++) { const x = -.03 + i * .02; g.add(ball(V3(x, .02, -.014), .0135, this.m.glove, .8, 1, 1.4), ball(V3(x, .002, -.028), .0125, this.m.glove, .8, 1.4, 1)); } g.add(ball(V3(0, .022, -.012), .02, this.m.armor, 1.9, .5, .7)); const b = bake(g); this.g.add(b); return b; }
  makeHead() {
    const m = this.m, H = new THREE.Group(), sh = new THREE.Mesh(new THREE.SphereGeometry(.142, 36, 26), m.shell), p = sh.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); z *= 1.14; if (z < 0 && y < .05) { const k = sstep(.05, 0, y) * sstep(0, -.06, z); z = lerp(z, Math.max(z, -.075), k); } y *= y < 0 ? 1.06 : 1; if (y < -.1) y = -.1 - (y + .1) * .2; x *= .93; p.setXYZ(i, x, y, z); } sh.geometry.computeVertexNormals(); H.add(sh);
    // queixeira
    const pts = []; for (let i = 0; i <= 16; i++) { const a = (i / 16 - .5) * Math.PI * 1.06; pts.push(V3(Math.sin(a) * .122, -.088 - Math.cos(a) * .006, -.055 - Math.pow(Math.cos(a), .8 || 1) * .128)); } pts.forEach(v => { if (isNaN(v.z)) v.z = -.05; });
    const chin = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, .031, 12), m.shell); chin.geometry.translate(0, .088, 0); chin.geometry.scale(1.03, 1.65, 1); chin.geometry.translate(0, -.082, 0); H.add(chin);
    for (const s of [-1, 0, 1]) H.add(ball(V3(s * .045, -.094, -.207 + Math.abs(s) * .012), .016, m.armor, 1.1, .8, .5));
    // óculos
    const lens = new THREE.Mesh(new THREE.SphereGeometry(.128, 28, 10, Math.PI * 1.5 - .85, 1.7, 1.28, .52), m.lens); lens.scale.set(.93, 1.05, 1.13); lens.material.side = THREE.DoubleSide; H.add(lens);
    const fr = new THREE.Mesh(new THREE.TorusGeometry(.129, .0095, 8, 48), m.armor); fr.rotation.x = Math.PI / 2; fr.scale.set(.95, 1.14, 1.1); for (const y of [.043, -.036]) { const f = fr.clone(); f.position.y = y; H.add(f); }
    const strap = new THREE.Mesh(new THREE.CylinderGeometry(.1445, .1445, .032, 40, 1, true, Math.PI * 1.5, Math.PI), m.armor); strap.scale.set(.94, 1, 1.14); strap.rotation.y = Math.PI; strap.position.y = .004; strap.material = m.armor.clone(); strap.material.side = THREE.DoubleSide; strap.rotation.y = 0; strap.geometry = new THREE.CylinderGeometry(.1445, .1445, .032, 40, 1, true, -Math.PI / 2, Math.PI); H.add(strap);
    // pala
    const vg = new THREE.PlaneGeometry(.215, .15, 12, 6), v = vg.attributes.position; for (let i = 0; i < v.count; i++) { const x = v.getX(i), t = (v.getY(i) + .075) / .15; v.setXYZ(i, x * (1 - t * .18), .112 - x * x * 3.2 + t * .038, -.085 - t * .15 + x * x * 1.2); } vg.computeVertexNormals(); const vm = m.acc.clone(); this.m.visor = vm; vm.side = THREE.DoubleSide; vm.color.set(0x17191d); H.add(new THREE.Mesh(vg, vm));
    // entradas de ar e faixa
    for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) H.add(ball(V3(s * .052, .127 - i * i * .014, -.03 + i * .058), .02, m.armor, .62, .42, 1.3)); H.add(ball(V3(s * .128, -.045, .03), .024, m.armor, .3, .8, 1.5)); }
    const st = new THREE.Mesh(new THREE.TorusGeometry(.1435, .009, 6, 40, Math.PI * .95), new THREE.MeshStandardMaterial({ color: 0xf2f3f4, roughness: .35 })); st.rotation.set(0, Math.PI / 2, 0); st.scale.set(1.14, 1, 1); H.add(st);
    H.add(ball(V3(0, -.02, -.02), .115, m.armor, .95, .95, .9));
    this.head = bake(H); this.g.add(this.head);
  }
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
