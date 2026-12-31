/* Física, câmera, controles, som e interface. */
'use strict';
{
const $ = id => document.getElementById(id), App = window.App || null; // App: ponte do aplicativo Android
/* no aplicativo, o progresso também fica guardado fora da página e manda sobre o localStorage */
if (App) try { const a = JSON.parse(App.all()); if (a._) { for (const k in a) if (k.startsWith('xtuff.')) localStorage.setItem(k, a[k]); } else { for (const k of Object.keys(localStorage)) if (k.startsWith('xtuff.')) App.put(k, localStorage.getItem(k)); App.put('_', '1'); } } catch { }
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('xtuff.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { const s = JSON.stringify(v); if (App) App.put('xtuff.' + k, s); localStorage.setItem('xtuff.' + k, s); } catch { } } };
const VERSION = 'Versão 4.4', G = 9.81, opt = store.get('opt', { track: 4, paint: 0, sound: true, quality: 'auto' });
/* perfil, carteira e guarda-roupa */
const gar = store.get('gar', null) || { pts: Object.keys(localStorage).filter(k => k.startsWith('xtuff.rec.')).reduce((a, k) => a + (store.get(k.slice(6), {}).score || 0), 0), own: [], sex: 'm', bike: 'viking', out: 'equipe', hel: opt.helmet ? 'cross' : 'enduro', kit: 'basico' }; gar.tr = gar.tr || ['hands', 'table', 'sup']; gar.duel = gar.duel || { by: 'time', n: 2, pl: [{ sex: 'm', paint: 0, bike: 'viking', out: 'equipe', hel: 'enduro' }, { sex: 'f', paint: 2, bike: 'viking', out: 'equipe', hel: 'cross' }] };
const saveGar = () => store.set('gar', gar), owns = i => !i.price || gar.own.includes(i.id), nf = n => n.toLocaleString('pt-BR');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: true, powerPreference: 'high-performance' }); }
catch (e) { $('load').textContent = 'Este aparelho não conseguiu iniciar os gráficos 3D (WebGL). Atualize o navegador ou o Android System WebView.'; throw e; }
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .9; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
let bike = null, B = CATALOG.bike[0]; const garage = {};
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, 1, .1, 7000);
const T = makeTextures(), world = new World(scene, renderer, T), rider = new Rider(T), root = new THREE.Group();
root.rotation.order = 'YXZ'; root.add(rider.g);
function setBike(it) { B = it; const b = garage[it.id] || (garage[it.id] = it.make()); if (b === bike) return; if (bike) root.remove(bike.g); bike = b; b.g.rotation.order = 'YXZ'; root.add(b.g); b.setCrank(Math.PI / 2); document.body.classList.toggle('eletrica', !!b.electric); }
setBike(itemOf('bike', gar.bike)); scene.add(root);

