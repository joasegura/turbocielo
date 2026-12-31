// Atmósfera, sombras de nubes y cámara (brillo, tono, viñeta).
import * as T from 'three';
export const SUN = new T.Vector3(0.62, 0.50, 0.60).normalize();
const col = () => ({ value: new T.Color() }), num = v => ({ value: v });
export const U = { cloudSh: num(null), cloudOff: num(new T.Vector2()), uSol: num(SUN.clone()), uHa: col(), uHb: col(), uHg: col(), uM: col(), uZ: col(), uFog: num(new T.Vector2(6.6e-5, 0)), uEx: num(new T.Vector3(1, 1, 1)), uDi: num(new T.Vector2(.01, 60)), uCt: col(), uCa: num(1), uCs: num(.78), uN: num(0), uVe: num(0), uT: num(0), matC: num(null), matN: num(null), uR: num(0) };
export const CSIZE = 30000;
// materiales reales en un solo paquete. La capa guarda variación sobre el promedio (1 = neutro)
export const MAT = `uniform highp sampler2DArray matC,matN;
vec3 capaC(float l,vec2 p){vec3 v=texture(matC,vec3(p,l)).rgb;return 2.*v*v;}
vec3 capaN(float l,vec2 p){vec3 v=texture(matN,vec3(p,l)).rgb;return vec3(v.x*2.-1.,1.-v.y*2.,v.z);}`;
export function capas(img, aniso) { const S = img.width, n = img.height / S, c = document.createElement('canvas'); c.width = S; c.height = S; const x = c.getContext('2d', { willReadFrequently: true }), d = new Uint8Array(S * S * 4 * n); for (let i = 0; i < n; i++) { x.drawImage(img, 0, i * S, S, S, 0, 0, S, S); d.set(x.getImageData(0, 0, S, S).data, i * S * S * 4); } const t = new T.DataArrayTexture(d, S, S, n); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; return t; }
const v3 = v => `vec3(${v.x.toFixed(5)},${v.y.toFixed(5)},${v.z.toFixed(5)})`;
// color de la bruma según hacia dónde se mira, y dispersión con la distancia y la altura
export const ATM = `const vec3 SOL=${v3(SUN)};
uniform vec3 uSol,uHa,uHb,uHg,uEx;uniform vec2 uFog;
vec3 bruma(vec3 v){float m=max(dot(v,uSol),0.);return mix(uHa,uHb,.5+.5*dot(normalize(v.xz+1e-4),normalize(uSol.xz)))+uHg*(pow(m,5.)*.16+pow(m,40.)*.30);}
float capa(float b,float H,float d,float vy,float cy){float k=clamp(vy*d/H,-60.,60.);return b*exp(-max(cy,0.)/H)*d*(abs(k)>1e-3?(1.-exp(-k))/k:1.);}
vec3 atm(vec3 c,vec3 rel,float cy){float d=length(rel);vec3 v=rel/max(d,.001);float od=capa(uFog.x,950.,d,v.y,cy)+capa(uFog.y,120.,d,v.y,max(cy-30.,0.));vec3 ex=exp(-od*uEx);return c*ex+bruma(v)*(1.-ex);}`;
const C = T.ShaderChunk;
C.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vWRel;\n#endif';
C.fog_vertex = '#ifdef USE_FOG\nvWRel=mvPosition.xyz*mat3(viewMatrix);\n#endif';
C.fog_pars_fragment = `#ifdef USE_FOG
varying vec3 vWRel;uniform sampler2D cloudSh;uniform vec2 cloudOff;uniform float uCs;
${ATM}
float nubeSombra(vec3 p){vec2 q=p.xz-SOL.xz/SOL.y*p.y-cloudOff;return 1.-uCs*texture2D(cloudSh,q/${CSIZE}.+.5).r;}
#endif`;
C.fog_fragment = '#ifdef USE_FOG\ngl_FragColor.rgb=atm(gl_FragColor.rgb,vWRel,cameraPosition.y);\n#endif';
C.lights_fragment_begin = C.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n#ifdef USE_FOG\ndirectLight.color*=nubeSombra(vWRel+cameraPosition);\n#endif');
export function patchAll(scene) { // da a cada material los datos de luz compartidos
  const seen = new Set(); scene.traverse(o => { for (const m of [].concat(o.material || [])) { if (seen.has(m) || m.isShaderMaterial || m.userData.luz) continue; seen.add(m); m.userData.luz = true; const prev = m.onBeforeCompile, key = prev.toString() + (m.userData.k || ''); m.onBeforeCompile = function (s, r) { prev.call(this, s, r); Object.assign(s.uniforms, U); }; m.customProgramCacheKey = () => key; m.needsUpdate = true; } });
}
// ---- cámara
const VS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
export class Lente {
  constructor(r, samples) {
    this.r = r; this.on = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float'); const o = { type: T.HalfFloatType };
    this.rt = new T.WebGLRenderTarget(4, 4, { ...o, samples }); this.rt.depthTexture = new T.DepthTexture(4, 4, T.UnsignedIntType); this.ao = true; this.o = [0, 1].map(() => new T.WebGLRenderTarget(4, 4, { depthBuffer: false })); const b = () => new T.WebGLRenderTarget(4, 4, { ...o, depthBuffer: false }); this.a = [b(), b()]; this.b = [b(), b()];
    this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.q = new T.Mesh(new T.PlaneGeometry(2, 2)); this.q.frustumCulled = false; const M = (fs, un) => new T.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: un, depthTest: false, depthWrite: false });
    this.mB = M('varying vec2 u;uniform sampler2D t;uniform vec2 px;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(float(i%2)*2.-1.,float(i/2)*2.-1.);c+=min(texture2D(t,u+o*px).rgb,vec3(24.));}c*=.25;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(1.05,2.6,l),1.);}', { t: { value: null }, px: { value: new T.Vector2() } });
    this.mG = M('varying vec2 u;uniform sampler2D t;uniform vec2 px;void main(){vec3 c=texture2D(t,u).rgb*.227;c+=(texture2D(t,u+px*1.385).rgb+texture2D(t,u-px*1.385).rgb)*.316;c+=(texture2D(t,u+px*3.231).rgb+texture2D(t,u-px*3.231).rgb)*.0703;gl_FragColor=vec4(c,1.);}', { t: { value: null }, px: { value: new T.Vector2() } });
    // sombras de contacto: mide cuánto tapan las superficies vecinas
    const DP = 'uniform highp sampler2D d;uniform vec4 pj;float lin(vec2 q){float z=texture2D(d,q).x*2.-1.;return pj.w/(z+pj.z);}';
    this.mO = M(`varying vec2 u;uniform vec2 px;${DP}vec3 P(vec2 q){float z=lin(q);return vec3((q*2.-1.)*pj.xy*z,-z);}
      void main(){vec3 p=P(u);float z=-p.z;if(z>700.){gl_FragColor=vec4(1.);return;}vec3 a=P(u+vec2(px.x,0.)),b=P(u-vec2(px.x,0.)),c=P(u+vec2(0.,px.y)),e=P(u-vec2(0.,px.y));vec3 dx=abs(a.z-p.z)<abs(p.z-b.z)?a-p:p-b,dy=abs(c.z-p.z)<abs(p.z-e.z)?c-p:p-e,n=normalize(cross(dx,dy));
      float R=clamp(z*.05,.45,7.),sr=min(R/(z*pj.y)*.5,.12),j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832,s=0.;
      for(int i=0;i<11;i++){float k=(float(i)+.5)/11.,an=j+float(i)*2.39996;vec3 v=P(u+vec2(cos(an)*pj.y/pj.x,sin(an))*sr*sqrt(k))-p;float l=dot(v,v);s+=max(0.,dot(v,n)/sqrt(l+1e-4)-.10-.0006*z/R)*(1.-smoothstep(R*R*.25,R*R*1.7,l));}
      gl_FragColor=vec4(mix(clamp(1.-s*.20,0.,1.),1.,smoothstep(260.,700.,z)));}`, { d: { value: null }, pj: { value: new T.Vector4() }, px: { value: new T.Vector2() } });
    this.mD = M(`varying vec2 u;uniform sampler2D t;uniform vec2 px;${DP}void main(){float z=lin(u),s=0.,w=0.;if(z>690.){gl_FragColor=vec4(1.);return;}for(int y=-2;y<=1;y++)for(int x=-2;x<=1;x++){vec2 q=u+(vec2(float(x),float(y))+.5)*px;float k=exp(-abs(lin(q)-z)*8./(z*.03+.12));s+=texture2D(t,q).r*k;w+=k;}gl_FragColor=vec4(w>.02?s/w:texture2D(t,u).r);}`, { t: { value: null }, d: { value: null }, pj: { value: new T.Vector4() }, px: { value: new T.Vector2() } });
    this.mC = M(`varying vec2 u;uniform sampler2D t,b1,b2,ao;uniform float aoK;uniform float s,g,vb;uniform vec2 ce;
      void main(){vec3 c=texture2D(t,u).rgb;
      if(vb>.01){vec2 d=(ce-u);float r=length(d*vec2(1.,1.2)),k=vb*smoothstep(.13,.66,r)*.105,j=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);for(int i=0;i<9;i++)c+=texture2D(t,u+d*k*(float(i)+j)/9.).rgb;c*=.1;}
      c*=mix(1.,texture2D(ao,u).r,aoK);
      c+=texture2D(b1,u).rgb*.16+texture2D(b2,u).rgb*.20;vec2 p=(u-.5)*vec2(1.1,1.);c*=1.-.28*smoothstep(.28,.85,length(p));gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      vec3 k=gl_FragColor.rgb;float l=dot(k,vec3(.2126,.7152,.0722));k=mix(vec3(l),k,1.08);k=mix(k,k*vec3(1.03,1.,.95),smoothstep(.3,1.,l));k=mix(k*vec3(.96,.99,1.05),k,smoothstep(0.,.25,l));k=mix(k,vec3(.42,.02,.01)*l*2.,g);gl_FragColor.rgb=max(k,0.);
      #include <colorspace_fragment>
      float n=fract(sin(dot(gl_FragCoord.xy+s,vec2(12.9898,78.233)))*43758.5453)-.5;gl_FragColor.rgb+=n*.016;}`, { t: { value: null }, b1: { value: null }, b2: { value: null }, s: { value: 0 }, g: { value: 0 }, vb: { value: 0 }, ao: { value: null }, aoK: { value: 0 }, ce: { value: new T.Vector2(.5, .5) } });
  }
  size(w, h) { this.rt.setSize(w, h); for (const t of this.o) t.setSize(Math.max(2, w >> 1), Math.max(2, h >> 1)); for (const [L, k] of [[this.a, 4], [this.b, 16]]) for (const t of L) t.setSize(Math.max(2, w / k | 0), Math.max(2, h / k | 0)); }
  pass(m, to) { this.q.material = m; this.r.setRenderTarget(to); this.r.render(this.q, this.cam); }
  blur(L, w, h) { for (const [i, x, y] of [[0, 1 / w, 0], [1, 0, 1 / h]]) { this.mG.uniforms.t.value = L[i].texture; this.mG.uniforms.px.value.set(x, y); this.pass(this.mG, L[1 - i]); } }
  render(fn, time, cam, sinAO) {
    const r = this.r; if (!this.on) { r.setRenderTarget(null); r.clear(); fn(); return; }
    r.setRenderTarget(this.rt); r.clear(); const E = cam.projectionMatrix.elements; const pj = [0, 0, 0, 0]; const conAO = this.ao && !sinAO; fn(); if (conAO) { pj[0] = 1 / E[0]; pj[1] = 1 / E[5]; pj[2] = E[10]; pj[3] = E[14]; const w = this.o[0].width, h = this.o[0].height; for (const m of [this.mO, this.mD]) { m.uniforms.d.value = this.rt.depthTexture; m.uniforms.pj.value.set(...pj); m.uniforms.px.value.set(1 / w, 1 / h); } this.pass(this.mO, this.o[0]); this.mD.uniforms.t.value = this.o[0].texture; this.pass(this.mD, this.o[1]); } this.mC.uniforms.ao.value = this.o[1].texture; this.mC.uniforms.aoK.value = conAO ? .85 : 0; const u = this.mB.uniforms, { width: w, height: h } = this.rt; u.t.value = this.rt.texture; u.px.value.set(1 / w, 1 / h); this.pass(this.mB, this.a[0]); this.blur(this.a, this.a[0].width, this.a[0].height);
    this.mG.uniforms.t.value = this.a[0].texture; this.mG.uniforms.px.value.set(1 / this.b[0].width, 0); this.pass(this.mG, this.b[0]); this.blur(this.b, this.b[0].width, this.b[0].height); this.blur(this.b, this.b[0].width * .5, this.b[0].height * .5);
    const c = this.mC.uniforms; c.t.value = this.rt.texture; c.b1.value = this.a[0].texture; c.b2.value = this.b[0].texture; c.s.value = time * 60 % 97; this.pass(this.mC, null);
  }
}
