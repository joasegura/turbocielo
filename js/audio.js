// Sonido generado. El motor se arma con las explosiones de 4 cilindros y se acelera con las vueltas.
let A = null, N = {}, last = {}; export const sound = { on: true };
function engineLoop(rpm, seed, hard) { // 12 ciclos de 720 grados con pequeñas diferencias entre explosiones
  const sr = A.sampleRate, cyc = 120 / rpm, n = Math.round(cyc * 12 * sr), b = A.createBuffer(1, n, sr), d = b.getChannelData(0); let s = seed; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const gain = [1, .82, .94, .76], late = [0, .012, -.008, .006];
  for (let k = 0; k < 48; k++) { const t0 = Math.floor((k / 4 + late[k % 4]) * cyc * sr), g = gain[k % 4] * (.86 + R() * .28), f1 = 74 + R() * 8, f2 = 148 + R() * 20, f3 = 310 + R() * 60, L = Math.floor(sr * .085); let lp = 0;
    for (let i = 0; i < L; i++) { const t = i / sr, e = Math.exp(-t * 46), at = Math.min(1, t * 900); lp += ((R() * 2 - 1) - lp) * (.16 + .3 * hard); const v = at * g * (e * (Math.sin(6.283 * f1 * t) * .9 + Math.sin(6.283 * f2 * t + .6) * .5) + Math.exp(-t * 95) * (Math.sin(6.283 * f3 * t) * .4 * (.4 + hard) + lp * 1.5)); d[(t0 + i + n) % n] += v; } }
  let m = 0; for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(d[i])); for (let i = 0; i < n; i++) d[i] = Math.tanh(d[i] / m * 1.5) * .8; return b;
}
function propLoop(rpm) { const sr = A.sampleRate, n = Math.round(60 / rpm * 16 * sr), b = A.createBuffer(1, n, sr), d = b.getChannelData(0); let l = 0; for (let i = 0; i < n; i++) { const ph = i / n * 32 % 1, e = Math.pow(.5 + .5 * Math.cos(6.283 * ph), 5); l += ((Math.random() * 2 - 1) - l) * .22; d[i] = l * (.22 + e * 1.3) + Math.sin(6.283 * ph) * .16; } return b; }
const phone = matchMedia('(pointer:coarse)').matches; let mute = null;
// iPhone: con el interruptor en silencio, el audio de una página solo suena si se declara como reproducción
function unlock() {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
  if (phone && !mute) try { const n = 4410, b = new DataView(new ArrayBuffer(44 + n)), w = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0))); w(0, 'RIFF'); b.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 22050, true); b.setUint32(28, 22050, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); w(36, 'data'); b.setUint32(40, n, true); for (let i = 0; i < n; i++) b.setUint8(44 + i, 128); mute = new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/wav' }))); mute.loop = true; mute.setAttribute('playsinline', ''); } catch {}
  if (mute && mute.paused) mute.play().catch(() => {});
  if (A && A.state !== 'running') A.resume().catch(() => {});
}
export const audioState = () => A ? A.state : 'none';
export function quietMedia() { if (mute) mute.pause(); }
export function startAudio() {
  if (A) { unlock(); return; }
  try { A = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  unlock(); for (const t of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(t, () => { if (sound.on && A.state !== 'running') unlock(); }, { passive: true });
  const out = A.createGain(), cmp = A.createDynamicsCompressor(); out.gain.value = 0; cmp.threshold.value = -16; const cut = A.createBiquadFilter(), cei = A.createGain(); cut.type = 'highpass'; cut.frequency.value = phone ? 150 : 25; cei.gain.value = phone ? .68 : 1; out.connect(cut).connect(cmp).connect(cei).connect(A.destination);
  const buf = A.createBuffer(1, A.sampleRate * 3, A.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const G = (v = 0, to = out) => { const g = A.createGain(); g.gain.value = v; g.connect(to); return g; }, src = (b, to) => { const s = A.createBufferSource(); s.buffer = b; s.loop = true; s.connect(to); s.start(0, Math.random() * b.duration); return s; };
  const noise = (type, f, q) => { const g = G(), b = A.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(g); src(buf, b); return { b, g }; };
  // cabina: la chapa filtra los agudos y resuena en graves
  const cab = A.createBiquadFilter(), body = A.createBiquadFilter(); cab.type = 'lowpass'; cab.frequency.value = 5000; body.type = 'peaking'; body.frequency.value = 118; body.Q.value = 1.3; body.gain.value = 0; body.connect(cab).connect(out);
  const lo = G(0, body), hi = G(0, body), pr = G(0, body), eL = src(engineLoop(1000, 11, .15), lo), eH = src(engineLoop(2200, 23, 1), hi), eP = src(propLoop(2000), pr);
  const horn = A.createOscillator(), hf = A.createBiquadFilter(), hg = G(); horn.type = 'sawtooth'; horn.frequency.value = 415; hf.type = 'bandpass'; hf.frequency.value = 1250; hf.Q.value = 2.2; horn.connect(hf).connect(hg); horn.start(); const vib = A.createOscillator(), vg = A.createGain(); vib.frequency.value = 27; vg.gain.value = 9; vib.connect(vg).connect(horn.frequency); vib.start();
  const mot = A.createOscillator(), mg = G(); mot.type = 'sawtooth'; mot.frequency.value = 172; const mf = A.createBiquadFilter(); mf.type = 'bandpass'; mf.frequency.value = 700; mot.connect(mf).connect(mg); mot.start();
  // armónicos medios: los parlantes chicos no reproducen los 80 Hz del motor, pero sí su aspereza
  const drv = A.createWaveShaper(), cv = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; cv[i] = Math.tanh(x * 7 + .9) - Math.tanh(.9); } drv.curve = cv; const bp = A.createBiquadFilter(), bq = A.createBiquadFilter(), mid = G(); bp.type = 'highpass'; bp.frequency.value = 330; bq.type = 'lowpass'; bq.frequency.value = 2600; for (const g of [lo, hi, pr]) g.connect(drv); drv.connect(bp).connect(bq).connect(mid);
  // turbinas de los vehículos que flotan, y lluvia
  const tl = A.createBiquadFilter(), tg = G(); tl.type = 'lowpass'; tl.frequency.value = 700; tl.Q.value = 1.4; tl.connect(tg); const to = [[1, 'sawtooth', .34], [1.007, 'sawtooth', .3], [2.02, 'triangle', .4], [5.03, 'sine', .22]].map(([k, ty, v]) => { const o = A.createOscillator(), g = G(v, tl); o.type = ty; o.connect(g); o.start(); return { o, k }; });
  N = { tl, tg, to, jet: noise('bandpass', 500, .7), rain: noise('highpass', 1800, .3), out, mid, bq, cab, body, lo, hi, pr, eL, eH, eP, hg, mg, wind: noise('bandpass', 600, .45), hiss: noise('highpass', 2600, .4), roll: noise('lowpass', 120, 1.2), sk: noise('bandpass', 1700, 5), thud: noise('lowpass', 95, 1.6), boom: noise('lowpass', 260, .5) };
}
export function updateAudio(f, cockpit, active, lluvia = 0) {
  if (!A) return; const hov = f.kind === 'hover', E = hov ? 0 : 1; const t = A.currentTime, set = (p, v, k = .06) => p.setTargetAtTime(v, t, k), w = Math.sin(t * 5.1) * 6 + Math.sin(t * 2.3) * 8, rpm = f.rpm + w * (f.rpm < 1000 ? 1.6 : 1), x = Math.min(1, Math.max(0, (rpm - 1000) / 1300)), L = .42 + .58 * f.thr;
  set(N.out.gain, active && sound.on ? (phone ? 1.5 : 1) : 0, .15); set(N.mid.gain, (phone ? .62 : .16) * (cockpit ? .8 : 1)); set(N.bq.frequency, (cockpit ? 1500 : 2300) + 900 * f.thr); set(N.eL.playbackRate, rpm / 1000, .03); set(N.eH.playbackRate, rpm / 2200, .03); set(N.eP.playbackRate, rpm / 2000, .03);
  set(N.rain.g.gain, lluvia * .05); { const v = hov ? f.tas / f.ac.hover.vmax : 0, p = hov ? Math.min(1.6, .35 + v * .6 + f.thr * .25 + f.turbo * .5) : 0; if (hov) for (const { o, k } of N.to) set(o.frequency, f.ac.tone * k * (.62 + v * .75 + f.turbo * .22), .08); set(N.tg.gain, p * .26); set(N.tl.frequency, 420 + p * 1500, .08); set(N.jet.g.gain, hov ? p * p * .34 : 0); set(N.jet.b.frequency, 300 + p * 1100, .1); }
  set(N.lo.gain, E * (1 - x * .8) * .5 * L); set(N.hi.gain, E * x * .55 * L); set(N.pr.gain, E * .5 * (rpm / 2650) ** 2 * (cockpit ? .7 : 1)); set(N.cab.frequency, cockpit ? 620 + 520 * f.thr : 2400 + 4200 * f.thr); set(N.body.gain, cockpit ? 9 : 2);
  const q = Math.min(1.7, (f.ias / 60) ** 2), g = Math.hypot(f.tc[0], f.tc[1], f.tc[2]), sl = Math.abs(f.beta) * 2; set(N.wind.g.gain, q * ((cockpit ? .20 : .24) + g * .10 + sl * .3) + f.ctl.flap * q * .22); set(N.wind.b.frequency, 260 + f.ias * 7 + g * 60); set(N.hiss.g.gain, q * (cockpit ? .012 : .035) * (phone ? 1.6 : 1));
  set(N.roll.g.gain, f.onGround && !hov ? Math.min(1.5, f.ias / 20) : 0, .03); set(N.roll.b.frequency, 60 + f.ias * 3.2); set(N.hg.gain, f.stallWarn ? .24 : 0, .02);
  const mv = Math.abs(f.ctl.flap - (last.flap ?? f.ctl.flap)) > 1e-5; set(N.mg.gain, mv ? (cockpit ? .05 : .015) : 0, .03); last.flap = f.ctl.flap;
  if (!hov && f.onGround && f.ias > 4 && active) { const seg = Math.floor((f.pos[0] + f.pos[2] * 1.7) / 19); if (seg !== last.seg) { last.seg = seg; burst(N.thud.g.gain, .3 + Math.min(.6, f.ias / 50), .09); } }
}
function burst(g, v, d) { const t = A.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(v, t); g.exponentialRampToValueAtTime(.0001, t + d); g.setValueAtTime(0, t + d + .01); }
export function hit(vs) { if (!A || !sound.on) return; burst(N.sk.g.gain, Math.min(1.1, .35 + vs * .2), .38); burst(N.thud.g.gain, Math.min(3, .7 + vs * .6), .28); }
export function crashSound() { if (!A || !sound.on) return; burst(N.boom.g.gain, 3, 1.8); burst(N.sk.g.gain, 1, .7); }
// señales cortas: moneda, aro, combo, logro
export function fx(tipo, n = 0) {
  if (!A || !sound.on || A.state !== 'running') return; const t = A.currentTime, nota = (f, d, v, en = 0, ty = 'triangle') => { const o = A.createOscillator(), g = A.createGain(); o.type = ty; o.frequency.value = f; g.gain.setValueAtTime(0, t + en); g.gain.linearRampToValueAtTime(v, t + en + .008); g.gain.exponentialRampToValueAtTime(.0001, t + en + d); o.connect(g).connect(N.out); o.start(t + en); o.stop(t + en + d + .02); }, s = k => 2 ** (k / 12);
  if (tipo === 'moneda') { const f = 988 * s([0, 2, 4, 7, 9, 12, 14][Math.min(6, n)]); nota(f, .12, .16); nota(f * 1.5, .32, .14, .06); }
  else if (tipo === 'aro') { nota(523, .2, .2); nota(784, .4, .2, .07); } else if (tipo === 'estilo') nota(330 * s(Math.min(24, n * 2)), .16, .14, 0, 'square'); else if (tipo === 'combo') [0, 4, 7].forEach((k, i) => nota(523 * s(k + n), .25, .16, i * .05));
  else if (tipo === 'logro') [0, 4, 7, 12].forEach((k, i) => nota(659 * s(k), .4, .2, i * .09)); else if (tipo === 'plata') [0, 5, 9, 12, 17].forEach((k, i) => nota(784 * s(k), .3, .16, i * .06)); else if (tipo === 'mal') { nota(220, .25, .2, 0, 'sawtooth'); nota(165, .35, .2, .1, 'sawtooth'); }
}
