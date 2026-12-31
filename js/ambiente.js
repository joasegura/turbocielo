// Climas: cada uno define luz, bruma, cielo, lluvia o nieve. Se mezclan de a poco al cambiar.
import * as T from 'three';
import { U } from './luz.js';
const h = s => { const c = new T.Color(s); return [c.r, c.g, c.b]; };
export const CLIMAS = {
  claro: { name: 'Despejado', ha: [.40, .53, .70], hb: [.62, .66, .70], hg: [1, .74, .46], mid: [.20, .40, .72], zen: [.045, .135, .36], sol: h('#ffeace'), solI: 4, el: 30, disc: [.0095, 60], fog: [6.6e-5, 0], ex: [.72, 1, 1.45], n: .12, ct: [1, 1, 1], ca: 1, cs: .78, amb: [1, .84, .68], ambI: .26, gnd: [.62, .56, .42], env: .8, exp: .82, rain: 0, snow: 0, veil: 0, aj: 0 },
  atardecer: { name: 'Atardecer', ha: h('#7d5a5c'), hb: h('#dd9a5c'), hg: [1.3, .62, .24], mid: h('#a97a70'), zen: h('#454a70'), sol: h('#ff9a4a'), solI: 3.4, el: 7, disc: [.052, 9], fog: [1.4e-4, 2.7e-4], ex: [.88, 1, 1.08], n: .95, ct: h('#e09a72'), ca: .55, cs: 0, amb: h('#8f93bd'), gnd: h('#c07a4c'), ambI: 1.15, env: .8, exp: 0.98, rain: 0, snow: 0, veil: .75, aj: 1 },
  lluvia: { name: 'Lluvia', ha: h('#66727f'), hb: h('#949aa8'), hg: [.8, .68, .62], mid: h('#77838f'), zen: h('#4c5866'), sol: h('#dcd6e2'), solI: 1.5, el: 12, disc: [.045, 3], fog: [1.7e-4, 3.4e-4], ex: [1, 1, 1], n: .9, ct: h('#8b93a2'), ca: .5, cs: 0, amb: h('#a3b0c2'), gnd: h('#7c6f66'), ambI: 1.5, env: .75, exp: 0.88, rain: 1, snow: 0, veil: .85, aj: 1 },
  tormenta: { name: 'Tormenta', ha: h('#0f4536'), hb: h('#2f9068'), hg: [.30, .95, .55], mid: h('#14664f'), zen: h('#0a2a2b'), sol: h('#86f0bd'), solI: 1.1, el: 14, disc: [.03, 1.5], fog: [1.5e-4, 3.8e-4], ex: [1, 1, 1], n: 1.35, ct: h('#2f7d64'), ca: .6, cs: 0, gnd: h('#2c4f48'), amb: h('#3f9a7c'), ambI: 1.16, env: .7, exp: 1.02, rain: .35, snow: 0, veil: 1, aj: 1 },
  nieve: { name: 'Nieve', ha: h('#9466b8'), hb: h('#f0a7b4'), hg: [1, .55, .48], mid: h('#8f64c9'), zen: h('#5a42a2'), sol: h('#ffb6a2'), solI: 2.5, el: 7, disc: [.048, 6], fog: [1.6e-4, 3.6e-4], ex: [1, 1, 1], n: .9, ct: h('#d79ad0'), ca: .6, cs: 0, gnd: h('#c08a96'), amb: h('#a894d6'), ambI: 1.37, env: .75, exp: 0.88, rain: 0, snow: 1, veil: .8, aj: 1 }
};
const ORDEN = ['atardecer', 'nieve', 'lluvia', 'tormenta', 'claro'], flat = o => Object.values(o).filter(v => typeof v !== 'string').flat(), keys = Object.keys(CLIMAS.claro).filter(k => k !== 'name');
export class Ambiente {
  constructor(scene, sun, amb, renderer, envFn, hi) {
    Object.assign(this, { scene, sun, amb, renderer, envFn }); this.cur = structuredClone(CLIMAS.claro); this.from = this.to = this.cur; this.k = 1; this.envK = -1; this.t = 0; this.idx = 0; this.mode = 'claro'; this.off = new T.Vector3();
    const B = 52, com = `uniform vec3 uO,uC,uV;uniform float uA;attribute vec3 sd;vec3 caja(){return mod(sd*${B}.+uO-uC,vec3(${B}.))-${B / 2}.;}`;
    const mk = (n, dup) => { const p = new Float32Array(n * dup * 3), s = new Float32Array(n * dup * 3), e = new Float32Array(n * dup); for (let i = 0; i < n; i++) { const a = [Math.random(), Math.random(), Math.random()]; for (let d = 0; d < dup; d++) { s.set(a, (i * dup + d) * 3); e[i * dup + d] = d; } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('sd', new T.BufferAttribute(s, 3)); g.setAttribute('e', new T.BufferAttribute(e, 1)); return g; };
    const un = () => ({ uO: { value: new T.Vector3() }, uC: { value: new T.Vector3() }, uV: { value: new T.Vector3() }, uA: { value: 0 }, uHb: U.uHb, uP: { value: 1 } });
    this.rain = new T.LineSegments(mk(hi ? 1500 : 800, 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: un(), vertexShader: com + 'attribute float e;varying float a;void main(){vec3 p=caja();a=uA*(1.-smoothstep(16.,25.,length(p)))*(.25+.75*sd.x)*(1.-.7*e);gl_Position=projectionMatrix*viewMatrix*vec4(uC+p-uV*e*.026,1.);}', fragmentShader: 'varying float a;uniform vec3 uHb;void main(){gl_FragColor=vec4(uHb*1.1+.28,a*.55);}' }));
    this.snow = new T.Points(mk(hi ? 1900 : 950, 1), new T.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: un(), vertexShader: com + 'uniform float uP;varying float a;void main(){vec3 p=caja();p+=vec3(sin(uO.y*.35+sd.z*40.),0.,cos(uO.y*.3+sd.x*40.))*.7;vec4 m=viewMatrix*vec4(uC+p,1.);float d=max(-m.z,.4);gl_PointSize=clamp((.05+.09*sd.x*sd.x)*uP/d,1.5,90.);a=uA*smoothstep(26.,18.,length(p))*mix(1.,.45,smoothstep(20.,70.,gl_PointSize));gl_Position=projectionMatrix*m;}', fragmentShader: 'varying float a;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vec3(1.25,1.2,1.28),a*smoothstep(1.,.35,r));}' }));
    for (const o of [this.rain, this.snow]) { o.frustumCulled = false; o.renderOrder = 8; scene.add(o); }
  }
  alinear(h) { this.az = Math.atan2(-Math.cos(h), Math.sin(h)); this.envK = -1; if (this.k >= 1) this.aplicar(1); }
  elegir(m, ya) { this.mode = m; this.t = 0; const d = m === 'cambia' ? ORDEN[this.idx = 0] : m; this.ir(d, ya); }
  ir(d, ya) { this.from = structuredClone(this.cur); this.to = CLIMAS[d]; this.id = d; this.k = ya ? 1 : 0; this.envK = -1; if (ya) this.aplicar(1); }
  aplicar(k) {
    const c = this.cur, a = this.from, b = this.to, m = (x, y) => Array.isArray(x) ? x.map((v, i) => v + (y[i] - v) * k) : x + (y - x) * k; for (const q of keys) c[q] = m(a[q], b[q]);
    const s = (u, v) => u.value.setRGB ? u.value.setRGB(...v) : u.value.set(...v); s(U.uHa, c.ha); s(U.uHb, c.hb); s(U.uHg, c.hg); s(U.uM, c.mid); s(U.uZ, c.zen); s(U.uFog, c.fog); s(U.uEx, c.ex); s(U.uDi, c.disc); s(U.uCt, c.ct); U.uCa.value = c.ca; U.uCs.value = c.cs; U.uN.value = c.n; U.uVe.value = c.veil;
    const e = c.el / 57.2958, a0 = Math.atan2(.60, .62), a1 = this.az ?? a0, az = a0 + Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0)) * c.aj; U.uSol.value.set(Math.cos(e) * Math.cos(az), Math.sin(e), Math.cos(e) * Math.sin(az)); const l = Math.max(e, .2); this.luz = new T.Vector3(Math.cos(l) * Math.cos(az), Math.sin(l), Math.cos(l) * Math.sin(az));
    this.sun.color.setRGB(...c.sol); this.sun.intensity = c.solI; this.amb.color.setRGB(...c.amb); this.amb.groundColor.setRGB(...c.gnd); this.amb.intensity = c.ambI; this.scene.environmentIntensity = c.env; this.renderer.toneMappingExposure = c.exp;
    const st = Math.floor(k * 6); if (st !== this.envK) { this.envK = st; this.envFn(); }
  }
  update(dt, cam, vel, wind, h) {
    U.uR.value = this.cur.rain; U.uFog.value.y = this.cur.fog[1] * (1 + 4.6 * (this.ciudad || 0)); this.t += dt; if (this.mode === 'cambia' && this.t > 42) { this.t = 0; this.ir(ORDEN[++this.idx % ORDEN.length]); }
    if (this.k < 1) { this.k = Math.min(1, this.k + dt / 7); this.aplicar(this.k * this.k * (3 - 2 * this.k)); }
    for (const [o, v, a] of [[this.rain, -24, this.cur.rain], [this.snow, -2.6, this.cur.snow]]) { o.visible = a > .02; if (!o.visible) continue; const u = o.material.uniforms; u.uO.value.x += wind[0] * 1.4 * dt; u.uO.value.y += v * dt; u.uO.value.z += wind[1] * 1.4 * dt; u.uC.value.copy(cam); u.uV.value.set(wind[0] * 1.4 - vel[0], v - vel[1], wind[1] * 1.4 - vel[2]); u.uA.value = a; u.uP.value = h; }
  }
}
