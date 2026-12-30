/* Física, câmera, controles, som e interface. */
'use strict';
{
const $ = id => document.getElementById(id), store = { get(k, d) { try { return JSON.parse(localStorage.getItem('xtuff.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('xtuff.' + k, JSON.stringify(v)); } catch { } } };
const G = 9.81, opt = store.get('opt', { track: 4, paint: 0, sound: true, quality: 'auto' });
/* perfil, carteira e guarda-roupa */
const gar = store.get('gar', null) || { pts: Object.keys(localStorage).filter(k => k.startsWith('xtuff.rec.')).reduce((a, k) => a + (store.get(k.slice(6), {}).score || 0), 0), own: [], sex: 'm', bike: 'viking', out: 'equipe', hel: opt.helmet ? 'cross' : 'enduro', kit: 'basico' };
const saveGar = () => store.set('gar', gar), owns = i => !i.price || gar.own.includes(i.id), nf = n => n.toLocaleString('pt-BR');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: true, powerPreference: 'high-performance' }); }
catch (e) { $('load').textContent = 'Este aparelho não conseguiu iniciar os gráficos 3D (WebGL). Atualize o navegador ou o Android System WebView.'; throw e; }
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .9; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
let bike = null, B = CATALOG.bike[0]; const garage = {};
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, 1, .1, 4000);
const T = makeTextures(), world = new World(scene, renderer, T), rider = new Rider(T), root = new THREE.Group();
root.rotation.order = 'YXZ'; root.add(rider.g);
function setBike(it) { B = it; const b = garage[it.id] || (garage[it.id] = it.make()); if (b === bike) return; if (bike) root.remove(bike.g); bike = b; b.g.rotation.order = 'YXZ'; root.add(b.g); b.setCrank(Math.PI / 2); document.body.classList.toggle('eletrica', !!b.electric); }
setBike(itemOf('bike', gar.bike)); scene.add(root);

/* ---------- Resolução adaptativa ---------- */
let pr = 1, prMax = 1;
function quality() { const d = devicePixelRatio || 1; prMax = { auto: Math.min(d, 1.5), alta: Math.min(d, 2), leve: Math.min(d, .9) }[opt.quality] || 1; tier = opt.quality === 'leve' ? 0 : 2; post.grade = opt.natural ? 0 : 1; pr = prMax; world.lite(opt.quality === 'leve'); const s = opt.quality === 'leve' ? 1024 : 2048; if (world.sun.shadow.mapSize.x !== s) { world.sun.shadow.mapSize.set(s, s); if (world.sun.shadow.map) { world.sun.shadow.map.dispose(); world.sun.shadow.map = null; } } resize(); }
function resize() { renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); post.setup(renderer.domElement.width, renderer.domElement.height, tier); $('vig').hidden = post.tier > 0; }
addEventListener('resize', resize);
let slowT = 0, frames = 0;
function adapt(dt) { if (opt.quality !== 'auto') return; slowT += dt; if (++frames < 45) return; const a = slowT / frames; slowT = frames = 0; const o = pr; if (a > 1 / 40) { if (pr > prMax * .72) pr *= .87; else if (tier > 0) { tier--; pr = prMax * .85; if (!tier) world.lite(true); resize(); return; } else pr = Math.max(.5, pr * .87); } else if (a < 1 / 57 && pr < prMax) pr = Math.min(prMax, pr * 1.05); if (Math.abs(o - pr) > .01) resize(); }

/* ---------- Partículas de poeira ---------- */
/* farol da pista noturna */
const lamp = new THREE.SpotLight(0xfff0d6, 0, 75, .72, 1, 1.6); lamp.visible = false; scene.add(lamp, lamp.target); const lp = V3(0, 0, 0), ld = V3(0, 0, -1);
const post = new Post(renderer, world); let tier = 2;
function headlight() { if (!lamp.visible) return; root.updateMatrixWorld(true); bike.st.localToWorld(lp.set(0, .115, -.13)); ld.set(0, -.12, -1).transformDirection(bike.st.matrixWorld); lamp.position.copy(lp); lamp.target.position.copy(lp).addScaledVector(ld, 10); lamp.target.updateMatrixWorld(); }
function draw() { headlight(); post.render(scene, cam, { speed: calm || mode === 'menu' || mode === 'shop' || mode === 'done' ? 0 : Math.min(1.25, clamp((P.v - 8) / 11, 0, 1) + P.boost * .3), time, lamp: lamp.visible, lampPos: lp, lampDir: ld }); }
cam.layers.enable(1);
/* neve caindo: uma caixa de flocos que acompanha a câmera */
const fallU = { uT: windU, uC: { value: new THREE.Vector3() }, k: { value: 600 }, map: { value: T.puff } }, fallG = new THREE.BufferGeometry(); { const a = new Float32Array(1500 * 3); for (let i = 0; i < a.length; i++) a[i] = Math.random(); fallG.setAttribute('position', new THREE.BufferAttribute(a, 3)); }
const fall = new THREE.Points(fallG, new THREE.ShaderMaterial({ uniforms: fallU, transparent: true, depthWrite: false, vertexShader: 'uniform float uT,k; uniform vec3 uC; varying float vA; void main(){ vec3 B=vec3(34.,18.,34.); vec3 q=position*B+vec3(sin(uT*.7+position.y*40.)*.5+uT*.5,-uT*(1.1+position.x*.7),uT*.25); q=mod(q-uC,B)-B*.5+uC; vec4 m=modelViewMatrix*vec4(q,1.); vA=smoothstep(17.,11.,length(q-uC))*smoothstep(.6,2.5,-m.z); gl_PointSize=clamp((.022+position.z*.022)*k/-m.z,1.,22.); gl_Position=projectionMatrix*m; }', fragmentShader: 'uniform sampler2D map; varying float vA; void main(){ gl_FragColor=vec4(vec3(.95,.93,.95),texture2D(map,gl_PointCoord).a*vA*.9);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); fall.frustumCulled = false; fall.visible = false; fall.layers.set(1); scene.add(fall);
const NP = 220, pp = new Float32Array(NP * 3).fill(-9999), pa = new Float32Array(NP * 2), pv = Array.from({ length: NP }, () => [0, 0, 0, 0, 1, 1]); let pi_ = 0;
const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3)); pg.setAttribute('a', new THREE.BufferAttribute(pa, 2));
const dustU = { map: { value: T.puff }, col: { value: new THREE.Color(0xb59a76) }, k: { value: 600 } };
const dust = new THREE.Points(pg, new THREE.ShaderMaterial({ uniforms: dustU, transparent: true, depthWrite: false, vertexShader: 'attribute vec2 a; varying float vA; uniform float k; void main(){ vA=a.y; vec4 m=modelViewMatrix*vec4(position,1.); gl_PointSize=min(260.,a.x*k/-m.z); gl_Position=projectionMatrix*m; }', fragmentShader: 'uniform sampler2D map; uniform vec3 col; varying float vA; void main(){ gl_FragColor=vec4(col,texture2D(map,gl_PointCoord).a*vA);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); dust.frustumCulled = false; scene.add(dust);
function puff(x, y, z, n, sp, big = 1) { if (!world.course.t.snow && world.course.wet(x, -z) > .4) { splash(x, y, z, Math.min(9, n * 3)); return; } for (let i = 0; i < n; i++) { const k = pi_ = (pi_ + 1) % NP, R = Math.random; pp.set([x + (R() - .5) * .3, y + .05, z + (R() - .5) * .3], k * 3); pv[k] = [(R() - .5) * sp, R() * sp * .55 + .2, (R() - .5) * sp, 1, .55 + R() * .7, (.18 + R() * .3) * big]; } }
const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(.014, 5, 4), new THREE.MeshStandardMaterial({ color: 0x5b4732, roughness: .1 }), 90), dv = Array.from({ length: 90 }, () => [0, -999, 0, 0, 0, 0]), dm = new THREE.Matrix4(); let di = 0; drops.frustumCulled = false; scene.add(drops);
function splash(x, y, z, n) { const R = Math.random; for (let i = 0; i < n; i++) dv[di = (di + 1) % 90] = [x, y + .08, z, (R() - .5) * 3 + Math.sin(P.yaw) * P.v * .45, 1.2 + R() * 2.4, (R() - .5) * 2 - Math.cos(P.yaw) * P.v * .45]; }
function stepDrops(dt) { dv.forEach((v, i) => { if (v[1] > -900) { v[4] -= 9.8 * dt; v[0] += v[3] * dt; v[1] += v[4] * dt; v[2] += v[5] * dt; if (v[4] < -6) v[1] = -999; } dm.makeTranslation(v[0], v[1], v[2]); drops.setMatrixAt(i, dm); }); drops.instanceMatrix.needsUpdate = true; }
function stepDust(dt) { for (let i = 0; i < NP; i++) { const v = pv[i]; if (v[3] <= 0) { pa[i * 2 + 1] = 0; continue; } v[3] -= dt / v[4]; for (let j = 0; j < 3; j++) { pp[i * 3 + j] += v[j] * dt; v[j] *= 1 - 1.8 * dt; } pa[i * 2] = v[5] * (1 + (1 - v[3]) * 3); pa[i * 2 + 1] = Math.max(0, v[3]) * .32; } stepDrops(dt); pg.attributes.position.needsUpdate = pg.attributes.a.needsUpdate = true; dustU.k.value = fallU.k.value = renderer.domElement.height * .9; fallU.uC.value.copy(cam.position); }

/* ---------- Som sintetizado ---------- */
const snd = { ctx: null };
function audio() {
  if (snd.ctx) { snd.ctx.resume(); return; } const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  try { const c = snd.ctx = new AC(), b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; snd.b = b; snd.out = c.createGain(); snd.out.gain.value = opt.sound ? .8 : 0; snd.out.connect(c.destination);
    const loop = (type, f, q) => { const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; s.connect(fl).connect(g).connect(snd.out); s.start(); return { fl, g }; }; snd.wind = loop('bandpass', 500, .6); snd.tire = loop('lowpass', 260, .8); snd.skid = loop('bandpass', 1500, 1.2); { const f = c.createBiquadFilter(), g = c.createGain(), a = c.createOscillator(), b2 = c.createOscillator(); a.type = 'sawtooth'; b2.type = 'triangle'; f.type = 'lowpass'; f.frequency.value = 900; g.gain.value = 0; a.connect(f); b2.connect(f); f.connect(g).connect(snd.out); a.start(); b2.start(); snd.mot = { a, b2, f, g }; } } catch { snd.ctx = null; }
}
function hitSnd(f, vol, len = .2) { const c = snd.ctx; if (!c) return; const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = snd.b; fl.type = 'lowpass'; fl.frequency.value = f; g.gain.setValueAtTime(vol, c.currentTime); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + len); s.connect(fl).connect(g).connect(snd.out); s.start(0, Math.random()); s.stop(c.currentTime + len); }
function ding(fs) { const c = snd.ctx; if (!c) return; fs.forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * .08; o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.13, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + .4); o.connect(g).connect(snd.out); o.start(t); o.stop(t + .45); }); }
let tick = 0;
function mix(dt) { const c = snd.ctx; if (!c) return; const on = mode === 'ride' || mode === 'done', v = on ? P.v : 0, t = c.currentTime; snd.wind.g.gain.setTargetAtTime(Math.min(.35, v * v * .0011), t, .1); snd.wind.fl.frequency.setTargetAtTime(280 + v * 45, t, .1); snd.tire.g.gain.setTargetAtTime(P.air || P.crash ? 0 : Math.min(.55, v * .038), t, .04); snd.tire.fl.frequency.setTargetAtTime(150 + v * 22, t, .1); snd.skid.g.gain.setTargetAtTime(on && !P.air && !P.crash && inp.brake && v > 2 ? .13 : 0, t, .04); if (snd.mot) { const m = snd.mot, w = on && bike.electric && !P.crash, f = 70 + v * 17 + P.boost * 190; m.a.frequency.setTargetAtTime(f, t, .06); m.b2.frequency.setTargetAtTime(f * 2.98, t, .06); m.f.frequency.setTargetAtTime(500 + P.boost * 2200, t, .08); m.g.gain.setTargetAtTime(w ? (pedalling ? .035 : .008) + P.boost * .1 : 0, t, .06); }
  if (on && !pedalling && !P.boost && v > 1) { tick += v * dt * 5; if (tick > 1) { tick %= 1; hitSnd(6500, .05, .02); } } }

