// Vehículos que flotan: despegan en vertical, derrapan y frenan en el aire. Misma interfaz que Flight.
const G = 9.81, clamp = (v, a, b) => v < a ? a : v > b ? b : v, sm = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const rot = (q, v) => { const [x, y, z, w] = q, [a, b, c] = v, tx = 2 * (y * c - z * b), ty = 2 * (z * a - x * c), tz = 2 * (x * b - y * a); return [a + w * tx + y * tz - z * ty, b + w * ty + z * tx - x * tz, c + w * tz + x * ty - y * tx]; };
export class Hover {
  constructor(ac, world) { this.ac = ac; this.world = world; this.kind = 'hover'; this.assist = true; this.wind = [0, 0]; this.gust = 0; this.reset(0, 0, 0); }
  reset(x, z, heading, alt = null, speed = 0) {
    this.pos = [x, 1e6, z]; const g = this.world.ground(x, z).h; this.pos[1] = alt === null ? g + this.ac.clear : alt; this.heading = heading; this.pitch = this.bank = 0; this.wr = 0; this.vf = speed; this.vr = 0; this.vs = 0; this.vel = [Math.sin(heading) * speed, 0, -Math.cos(heading) * speed]; this.om = [0, 0, 0];
    this.ctl = { elev: 0, ail: 0, rud: 0, flap: 0 }; this.thr = 0; this.rpm = 0; this.turbo = 0; this.tb = [0, 0, 0]; this.tc = [0, 0, 0]; this.gf = [0, 1, 0]; this.onGround = alt === null; this.wheels = this.onGround ? 3 : 0; this.airT = 0; this.touch = null; this.crashed = null; this.events = []; this.t = 0; this.stall = this.stallWarn = false; this.alpha = this.beta = 0; this.load = 1; this.agl = this.onGround ? this.ac.clear : 99; this.ias = this.tas = speed; this.safe = [...this.pos]; this.hitT = 0; this.att();
  }
  att() { const s = a => Math.sin(a / 2), c = a => Math.cos(a / 2); this.q = mul(mul([0, s(-this.heading), 0, c(-this.heading)], [s(this.pitch), 0, 0, c(this.pitch)]), [0, 0, s(-this.bank), c(-this.bank)]); this.fwd = rot(this.q, [0, 0, -1]); this.up = rot(this.q, [0, 1, 0]); }
  step(dt, inp) { if (this.crashed) return; const n = Math.max(1, Math.ceil(dt * 90)); for (let i = 0; i < n && !this.crashed; i++) this.sub(dt / n, inp); }
  sub(h, inp) {
    const P = this.ac.hover, as = this.assist; this.t += h; this.hitT -= h; const g0 = this.world.ground(this.pos[0], this.pos[2]); this.agl = this.pos[1] - g0.h; const N = () => Math.random() + Math.random() + Math.random() - 1.5;
    this.thr += (inp.throttle - this.thr) * (1 - Math.exp(-h * 3)); this.turbo += ((inp.turbo && !inp.brake ? 1 : 0) - this.turbo) * (1 - Math.exp(-h * 3.5));
    const e = Math.exp(-h / .9), f = Math.exp(-h / .16), s = this.gust * P.shake * (this.onGround ? 0 : 1); for (let i = 0; i < 3; i++) { this.tb[i] = this.tb[i] * e + Math.sqrt(1 - e * e) * s * 1.6 * N(); this.tc[i] = this.tc[i] * f + Math.sqrt(1 - f * f) * s * .7 * N(); }
    // velocidad: empuje con inercia, freno de aire fuerte
    const tv = inp.brake > .3 ? 0 : (this.thr * P.vmax + this.turbo * P.vmax * (P.boost - 1) * (.35 + .65 * this.thr)), a = clamp((tv - this.vf) * 1.1, -(inp.brake > .3 ? P.acc * 1.5 : P.acc * .55), P.acc * (1 + this.turbo * 1.2)); let af = a; this.vf += a * h;
    let vt = inp.pitch * (P.climb + Math.abs(this.vf) * .36); if (this.onGround && (this.thr > .06 || inp.pitch > .15)) vt = Math.max(vt, 3); if (as && !this.onGround) { const c = this.agl - this.ac.clear; if (c < 40) vt = Math.max(vt, -(1 + c * .42)); } if (!as) vt -= (1 - Math.cos(this.bank)) * 9;
    const vs0 = this.vs; this.vs += (vt - this.vs) * (1 - Math.exp(-h * (as ? 3 : 1.7)));
    const lo = 1 - sm(12, 32, this.vf); let wt = inp.roll * P.turn * (1 - .52 * clamp(this.vf / (P.vmax * P.boost), 0, 1)) + inp.yaw * (1 - lo) * .5; if (this.onGround) wt = 0; this.wr += (wt - this.wr) * (1 - Math.exp(-h * P.agile)); this.heading = (this.heading + this.wr * h + Math.PI * 2) % (Math.PI * 2);
    // al girar, el envión sigue para adelante: derrape
    this.vr += -this.wr * this.vf * h * .62; const vrT = this.onGround ? 0 : inp.yaw * 9 * lo; this.vr += (vrT - this.vr) * (1 - Math.exp(-h * P.grip * (as ? 1 : .6)));
    const sh = Math.sin(this.heading), ch = Math.cos(this.heading); this.vel = [sh * this.vf + ch * this.vr + (this.tb[0] + this.tc[0]) * .5, this.vs + (this.onGround ? 0 : (this.tb[1] + this.tc[1]) * .6 + Math.sin(this.t * 1.7) * .12), -ch * this.vf + sh * this.vr + (this.tb[2] + this.tc[2]) * .5]; if (this.onGround && this.vs < .5) this.vel = this.vel.map(v => v * .2);
    for (let i = 0; i < 3; i++) this.pos[i] += this.vel[i] * h;
    const bt = clamp(this.wr * this.vf / G * .40 + inp.roll * .20 * (this.onGround ? 0 : 1) + this.vr * .008, -.85, .85), pt = this.onGround ? 0 : clamp(Math.atan2(this.vs, Math.max(this.vf, 16)) * .8 - af * .006 * (1 - lo * .3), -.7, .7), k = 1 - Math.exp(-h * 5.5); this.bank += (bt + this.tc[0] * .03 - this.bank) * k; this.pitch += (pt + this.tc[1] * .02 - this.pitch) * k; this.att();
    this.ctl.ail = inp.roll; this.ctl.elev = inp.pitch; this.ctl.rud = inp.yaw; const v = Math.hypot(...this.vel); this.ias = this.tas = v; this.beta = clamp(this.vr / Math.max(20, v), -.6, .6); this.rpm = 900 + 1700 * clamp(v / P.vmax + this.thr * .3, 0, 1.4); const q = Math.min(1, h * 12); this.gf[0] += (this.wr * this.vf / G * .7 - this.gf[0]) * q; this.gf[1] += (1 + (this.vs - vs0) / h / G * .7 - this.gf[1]) * q; this.gf[2] += (-af / G - this.gf[2]) * q;
    // contacto con el piso o la plataforma
    const g = this.world.ground(this.pos[0], this.pos[2]), was = this.onGround; this.agl = this.pos[1] - g.h;
    if (this.agl <= this.ac.clear && this.vs <= .5) {
      if (g.surface === 'agua') return this.crash('Caíste al agua'); const sink = Math.max(0, -this.vel[1]);
      if (!was) { if (sink > (as ? 9 : 6) || (g.surface !== 'pista' && this.vf > 28)) return this.crash('Aterrizaje demasiado fuerte'); if (this.airT > 1.5) { this.touch = { vs: sink, ias: v, pos: [...this.pos], t: this.t, bank: this.bank, bounces: 0 }; this.events.push({ type: 'touch', vs: sink }); } else if (this.touch && this.airT > .3) this.touch.bounces++; }
      this.pos[1] = g.h + this.ac.clear; this.vs = Math.max(0, this.vs); this.onGround = true; const fr = Math.exp(-h * 3.2); this.vf *= fr; this.vr *= fr;
    } else if (this.agl > this.ac.clear + .06) this.onGround = false;
    this.wheels = this.onGround ? 3 : 0; this.airT = this.onGround ? 0 : this.airT + h;
    for (const hp of this.ac.hull) { const w = rot(this.q, hp), X = this.pos[0] + w[0], Y = this.pos[1] + w[1], Z = this.pos[2] + w[2], gh = this.world.ground(X, Z); let o = this.world.obstacle(X, Y, Z); if (!o && !this.onGround && Y < gh.h - .4) o = gh.surface === 'agua' ? 'Caíste al agua' : 'Chocaste contra el terreno';
      if (!o) continue; if (o === 'Caíste al agua' || v > (as ? 48 : 16)) return this.crash(o); this.pos = [...this.safe]; this.pos[1] += .3; this.vf *= -.35; this.vr *= -.5; this.vs = Math.max(this.vs * -.3, 1); if (this.hitT <= 0) { this.events.push({ type: 'golpe', v }); this.hitT = .4; } return; }
    if ((this.sT = (this.sT || 0) + h) > .12) { this.sT = 0; this.safe = this.safe2 || [...this.pos]; this.safe2 = [...this.pos]; }
  }
  crash(why) { if (!this.crashed) { this.crashed = why; this.events.push({ type: 'crash', why }); } }
}
