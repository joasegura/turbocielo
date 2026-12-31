// Física de vuelo. No depende de three.js, así se puede probar en Node.
const G = 9.81, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const rot = (q, v) => { // cuerpo -> mundo
  const [x, y, z, w] = q, [a, b, c] = v;
  const tx = 2 * (y * c - z * b), ty = 2 * (z * a - x * c), tz = 2 * (x * b - y * a);
  return [a + w * tx + y * tz - z * ty, b + w * ty + z * tx - x * tz, c + w * tz + x * ty - y * tx];
};
const inv = (q, v) => rot([-q[0], -q[1], -q[2], q[3]], v);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export class Flight {
  constructor(ac, world) { this.ac = ac; this.world = world; this.assist = true; this.wind = [0, 0]; this.gust = 0; this.reset(0, 0, 0); }
  reset(x, z, heading, alt = null, speed = 0) {
    const g = this.world.ground(x, z).h, a = -heading / 2;
    this.pos = [x, alt === null ? g + 1.22 : alt, z];
    this.q = [0, Math.sin(a), 0, Math.cos(a)];
    this.vel = rot(this.q, [0, 0, -speed]);
    this.om = [0, 0, 0];
    this.ctl = { elev: 0, ail: 0, rud: 0, flap: 0 };
    this.rpm = this.ac.rpmIdle; this.thr = 0;
    this.thT = 0; this.iP = 0; this.trim = 0;
    this.onGround = alt === null; this.tb = [0, 0, 0]; this.tc = [0, 0, 0]; this.pg = 0; this.gf = [0, 1, 0]; this.wheels = 0; this.crashed = null; this.t = 0;
    this.stall = false; this.touch = null; this.airT = 0; this.stallWarn = false; this.agl = 1.2; this.tas = speed; this.events = []; this.alpha = 0; this.beta = 0; this.ias = speed; this.load = 1;
    this.att();
  }
  att() {
    const f = rot(this.q, [0, 0, -1]), r = rot(this.q, [1, 0, 0]), u = rot(this.q, [0, 1, 0]);
    this.pitch = Math.asin(clamp(f[1], -1, 1));
    this.heading = (Math.atan2(f[0], -f[2]) + Math.PI * 2) % (Math.PI * 2);
    this.bank = Math.atan2(-r[1], u[1]);
    this.fwd = f; this.up = u;
  }
  // input: pitch(+ sube), roll(+ derecha), yaw(+ derecha), throttle 0..1, flap 0..1, brake 0..1
  step(dt, input) {
    if (this.crashed) return;
    this.air(dt); const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n;
    for (let i = 0; i < n && !this.crashed; i++) this.sub(h, input);
  }
  air(dt) { // aire con remolinos grandes y chicos; más movido cerca de los cerros
    const N = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.2832 * Math.random()), V = Math.max(this.ias, 14), g = this.world.ground, [x, , z] = this.pos;
    const hill = Math.max(0, Math.max(g(x + 500, z).h, g(x - 500, z).h, g(x, z + 500).h, g(x, z - 500).h) - 90) / 260, s = this.gust * (1 + Math.min(hill, 1.2)); this.rough = s;
    const a = Math.exp(-dt * V / 170), b = Math.exp(-dt * V / 16), ka = Math.sqrt(1 - a * a) * s, kb = Math.sqrt(1 - b * b) * s * 0.36;
    for (let i = 0; i < 3; i++) { this.tb[i] = this.tb[i] * a + ka * N() * (i === 1 ? 0.8 : 1); this.tc[i] = this.tc[i] * b + kb * N() * (i === 1 ? 0.9 : 1); }
    this.pg = this.pg * b + Math.sqrt(1 - b * b) * s * 0.055 * N();
  }
  control(h, inp, V, qbar) {
    const ac = this.ac, c = this.ctl;
    let e = inp.pitch, a = inp.roll, r = inp.yaw;
    if (this.assist) {
      if (this.wheels >= 2) {
        // en tierra: el morro sube suave al tirar y no pasa de 11 grados
        this.thT = this.pitch; this.iP = 0;
        e = inp.pitch * 0.85; if (this.pitch > 0.16) e = Math.min(e, 0) - (this.pitch - 0.16) * 6;
        e = clamp(e - this.om[0] * 0.8, -1, 1);
        a = clamp(-this.bank * 3, -1, 1);
      } else {
        const lim = clamp(0.33 - Math.max(0, 31 - V) * 0.03, 0.03, 0.33);
        this.thT = clamp(this.thT + inp.pitch * 0.33 * h, -0.35, lim);
        // el objetivo no se aleja del cabeceo real
        this.thT = clamp(this.thT, this.pitch - 0.14, this.pitch + 0.14);
        const s = clamp(1200 / Math.max(qbar, 250), 0.4, 2.6);
        let er = this.thT - this.pitch;
        const over = this.alpha - 0.21; if (over > 0) er = Math.min(er, 0) - over * 2;
        this.iP = clamp(this.iP + er * h * 1.6, -0.6, 0.6);
        e = clamp((er * 3.2 - this.om[0] * 1.1) * s + this.iP * s + Math.abs(Math.tan(clamp(this.bank, -1.1, 1.1)) * Math.sin(this.bank)) * 0.16 * s, -1, 1);
        const bt = inp.roll * 0.9;
        a = clamp(((bt - this.bank) * 1.7 + this.om[2] * 0.75) * s, -1, 1);
      }
      r = clamp(inp.yaw + (this.wheels ? 0 : clamp(this.beta * 2.4, -0.5, 0.5) + this.om[1] * 0.25 + 0.25 * inp.roll), -1, 1);
    } else {
      this.trim = clamp(this.trim + inp.pitch * h * 0.05, -0.35, 0.35);
      e = clamp(inp.pitch * 0.75 + this.trim, -1, 1);
    }
    const k = 1 - Math.exp(-h * 14);
    c.elev += (e - c.elev) * k; c.ail += (a - c.ail) * k; c.rud += (r - c.rud) * k;
    c.flap += clamp(inp.flap - c.flap, -h * 0.28, h * 0.28);
    this.thr += (clamp(inp.throttle, 0, 1) - this.thr) * (1 - Math.exp(-h * 2.2));
    this.rpm = ac.rpmIdle + (ac.rpmMax - ac.rpmIdle) * clamp(Math.sqrt(this.thr) * (0.86 + 0.14 * clamp(V / 60, 0, 1)), 0, 1);
  }
  sub(h, inp) {
    const ac = this.ac, A = ac.aero; this.t += h;
    const gnd = this.world.ground(this.pos[0], this.pos[2]), agl = this.pos[1] - gnd.h; this.agl = agl;
    const wk = clamp(agl / 60, 0.35, 1), tk = clamp(agl / 90, 0.25, 1), B = this.tb, K = this.tc;
    const wx = this.wind[0] * wk + (B[0] + K[0]) * tk, wz = this.wind[1] * wk + (B[2] + K[2]) * tk, wy = agl > 2 ? (B[1] + K[1]) * tk : 0;
    const vb = inv(this.q, [this.vel[0] - wx, this.vel[1] - wy, this.vel[2] - wz]);
    const u = -vb[2], v = vb[0], w = -vb[1], V = Math.hypot(u, v, w), Vs = Math.max(V, 4);
    const rho = 1.225 * Math.exp(-Math.max(this.pos[1], 0) / 9000), qbar = 0.5 * rho * V * V, qS = qbar * ac.S;
    this.ias = Math.max(0, u) * Math.sqrt(rho / 1.225); this.tas = V;
    const al = V > 2 ? Math.atan2(w, Math.max(u, 0.1)) : 0, be = V > 2 ? Math.asin(clamp(v / V, -1, 1)) : 0;
    this.alpha = al; this.beta = be;
    this.control(h, inp, V, qbar);
    const c = this.ctl, de = -c.elev * ac.maxElev, da = c.ail * ac.maxAil, dr = c.rud * ac.maxRud;
    const p = -this.om[2] + this.pg * tk, q = this.om[0], r = -this.om[1], b2 = ac.b / (2 * Vs), c2 = ac.c / (2 * Vs);
    // sustentación con pérdida progresiva
    const st = A.stall - 0.03 * c.flap, sig = 1 / (1 + Math.exp(-(Math.abs(al) - st) * 45));
    const lin = A.CL0 + A.CLflap * c.flap + A.CLa * al, plate = 1.05 * Math.sin(2 * al);
    const CL = lin * (1 - sig) + plate * sig + A.CLq * q * c2 + A.CLde * de;
    const ge = clamp((agl + 0.8) / ac.b, 0.1, 1), gef = 0.45 + 0.55 * ge;
    const CD = A.CD0 + A.K * lin * lin * (1 - sig) * gef + sig * 1.6 * Math.sin(al) ** 2 + sig * 0.06 + A.CDflap * c.flap + A.CDbeta * be * be;
    const CY = A.CYb * be + A.CYdr * -dr;
    this.stall = sig > 0.35 && V > 12 && !this.wheels;
    this.stallWarn = Math.abs(al) > st - 0.06 && al > 0 && V > 15 && this.wheels < 2;
    const L = qS * CL, D = qS * CD, ca = Math.cos(al), sa = Math.sin(al);
    const T = Math.min(ac.staticThrust, ac.power * ac.propEff / Math.max(V, 1)) * (0.02 + 0.98 * this.thr) * (rho / 1.225) - (this.thr < 0.05 ? V * V * 0.05 : 0);
    // fuerza en ejes del cuerpo (derecha, arriba, atrás)
    let F = [qS * CY, L * ca + D * sa, D * ca - L * sa - T];
    const drop = sig * (Math.sin(this.t * 2.1) + 0.5) * 0.035;
    const Ml = qS * ac.b * (A.Clb * be + (A.Clp * (1 - 1.05 * sig) * p + A.Clr * r) * b2 + A.Clda * da * (1 - 0.7 * sig) + A.Cldr * dr + drop) - T * 0.02;
    const Mm = qS * ac.c * (A.Cm0 + A.Cma * al * (1 + sig) + A.Cmq * q * c2 + A.Cmde * de + A.Cmflap * c.flap);
    const slip = qS + T * 0.6; // el chorro de la hélice ayuda al timón
    const Mn = qS * ac.b * (A.Cnb * be + (A.Cnp * p + A.Cnr * r) * b2 + A.Cnda * da) + slip * ac.b * A.Cndr * dr - (this.assist ? 0 : T * 0.09 * clamp(1 - V / 60, 0, 1));
    let M = [Mm, -Mn, -Ml];
    // ruedas
    let wheels = 0, sink = 0; const prevW = this.wheels;
    if (agl < 6) for (const w of ac.gear) {
      const pw = rot(this.q, w.p), P = [this.pos[0] + pw[0], this.pos[1] + pw[1], this.pos[2] + pw[2]];
      const gr = this.world.ground(P[0], P[2]), rg = gr.surface === 'pista' ? 0.0045 : 0.03, pen = gr.h + rg * (Math.sin(P[0] * 2.1 + P[2] * 1.3) + Math.sin(P[0] * 0.9 - P[2] * 2.6 + 1)) - P[1];
      if (pen <= 0) continue;
      const vw = rot(this.q, cross(this.om, w.p)), Vp = [this.vel[0] + vw[0], this.vel[1] + vw[1], this.vel[2] + vw[2]];
      wheels++; sink = Math.max(sink, -Vp[1]);
      const N = clamp(w.k * pen + w.k * 6 * pen * pen - w.d * Vp[1], 0, 60000);
      const sa = w.steer ? clamp(inp.yaw + (this.assist ? inp.roll * 0.8 : 0), -1, 1) * 0.5 * clamp(1 - (this.ias - 4) / 34, 0.12, 1) : 0;
      let fd = rot(this.q, [Math.sin(sa), 0, -Math.cos(sa)]); const m = Math.hypot(fd[0], fd[2]) || 1; const fx = fd[0] / m, fz = fd[2] / m;
      const vl = Vp[0] * fx + Vp[2] * fz, vs = Vp[0] * -fz + Vp[2] * fx;
      const soft = gr.surface === 'pista' ? 0 : 0.055;
      const mu = 0.018 + soft + (w.brake ? inp.brake * 0.55 : 0);
      const Fl = -clamp(vl * 1800, -1, 1) * N * mu, Fs = -clamp(vs * 0.9, -1, 1) * N * (soft ? 0.55 : 0.85);
      const Fw = [fx * Fl - fz * Fs, N, fz * Fl + fx * Fs], Fb = inv(this.q, Fw), Mb = cross(w.p, Fb);
      for (let i = 0; i < 3; i++) { F[i] += Fb[i]; M[i] += Mb[i]; }
      if (gr.surface === 'agua') this.crash('Caíste al agua');
    }
    if (wheels && this.pitch > 0.19) M[0] -= (this.pitch - 0.19) * 90000 + Math.max(0, this.om[0]) * 6000; // patín de cola
    this.wheels = wheels;
    if (wheels && !prevW) {
      if (this.airT > 1.2) { this.touch = { vs: sink, ias: this.ias, pos: [...this.pos], t: this.t, bank: this.bank, bounces: 0 }; this.events.push({ type: 'touch', vs: sink }); }
      else if (this.touch && this.airT > 0.25) { this.touch.bounces++; this.touch.vs = Math.max(this.touch.vs, sink); this.events.push({ type: 'touch', vs: sink }); }
      if (sink > (this.assist ? 6 : 5)) this.crash('Aterrizaje demasiado fuerte');
    }
    this.airT = wheels ? 0 : (this.airT || 0) + h;
    this.onGround = wheels > 0;
    this.load = F[1] / (ac.mass * G); for (let i = 0; i < 3; i++) this.gf[i] += (F[i] / (ac.mass * G) - this.gf[i]) * Math.min(1, h * 40);
    // integrar
    const Fw = rot(this.q, F);
    this.vel[0] += Fw[0] / ac.mass * h; this.vel[1] += (Fw[1] / ac.mass - G) * h; this.vel[2] += Fw[2] / ac.mass * h;
    for (let i = 0; i < 3; i++) this.pos[i] += this.vel[i] * h;
    const I = [ac.I.pitch, ac.I.yaw, ac.I.roll], o = this.om, Io = [I[0] * o[0], I[1] * o[1], I[2] * o[2]], gy = cross(o, Io);
    for (let i = 0; i < 3; i++) o[i] = clamp(o[i] + (M[i] - gy[i]) / I[i] * h, -4, 4);
    const [x, y, z, s] = this.q, k = h / 2;
    const Q = [x + k * (s * o[0] + y * o[2] - z * o[1]), y + k * (s * o[1] + z * o[0] - x * o[2]), z + k * (s * o[2] + x * o[1] - y * o[0]), s - k * (x * o[0] + y * o[1] + z * o[2])];
    const l = Math.hypot(...Q); this.q = Q.map(e => e / l);
    this.att();
    // choques de la estructura
    if (agl < 200) for (const hp of ac.hull) {
      const w = rot(this.q, hp), X = this.pos[0] + w[0], Y = this.pos[1] + w[1], Z = this.pos[2] + w[2], gr = this.world.ground(X, Z);
      if (Y < gr.h) { if (hp[2] > 4 && this.airT < 3 && gr.surface !== 'agua') continue; this.crash(gr.surface === 'agua' ? 'Caíste al agua' : 'Chocaste contra el terreno'); break; }
      const o = this.world.obstacle && this.world.obstacle(X, Y, Z); if (o) { this.crash(o); break; }
    }
    if (this.ias > ac.vNever * 1.12) this.crash('Superaste la velocidad máxima del avión');
  }
  crash(why) { if (!this.crashed) { this.crashed = why; this.events.push({ type: 'crash', why }); } }
}