/* ---------- Entrada ---------- */
const inp = { x: 0, y: 0, pedal: false, brake: false, jump: false, sup: false, table: false, hands: false, turbo: false }, keys = {}, touch = { x: 0, y: 0 }, held = {};
const KM = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', Space: 'jump', KeyJ: 'sup', KeyK: 'table', KeyL: 'hands', ShiftLeft: 'turbo', ShiftRight: 'turbo' };
addEventListener('keydown', e => { if (e.code === 'Escape' || e.code === 'KeyP') { if (mode === 'ride') pause(); else if (mode === 'pause') resume(); else if (mode === 'shop') toMenu(); return; } if (e.code === 'KeyR' && mode === 'ride' && !e.repeat) return begin(); const k = KM[e.code]; if (k && mode === 'ride') { keys[k] = true; e.preventDefault(); } });
addEventListener('keyup', e => { const k = KM[e.code]; if (k) keys[k] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; for (const k in held) held[k] = false; if (mode === 'ride') pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (mode === 'ride') pause(); snd.ctx && snd.ctx.suspend(); } else snd.ctx && snd.ctx.resume(); });
const stick = $('stick'), knob = $('knob'), zone = $('zone'); let sid = null, sx = 0, sy = 0;
const moveStick = e => { const R = stick.offsetWidth * .38; let x = e.clientX - sx, y = e.clientY - sy; const l = Math.hypot(x, y); if (l > R) { x *= R / l; y *= R / l; } knob.style.transform = `translate(${x}px,${y}px)`; const dz = v => Math.abs(v) < .1 ? 0 : (v - Math.sign(v) * .1) / .9; touch.x = dz(x / R); touch.y = dz(y / R); };
zone.addEventListener('pointerdown', e => { if (sid !== null) return; sid = e.pointerId; zone.setPointerCapture(sid); const r = zone.getBoundingClientRect(), h = stick.offsetWidth / 2; sx = clamp(e.clientX, r.left + h, r.right - h); sy = clamp(e.clientY, r.top + h, r.bottom - h); stick.style.left = sx - r.left - h + 'px'; stick.style.top = sy - r.top - h + 'px'; stick.style.bottom = 'auto'; stick.classList.add('on'); moveStick(e); });
zone.addEventListener('pointermove', e => { if (e.pointerId === sid) moveStick(e); });
const endStick = e => { if (e.pointerId !== sid) return; sid = null; touch.x = touch.y = 0; knob.style.transform = ''; stick.classList.remove('on'); stick.style.left = stick.style.top = stick.style.bottom = ''; };
zone.addEventListener('pointerup', endStick); zone.addEventListener('pointercancel', endStick);
document.querySelectorAll('[data-k]').forEach(b => { const k = b.dataset.k, set = v => { held[k] = v; b.classList.toggle('on', v); }; b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); set(true); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => set(false)); });
addEventListener('contextmenu', e => e.preventDefault());
function readInput(dt) { const kx = (keys.r ? 1 : 0) - (keys.l ? 1 : 0), ky = (keys.d ? 1 : 0) - (keys.u ? 1 : 0), tx = clamp(kx + touch.x, -1, 1); inp.x += (tx - inp.x) * Math.min(1, dt * 11); inp.y = clamp(ky + touch.y, -1, 1); inp.pedal = !!(keys.u || held.pedal); inp.brake = !!(keys.d || held.brake); for (const k of ['jump', 'sup', 'table', 'hands', 'turbo']) inp[k] = !!(keys[k] || held[k]); if (game.auto) game.auto(inp, P); }

