// Fachadas con volumen real cerca de la cámara: balcones, aires, escaleras y ventanas hundidas.
// Cada pieza cubre 2 x 4 ventanas y calza con la imagen de la pared; al alejarse se aplana sin saltos.
import * as T from 'three';
import * as W from './worldgen.js';
export const mCam = { value: new T.Vector3() }, mR = { value: 70 };
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;
export const MOD_V = `attribute vec4 iA,iB;attribute vec4 aC;attribute vec2 aE;uniform vec3 mCam;uniform float mR;
vec3 pieza(vec3 p){vec2 q=p.xy/vec2(12000.,6000.);float of=p.z/12000.;if(aE.x<iA.x-.1||aE.x>iA.z-.9||aE.y<iA.y-.1||aE.y>iA.w-.9)return vec3(0.);
 vec2 ce=vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz));vec3 w=(instanceMatrix*vec4(q,0.,1.)).xyz;of=of*(1.-smoothstep(mR*.72,mR,distance(w,mCam)))+.012;
 if(mod(iB.z,2.)>.5&&q.x<iA.x+.002)q.x-=of/ce.x;if(iB.z>1.5&&q.x>iA.z-.002)q.x+=of/ce.x;q.y=max(q.y,iB.y);return vec3(q,of);}`;
export class Modulos {
  constructor(scene, data, mats, tint, hi) {
    this.hi = hi; const tactil = this.tactil = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1; this.nivel = 2; this.sets = {}; this.B = []; this.last = new T.Vector3(1e9, 0, 0); this.dir = new T.Vector3(); this.v = new T.Vector3(); this.M = new T.Matrix4(); this.tint = tint;
    const dep = new T.MeshDepthMaterial({ side: T.DoubleSide }); dep.onBeforeCompile = s => { s.uniforms.mCam = mCam; s.uniforms.mR = mR; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + MOD_V).replace('#include <begin_vertex>', 'vec3 transformed=pieza(position);'); };
    for (const k of [0, 1, 2]) this.sets[k] = data[k].map((b, i) => {
      const u = b64(b.d), n = b.v, g = new T.BufferGeometry(), cap = hi ? 110 : 50; g.setAttribute('position', new T.BufferAttribute(new Int16Array(u, 0, n * 4), 4)); g.setAttribute('normal', new T.BufferAttribute(new Int8Array(u, n * 8, n * 4), 4, true)); g.setAttribute('aC', new T.BufferAttribute(new Uint8Array(u, n * 12, n * 4), 4, true)); g.setAttribute('aE', new T.BufferAttribute(new Uint8Array(u, n * 16, n * 4), 4)); g.setIndex(new T.BufferAttribute(new Uint16Array(u, n * 20, b.i), 1)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(n * 2), 2));
      const A = new T.InstancedBufferAttribute(new Float32Array(cap * 4), 4), Q = new T.InstancedBufferAttribute(new Float32Array(cap * 4), 4), D = new T.InstancedBufferAttribute(new Float32Array(cap * 4), 4); g.setAttribute('iA', A); g.setAttribute('iB', Q); g.setAttribute('iC', D); g.boundingSphere = new T.Sphere(new T.Vector3(), 1e6);
      const me = new T.InstancedMesh(g, mats[k], cap); me.instanceColor = new T.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); me.count = 0; me.visible = false; me.frustumCulled = false; me.receiveShadow = true; me.castShadow = hi && !tactil; me.customDepthMaterial = dep; me.userData.mod = true; scene.add(me); return { me, A, Q, D, cap, n: 0 }; });
  }
  // guarda las cuatro caras de cada edificio con su grilla de ventanas
  add(c, b, id, r = 0, bajo = [0, 0, 0, 0]) {
    const lw = b.oy ? 0 : .5, sy = b.h + lw, y0 = b.y + (b.oy || 0) - lw, ny = Math.max(1, Math.floor(sy / 3.2 + .5)); if (sy < 5) return;
    [[0, 1], [0, -1], [1, 0], [-1, 0]].forEach(([nx, nz], f) => { const X = nx !== 0, wd = X ? b.d : b.w; if (wd < 5) return; const nc = Math.max(1, Math.floor(wd / 3 + .5)), vId = id + (X ? 5 : 0) + (nx + nz > 0 ? 3 : 0), ox = Math.floor((vId * .73 % 1) * 8), oy = Math.floor((vId * .41 % 1) * 8);
      const du = X ? 0 : 1, dv = X ? 1 : 0, u0 = b.u + nx * b.w / 2 - du * b.w / 2, v0 = b.v + nz * b.d / 2 - dv * b.d / 2, [x, z] = W.fromCity(c, u0, v0), rot = (a, e) => [a * c.cos - e * c.sin, a * c.sin + e * c.cos];
      const piso = !b.oy && sy >= 6 && wd >= 7, tapa = bajo[f]; this.B.push({ k: b.kind, x, y: y0, z, d: rot(du, dv), n: rot(nx, nz), cw: wd / nc, ch: sy / ny, nc, ny, ox, oy, id: vId, lo: Math.ceil(r * nc - .01), hi: Math.floor((1 - r) * nc + .01), low: Math.max(piso ? 4.42 : 0, tapa), wd, sy, r, tint: this.tint(b) }); });
  }
  update(cam) { this.camRef = cam;
    const R = this.nivel < 0 ? 0 : (this.hi ? this.tactil ? [28, 42, 62] : [34, 52, 78] : [24, 36, 50])[this.nivel]; cam.getWorldDirection(this.v); if (this.last.distanceTo(cam.position) < 3.5 && this.dir.dot(this.v) > .985 && R === mR.value) return;
    this.last.copy(cam.position); this.dir.copy(this.v); mCam.value.copy(cam.position); mR.value = R; const p = cam.position, d = this.v, M = this.M, cosA = .30; for (const k in this.sets) for (const s of this.sets[k]) s.n = 0;
    for (const q of this.B) { const ex = p.x - q.x, ey = p.y - q.y, ez = p.z - q.z, fr = ex * q.n[0] + ez * q.n[1]; if (fr < -.2 || fr > R) continue; const al = ex * q.d[0] + ez * q.d[1], H = Math.sqrt(R * R - fr * fr); if (al < -H || al > q.wd + H || ey < -H || ey > q.sy + H) continue;
      const i0 = Math.max(q.lo, Math.floor((al - H) / q.cw)), i1 = Math.min(q.hi, Math.ceil((al + H) / q.cw)), j0 = Math.max(Math.floor(q.low / q.ch), Math.floor((ey - H) / q.ch)), j1 = Math.min(q.ny, Math.ceil((ey + H) / q.ch)); if (i1 <= i0 || j1 <= j0) continue;
      for (let bj = Math.floor((j0 + q.oy) / 4); bj * 4 - q.oy < j1; bj++) for (let bi = Math.floor((i0 + q.ox) / 2); bi * 2 - q.ox < i1; bi++) {
        const ci = bi * 2 - q.ox, cj = bj * 4 - q.oy, mx = (ci + 1) * q.cw, my = (cj + 2) * q.ch, X = q.x + q.d[0] * mx - p.x, Y = q.y + my - p.y, Z = q.z + q.d[1] * mx - p.z, D = Math.hypot(X, Y, Z); if (D > R + 5 || (D > 14 && (X * d.x + Y * d.y + Z * d.z) / D < cosA)) continue;
        const s = this.sets[q.k][(bj % 2) * 4 + bi % 4]; if (s.n >= s.cap) continue; const n = s.n++, lo = Math.max(0, q.lo - ci), hi = Math.min(2, q.hi - ci), a = q.x + q.d[0] * ci * q.cw, e = q.z + q.d[1] * ci * q.cw;
        M.set(q.d[0] * q.cw, 0, q.n[0], a, 0, q.ch, 0, q.y + cj * q.ch, q.d[1] * q.cw, 0, q.n[1], e, 0, 0, 0, 1); M.toArray(s.me.instanceMatrix.array, n * 16);
        const low = q.low / q.ch - cj; s.A.setXYZW(n, lo, Math.max(0, -cj, Math.floor(low + 1e-3)), hi, Math.min(4, q.ny - cj)); s.Q.setXYZW(n, q.id, low, (q.r ? 0 : (ci <= 0 ? 1 : 0) + (ci + 2 >= q.nc ? 2 : 0)), 0); s.D.setXYZW(n, ci * q.cw, cj * q.ch, bi % 4 * 2, bj % 2 * 4); s.me.instanceColor.array.set(q.tint, n * 3); } }
    this.total = 0; for (const k in this.sets) for (const s of this.sets[k]) { this.total += s.n; s.me.count = s.n; s.me.visible = s.n > 0; if (s.n) for (const a of [s.me.instanceMatrix, s.me.instanceColor, s.A, s.Q, s.D]) a.needsUpdate = true; }
  }
}
