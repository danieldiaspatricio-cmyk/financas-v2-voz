/* Imagem de cinema: HDR, luz volumétrica, brilho (bloom), histórico para reflexos e correção de cor. */
'use strict';
class Post {
  constructor(renderer, world) {
    this.r = renderer; this.w = world; const gl = renderer.getContext();
    this.ok = renderer.capabilities.isWebGL2 && !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    this.tier = 0; this.grade = 1; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.quad);
    const V = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
    const mk = (u, f, x = {}) => new THREE.ShaderMaterial({ uniforms: Object.fromEntries(Object.entries(u).map(([k, v]) => [k, { value: v }])), vertexShader: V, fragmentShader: 'varying vec2 vUv;\n' + f, depthTest: false, depthWrite: false, toneMapped: false, ...x });
    // cor + distância em meia resolução: usada pelas poças no quadro seguinte
    this.mH = mk({ t: null, d: null, pi: new THREE.Matrix4() }, `uniform sampler2D t,d; uniform mat4 pi; void main(){ float z=texture2D(d,vUv).x; vec4 p=pi*vec4(0.,0.,z*2.-1.,1.); gl_FragColor=vec4(min(texture2D(t,vUv).rgb,vec3(12.)), z>.999999?3000.:-p.z/p.w); }`);
    // raios de luz: percorre o mapa de sombras entre a câmera e a cena
    this.mV = mk({ h: null, sm: null, S: new THREE.Matrix4(), ci: new THREE.Matrix4(), pi: new THREE.Matrix4(), cp: new THREE.Vector3(), sun: new THREE.Vector3(), sc: new THREE.Color(), den: 1, lp: new THREE.Vector3(), ld: new THREE.Vector3(), lamp: 0, on: 0 }, `#include <packing>
      uniform sampler2D h,sm; uniform mat4 S,ci,pi; uniform vec3 cp,sun,sc,lp,ld; uniform float den,lamp,on;
      void main(){ vec4 q=pi*vec4(vUv*2.-1.,1.,1.); vec3 vd=normalize(q.xyz/q.w); vec3 rd=normalize((ci*vec4(vd,0.)).xyz); float D=texture2D(h,vUv).a/max(-vd.z,.2);
        float L=min(D,46.), st=L/16., j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), t=st*j, a=0., b=0.;
        for(int i=0;i<16;i++){ vec3 p=cp+rd*t; vec4 s=S*vec4(p,1.); s.xyz/=s.w; float v=1.; if(on>.5&&s.x>0.&&s.x<1.&&s.y>0.&&s.y<1.&&s.z<1.) v=step(s.z-.002,unpackRGBAToDepth(texture2D(sm,s.xy))); a+=v*st;
          if(lamp>0.){ vec3 e=p-lp; float l=length(e); b+=smoothstep(.8,1.,dot(e/l,ld))/(1.+l*l*.07)*st; } t+=st; }
        float c=dot(rd,sun), ph=.05+.95*pow(max(0.,.5+.5*c),7.); a+=min(max(D-46.,0.),260.)*.26;
        vec3 o=sc*ph*(1.-exp(-a*.0052*den))+vec3(1.,.93,.8)*b*lamp*.05; gl_FragColor=vec4(o,D>1500.?1.:0.); }`);
    // suaviza e soma os raios que saem do sol visível
    this.mR = mk({ t: null, px: new THREE.Vector2(), su: new THREE.Vector3(), sc: new THREE.Color() }, `uniform sampler2D t; uniform vec2 px; uniform vec3 su,sc; void main(){ vec3 c=vec3(0.); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++) c+=texture2D(t,vUv+vec2(x,y)*px*1.6).rgb; c/=9.;
        if(su.z>0.){ vec2 d=(su.xy-vUv)/18.; float g=0.,w=1.; vec2 u=vUv; for(int i=0;i<18;i++){ u+=d; vec2 k=step(vec2(0.),u)*step(u,vec2(1.)); g+=texture2D(t,u).a*w*k.x*k.y; w*=.95; } c+=sc*g/18.*su.z*exp(-dot(vUv-su.xy,vUv-su.xy)*6.)*.26; } gl_FragColor=vec4(c,1.); }`);
    this.mD = mk({ t: null, px: new THREE.Vector2(), th: 0 }, `uniform sampler2D t; uniform vec2 px; uniform float th; void main(){ vec3 c=vec3(0.); for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.); vec3 s=texture2D(t,vUv+o*px).rgb; if(th>0.){ s=min(s,vec3(10.)); float m=max(s.r,max(s.g,s.b)); s*=smoothstep(th,th*2.2,m); } c+=s; } gl_FragColor=vec4(c*.25,1.); }`);
    this.mU = mk({ t: null, px: new THREE.Vector2() }, `uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=texture2D(t,vUv).rgb*4.; c+=(texture2D(t,vUv+vec2(px.x,0.)).rgb+texture2D(t,vUv-vec2(px.x,0.)).rgb+texture2D(t,vUv+vec2(0.,px.y)).rgb+texture2D(t,vUv-vec2(0.,px.y)).rgb)*2.; c+=texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+vec2(px.x,-px.y)).rgb+texture2D(t,vUv+vec2(-px.x,px.y)).rgb; gl_FragColor=vec4(c/16.*.85,1.); }`, { blending: THREE.AdditiveBlending, transparent: true });
    this.mF = mk({ t: null, b: null, v: null, ex: 1, sp: 0, tm: 0, gr: 1, vo: 0, sh: new THREE.Color(), hi: new THREE.Color(), asp: 1.6 }, `uniform sampler2D t,b,v; uniform float ex,sp,tm,gr,vo,asp; uniform vec3 sh,hi;
      vec3 aces(vec3 c){ c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c; c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081); return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.); }
      void main(){ vec2 c=vUv-vec2(.5,.52), e=c*vec2(asp,1.)/max(asp,1.); float r=dot(e,e), mb=sp*smoothstep(.05,.3,r)*.038, ca=.0022*gr*r*4.; float n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))+tm)); vec3 o=vec3(0.);
        if(mb>.0005){ for(int i=0;i<6;i++){ vec2 u=vUv-c*mb*(float(i)+n)/6.; o+=vec3(texture2D(t,u-c*ca).r,texture2D(t,u).g,texture2D(t,u+c*ca).b); } o/=6.; } else o=vec3(texture2D(t,vUv-c*ca).r,texture2D(t,vUv).g,texture2D(t,vUv+c*ca).b);
        o=o*mix(1.,.94,vo)+texture2D(v,vUv).rgb*vo+texture2D(b,vUv).rgb*.075; o=aces(o*ex/.6);
        o=mix(o*12.92,1.055*pow(max(o,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,o));
        if(gr>.5){ float l=dot(o,vec3(.2126,.7152,.0722)); o+=(sh-.5)*(1.-smoothstep(0.,.55,l))*.2+(hi-.5)*smoothstep(.35,1.,l)*.17; o=mix(o,o*o*(3.-2.*o),.42); l=dot(o,vec3(.2126,.7152,.0722)); float s=max(o.r,max(o.g,o.b))-min(o.r,min(o.g,o.b)); o=mix(vec3(l),o,1.02+.2*(1.-s)); o*=1.-smoothstep(.1,.62,r)*.5; o+=(n-.5)*.028*(1.-l*.6); }
        gl_FragColor=vec4(o+(n-.5)/255.,1.); }`);
    this.blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); this.blank.needsUpdate = true;
  }
  free() { if (!this.rt) return; this.rt.depthTexture.dispose(); for (const x of [this.rt, this.hist, this.v1, this.v2, ...this.bl]) x.dispose(); this.rt = null; }
  setup(w, h, tier) {
    w = Math.max(8, w | 0); h = Math.max(8, h | 0); if (!this.ok) tier = 0; if (this.rt && this.W === w && this.HH === h && this.tier === tier) return; this.free(); this.tier = tier; this.W = w; this.HH = h; if (!tier) return;
    const T = (a, b) => new THREE.WebGLRenderTarget(Math.max(2, a | 0), Math.max(2, b | 0), { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false });
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: tier > 1 ? 4 : 2 }); this.rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.hist = T(w / 2, h / 2); this.hist.texture.minFilter = this.hist.texture.magFilter = THREE.NearestFilter; this.v1 = T(w / 3, h / 3); this.v2 = T(w / 3, h / 3); this.bl = []; for (let i = 1; i < 7; i++) this.bl.push(T(w >> i, h >> i));
  }
  pass(m, target) { this.quad.material = m; this.r.setRenderTarget(target); this.r.render(this.sc, this.cam); }
  render(scene, cam, s) {
    const r = this.r, w = this.w, t = w.course.t, S = w.ssr; w.frame(cam);
    if (!this.tier) { S.uSSR.value = 0; r.setRenderTarget(null); w.mirror(cam, scene, false); r.toneMappingExposure = .9 * t.exp; r.render(scene, cam); return; }
    const full = this.tier > 1, ac = r.autoClear; w.mirror(cam, scene, full); r.setRenderTarget(this.rt); r.render(scene, cam); r.autoClear = false;
    let u = this.mH.uniforms; u.t.value = this.rt.texture; u.d.value = this.rt.depthTexture; u.pi.value.copy(cam.projectionMatrixInverse); this.pass(this.mH, this.hist);
    S.tHist.value = this.hist.texture; S.uHVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); S.uSSR.value = full ? 1 : 0;
    if (full) {
      u = this.mV.uniforms; const sm = w.sun.shadow.map; u.h.value = this.hist.texture; u.on.value = sm ? 1 : 0; u.sm.value = sm ? sm.texture : this.blank; u.S.value.copy(w.sun.shadow.matrix); u.ci.value.copy(cam.matrixWorld); u.pi.value.copy(cam.projectionMatrixInverse); u.cp.value.copy(cam.position); u.sun.value.copy(w.sunDir); u.sc.value.copy(w.sun.color).multiplyScalar(w.sun.intensity * .42); u.den.value = t.vol; u.lamp.value = s.lamp ? 1 : 0; if (s.lamp) { u.lp.value.copy(s.lampPos); u.ld.value.copy(s.lampDir); } this.pass(this.mV, this.v1);
      u = this.mR.uniforms; const v = w.sunDir.clone().multiplyScalar(1000).add(cam.position), front = w.sunDir.dot(cam.getWorldDirection(new THREE.Vector3())); v.project(cam); u.t.value = this.v1.texture; u.px.value.set(1 / this.v1.width, 1 / this.v1.height); u.su.value.set(v.x * .5 + .5, v.y * .5 + .5, front > 0 ? Math.min(1, front * 1.5) : 0); u.sc.value.copy(w.sun.color).multiplyScalar(w.sun.intensity * .3); this.pass(this.mR, this.v2);
    }
    let src = this.rt; u = this.mD.uniforms; this.bl.forEach((b, i) => { u.t.value = src.texture; u.px.value.set(.5 / src.width, .5 / src.height); u.th.value = i ? 0 : .95; this.pass(this.mD, b); src = b; });
    u = this.mU.uniforms; for (let i = this.bl.length - 1; i > 0; i--) { u.t.value = this.bl[i].texture; u.px.value.set(1 / this.bl[i].width, 1 / this.bl[i].height); this.pass(this.mU, this.bl[i - 1]); }
    u = this.mF.uniforms; u.t.value = this.rt.texture; u.b.value = this.bl[0].texture; u.v.value = full ? this.v2.texture : this.blank; u.vo.value = full ? 1 : 0; u.ex.value = .98 * t.exp; u.sp.value = s.speed; u.tm.value = (s.time * 7.13) % 1; u.gr.value = this.grade; u.sh.value.setRGB(...t.sh); u.hi.value.setRGB(...t.hi); u.asp.value = cam.aspect; this.pass(this.mF, null); r.autoClear = ac;
  }
}