/* ---------- Estado e física ---------- */
let mode = 'menu', time = 0, clock = 0, score = 0, best = { air: 0, combo: 0, falls: 0 }, count = 0, pedalling = false;
const P = { x: 0, d: 0, y: 0, v: 0, vy: 0, yaw: 0, pitch: 0, lean: 0, spin: 0, flip: 0, air: false, airT: 0, charge: 0, gvy: 0, crash: 0, sup: 0, table: 0, hands: 0, held: 0, tricks: {}, susp: 0, sv: 0, slide: 0, crouch: 0, steer: 0, boost: 0, batt: 1, turbo: false };
let C;
const Hh = (x, d) => C.H(x, d);
function place(d, v) { Object.assign(P, { d, x: C.C(d), y: Hh(C.C(d), d), v, vy: 0, yaw: C.yaw(d), lean: 0, spin: 0, flip: 0, air: false, airT: 0, crash: 0, charge: 0, sup: 0, table: 0, hands: 0, susp: 0, sv: 0, crouch: 0, tricks: {}, gvy: 0, turbo: false }); P.pitch = groundPitch(); }
function groundPitch() { const s = Math.sin(P.yaw), c = Math.cos(P.yaw), h = Hh(P.x, P.d), r = Hh(P.x - s * .5, P.d - c * .5); let f = Hh(P.x + s * .6, P.d + c * .6); const ex = h + (h - r) * 1.2; if (f < ex - .3) f = ex; P.gy = (r * .6 + f * .5) / 1.1; return Math.atan2(f - r, 1.1); }
const wrap = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
function say(t, pts) { const e = $('trick'); e.innerHTML = ''; const b = document.createElement('b'); b.textContent = t; e.append(b); if (pts) { const s = document.createElement('span'); s.textContent = '+' + pts; e.append(s); } e.classList.remove('go'); void e.offsetWidth; e.classList.add('go'); }
function launch(vy) { mk = null; P.air = true; P.airT = 0; P.vy = vy; P.spin = 0; P.flip = 0; P.p0 = P.pitch; P.tricks = {}; }
function crash(why) { if (P.crash) return; mk = null; P.crash = .001; P.cv = P.v; P.air = false; best.falls++; say(why || 'Queda'); hitSnd(420, .9, .45); hitSnd(2400, .3, .25); puff(P.x, P.y, -P.d, 26, 3.4, 1.5); if (navigator.vibrate) try { navigator.vibrate(140); } catch { } }
let tough = 1, runPts = 0;
function earn(n) { score += n; runPts += n; gar.pts += n; saveGar(); if (bike.electric) P.batt = Math.min(1, P.batt + n / 5000); }
function land(gp) {
  const vh = P.v, sl = Math.tan(gp), imp = -(P.vy - vh * sl) * Math.cos(gp), dp = Math.abs(wrap(P.pitch - gp)), ds = Math.abs(wrap(P.spin)), t = P.airT;
  P.air = false; P.y = Hh(P.x, P.d); P.sv -= clamp(imp, 0, 14) * .5; hitSnd(170 + imp * 12, clamp(imp * .09, .1, .9), .22); puff(P.x, P.y, -P.d, clamp(imp * 2 | 0, 2, 20), 1.4 + imp * .12);
  if (dp > .95 || ds > .95 || imp > 15.5 * tough || P.sup > .55 || P.table > .7 || P.hands > .7) { P.v *= .8; return crash(dp > .95 ? 'Rotação incompleta' : ds > .95 ? 'Pousou de lado' : imp > 15.5 * tough ? 'Impacto forte' : 'Soltou tarde demais'); }
  P.v = clamp(vh * Math.cos(gp) + P.vy * Math.sin(gp), 1, 27); P.yaw += wrap(P.spin) * .5; P.v *= 1 - ds * .25;
  const names = [], fl = Math.round(P.flip / TAU), sp = Math.round(Math.abs(P.spin) / TAU); let pts = 0;
  if (fl) { names.push((Math.abs(fl) > 1 ? 'Duplo ' : '') + (fl > 0 ? 'Backflip' : 'Frontflip')); pts += Math.abs(fl) * (fl > 0 ? 800 : 1000); }
  if (sp) { names.push(sp * 360 + '°'); pts += sp * 700; }
  for (const [k, n] of [['sup', 'Superman'], ['table', 'Tabletop'], ['hands', 'Sem as mãos']]) if (P.tricks[k] > .12) { names.push(n); pts += 250 + Math.round(P.tricks[k] * 40) * 10; }
  if (t > .55) { pts += Math.round(t * 10) * 10; best.air = Math.max(best.air, t); } const m = Math.max(1, names.length); pts *= m;
  if (pts && t > .55) { const cl = dp < .22 && ds < .25; if (cl && names.length) { pts = Math.round(pts * 1.25 / 10) * 10; } earn(pts); best.combo = Math.max(best.combo, pts); say(names.length ? names.join(' + ') + (cl ? ', pouso limpo' : '') : t.toFixed(1).replace('.', ',') + ' s no ar', pts); if (names.length) ding(m > 1 ? [660, 880, 1320] : [660, 990]); }
  P.pitch = gp; P.spin = 0; P.flip = 0;
}
let mk = null; function markWheels() { const s = Math.sin(P.yaw), c = Math.cos(P.yaw), n = [P.d + c * .63, P.x + s * .63, P.d - c * .5, P.x - s * .5]; if (mk && Math.abs(n[0] - mk[0]) < 2) for (const k of [0, 2]) for (let i = Math.ceil(mk[k] * 10); i <= n[k] * 10; i++) { const f = clamp((i / 10 - mk[k]) / Math.max(1e-4, n[k] - mk[k]), 0, 1); world.mark(i / 10, lerp(mk[k + 1], n[k + 1], f), k === 2, true); } mk = n; }
function step(dt) {
  if (P.crash) { // queda: a bike escorrega e o ciclista rola
    P.boost *= 1 - 5 * dt; P.crash += dt; P.cv *= 1 - 1.9 * dt; const cy = C.yaw(P.d); P.d += Math.cos(cy) * P.cv * dt; P.x += Math.sin(cy) * P.cv * dt; P.y = Hh(P.x, P.d); if (P.cv > 2.5 && Math.random() < .5) puff(P.x, P.y, -P.d, 1, 1.4, 1.3);
    if (P.crash > 2.1) { let d = Math.max(2, P.d - 6); for (const f of C.feats) if (d > f.a - 14 && d < f.b + 2) d = f.type === 'drop' ? f.d - 20 : f.a - 16; place(Math.max(2, d), 5); snap = true; } return;
  }
  // turbo da elétrica: gasta a bateria; frear, descer solto e acertar manobras recarregam
  const cap = B.batt || 1; if (!bike.electric || P.batt <= 0 || inp.brake || mode !== 'ride') P.turbo = false; else if (!inp.turbo) P.turbo = false; else if (!P.turbo && P.batt > .06) P.turbo = true;
  if (P.turbo) P.batt = Math.max(0, P.batt - dt / (6 * cap)); else if (bike.electric && !P.air && P.v > 3) P.batt = Math.min(1, P.batt + dt * (inp.brake ? .16 : inp.pedal ? .018 : .06) / cap);
  P.boost += ((P.turbo ? 1 : 0) - P.boost) * Math.min(1, dt * 7);
  const lat = P.x - C.C(P.d), off = Math.abs(lat) > HALF + .5, tyaw = C.yaw(P.d);
  // direção com leve ajuda para seguir a trilha
  if (!P.air) {
    const rate = 2.05 / (1 + P.v * .045) * Math.min(1, P.v / 2.5), want = inp.x * rate; P.steer += (want - P.steer) * Math.min(1, dt * 9); P.yaw += P.steer * dt;
    const free = 1 - Math.abs(inp.x) * .75; P.yaw += wrap(tyaw - P.yaw) * dt * 3.2 * free * Math.min(1, P.v / 4); P.yaw -= clamp(lat / HALF, -2, 2) * dt * .3 * free;
    P.yaw = tyaw + clamp(wrap(P.yaw - tyaw), -1.15, 1.15); if (Math.abs(lat) > 24) P.yaw -= Math.sign(lat) * dt * 3;
    const gp = groundPitch(), slope = Math.tan(gp); let a = -G * Math.sin(gp) * .92; pedalling = inp.pedal && !inp.brake && P.v < 16.5;
    if (pedalling) a += (4.4 * (1 - P.v / 17.5) + (P.v < 4 ? 1.6 : 0)) * B.acc; if (P.turbo) a += 12 * clamp(1 - P.v / 26, 0, 1) + (P.v < 6 ? 2 : 0); a -= .25 + .0052 * P.v * P.v + (off ? 1.1 + P.v * .16 : 0) + Math.abs(P.steer) * P.v * .07; if (inp.brake) a -= off ? 5 : 7.5;
    P.v = clamp(P.v + a * dt, 0, 27); if (mode === 'done') P.v = Math.max(0, P.v - 7 * dt); if (P.v < 1.6 && mode === 'ride' && !inp.brake) P.v += 1.5 * dt * (gp > .15 ? 3 : 1);
    const vh = P.v * Math.cos(gp), y0 = Hh(P.x, P.d); P.x += Math.sin(P.yaw) * vh * dt; P.d += Math.cos(P.yaw) * vh * dt; const y1 = Hh(P.x, P.d), up = P.y + P.gvy * dt - .5 * G * dt * dt;
    if (y1 - y0 > vh * dt * 2.2 && y1 - y0 > .1 && P.v > 5) { P.y = y1; return crash('Bateu no barranco'); }
    // salto por impulso do ciclista
    if (inp.jump) P.charge = Math.min(1, P.charge + dt * 2.6); else if (P.charge > 0) { const c = P.charge; P.charge = 0; launch(Math.max(P.gvy, vh * slope) + (2 + c * 2) * B.pop); P.y = y0; P.pitch = gp; hitSnd(900, .15, .1); return; }
    if (up > y1 + .035 && P.v > 3.5 && P.gvy > -9) { const pop = P.gvy > 2 ? .5 + P.charge * 1.6 : 0; P.charge = 0; launch(P.gvy + pop); P.v = vh; P.y = up; return; }
    P.gvy = lerp(P.gvy, (y1 - y0) / dt, .55); P.y = y1; const dpit = wrap(gp - P.pitch); P.sv -= Math.abs(dpit) * .8; P.pitch += dpit * Math.min(1, dt * 16);
    markWheels(); if (C.t.snow && P.v > 4) for (const o of [-.63, .5]) if (Math.random() < dt * P.v * 1.9) puff(P.x - Math.sin(P.yaw) * o, P.y, -P.d + Math.cos(P.yaw) * o, 1, 1.1 + P.v * .05 + Math.abs(P.steer) * 1.6, .7 + Math.abs(P.steer) * .8);
    P.lean += (clamp(P.steer * P.v * .085, -.72, .72) - P.lean) * Math.min(1, dt * 8);
    if (P.v > 3) P.sv += (Math.random() - .5) * P.v * (off ? .055 : .018); if (P.v > 6 && Math.random() < dt * (P.turbo ? 70 : C.wet(P.x, P.d) > .4 ? 60 : off ? 40 : 8 + Math.abs(P.steer) * 34) || inp.brake && P.v > 3 && Math.random() < dt * 45) puff(P.x - Math.sin(P.yaw) * .5, P.y, -P.d + Math.cos(P.yaw) * .5, 1, .8, inp.brake ? 1.2 : 1);
    for (const f of C.feats) if (f.type === 'log' && P.d >= f.d - .2 && P.d - vh * dt < f.d - .2 && Math.abs(lat) < 3.3) { if (P.v > 14) return crash('Bateu no tronco'); P.v *= .55; P.sv -= 3; hitSnd(300, .7, .2); say('Pule o tronco'); }
  } else {
    P.airT += dt; pedalling = false; P.x += Math.sin(P.yaw) * P.v * dt; P.d += Math.cos(P.yaw) * P.v * dt; P.y += P.vy * dt - .5 * G * dt * dt; P.vy -= G * dt; P.v *= 1 - .012 * dt;
    const tr = inp.sup ? 'sup' : inp.table ? 'table' : inp.hands ? 'hands' : null; for (const k of ['sup', 'table', 'hands']) { P[k] += ((tr === k && P.airT > .08 ? 1 : 0) - P[k]) * Math.min(1, dt * (tr === k ? 9 : 12)); if (P[k] > .7) P.tricks[k] = (P.tricks[k] || 0) + dt; }
    const goal = Math.atan2(P.vy, Math.max(P.v, 4)) * .75; const fy = Math.abs(inp.y) > .35 ? inp.y : 0, fx = Math.abs(inp.x) > .45 && !fy ? inp.x : 0;
    if (fy && P.airT > .06) { const w = fy * 7.2 * dt; P.flip += w; P.pitch += w; } else { const e = wrap(goal - P.pitch); const w = Math.abs(e) > 1.9 ? 0 : clamp(e * 5, -6, 6) * dt; P.pitch += w; if (Math.abs(P.flip) > .3) P.flip += w; }
    if (fx && P.airT > .06) P.spin += fx * 6.8 * dt; else { const e = wrap(-P.spin); if (Math.abs(e) < 1.9) P.spin += clamp(e * 5, -6, 6) * dt; }
    P.lean *= 1 - 3 * dt; const g = Hh(P.x, P.d); if (P.y <= g) { P.y = g; land(groundPitch()); P.gvy = Math.sin(P.pitch) * P.v; }
  }
  if (!P.crash) { const h = world.hit(P.x, P.d, P.y, .28); if (h) { if (P.v > 6) crash(h[2][3] > 5 ? 'Bateu na árvore' : 'Bateu na pedra'); else { const l = Math.hypot(h[0], h[1]) || 1; P.x += h[0] / l * .12; P.d += h[1] / l * .12; P.v *= .8; } } }
}