/* ---------- Resolução adaptativa ---------- */
let pr = 1, prMax = 1;
/* aparelhos com chip gráfico de entrada (Galaxy Tab S6 Lite e parecidos) já começam no modo rápido */
const WEAK = (() => { try { const g = renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'), n = String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER)); return /Mali-(4\d\d|T\d|G31\b|G5[12]\b|G7[12]\b)|Adreno\D*([345]\d\d|61\d)\b|PowerVR/i.test(n); } catch (e) { return false; } })();
if (WEAK && !opt.q43) { opt.quality = 'auto'; opt.q43 = true; store.set('opt', opt); } // quem estava no "leve" passa para o novo modo
const isFast = () => opt.quality === 'rapido' || (opt.quality === 'auto' && (WEAK || !!opt.weak)), prFast = () => Math.min(devicePixelRatio || 1, 620 / Math.min(innerWidth, innerHeight));
function goFast() { tier = 0; prMax = pr = prFast(); world.lite(true); world.setFast(true); bare(); }
/* verniz: uma segunda camada de reflexo em cada pixel da bike e do capacete; no modo rápido fica de fora */
function bare() { for (const o of [root, ...ghosts.filter(Boolean).map(g => g.root)]) o.traverse(m => { m = m.material; if (!m || !m.isMeshPhysicalMaterial) return; if (m.userData.cc === undefined) m.userData.cc = m.clearcoat; const v = world.fast ? 0 : m.userData.cc; if (m.clearcoat !== v) { m.clearcoat = v; m.needsUpdate = true; } }); }
function quality() { if (isFast()) { post.grade = opt.natural ? 0 : 1; goFast(); resize(); return; } world.setFast(false); bare(); const d = devicePixelRatio || 1; prMax = { auto: Math.min(d, 1.5), alta: Math.min(d, 2), leve: Math.min(d, .9) }[opt.quality] || 1; tier = opt.quality === 'leve' ? 0 : 2; post.grade = opt.natural ? 0 : 1; pr = prMax; world.lite(opt.quality === 'leve'); const s = opt.quality === 'leve' ? 1024 : 2048; if (world.sun.shadow.mapSize.x !== s) { world.sun.shadow.mapSize.set(s, s); if (world.sun.shadow.map) { world.sun.shadow.map.dispose(); world.sun.shadow.map = null; } } resize(); }
function resize() { renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); post.setup(renderer.domElement.width, renderer.domElement.height, tier); $('vig').hidden = post.tier > 0; }
addEventListener('resize', resize);
let slowT = 0, frames = 0;
function adapt(dt) { if (opt.quality === 'alta' || (opt.quality === 'leve' && mode === 'pause')) return; slowT += dt; if (++frames < 45 && !(slowT > 3 && frames > 7)) return; const a = slowT / frames; slowT = frames = 0; const o = pr; if (world.fast) { if (a > 1 / 36 && pr > prMax * .56) { pr *= .87; resize(); } return; } if (opt.quality === 'leve') { if (a > 1 / 24) { opt.quality = 'auto'; opt.weak = true; save(); goFast(); resize(); menuUI(); } return; } if (a > 1 / 20 || (a > 1 / 40 && tier === 0 && pr <= prMax * .72)) { opt.weak = true; save(); goFast(); resize(); return; } if (a > 1 / 40) { if (pr > prMax * .72) pr *= .87; else if (tier > 0) { tier--; pr = prMax * .85; if (!tier) world.lite(true); resize(); return; } else pr = Math.max(.5, pr * .87); } else if (a < 1 / 57 && pr < prMax) pr = Math.min(prMax, pr * 1.05); if (Math.abs(o - pr) > .01) resize(); }

/* ---------- Partículas de poeira ---------- */
/* farol da pista noturna */
const lamp = new THREE.SpotLight(0xfff0d6, 0, 75, .72, 1, 1.6); lamp.visible = false; scene.add(lamp, lamp.target); const lp = V3(0, 0, 0), ld = V3(0, 0, -1);
const post = new Post(renderer, world); let tier = 2;
function headlight() { if (!lamp.visible) return; root.updateMatrixWorld(true); bike.st.localToWorld(lp.set(0, .115, -.13)); ld.set(0, -.12, -1).transformDirection(bike.st.matrixWorld); lamp.position.copy(lp); lamp.target.position.copy(lp).addScaledVector(ld, 10); lamp.target.updateMatrixWorld(); }
/* sombra simples do modo rápido: uma mancha no chão embaixo de cada bike */
const blobs = [], blobG = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), blobM = new THREE.MeshBasicMaterial({ map: T.puff, color: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, fog: false });
function blob() { const L = [root, ...ghosts.filter(Boolean).map(g => g.root)]; while (blobs.length < L.length) { const m = new THREE.Mesh(blobG, blobM.clone()); m.rotation.order = 'YXZ'; m.renderOrder = 1; blobs.push(m); scene.add(m); }
  blobs.forEach((m, i) => { const o = L[i]; m.visible = !!(world.fast && o && o.visible); if (!m.visible) return; const x = o.position.x, d = -o.position.z, y = C.H(x, d), h = Math.max(0, o.position.y - y), k = 1 + h * .25; m.position.set(x, y + .03, -d); m.rotation.set(Math.atan((C.H(x, d + .7) - C.H(x, d - .7)) / 1.4), o.rotation.y, 0); m.scale.set(1.15 * k, 1, 2.5 * k); m.material.opacity = .85 / (1 + h * .7); }); }
function draw() { headlight(); if (world.fast || blobs.length) blob(); post.render(scene, cam, { speed: calm || mode !== 'ride' ? 0 : Math.min(1.25, clamp((P.v - 8) / 11, 0, 1) + P.boost * .3), time, lamp: lamp.visible, lampPos: lp, lampDir: ld }); }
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
const inp = { x: 0, y: 0, pedal: false, brake: false, jump: false, s0: false, s1: false, s2: false, turbo: false, wheel: 0 }, keys = {}, touch = { x: 0, y: 0 }, held = {};
const KM = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', Space: 'jump', KeyJ: 's2', KeyK: 's1', KeyL: 's0', KeyQ: 'wheel', ShiftLeft: 'turbo', ShiftRight: 'turbo' };
addEventListener('keydown', e => { if (e.code === 'Escape' || e.code === 'KeyP') { if (mode === 'ride') pause(); else if (mode === 'pause') resume(); else if (mode === 'shop' || mode === 'duel') toMenu(); return; } if (e.code === 'KeyR' && mode === 'ride' && !duel && !net && !e.repeat) return begin(); const k = KM[e.code]; if (k && mode === 'ride') { keys[k] = true; e.preventDefault(); } });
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
function readInput(dt) { const kx = (keys.r ? 1 : 0) - (keys.l ? 1 : 0), ky = (keys.d ? 1 : 0) - (keys.u ? 1 : 0), tx = clamp(kx + touch.x, -1, 1); inp.x += (tx - inp.x) * Math.min(1, dt * 11); inp.y = clamp(ky + touch.y, -1, 1); inp.pedal = !!(keys.u || held.pedal); inp.brake = !!(keys.d || held.brake); inp.wheel = keys.wheel ? .8 : Math.max(0, touch.y); for (const k of ['jump', 's0', 's1', 's2', 'turbo']) inp[k] = !!(keys[k] || held[k]); if (game.auto) game.auto(inp, P); }

/* ---------- Estado e física ---------- */
let mode = 'menu', time = 0, clock = 0, score = 0, best = { air: 0, combo: 0, falls: 0 }, count = 0, pedalling = false;
const P = { x: 0, d: 0, y: 0, v: 0, vy: 0, yaw: 0, pitch: 0, lean: 0, spin: 0, flip: 0, air: false, airT: 0, charge: 0, gvy: 0, crash: 0, sup: 0, table: 0, hands: 0, nofoot: 0, cancan: 0, seat: 0, rk: null, rp: 0, rl: null, held: 0, tricks: {}, susp: 0, sv: 0, slide: 0, crouch: 0, steer: 0, boost: 0, batt: 1, turbo: false, wh: 0, whT: 0, hold: false };
let C;
const Hh = (x, d) => C.H(x, d);
const noTrick = () => { for (const k of HOLDS) P[k] = 0; P.rk = P.rl = null; P.rp = 0; };
function place(d, v) { noTrick(); Object.assign(P, { d, x: C.C(d), y: Hh(C.C(d), d), v, vy: 0, yaw: C.yaw(d), lean: 0, spin: 0, flip: 0, air: false, airT: 0, crash: 0, charge: 0, sup: 0, table: 0, hands: 0, susp: 0, sv: 0, crouch: 0, tricks: {}, gvy: 0, turbo: false, wh: 0, whT: 0, hold: false }); P.pitch = groundPitch(); }
function groundPitch() { const s = Math.sin(P.yaw), c = Math.cos(P.yaw), h = Hh(P.x, P.d), r = Hh(P.x - s * .5, P.d - c * .5); let f = Hh(P.x + s * .6, P.d + c * .6); const ex = h + (h - r) * 1.2; if (f < ex - .3) f = ex; P.gy = (r * .6 + f * .5) / 1.1; return Math.atan2(f - r, 1.1); }
const wrap = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
function say(t, pts) { const e = $('trick'); e.innerHTML = ''; const b = document.createElement('b'); b.textContent = t; e.append(b); if (pts) { const s = document.createElement('span'); s.textContent = '+' + pts; e.append(s); } e.classList.remove('go'); void e.offsetWidth; e.classList.add('go'); }
function launch(vy) { if (P.wh > .15) { P.hold = vy < 4.5; wheelEnd(); } mk = null; P.air = true; P.airT = 0; P.vy = vy; P.spin = 0; P.flip = 0; P.p0 = P.pitch; P.tricks = {}; P.rk = P.rl = null; P.rp = 0; }
/* andar em uma roda: o quanto puxa define a altura; quem encosta a roda da frente recebe os pontos pelo tempo */
function wheelie(dt) {
  const on = inp.wheel > .35 && !inp.brake && P.v > 2 && mode === 'ride', goal = on ? .3 + .42 * sstep(.35, 1, inp.wheel) + Math.sin(time * 5.3) * .025 : 0;
  P.wh += (goal - P.wh) * Math.min(1, dt * (on ? 5 : 7)); if (P.wh > .22 && on) { P.whT += dt; P.v *= 1 - .035 * dt; } else if (P.whT && P.wh < .1) { hitSnd(260, .3, .12); P.sv -= .5; wheelEnd(); } if (P.wh < .004) P.wh = 0;
}
function wheelEnd() { const t = P.whT; P.whT = 0; if (t < 1) return; const n = Math.round(t * 8) * 10; earn(n); say('Wheelie ' + t.toFixed(1).replace('.', ',') + ' s', n); ding([660, 880]); }
function crash(why) { if (P.crash) return; P.whT = 0; mk = null; P.crash = .001; P.cv = P.v; P.air = false; best.falls++; say(why || 'Queda'); hitSnd(420, .9, .45); hitSnd(2400, .3, .25); puff(P.x, P.y, -P.d, 26, 3.4, 1.5); if (navigator.vibrate) try { navigator.vibrate(140); } catch { } }
let tough = 1, runPts = 0;
function earn(n) { score += n; runPts += n; gar.pts += n; saveGar(); if (bike.electric) P.batt = Math.min(1, P.batt + n / 5000); }
function land(gp) {
  const vh = P.v, sl = Math.tan(gp), imp = -(P.vy - vh * sl) * Math.cos(gp), dp = Math.abs(wrap(P.pitch - gp)), ds = Math.abs(wrap(P.spin)), t = P.airT;
  P.air = false; P.y = Hh(P.x, P.d); P.sv -= clamp(imp, 0, 14) * .5; hitSnd(170 + imp * 12, clamp(imp * .09, .1, .9), .22); puff(P.x, P.y, -P.d, clamp(imp * 2 | 0, 2, 20), 1.4 + imp * .12);
  if (dp > .95 || ds > .95 || imp > 15.5 * tough || P.sup > .55 || P.seat > .55 || HOLDS.some(k => P[k] > .7) || P.rk && P.rp > .12 && P.rp < .88) { P.v *= .8; return crash(dp > .95 ? 'Rotação incompleta' : ds > .95 ? 'Pousou de lado' : imp > 15.5 * tough ? 'Impacto forte' : P.rk ? 'Giro incompleto' : 'Soltou tarde demais'); }
  if (P.rk && P.rp >= .88) P.tricks[P.rk] = (P.tricks[P.rk] || 0) + 1; P.rk = null; P.rp = 0;
  P.v = clamp(vh * Math.cos(gp) + P.vy * Math.sin(gp), 1, 27); P.yaw += wrap(P.spin) * .5; P.v *= 1 - ds * .25;
  const names = [], fl = Math.round(P.flip / TAU), sp = Math.round(Math.abs(P.spin) / TAU); let pts = 0;
  if (fl) { names.push((Math.abs(fl) > 1 ? 'Duplo ' : '') + (fl > 0 ? 'Backflip' : 'Frontflip')); pts += Math.abs(fl) * (fl > 0 ? 800 : 1000); }
  if (sp) { names.push(sp * 360 + '°'); pts += sp * 700; }
  for (const m of CATALOG.man) { const q = P.tricks[m.id] || 0; if (m.hold ? q > .12 : q) { names.push((!m.hold && q > 1 ? (q > 2 ? 'Triplo ' : 'Duplo ') : '') + m.name); pts += m.hold ? m.pts + Math.round(q * 40) * 10 : m.pts * q; } }
  if (t > .55) { pts += Math.round(t * 10) * 10; best.air = Math.max(best.air, t); } const m = Math.max(1, names.length); pts *= m;
  if (pts && t > .55) { const cl = dp < .22 && ds < .25; if (cl && names.length) { pts = Math.round(pts * 1.25 / 10) * 10; } earn(pts); best.combo = Math.max(best.combo, pts); say(names.length ? names.join(' + ') + (cl ? ', pouso limpo' : '') : t.toFixed(1).replace('.', ',') + ' s no ar', pts); if (names.length) ding(m > 1 ? [660, 880, 1320] : [660, 990]); }
  P.pitch = gp; P.spin = 0; P.flip = 0;
}
let mk = null; function markWheels() { const s = Math.sin(P.yaw), c = Math.cos(P.yaw), n = [P.d + c * .63, P.x + s * .63, P.d - c * .5, P.x - s * .5]; if (mk && Math.abs(n[0] - mk[0]) < 2) for (const k of P.wh > .08 ? [2] : [0, 2]) for (let i = Math.ceil(mk[k] * 10); i <= n[k] * 10; i++) { const f = clamp((i / 10 - mk[k]) / Math.max(1e-4, n[k] - mk[k]), 0, 1); world.mark(i / 10, lerp(mk[k + 1], n[k + 1], f), k === 2, true); } mk = n; }
function step(dt) {
  if (P.crash) { // queda: a bike escorrega e o ciclista rola
    P.wh *= 1 - Math.min(1, dt * 8);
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
    wheelie(dt); const gp = groundPitch(), slope = Math.tan(gp); let a = -G * Math.sin(gp) * .92; pedalling = inp.pedal && !inp.brake && P.v < 16.5;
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
    const bt = inp.s2 ? 2 : inp.s1 ? 1 : inp.s0 ? 0 : -1, mt = bt < 0 || P.airT < .08 ? null : itemOf('man', gar.tr[bt]), tr = mt && !P.rk ? mt.id : null;
    for (const k of HOLDS) { P[k] += ((tr === k ? 1 : 0) - P[k]) * Math.min(1, dt * (tr === k ? 9 : 12)); if (P[k] > .7) P.tricks[k] = (P.tricks[k] || 0) + dt; }
    // giros: um toque, uma volta; precisa terminar antes de pousar
    if (P.rk) { P.rp += dt / itemOf('man', P.rk).spin; if (P.rp >= 1) { P.tricks[P.rk] = (P.tricks[P.rk] || 0) + 1; P.rk = null; P.rp = 0; hitSnd(1800, .25, .06); } } else if (mt && mt.spin && P.rl !== mt.id && HOLDS.every(k => P[k] < .25)) { P.rk = mt.id; P.rp = 0; } P.rl = mt && mt.id;
    const goal = Math.atan2(P.vy, Math.max(P.v, 4)) * .75; P.wh *= 1 - Math.min(1, dt * 6); if (P.hold && Math.abs(inp.y) < .2) P.hold = false; const fy = Math.abs(inp.y) > .35 && !P.hold ? inp.y : 0, fx = Math.abs(inp.x) > .45 && !fy ? inp.x : 0;
    if (fy && P.airT > .06) { const w = fy * 7.2 * dt; P.flip += w; P.pitch += w; } else { const e = wrap(goal - P.pitch); const w = Math.abs(e) > 1.9 ? 0 : clamp(e * 5, -6, 6) * dt; P.pitch += w; if (Math.abs(P.flip) > .3) P.flip += w; }
    if (fx && P.airT > .06) P.spin += fx * 6.8 * dt; else { const e = wrap(-P.spin); if (Math.abs(e) < 1.9) P.spin += clamp(e * 5, -6, 6) * dt; }
    P.lean *= 1 - 3 * dt; const g = Hh(P.x, P.d); if (P.y <= g) { P.y = g; land(groundPitch()); P.gvy = Math.sin(P.pitch) * P.v; }
  }
  if (!P.crash) { const h = world.hit(P.x, P.d, P.y, .28); if (h) { if (P.v > 6) crash(h[2][3] > 5 ? 'Bateu na árvore' : 'Bateu na pedra'); else { const l = Math.hypot(h[0], h[1]) || 1; P.x += h[0] / l * .12; P.d += h[1] / l * .12; P.v *= .8; } } }
}

/* ---------- Pose visual ---------- */
let wr = 0; const cu = { p: V3(0, 0, 0), l: V3(0, 0, 0), yaw: 0, fov: 60, sh: 0 }; let snap = true;
function visual(dt) {
  P.sv += (-P.susp * 190 - P.sv * 15) * dt; P.susp = clamp(P.susp + P.sv * dt, -.16, .08);
  wr += (P.crash ? P.cv : P.v) * dt / bike.wr; let ca = bike.ca; if (pedalling) ca += clamp(P.v * .95, 3, 11) * dt; else ca += wrap(Math.PI / 2 - ca) * Math.min(1, dt * 7);
  const cw = inp.jump && !P.air ? 1 : P.air ? .25 + .3 * sstep(.3, 1, P.airT) : clamp(.18 - P.susp * 5 + (P.v > 11 && !pedalling ? .25 : 0), 0, 1); P.crouch += (cw - P.crouch) * Math.min(1, dt * 12);
  let y = P.air || P.crash || P.gy === undefined ? P.y : P.gy; if (!P.crash && !P.air) y += P.susp * .25; if (mode === 'shop' && tab === 'man') y += showTrick();
  let ox = P.x, oz = -P.d; if (P.air) { const o = V3(0, .85, 0).applyEuler(new THREE.Euler(P.pitch, -(P.yaw + P.spin), 0, 'YXZ')); ox -= o.x; y += .85 - o.y; oz -= o.z; }
  if (P.wh) { const E = new THREE.Euler(P.pitch, -(P.yaw + P.spin), 0, 'YXZ'), a = V3(0, bike.wr, .5).applyEuler(E); E.x += P.wh; a.sub(V3(0, bike.wr, .5).applyEuler(E)); ox += a.x; y += a.y; oz += a.z; } // gira em volta da roda de trás
  Object.assign(S, { x: ox, y, z: oz, rx: P.pitch + P.wh, ry: -(P.yaw + P.spin), rz: -P.lean, st: -clamp(P.air ? inp.x * .1 : P.steer * .32 / (1 + P.v * .06) + P.lean * .1, -.5, .5), wr, ca, crash: P.crash, v: P.crash ? P.cv : P.v, crouch: P.crouch, steer: P.steer, lean: P.lean + inp.x * .25, look: P.air ? 0 : -P.pitch * .4 - P.wh * 1.1, ped: pedalling ? 1 : 0, boost: P.boost, rk: P.rk, rp: P.rp }); for (const k of HOLDS) S[k] = P[k];
  applyPose(S, root, bike, rider); ghostStep();
}
const S = {}, qa = new THREE.Quaternion();
/* monta bicicleta e piloto a partir de um estado */
function applyPose(s, root, bike, rider) {
  const cr = Math.min(1, s.crash * 4), th = s.rk ? s.rp * TAU : 0, w = s.rk ? clamp(Math.sin(Math.PI * s.rp) * 2.4, 0, 1) : 0, b = bike.g, t = s.table, su = Math.max(s.sup, s.seat);
  root.position.set(s.x, s.y, s.z); root.rotation.set(s.rx, s.ry, s.rz); bike.rw.rotation.x = bike.fw.rotation.x = -s.wr; bike.setCrank(s.ca);
  bike.st.quaternion.setFromAxisAngle(bike.axis, s.st + (s.rk === 'barspin' ? th : s.rk === 'whip' ? -th : 0));
  b.position.set(0, 0, 0); b.rotation.set(su * -.12, t * -.55, t * 1.12); if (t > .001) { const o = V3(0, .8, 0).applyEuler(b.rotation); b.position.set(-o.x + t * .12, .8 - o.y + t * .16, -o.z); } if (su > .01) b.position.set(0, .06 * su, -.1 * su);
  if (s.rk === 'whip') { b.quaternion.setFromAxisAngle(bike.axis, th); b.position.copy(bike.headT).sub(bike.headT.clone().applyQuaternion(b.quaternion)); }
  if (s.rk === 'bflip') { b.rotation.set(-th, 0, 0); const c = V3(0, .55, -.06), o = c.clone().applyEuler(b.rotation); b.position.copy(c).sub(o).add(V3(0, -.42 * w, -.28 * w)); }
  if (cr) { const k = Math.min(1, s.crash * 2.2); b.rotation.set(0, k * .9, k * 1.45); b.position.set(-.35 * k, .12 * k, .1); }
  rider.g.position.set(0, 0, 0); rider.g.rotation.set(0, 0, 0); if (s.crash) { const c = Math.min(s.crash, 1.15), fly = Math.max(0, Math.sin(Math.min(1, c / .7) * Math.PI)) * .8, a = -Math.min(s.crash * 6.2, Math.PI * 1.5 + .1) * Math.min(1, s.v / 3 + .6); rider.g.rotation.set(a, .3 * c, .2 * c); const o = V3(0, 1.1, 0).applyEuler(rider.g.rotation); rider.g.position.set(.5 * c, lerp(1.1, .26, sstep(0, .75, c)) + fly - o.y, -c * 1.7 - o.z); }
  if (bike.glowM) { bike.glowM.emissiveIntensity = .5 + s.boost * (13 + Math.sin(time * 40) * 3); bike.tailM.emissiveIntensity = 5 + s.boost * 14; }
  rider.pose(bike, { speed: s.v, crouch: s.crouch, steer: s.steer, lean: s.lean, superman: s.sup, seat: s.seat, hands: s.hands, table: s.table, nofoot: s.nofoot, cancan: s.cancan, rk: s.rk, rp: s.rp, crash: cr, time, look: s.look, pedal: s.ped });
}
/* na loja, o piloto repete no ar a manobra escolhida */
function showTrick() { noTrick(); const t = time % 2.3, m = itemOf('man', pick), a = clamp((t - .25) / 1.6, 0, 1); if (m.hold) P[m.id] = sstep(.12, .35, a) * (1 - sstep(.65, .9, a)); else { const q = clamp((a - .2) / .6, 0, 1); if (q > 0 && q < 1) { P.rk = m.id; P.rp = q; } } return Math.sin(a * Math.PI) * .75; }

/* ---------- Fantasma do rival ---------- */
const GK = ['x', 'y', 'z', 'rx', 'ry', 'rz', 'st', 'wr', 'ca', 'crash', 'v', 'crouch', 'steer', 'lean', 'look', 'ped', 'boost', 'rp', ...HOLDS], ANG = new Set(['rx', 'ry', 'ca']), GDT = .05;
let duel = null, rec = null, rival = null; const ghosts = []; // rival: gravação do desafio; ghosts: um corpo por jogador
const COL = [0x1ba9ea, 0xff7a1a, 0x6fdc3c, 0xf0439a], cssC = i => '#' + COL[i].toString(16).padStart(6, '0');
const frame = () => ({ a: GK.map(k => S[k]), rk: S.rk, d: P.d, sc: score });
function record() { if (!rec || mode !== 'ride') return; while (rec.f.length * GDT <= clock) rec.f.push(frame()); }
function makeGhost(pl, idx, solid) {
  let gh = ghosts[idx]; if (!gh) { gh = ghosts[idx] = { root: new THREE.Group(), rider: new Rider(T), bikes: {}, s: {} }; gh.root.rotation.order = 'YXZ'; gh.root.add(gh.rider.g); gh.tag = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, fog: false })); gh.tag.scale.set(1.25, .31, 1); gh.tag.position.y = 2.25; gh.tagRoot = new THREE.Group(); gh.tagRoot.add(gh.tag); scene.add(gh.root, gh.tagRoot);
    const c = canvas(512, 128), g = c.getContext('2d'); g.font = 'italic 900 72px "Roboto Condensed","Arial Narrow",Roboto,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 14; g.lineJoin = 'round'; g.strokeStyle = '#111316'; g.strokeText(PN(idx), 256, 64); g.fillStyle = cssC(idx); g.fillText(PN(idx), 256, 64); gh.tag.material.map = tex(c, true, false); }
  const it = itemOf('bike', pl.bike), b = gh.bikes[it.id] || (gh.bikes[it.id] = it.make()), pc = PAINTS[pl.paint][1]; if (gh.bike) gh.root.remove(gh.bike.g); gh.bike = b; b.g.rotation.order = 'YXZ'; b.lampM.emissiveIntensity = .6; gh.root.add(b.g); if (it.id === 'viking') b.m.paint.color.set(pc);
  const R = gh.rider; R.kit = CATALOG.kit[0]; R.setHelmet(itemOf('hel', pl.hel)); R.dress(itemOf('out', pl.out), pc); R.body(pl.sex === 'f');
  gh.solid = solid; gh.mats = new Set(); gh.root.traverse(o => { o.castShadow = o.receiveShadow = false; if (o.material) gh.mats.add(o.material); }); for (const m of gh.mats) { if (!m.transparent) { m.transparent = true; m.needsUpdate = true; } if (m.alphaTest) m.alphaTest = .04; if (m.emissive && m !== b.glowM && m !== b.lampM && m !== b.tailM && m !== b.shinyRim) { m.emissive.set(COL[idx]); m.emissiveIntensity = solid ? .04 : .22; } }
  showGhost(gh, false); envMaps(); return gh;
}
const showGhost = (gh, on) => { gh.root.visible = gh.tagRoot.visible = on; }, hideGhosts = () => ghosts.forEach(g => g && showGhost(g, false));
/* interpola dois quadros e monta o rival */
function poseGhost(gh, A, B2, k) {
  const s = gh.s, far = Math.hypot(B2.a[0] - A.a[0], B2.a[2] - A.a[2]) > 5;
  GK.forEach((n, q) => { const a = A.a[q], b = B2.a[q]; s[n] = far || n === 'crash' && b < a ? a : ANG.has(n) ? a + wrap(b - a) * k : n === 'rp' && b < a ? (A.rk ? a + (1 - a) * k : b) : lerp(a, b, k); }); s.rk = A.rk; showGhost(gh, true);
  applyPose(s, gh.root, gh.bike, gh.rider); gh.tagRoot.position.copy(gh.root.position);
  const o = .1 + (gh.solid ? .85 : .42) * sstep(.6, 3, Math.hypot(s.x - P.x, s.z + P.d)); for (const m of gh.mats) m.opacity = o;
}
function ghostStep() {
  if (net && net.race) return netGhosts(); if (!rival || mode !== 'ride') { if (mode !== 'pause') hideGhosts(); return; }
  const F = rival.f, u = Math.min(clock / GDT, F.length - 1), i = Math.floor(u), gh = ghosts[other()]; if (u >= F.length - 1) return showGhost(gh, false);
  poseGhost(gh, F[i], F[i + 1], u - i);
}
/* diferença para o rival no mesmo ponto da trilha, em segundos; negativo = na frente */
function gap() { const F = rival.f; let a = 0, b = F.length - 1; while (a < b) { const m = a + b >> 1; if (F[m].d < P.d) a = m + 1; else b = m; } return clock - a * GDT; }
function camera(dt) {
  const y = root.position.y;
  if (mode !== 'ride' && mode !== 'pause') { const M = mode !== 'done', Z = mode === 'shop' && tab === 'hel' ? .5 : 0; const a = M ? -P.yaw + 1.02 + (calm ? 0 : Math.sin(time * .16) * .5) : -P.yaw + time * .3, tall = innerWidth < innerHeight, R = (tall ? 5.4 : 3.5) * (1 - Z), sh = M && !tall ? .95 * (1 - Z * 1.4) : 0; const px = P.x + Math.sin(a) * R, pz = -P.d - Math.cos(a) * R; cu.p.set(px, Math.max(y + 1.05 + Z * 1.1, Hh(px, -pz) + .5), pz); cu.l.set(P.x + Math.cos(a) * sh, y + (mode === 'done' ? .3 : tall ? -.45 + Z * 2.6 : .84 + Z * 1.02), -P.d + Math.sin(a) * sh); cam.position.copy(cu.p); cam.lookAt(cu.l); cam.fov = 44; cam.updateProjectionMatrix(); snap = true; return; }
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
  $('tracks').innerHTML = [5, 6, 0, 1, 2, 3, 4].map(i => { const t = TRACKS[i]; const r = recs(t.id); return `<button type="button" role="radio" id="t-${t.id}" data-i="${i}" aria-checked="${i === opt.track}"><b>${t.name}</b><span>${t.info}</span><em>${(t.len / 1000).toFixed(1).replace('.', ',')} km${r.time ? ' · recorde ' + fmt(r.time) + ' · ' + r.score + ' pts' : ''}</em></button>`; }).join('');
  $('paints').innerHTML = PAINTS.map(([n, c], i) => `<button type="button" role="radio" id="c-${i}" data-i="${i}" aria-checked="${i === opt.paint}" aria-label="${n}" title="${n}" style="--c:#${c.toString(16).padStart(6, '0')}"></button>`).join('');
  $('snd').setAttribute('aria-pressed', opt.sound); $('snd').textContent = opt.sound ? 'Som ligado' : 'Som desligado'; $('ql').textContent = 'Gráficos: ' + { auto: 'automático', alta: 'cinema', leve: 'leve', rapido: 'rápido' }[opt.quality]; $('cg').textContent = opt.natural ? 'Cor natural' : 'Cor de cinema'; $('paints').hidden = gar.bike !== 'viking'; $('shopb').querySelector('span').textContent = nf(gar.pts) + ' pontos'; for (const k of ['m', 'f']) $('sx-' + k).setAttribute('aria-checked', gar.sex === k); $('cg').disabled = opt.quality === 'leve';
}
/* aplica o que está em uso, ou o item em prova na loja */
let trial = null, tab = 'bike';
let pick = 'nofoot'; // manobra mostrada na loja
let seat = 0; // jogador da vez no desafio
const who = () => (duel || mode === 'duel' && !net && $('dwhere').dataset.v !== 'lan') ? { ...gar, ...gar.duel.pl[seat] } : { ...gar, paint: opt.paint };
const worn = k => trial && tab === k ? trial : itemOf(k, who()[k]);
function setPaint() { const w = who(), pc = PAINTS[w.paint][1]; setBike(worn('bike')); lampOn(); garage.viking && garage.viking.m.paint.color.set(pc); const kit = worn('kit'); tough = 1 + kit.tough; rider.setHelmet(worn('hel')); rider.kit = kit; rider.dress(worn('out'), pc); rider.body(w.sex === 'f'); envMaps(); document.documentElement.style.setProperty('--pc', '#' + pc.toString(16).padStart(6, '0')); if (world.fast) bare(); }
function slots() { gar.tr.forEach((id, i) => { const m = itemOf('man', id), b = document.querySelector(`[data-k=s${i}]`); b.innerHTML = m.short; b.setAttribute('aria-label', m.name); }); }
function lampOn() { const t = TRACKS[opt.track]; bike.lampM.emissiveIntensity = t.night || t.snow ? 14 : .6; }
function shopUI() {
  $('wal').textContent = nf(gar.pts); for (const b of $('tabs').children) b.setAttribute('aria-selected', b.dataset.t === tab);
  const man = tab === 'man', cur = man ? itemOf('man', pick) : worn(tab), used = i => man ? gar.tr.includes(i.id) : gar[tab] === i.id; $('items').innerHTML = CATALOG[tab].map(i => `<button type="button" role="radio" id="i-${i.id}" data-i="${i.id}" aria-checked="${i === cur}"><i style="--a:${i.sw[0]};--b:${i.sw[1]}"></i><b>${i.name}</b><span>${i.info}${man ? ` Vale ${nf(i.pts)}.` : ''}</span><em>${used(i) ? man ? 'Botão ' + (gar.tr.indexOf(i.id) + 1) : 'Em uso' : owns(i) ? 'Liberado' : nf(i.price)}</em></button>`).join('');
  const b = $('buy'), own = owns(cur), miss = cur.price - gar.pts; b.hidden = own; b.disabled = miss > 0; b.textContent = miss > 0 ? `Faltam ${nf(miss)} pontos` : `Comprar por ${nf(cur.price)} pontos`;
  $('slots').hidden = !man || !own; if (man) $('slots').innerHTML = gar.tr.map((id, i) => `<button type="button" id="sl-${i}" data-s="${i}" aria-pressed="${id === cur.id}"><small>Botão ${i + 1}</small>${itemOf('man', id).name}</button>`).join('');
  $('tip').hidden = own && !man && gar.pts > 0; $('tip').textContent = own ? man ? `Escolha em qual botão fica: ${cur.name}.` : 'Acerte manobras na trilha para juntar pontos.' : miss > 0 ? 'Você está só experimentando. Faça manobras para juntar os pontos.' : 'Você está só experimentando. Compre para usar na trilha.';
}
function openShop() { trial = null; shopUI(); screen('shop'); $('items').scrollTop = 0; }
function loadTrack() { world.load(TRACKS[opt.track]); C = world.course; const nt = TRACKS[opt.track].night; dustU.col.value.set(0xb59a76).multiplyScalar(nt ? .05 : 1); const sn = TRACKS[opt.track].snow; if (sn) dustU.col.value.set(0xf2f0f4); fall.visible = !!sn; lamp.visible = !!(nt || sn); lamp.intensity = nt ? 230 : sn ? 45 : 0; lampOn(); place(14, 0); snap = true; capture(); }
/* reflexo do cenário real na pintura, no capacete e nos óculos */
function capture() { if (world.fast) return; const pm = new THREE.PMREMGenerator(renderer); const fv = fall.visible; hideGhosts(); root.visible = dust.visible = drops.visible = fall.visible = false; world.sky.position.set(P.x, P.y + 1, -P.d); world.sky.scale.setScalar(20); if (world.mt && !world.fixed) world.mt.position.set(P.x, P.y, -P.d); world.update(P.d, P.x, P.y); scene.position.set(-P.x, -P.y - 1.1, P.d); scene.updateMatrixWorld(true); const rt = pm.fromScene(scene, 0, .1, 7000); scene.position.set(0, 0, 0); scene.updateMatrixWorld(true); root.visible = dust.visible = drops.visible = true; fall.visible = fv; if (envRT) envRT.dispose(); envRT = rt; envMaps(); pm.dispose(); }
let envRT = null; function envMaps() { if (envRT) for (const m of [...bike.shiny, bike.shinyRim, ...rider.m.shells, rider.m.lens, rider.m.armor, ...ghosts.filter(g => g && g.bike).flatMap(g => [...g.bike.shiny, g.bike.shinyRim, ...g.rider.m.shells, g.rider.m.lens, g.rider.m.armor])]) if (m.envMap !== envRT.texture) { m.envMap = envRT.texture; m.envMapIntensity = 1.15; m.needsUpdate = true; } }
const save = () => store.set('opt', opt);
$('tracks').onclick = e => { const b = e.target.closest('button'); if (!b || +b.dataset.i === opt.track) return; opt.track = +b.dataset.i; save(); loadTrack(); menuUI(); $(b.id).focus(); };
$('paints').onclick = e => { const b = e.target.closest('button'); if (!b) return; opt.paint = +b.dataset.i; save(); setPaint(); menuUI(); $(b.id).focus(); };
$('snd').onclick = () => { opt.sound = !opt.sound; if (snd.out) snd.out.gain.value = opt.sound ? .8 : 0; save(); menuUI(); };
$('ql').onclick = () => { const f = world.fast; opt.quality = { auto: 'alta', alta: 'leve', leve: 'rapido', rapido: 'auto' }[opt.quality]; opt.weak = false; save(); quality(); if (f !== world.fast) loadTrack(); menuUI(); };
for (const k of ['m', 'f']) $('sx-' + k).onclick = () => { gar.sex = k; saveGar(); setPaint(); menuUI(); };
$('shopb').onclick = openShop; $('sback').onclick = () => toMenu();
$('tabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; trial = null; noTrick(); tab = b.dataset.t; setPaint(); shopUI(); $('items').scrollTop = 0; };
$('items').onclick = e => { const b = e.target.closest('button'); if (!b) return; const it = itemOf(tab, b.dataset.i); if (tab === 'man') { pick = it.id; trial = owns(it) ? null : it; shopUI(); return $(b.id).focus({ preventScroll: true }); } if (owns(it)) { trial = null; gar[tab] = it.id; saveGar(); } else trial = it; setPaint(); shopUI(); $(b.id).focus({ preventScroll: true }); };
$('slots').onclick = e => { const b = e.target.closest('button'); if (!b || !owns(itemOf('man', pick))) return; const i = +b.dataset.s, o = gar.tr.indexOf(pick); if (o >= 0) gar.tr[o] = gar.tr[i]; gar.tr[i] = pick; saveGar(); slots(); shopUI(); $(b.id).focus(); };
$('buy').onclick = () => { const it = trial; if (!it || owns(it) || gar.pts < it.price) return; audio(); gar.pts -= it.price; gar.own.push(it.id); if (tab !== 'man') gar[tab] = it.id; trial = null; saveGar(); ding([660, 880, 1100, 1320]); setPaint(); shopUI(); $('i-' + it.id).focus({ preventScroll: true }); };
$('cg').onclick = () => { opt.natural = !opt.natural; post.grade = opt.natural ? 0 : 1; save(); menuUI(); };
/* ---------- Desafio para dois no mesmo aparelho ---------- */
const PN = i => 'Jogador ' + (i + 1), other = () => 1 - seat;
function duelUI() {
  const D = gar.duel; $('dtrack').textContent = `Trilha: ${TRACKS[opt.track].name}. Cada um desce na sua vez e o rival aparece como fantasma.`;
  const lan = $('dwhere').dataset.v === 'lan'; for (const b of $('dwhere').children) b.setAttribute('aria-checked', (b.dataset.v === 'lan') === lan); $('dlocal').hidden = lan; $('dlan').hidden = !lan;
  $('dpl').innerHTML = D.pl.map((p, i) => `<div class="pl" style="--c:${cssC(i)}" data-p="${i}"><b>${PN(i)}</b>${[['sex', 'Piloto', p.sex === 'f' ? 'Feminino' : 'Masculino'], ['bike', 'Bicicleta', itemOf('bike', p.bike).name], ['out', 'Roupa', itemOf('out', p.out).name], ['hel', 'Capacete', itemOf('hel', p.hel).name]].map(([k, n, v]) => `<button type="button" id="d-${i}-${k}" data-f="${k}"><small>${n}</small>${v}</button>`).join('')}</div>`).join('');
  for (const b of $('dby').children) b.setAttribute('aria-checked', b.dataset.v === D.by); for (const b of $('dn').children) b.setAttribute('aria-checked', +b.dataset.v === D.n);
}
function openDuel() { duel = null; seat = 0; $('dwhere').dataset.v = 'here'; $('ready').hidden = false; for (const p of gar.duel.pl) for (const k of ['bike', 'out', 'hel']) if (!owns(itemOf(k, p[k]))) p[k] = CATALOG[k][0].id; screen('duel'); setPaint(); duelUI(); }
function startDuel(first) { duel = { first, turn: 0, best: [null, null] }; nextTurn(); }
function nextTurn() { seat = (duel.first + duel.turn) % 2; setPaint(); rival = duel.best[other()]; if (rival) makeGhost(gar.duel.pl[other()], other()); place(14, 0); snap = true; world.update(P.d, P.x, P.y, 99); $('tTitle').textContent = 'Vez do ' + PN(seat); const n = (duel.turn >> 1) + 1; $('tMore').textContent = (gar.duel.n > 1 ? `Descida ${n} de ${gar.duel.n}. ` : '') + (rival ? `Marca a bater: ${mark(rival)}, do ${PN(other())}.` : 'Você abre o desafio. Ainda não há fantasma nesta descida.'); screen('turn'); }
const mark = r => gar.duel.by === 'time' ? fmt(r.time) : nf(r.score) + ' pontos', beats = (a, b) => !b || (gar.duel.by === 'time' ? a.time < b.time : a.score > b.score);
function duelDone() {
  rec.time = clock; rec.score = score; const me = PN(seat), was = duel.best[seat], up = beats(rec, was); if (up) duel.best[seat] = rec; const cur = rec; rec = null; duel.turn++; const over = duel.turn >= gar.duel.n * 2, [a, b] = duel.best;
  $('rTime').textContent = fmt(clock); $('rScore').textContent = nf(score); $('again2').textContent = over ? 'Revanche' : 'Vez do ' + PN(other());
  if (over) { const w = beats(a, b) ? 0 : beats(b, a) ? 1 : -1; duel.over = true; $('rTitle').textContent = w < 0 ? 'Empate!' : PN(w) + ' venceu!'; $('rMore').textContent = `Melhor de cada um: ${PN(0)}, ${mark(a)}. ${PN(1)}, ${mark(b)}.`; if (w >= 0 && w !== seat) { seat = w; setPaint(); } }
  else { const rv = duel.best[other()]; $('rTitle').textContent = !rv ? me + ' marcou ' + mark(cur) : beats(duel.best[seat], rv) ? me + ' está na frente' : PN(other()) + ' continua na frente'; $('rMore').textContent = was && !up ? `Vale a melhor descida: ${mark(was)}.` : `Quedas: ${best.falls}. Agora passe o tablet.`; }
  screen('done');
}
/* ---------- Corrida ao vivo na mesma rede Wi-Fi (ponte Lan, só no aplicativo) ----------
   O anfitrião é o jogador 0 e repassa as mensagens. Tudo o que chega é conferido antes de usar. */
const Lan = window.Lan || null; let net = null; // { host, me, pl: {id: {look, buf, fin, ready}}, race, by, track }
const myLook = () => ({ sex: gar.sex, paint: opt.paint, bike: gar.bike, out: gar.out, hel: gar.hel });
const cleanLook = l => { l = l && typeof l === 'object' ? l : {}; return { sex: l.sex === 'f' ? 'f' : 'm', paint: PAINTS[l.paint] && Number.isInteger(l.paint) ? l.paint : 0, bike: itemOf('bike', l.bike).id, out: itemOf('out', l.out).id, hel: itemOf('hel', l.hel).id }; };
const num = v => typeof v === 'number' && isFinite(v), tell = (o, id = -1, ex = -1) => Lan && Lan.send(id, ex, JSON.stringify(o));
function leaveNet() { if (Lan && (net || roomT)) Lan.stop(); net = null; rooms.clear(); clearInterval(roomT); roomT = 0; document.body.classList.remove('lan'); }
const PROTO = 3; // suba quando as mensagens entre aparelhos mudarem
const rooms = new Map(); let roomT = 0, ip = ''; // ip deste aparelho, dado pela ponte
/* código da sala: o fim do endereço do anfitrião; quem digita completa com o começo do próprio */
const codeOf = a => a.includes(':') ? a : a.split('.')[3] || '';
function codeAddr(t) { t = t.trim(); if (/^\d{1,3}$/.test(t) && ip) t = ip.split('.').slice(0, 3).join('.') + '.' + +t; return /^(\d{1,3}\.){3}\d{1,3}(:\d{1,5})?$/.test(t) ? t.includes(':') ? t : t + ':47826' : null; }
function joinRoom(ad) { audio(); net = { host: false, me: 0, by: 'time', pl: {} }; clearInterval(roomT); Lan.join(ad); lanUI(); }
let warn = '', warnT = 0;
function lanUI(msg) {
  if (msg) { warn = msg; warnT = performance.now() + 8000; } else if (!net && performance.now() < warnT) msg = warn;
  $('lmsg').textContent = msg || (!Lan ? 'Disponível no aplicativo Android. No navegador, use o desafio neste aparelho.' : !net ? 'Todos precisam estar no mesmo Wi‑Fi, com o jogo aberto. Um cria a sala; os outros esperam ela aparecer aqui.' : net.host ? 'Peça para os outros abrirem Desafio, Mesmo Wi‑Fi e tocarem na sua sala. Não apareceu? Eles podem digitar o código.' : net.me ? 'Você entrou. O anfitrião escolhe a trilha e dá a largada.' : 'Entrando na sala…');
  $('lhost').hidden = !Lan || !!net; $('lrooms').hidden = !Lan || !!net; $('lout').hidden = !net; $('lgo').hidden = !(net && net.host); $('lpl').hidden = !net; $('dby2').hidden = !(net && net.host);
  $('lcode').hidden = !Lan || !!net; $('lnum').hidden = !(net && net.host && ip); $('lnum').querySelector('b').textContent = codeOf(ip); $('lip').textContent = ip ? `Este aparelho: ${ip}` : Lan ? 'Este aparelho não está em uma rede Wi‑Fi.' : '';
  if (!net) $('lrooms').innerHTML = rooms.size ? '' : '<p class="note">Procurando salas…</p>'; if (!net) for (const [ad, r] of rooms) { const b = document.createElement('button'); b.type = 'button'; b.dataset.ad = ad; b.textContent = 'Entrar na ' + r.name; $('lrooms').append(b); }
  if (net) { $('lpl').innerHTML = Object.keys(net.pl).map(i => `<li style="--c:${cssC(i)}"><b>${PN(+i)}</b>${+i === net.me ? 'você' : +i === 0 ? 'anfitrião' : ''}</li>`).join(''); $('lgo').disabled = Object.keys(net.pl).length < 2; $('lgo').textContent = $('lgo').disabled ? 'Esperando jogadores…' : `Largar na ${TRACKS[opt.track].name}`; for (const b of $('dby2').querySelectorAll('button')) b.setAttribute('aria-checked', b.dataset.v === net.by); }
}
function searchRooms() { if (!Lan) return; rooms.clear(); Lan.search(); clearInterval(roomT); roomT = setInterval(() => { let ch = false; for (const [a, r] of rooms) if (performance.now() - r.t > 4000) { rooms.delete(a); ch = true; } if (ch && !net) lanUI(); }, 1000); }
const lobby = () => tell({ t: 'lobby', pl: Object.fromEntries(Object.entries(net.pl).map(([i, p]) => [i, p.look])) });
window.lanEvent = (type, id, data) => {
  if (type === 'room') { if (net || mode !== 'duel') return; const c = data.indexOf('|'), ad = data.slice(0, c), had = rooms.has(ad); if (!had && rooms.size > 7) return; rooms.set(ad, { name: data.slice(c + 1).slice(0, 24), t: performance.now() }); if (!had) lanUI(); return; }
  if (type === 'addr' || type === 'hosting') { if (ip !== data) { ip = /^[\d.:]{0,24}$/.test(data) ? data : ''; if (mode === 'duel') lanUI(); } return; }
  if (!net) return;
  if (type === 'open') return tell({ t: 'hi', v: PROTO, look: myLook() });
  if (type === 'closed') { const m = data === 'connect' ? 'Não achei a sala. Confira o código e se os aparelhos estão no mesmo Wi‑Fi.' : 'A sala está cheia, foi encerrada ou a conexão caiu.'; toDuel(); searchRooms(); return lanUI(m); }
  if (type === 'left') { if (!net.pl[id]) return; if (net.race) { net.pl[id].gone = true; tell({ t: 'gone', i: id }); ghosts[id] && showGhost(ghosts[id], false); allReady(); standings(); } else { delete net.pl[id]; lobby(); lanUI(); } return; }
  if (type !== 'msg') return; let m; try { m = JSON.parse(data); } catch { return; } if (!m || typeof m !== 'object') return;
  if (net.host) { // mensagens dos convidados: o remetente é o id da conexão, nunca o que ele diz ser
    if (m.t === 'hi' && !net.race) { if ((m.v ?? 1) !== PROTO) return tell({ t: 'old' }, id); net.pl[id] = { look: cleanLook(m.look) }; tell({ t: 'you', i: id }, id); lobby(); lanUI(); return; }
    if (!net.pl[id]) return; if (m.t === 'ready') { net.pl[id].ready = true; return allReady(); }
    if (m.t === 'st' || m.t === 'fin') { m.i = id; if (peerMsg(m)) tell(m, -1, id); }
  } else if (m.t === 'you' && COL[m.i] && m.i > 0) { net.me = m.i; lanUI(); }
  else if (m.t === 'old') { toDuel(); searchRooms(); lanUI('Os aparelhos estão com versões diferentes do jogo. Abra todos com internet para atualizar.'); }
  else if (m.t === 'lobby' && m.pl && typeof m.pl === 'object') { const o = net.pl; net.pl = {}; for (let i = 0; i < COL.length; i++) if (m.pl[i]) net.pl[i] = { ...(net.race ? o[i] : null), look: cleanLook(m.pl[i]) }; if (net.back) { net.race = false; if (mode !== 'duel') lobbyScreen(); } lanUI(); }
  else if (m.t === 'go' && TRACKS[m.track]) { net.by = m.by === 'score' ? 'score' : 'time'; prepare(m.track); tell({ t: 'ready' }); }
  else if (m.t === 'start') launchRace(); else if (m.t === 'gone' && net.pl[m.i]) { net.pl[m.i].gone = true; ghosts[m.i] && showGhost(ghosts[m.i], false); standings(); }
  else if (m.t === 'back') { net.race = false; lobbyScreen(); } else if (m.t === 'st' || m.t === 'fin') peerMsg(m);
};
/* estado ou chegada de um rival; devolve se era válido */
function peerMsg(m) {
  const p = net.pl[m.i]; if (!p || m.i === net.me || !net.race) return false;
  if (m.t === 'fin') { if (!num(m.time) || !num(m.score)) return false; p.fin = { time: m.time, score: m.score }; standings(); return true; }
  if (!Array.isArray(m.a) || m.a.length !== GK.length || !m.a.every(num) || !num(m.d) || !num(m.s) || !num(m.c)) return false; const rk = CATALOG.man.some(q => q.spin && q.id === m.r) ? m.r : null;
  const F = p.buf || (p.buf = []); if (F.length && m.c <= F[F.length - 1].c) return false; F.push({ a: m.a, rk, d: m.d, sc: m.s, c: m.c, at: performance.now() }); if (F.length > 20) F.shift(); return true;
}
function prepare(track) { net.race = true; net.back = false; net.go = false; clearInterval(roomT); seat = 0; for (const i in net.pl) Object.assign(net.pl[i], { buf: null, fin: null, ready: false, gone: false }); if (opt.track !== track) { opt.track = track; save(); loadTrack(); } setPaint(); for (const i in net.pl) if (+i !== net.me) makeGhost(net.pl[i].look, +i, true); place(4, 0); snap = true; world.update(P.d, P.x, P.y, 99); $('tTitle').textContent = 'Você é o ' + PN(net.me); $('tMore').textContent = 'Esperando todos carregarem a trilha…'; $('ready').hidden = true; screen('turn'); }
function allReady() { if (!net.host || !net.race || net.go || !net.pl[0].ready) return; if (Object.values(net.pl).every(p => p.ready || p.gone)) { tell({ t: 'start' }); launchRace(); } }
function launchRace() { if (!net.race || net.go) return; net.go = true; net.sent = 0; begin(); P.x += (net.me - 1.5) * .8; P.y = Hh(P.x, P.d); P.pitch = groundPitch(); document.body.classList.add('lan'); }
/* larga lado a lado, envia 15 quadros por segundo */
function netSend() { if (!net || !net.go || mode !== 'ride' && mode !== 'pause') return; const n = performance.now(); if (n - net.sent < 66) return; net.sent = n; net.c = (net.c || 0) + 1; const f = frame(); tell({ t: 'st', i: net.me, a: f.a.map(v => Math.round(v * 1000) / 1000), r: f.rk, d: Math.round(f.d * 100) / 100, s: f.sc, c: net.c }); }
function netGhosts() {
  const now = performance.now() - 130; for (const i in net.pl) { const p = net.pl[i], F = p.buf; if (+i === net.me || !ghosts[i]) continue; if (!F || p.gone || p.fin && mode === 'done') { showGhost(ghosts[i], false); continue; }
    let k = F.length - 1; while (k > 0 && F[k].at > now) k--; const A = F[k], B2 = F[Math.min(k + 1, F.length - 1)]; poseGhost(ghosts[i], A, B2, B2 === A ? 0 : clamp((now - A.at) / Math.max(1, B2.at - A.at), 0, 1)); }
}
const rank = () => Object.keys(net.pl).map(i => { const p = net.pl[i], me = +i === net.me, l = p.buf && p.buf[p.buf.length - 1]; return { i: +i, fin: p.fin, gone: p.gone && !p.fin, d: me ? P.d : l ? l.d : 0, sc: p.fin ? p.fin.score : me ? score : l ? l.sc : 0 }; }).sort((a, b) => (a.gone ? 1 : 0) - (b.gone ? 1 : 0) || (net.by === 'score' ? b.sc - a.sc : a.fin && b.fin ? a.fin.time - b.fin.time : a.fin ? -1 : b.fin ? 1 : b.d - a.d));
function netFinish() { net.pl[net.me].fin = { time: clock, score }; tell({ t: 'fin', i: net.me, time: clock, score }); $('rTime').textContent = fmt(clock); $('rScore').textContent = nf(score); screen('done'); standings(); }
function standings() {
  if (!net || mode !== 'done') return; const L = rank(), over = L.every(p => p.fin || p.gone), w = L[0]; $('rTitle').textContent = over ? w.i === net.me ? 'Você venceu!' : PN(w.i) + ' venceu!' : 'Chegou! Esperando os outros…';
  $('rMore').textContent = L.map((p, k) => `${k + 1}º ${PN(p.i)}${p.i === net.me ? ' (você)' : ''}: ${p.gone ? 'saiu' : p.fin ? net.by === 'time' ? fmt(p.fin.time) : nf(p.sc) + ' pontos' : 'na trilha'}`).join('. ') + '.'; $('again2').hidden = !net.host; $('again2').disabled = !over; $('again2').textContent = 'Nova corrida';
}
function lobbyScreen() { document.body.classList.remove('lan'); hideGhosts(); place(14, 0); snap = true; screen('duel'); $('dwhere').dataset.v = 'lan'; duelUI(); lanUI(); }
function toDuel() { leaveNet(); hideGhosts(); place(14, 0); snap = true; openDuel(); $('dwhere').dataset.v = 'lan'; duelUI(); lanUI(); }
$('lhost').onclick = () => { audio(); net = { host: true, me: 0, by: gar.duel.by, pl: { 0: { look: myLook() } } }; clearInterval(roomT); Lan.host('Sala ' + (1000 + Math.random() * 9000 | 0)); lanUI(); };
$('lrooms').onclick = e => { const b = e.target.closest('button'); if (b) joinRoom(b.dataset.ad); };
$('lcode').onsubmit = e => { e.preventDefault(); const a = codeAddr($('lin').value); $('lin').blur(); if (a) joinRoom(a); else lanUI(ip ? 'Digite o código que aparece no aparelho que criou a sala.' : 'Conecte este aparelho ao Wi‑Fi primeiro.'); };
$('lout').onclick = () => { toDuel(); searchRooms(); };
$('lgo').onclick = () => { full(); Lan.lock(true); for (const i in net.pl) net.pl[i].ready = false; tell({ t: 'go', track: opt.track, by: net.by }); prepare(opt.track); net.pl[0].ready = true; allReady(); };
$('dby2').onclick = e => { const b = e.target.closest('button'); if (b) { net.by = b.dataset.v; lanUI(); } };
$('dwhere').onclick = e => { const b = e.target.closest('button'); if (!b || b.dataset.v === $('dwhere').dataset.v) return; if (net) leaveNet(); $('dwhere').dataset.v = b.dataset.v; if (b.dataset.v === 'lan') searchRooms(); else { clearInterval(roomT); Lan && Lan.stop(); } setPaint(); duelUI(); lanUI(); };
$('duelb').onclick = openDuel; $('dback').onclick = () => toMenu();
$('dpl').onclick = e => { const b = e.target.closest('button'); if (!b) return; const i = +b.closest('.pl').dataset.p, p = gar.duel.pl[i], k = b.dataset.f; if (k === 'sex') p.sex = p.sex === 'f' ? 'm' : 'f'; else { const L = CATALOG[k].filter(owns); p[k] = L[(L.indexOf(itemOf(k, p[k])) + 1) % L.length].id; } seat = i; saveGar(); setPaint(); duelUI(); $(b.id).focus({ preventScroll: true }); };
$('dby').onclick = e => { const b = e.target.closest('button'); if (b) { gar.duel.by = b.dataset.v; saveGar(); duelUI(); } }; $('dn').onclick = e => { const b = e.target.closest('button'); if (b) { gar.duel.n = +b.dataset.v; saveGar(); duelUI(); } };
$('dgo').onclick = () => { audio(); full(); startDuel(0); }; $('ready').onclick = () => { audio(); begin(); }; $('tquit').onclick = () => toMenu();
function begin() { rec = duel ? { f: [] } : null; $('again').hidden = !!(duel || net); $('again2').hidden = $('again2').disabled = false; $('ready').hidden = false; document.body.classList.toggle('rival', !!(rival || net)); $('rlab').textContent = net ? 'Posição' : 'Rival'; mk = null; world.track.fill(0); world.trackTex.needsUpdate = true; clock = 0; score = runPts = 0; P.batt = 1; P.boost = 0; best = { air: 0, combo: 0, falls: 0 }; place(4, 0); count = 3.2; for (const k in held) held[k] = false; $('trick').classList.remove('go'); snap = true; screen('ride'); world.update(P.d, P.x, P.y, 99); }
function full() { const e = document.documentElement; if (matchMedia('(pointer:coarse)').matches && e.requestFullscreen && !document.fullscreenElement && !App && location.protocol !== 'file:') e.requestFullscreen({ navigationUI: 'hide' }).then(() => screenLock()).catch(() => { }); }
function screenLock() { try { const o = window.screen.orientation; o && o.lock && o.lock('landscape').catch(() => { }); } catch { } }
$('play').onclick = () => { audio(); full(); begin(); };
function pause() { screen('pause'); } function resume() { screen('ride'); }
$('pz').onclick = pause; $('go').onclick = () => { audio(); resume(); }; $('again').onclick = begin; $('again2').onclick = () => { if (net) { net.race = false; for (const i in net.pl) if (net.pl[i].gone) delete net.pl[i]; Lan.lock(false); tell({ t: 'back' }); lobby(); return lobbyScreen(); } if (!duel) return begin(); if (duel.over) startDuel(1 - duel.first); else nextTurn(); }; const toMenu = () => { noTrick(); const wasDuel = duel || mode === 'duel'; leaveNet(); duel = rec = rival = null; hideGhosts(); if (wasDuel) { mode = 'menu'; setPaint(); } if (trial) { trial = null; setPaint(); } place(14, 0); world.update(P.d, P.x, P.y, 99); menuUI(); screen('menu'); }; $('quit').onclick = $('quit2').onclick = toMenu;
/* botão Voltar do Android: true = tratado pelo jogo */
window.androidBack = () => { if (mode === 'ride') { pause(); return true; } if (mode === 'pause' || mode === 'done' || mode === 'shop' || mode === 'duel' || mode === 'turn') { toMenu(); return true; } return false; };
function finish() {
  wheelEnd();
  const t = TRACKS[opt.track], r = recs(t.id), nt = !r.time || clock < r.time, ns = !r.score || score > r.score; store.set('rec.' + t.id, { time: nt ? clock : r.time, score: ns ? score : r.score }); ding([523, 659, 784, 1046]); if (net) return netFinish(); if (duel) return duelDone(); screen('done'); $('again2').textContent = 'Descer de novo';
  $('rTitle').textContent = nt && ns ? 'Recorde de tempo e pontos' : nt ? 'Novo recorde de tempo' : ns ? 'Novo recorde de pontos' : t.name + ' concluída'; $('rTime').textContent = fmt(clock); $('rScore').textContent = score; $('rMore').textContent = `Maior tempo no ar: ${best.air.toFixed(1).replace('.', ',')} s. Melhor manobra: ${best.combo} pontos. Quedas: ${best.falls}. Saldo para a loja: ${nf(gar.pts)} pontos.`;
}
let hudT = 0;
function hud(dt) { hudT -= dt; if (hudT > 0) return; hudT = .06; $('spd').textContent = Math.round((P.crash ? P.cv : P.v) * 3.6); $('tm').textContent = fmt(clock); $('sc').textContent = score; if (net && net.race && mode === 'ride') { const L = rank(), k = L.findIndex(p => p.i === net.me); $('gap').textContent = `${k + 1}º de ${L.length}`; $('gap').className = 'n ' + (k ? 'bad' : 'good'); } else if (rival && mode === 'ride') { const t = $('gap'); if (gar.duel.by === 'time') { const g = gap(); t.textContent = (g > 0 ? '+' : '−') + Math.abs(g).toFixed(1).replace('.', ',') + ' s'; t.className = 'n ' + (g > 0 ? 'bad' : 'good'); } else { const r = rival.f[Math.min(rival.f.length - 1, clock / GDT | 0)].sc; t.textContent = nf(r); t.className = 'n ' + (r > score ? 'bad' : 'good'); } } $('bar').style.transform = `scaleX(${clamp(P.d / C.len, 0, 1)})`; document.body.classList.toggle('air', P.air); if (bike.electric) { const t = $('tb'); t.style.setProperty('--q', P.batt.toFixed(3)); t.classList.toggle('low', P.batt < .2); $('bt').textContent = Math.round(P.batt * 100) + '%'; } const n = $('count'), s = count > .2 ? String(Math.ceil(count - .2)) : count > -.6 ? 'Vai!' : ''; if (n.textContent !== s) { n.textContent = s; if (s && mode === 'ride') ding([s === 'Vai!' ? 880 : 440]); } }

/* ---------- Laço principal ---------- */
let last = 0, acc = 0; const FX = 1 / 120;
function tickGame(dt) {
  time += dt; windU.value = time;
  if (mode === 'ride' || mode === 'done') { readInput(dt); if (count > -.6) count -= dt; if (mode === 'done') { inp.pedal = inp.jump = inp.s0 = inp.s1 = inp.s2 = inp.turbo = false; inp.wheel = 0; inp.x = inp.y = 0; }
    if (count <= .2) { if (mode === 'ride' ) clock += dt; acc += dt; while (acc >= FX) { step(FX); acc -= FX; } if (mode === 'ride' && P.d >= C.len && !P.crash) finish(); } else pedalling = false; }
  else { pedalling = false; inp.x = inp.y = 0; inp.jump = false; }
  if (mode !== 'pause') { visual(dt); record(); } else if (net && net.race) { clock += dt; ghostStep(); } netSend(); stepDust(mode === 'pause' ? 0 : dt); if (mode !== 'pause') camera(dt); world.update(P.d, P.x, P.y); world.sky.position.copy(cam.position); world.sky.scale.setScalar(20); hud(dt); mix(dt);
}
/* ---------- Versão e atualização ---------- */
let asked = false, fine = 0; const VT = { none: 'Você já tem a versão mais nova.', fail: 'Não consegui verificar. Confira a internet.' };
$('ver').disabled = !App; $('ver').onclick = () => { asked = true; $('ver').textContent = 'Procurando atualização…'; App.check(); };
window.appEvent = r => { const u = $('upd'); if (r === 'ready' || r === 'apk') { u.hidden = false; u.dataset.r = r; u.textContent = r === 'ready' ? 'Atualização pronta. Tocar para usar' : 'Há um instalador novo. Tocar para baixar'; showVer(); } else if (asked) $('ver').textContent = VT[r] || ''; asked = false; };
$('upd').onclick = () => { if ($('upd').dataset.r === 'apk') App.download(); else { $('upd').textContent = 'Abrindo a versão nova…'; App.restart(); } };
function showVer() { $('ver').textContent = VERSION + (App ? ' · Procurar atualização' : ''); }
showVer();
const game = window.game = { P, tick: tickGame, render: draw, post, begin, course: () => C, cam, scene, renderer, rider, get bike() { return bike; }, gar, earn, get duel() { return duel; }, get rival() { return rival; }, ghosts, world, get net() { return net; }, setPaint, slots, mode: () => mode, score: () => score, clock: () => clock, best: () => best, auto: null, manual: false, opt, loadTrack, snap: () => { snap = true; } };
function loop(t) { requestAnimationFrame(loop); if (game.manual) return; const raw = (t - last) / 1000; last = t; if (raw <= 0) return; tickGame(Math.min(raw, .1)); draw(); if (App && fine < 6 && ++fine === 6) App.ok(); if (raw < 1) adapt(raw); }
setTimeout(() => { quality(); setPaint(); slots(); loadTrack(); menuUI(); screen('menu'); requestAnimationFrame(t => { last = t; loop(t + 16); }); }, 30);
}