/* ---------- Pose visual ---------- */
let wr = 0; const cu = { p: V3(0, 0, 0), l: V3(0, 0, 0), yaw: 0, fov: 60, sh: 0 }; let snap = true;
function visual(dt) {
  P.sv += (-P.susp * 190 - P.sv * 15) * dt; P.susp = clamp(P.susp + P.sv * dt, -.16, .08); const cr = Math.min(1, P.crash * 4);
  root.position.set(P.x, (P.air || P.crash || P.gy === undefined ? P.y : P.gy), -P.d); root.rotation.set(P.pitch, -(P.yaw + P.spin), -P.lean);
  if (P.air) { const o = V3(0, .85, 0).applyEuler(new THREE.Euler(P.pitch, -(P.yaw + P.spin), 0, 'YXZ')); root.position.sub(o).y += .85; }
  wr += (P.crash ? P.cv : P.v) * dt / bike.wr; bike.rw.rotation.x = -wr; bike.fw.rotation.x = -wr; if (pedalling) bike.setCrank(bike.ca + clamp(P.v * .95, 3, 11) * dt); else { const e = wrap(Math.PI / 2 - bike.ca); bike.setCrank(bike.ca + e * Math.min(1, dt * 7)); }
  bike.st.quaternion.setFromAxisAngle(bike.axis, -clamp(P.air ? inp.x * .1 : P.steer * .32 / (1 + P.v * .06) + P.lean * .1, -.5, .5));
  const t = P.table, b = bike.g; b.position.set(0, 0, 0); b.rotation.set(P.sup * -.12, t * -.55, t * 1.12); if (t > .001) { const o = V3(0, .8, 0).applyEuler(b.rotation); b.position.set(-o.x + t * .12, .8 - o.y + t * .16, -o.z); } if (P.sup > .01) b.position.set(0, .06 * P.sup, -.1 * P.sup);
  if (cr) { const k = Math.min(1, P.crash * 2.2); b.rotation.set(0, k * .9, k * 1.45); b.position.set(-.35 * k, .12 * k, .1); }
  rider.g.position.set(0, 0, 0); rider.g.rotation.set(0, 0, 0); if (P.crash) { const c = Math.min(P.crash, 1.15), fly = Math.max(0, Math.sin(Math.min(1, c / .7) * Math.PI)) * .8, a = -Math.min(P.crash * 6.2, Math.PI * 1.5 + .1) * Math.min(1, P.cv / 3 + .6); rider.g.rotation.set(a, .3 * c, .2 * c); const o = V3(0, 1.1, 0).applyEuler(rider.g.rotation); rider.g.position.set(.5 * c, lerp(1.1, .26, sstep(0, .75, c)) + fly - o.y, -c * 1.7 - o.z); }
  const cw = inp.jump && !P.air ? 1 : P.air ? .25 + .3 * sstep(.3, 1, P.airT) : clamp(.18 - P.susp * 5 + (P.v > 11 && !pedalling ? .25 : 0), 0, 1); P.crouch += (cw - P.crouch) * Math.min(1, dt * 12);
  if (bike.glowM) { bike.glowM.emissiveIntensity = .5 + P.boost * (13 + Math.sin(time * 40) * 3); bike.tailM.emissiveIntensity = 5 + P.boost * 14; }
  rider.pose(bike, { speed: P.crash ? P.cv : P.v, crouch: P.crouch, steer: P.steer, lean: P.lean + inp.x * .25, superman: P.sup, hands: P.hands, table: P.table, crash: cr, time, look: P.air ? 0 : -P.pitch * .4, pedal: pedalling ? 1 : 0 });
  if (!P.crash && !P.air) root.position.y += P.susp * .25;
}
function camera(dt) {
  const y = root.position.y;
  if (mode === 'menu' || mode === 'shop' || mode === 'done') { const M = mode !== 'done', Z = mode === 'shop' && tab === 'hel' ? .5 : 0; const a = M ? -P.yaw + 1.02 + (calm ? 0 : Math.sin(time * .16) * .5) : -P.yaw + time * .3, tall = innerWidth < innerHeight, R = (tall ? 5.4 : 3.5) * (1 - Z), sh = M && !tall ? .95 * (1 - Z * 1.4) : 0; const px = P.x + Math.sin(a) * R, pz = -P.d - Math.cos(a) * R; cu.p.set(px, Math.max(y + 1.05 + Z * 1.1, Hh(px, -pz) + .5), pz); cu.l.set(P.x + Math.cos(a) * sh, y + (mode === 'done' ? .3 : tall ? -.45 + Z * 2.6 : .84 + Z * 1.02), -P.d + Math.sin(a) * sh); cam.position.copy(cu.p); cam.lookAt(cu.l); cam.fov = 44; cam.updateProjectionMatrix(); snap = true; return; }
  const k = snap ? 1 : Math.min(1, dt * 4.4), ty = P.crash ? cu.yaw : lerp(P.yaw, C.yaw(P.d + 9), .3); cu.yaw += wrap(ty - cu.yaw) * k; const R = 3.55 + P.v * .035 + (P.air ? .5 : 0), up = 1.85 + (P.air ? .1 : 0), s = Math.sin(cu.yaw), c = Math.cos(cu.yaw), pa = P.air || P.crash ? 0 : P.pitch;
  const px = P.x - s * R, pd = P.d - c * R; let py = y + up - Math.sin(pa) * R * .55; py = Math.max(py, Hh(px, pd) + .75); cu.p.x = px; cu.p.z = -pd; cu.p.y = snap ? py : lerp(cu.p.y, py, Math.min(1, dt * 9));
  const lx = P.x + s * 5, ld = P.d + c * 5, ly = lerp(y + .95, Hh(lx, ld) + 1.1, P.air ? .25 : .5); cu.l.set(lx, snap ? ly : lerp(cu.l.y, ly, Math.min(1, dt * 7)), -ld); snap = false;
  cam.position.copy(cu.p); if (!calm) { const q = (P.v > 9 && !P.air ? (P.v - 9) * .0011 : 0) + Math.abs(P.susp) * .1; cam.position.x += Math.sin(time * 47) * q; cam.position.y += Math.sin(time * 61) * q; } cam.lookAt(cu.l); cam.rotateZ(-P.lean * .13); const f = 58 + clamp(P.v - 5, 0, 18) * 1.05 + P.boost * 9; cu.fov += (f - cu.fov) * Math.min(1, dt * 3); cam.fov = cu.fov; cam.updateProjectionMatrix();
}

/* ---------- Interface ---------- */
const fmt = t => { const c = Math.floor(t * 100); return (c / 6000 | 0) + ':' + String((c / 100 | 0) % 60).padStart(2, '0') + ',' + String(c % 100).padStart(2, '0'); };
function screen(n) { document.body.dataset.mode = n; mode = n; }
const recs = id => store.get('rec.' + id, {});
function menuUI() {
  $('tracks').innerHTML = TRACKS.map((t, i) => { const r = recs(t.id); return `<button type="button" role="radio" id="t-${t.id}" data-i="${i}" aria-checked="${i === opt.track}"><b>${t.name}</b><span>${t.info}</span><em>${(t.len / 1000).toFixed(1).replace('.', ',')} km${r.time ? ' · recorde ' + fmt(r.time) + ' · ' + r.score + ' pts' : ''}</em></button>`; }).join('');
  $('paints').innerHTML = PAINTS.map(([n, c], i) => `<button type="button" role="radio" id="c-${i}" data-i="${i}" aria-checked="${i === opt.paint}" aria-label="${n}" title="${n}" style="--c:#${c.toString(16).padStart(6, '0')}"></button>`).join('');
  $('snd').setAttribute('aria-pressed', opt.sound); $('snd').textContent = opt.sound ? 'Som ligado' : 'Som desligado'; $('ql').textContent = 'Gráficos: ' + { auto: 'automático', alta: 'cinema', leve: 'leve' }[opt.quality]; $('cg').textContent = opt.natural ? 'Cor natural' : 'Cor de cinema'; $('paints').hidden = gar.bike !== 'viking'; $('shopb').querySelector('span').textContent = nf(gar.pts) + ' pontos'; for (const k of ['m', 'f']) $('sx-' + k).setAttribute('aria-checked', gar.sex === k); $('cg').disabled = opt.quality === 'leve';
}
/* aplica o que está em uso, ou o item em prova na loja */
let trial = null, tab = 'bike';
const worn = k => trial && tab === k ? trial : itemOf(k, gar[k]);
function setPaint() { setBike(worn('bike')); lampOn(); garage.viking && garage.viking.m.paint.color.set(PAINTS[opt.paint][1]); const kit = worn('kit'); tough = 1 + kit.tough; rider.setHelmet(worn('hel')); rider.kit = kit; rider.dress(worn('out'), PAINTS[opt.paint][1]); rider.body(gar.sex === 'f'); envMaps(); document.documentElement.style.setProperty('--pc', '#' + PAINTS[opt.paint][1].toString(16).padStart(6, '0')); }
function lampOn() { const t = TRACKS[opt.track]; bike.lampM.emissiveIntensity = t.night || t.snow ? 14 : .6; }
function shopUI() {
  $('wal').textContent = nf(gar.pts); for (const b of $('tabs').children) b.setAttribute('aria-selected', b.dataset.t === tab);
  const cur = worn(tab); $('items').innerHTML = CATALOG[tab].map(i => `<button type="button" role="radio" id="i-${i.id}" data-i="${i.id}" aria-checked="${i === cur}"><i style="--a:${i.sw[0]};--b:${i.sw[1]}"></i><b>${i.name}</b><span>${i.info}</span><em>${gar[tab] === i.id ? 'Em uso' : owns(i) ? 'Liberado' : nf(i.price)}</em></button>`).join('');
  const b = $('buy'), miss = cur.price - gar.pts; b.hidden = owns(cur); b.disabled = miss > 0; b.textContent = miss > 0 ? `Faltam ${nf(miss)} pontos` : `Comprar por ${nf(cur.price)} pontos`; $('tip').hidden = owns(cur) && gar.pts > 0; $('tip').textContent = owns(cur) ? 'Acerte manobras na trilha para juntar pontos.' : miss > 0 ? 'Você está só experimentando. Faça manobras para juntar os pontos.' : 'Você está só experimentando. Compre para usar na trilha.';
}
function openShop() { trial = null; shopUI(); screen('shop'); $('items').scrollTop = 0; }
function loadTrack() { world.load(TRACKS[opt.track]); C = world.course; const nt = TRACKS[opt.track].night; dustU.col.value.set(0xb59a76).multiplyScalar(nt ? .05 : 1); const sn = TRACKS[opt.track].snow; if (sn) dustU.col.value.set(0xf2f0f4); fall.visible = !!sn; lamp.visible = !!(nt || sn); lamp.intensity = nt ? 230 : sn ? 45 : 0; lampOn(); place(14, 0); snap = true; capture(); }
/* reflexo do cenário real na pintura, no capacete e nos óculos */
function capture() { const pm = new THREE.PMREMGenerator(renderer); const fv = fall.visible; root.visible = dust.visible = drops.visible = fall.visible = false; world.sky.position.set(P.x, P.y + 1, -P.d); world.sky.scale.setScalar(20); if (world.mt) world.mt.position.set(P.x, P.y, -P.d); world.update(P.d, P.x, P.y); scene.position.set(-P.x, -P.y - 1.1, P.d); scene.updateMatrixWorld(true); const rt = pm.fromScene(scene, 0, .1, 4000); scene.position.set(0, 0, 0); scene.updateMatrixWorld(true); root.visible = dust.visible = drops.visible = true; fall.visible = fv; if (envRT) envRT.dispose(); envRT = rt; envMaps(); pm.dispose(); }
let envRT = null; function envMaps() { if (envRT) for (const m of [...bike.shiny, bike.shinyRim, ...rider.m.shells, rider.m.lens, rider.m.armor]) if (m.envMap !== envRT.texture) { m.envMap = envRT.texture; m.envMapIntensity = 1.15; m.needsUpdate = true; } }
const save = () => store.set('opt', opt);
$('tracks').onclick = e => { const b = e.target.closest('button'); if (!b || +b.dataset.i === opt.track) return; opt.track = +b.dataset.i; save(); loadTrack(); menuUI(); $(b.id).focus(); };
$('paints').onclick = e => { const b = e.target.closest('button'); if (!b) return; opt.paint = +b.dataset.i; save(); setPaint(); menuUI(); $(b.id).focus(); };
$('snd').onclick = () => { opt.sound = !opt.sound; if (snd.out) snd.out.gain.value = opt.sound ? .8 : 0; save(); menuUI(); };
$('ql').onclick = () => { opt.quality = { auto: 'alta', alta: 'leve', leve: 'auto' }[opt.quality]; save(); quality(); menuUI(); };
for (const k of ['m', 'f']) $('sx-' + k).onclick = () => { gar.sex = k; saveGar(); setPaint(); menuUI(); };
$('shopb').onclick = openShop; $('sback').onclick = () => toMenu();
$('tabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; trial = null; tab = b.dataset.t; setPaint(); shopUI(); $('items').scrollTop = 0; };
$('items').onclick = e => { const b = e.target.closest('button'); if (!b) return; const it = itemOf(tab, b.dataset.i); if (owns(it)) { trial = null; gar[tab] = it.id; saveGar(); } else trial = it; setPaint(); shopUI(); $(b.id).focus({ preventScroll: true }); };
$('buy').onclick = () => { const it = trial; if (!it || owns(it) || gar.pts < it.price) return; audio(); gar.pts -= it.price; gar.own.push(it.id); gar[tab] = it.id; trial = null; saveGar(); ding([660, 880, 1100, 1320]); setPaint(); shopUI(); $('i-' + it.id).focus({ preventScroll: true }); };
$('cg').onclick = () => { opt.natural = !opt.natural; post.grade = opt.natural ? 0 : 1; save(); menuUI(); };
function begin() { mk = null; world.track.fill(0); world.trackTex.needsUpdate = true; clock = 0; score = runPts = 0; P.batt = 1; P.boost = 0; best = { air: 0, combo: 0, falls: 0 }; place(4, 0); count = 3.2; for (const k in held) held[k] = false; $('trick').classList.remove('go'); snap = true; screen('ride'); world.update(P.d, P.x, P.y, 99); }
function full() { const e = document.documentElement; if (matchMedia('(pointer:coarse)').matches && e.requestFullscreen && !document.fullscreenElement && location.protocol !== 'file:') e.requestFullscreen({ navigationUI: 'hide' }).then(() => screenLock()).catch(() => { }); }
function screenLock() { try { const o = window.screen.orientation; o && o.lock && o.lock('landscape').catch(() => { }); } catch { } }
$('play').onclick = () => { audio(); full(); begin(); };
function pause() { screen('pause'); } function resume() { screen('ride'); }
$('pz').onclick = pause; $('go').onclick = () => { audio(); resume(); }; $('again').onclick = $('again2').onclick = begin; const toMenu = () => { if (trial) { trial = null; setPaint(); } place(14, 0); world.update(P.d, P.x, P.y, 99); menuUI(); screen('menu'); }; $('quit').onclick = $('quit2').onclick = toMenu;
/* botão Voltar do Android: true = tratado pelo jogo */
window.androidBack = () => { if (mode === 'ride') { pause(); return true; } if (mode === 'pause' || mode === 'done' || mode === 'shop') { toMenu(); return true; } return false; };
function finish() {
  const t = TRACKS[opt.track], r = recs(t.id), nt = !r.time || clock < r.time, ns = !r.score || score > r.score; store.set('rec.' + t.id, { time: nt ? clock : r.time, score: ns ? score : r.score }); screen('done'); ding([523, 659, 784, 1046]);
  $('rTitle').textContent = nt && ns ? 'Recorde de tempo e pontos' : nt ? 'Novo recorde de tempo' : ns ? 'Novo recorde de pontos' : t.name + ' concluída'; $('rTime').textContent = fmt(clock); $('rScore').textContent = score; $('rMore').textContent = `Maior tempo no ar: ${best.air.toFixed(1).replace('.', ',')} s. Melhor manobra: ${best.combo} pontos. Quedas: ${best.falls}. Saldo para a loja: ${nf(gar.pts)} pontos.`;
}
let hudT = 0;
function hud(dt) { hudT -= dt; if (hudT > 0) return; hudT = .06; $('spd').textContent = Math.round((P.crash ? P.cv : P.v) * 3.6); $('tm').textContent = fmt(clock); $('sc').textContent = score; $('bar').style.transform = `scaleX(${clamp(P.d / C.len, 0, 1)})`; document.body.classList.toggle('air', P.air); if (bike.electric) { const t = $('tb'); t.style.setProperty('--q', P.batt.toFixed(3)); t.classList.toggle('low', P.batt < .2); $('bt').textContent = Math.round(P.batt * 100) + '%'; } const n = $('count'), s = count > .2 ? String(Math.ceil(count - .2)) : count > -.6 ? 'Vai!' : ''; if (n.textContent !== s) { n.textContent = s; if (s && mode === 'ride') ding([s === 'Vai!' ? 880 : 440]); } }

/* ---------- Laço principal ---------- */
let last = 0, acc = 0; const FX = 1 / 120;
function tickGame(dt) {
  time += dt; windU.value = time;
  if (mode === 'ride' || mode === 'done') { readInput(dt); if (count > -.6) count -= dt; if (mode === 'done') { inp.pedal = inp.jump = inp.sup = inp.table = inp.hands = false; inp.x = inp.y = 0; }
    if (count <= .2) { if (mode === 'ride' ) clock += dt; acc += dt; while (acc >= FX) { step(FX); acc -= FX; } if (mode === 'ride' && P.d >= C.len && !P.crash) finish(); } else pedalling = false; }
  else { pedalling = false; inp.x = inp.y = 0; inp.jump = false; }
  if (mode !== 'pause') visual(dt); stepDust(mode === 'pause' ? 0 : dt); if (mode !== 'pause') camera(dt); world.update(P.d, P.x, P.y); world.sky.position.copy(cam.position); world.sky.scale.setScalar(20); hud(dt); mix(dt);
}
const game = window.game = { P, tick: tickGame, render: draw, post, begin, course: () => C, cam, scene, renderer, rider, get bike() { return bike; }, gar, earn, mode: () => mode, score: () => score, clock: () => clock, best: () => best, auto: null, manual: false, opt, loadTrack, snap: () => { snap = true; } };
function loop(t) { requestAnimationFrame(loop); if (game.manual) return; const raw = (t - last) / 1000; last = t; if (raw <= 0) return; tickGame(Math.min(raw, .05)); draw(); if (raw < .3) adapt(raw); }
setTimeout(() => { quality(); setPaint(); loadTrack(); menuUI(); screen('menu'); requestAnimationFrame(t => { last = t; loop(t + 16); }); }, 30);
}
