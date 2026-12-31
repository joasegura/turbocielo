// Entradas: táctil, teclado y giroscopio. Todas terminan en el mismo objeto `input`.
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, $ = i => document.getElementById(i);
export const input = { pitch: 0, roll: 0, yaw: 0, throttle: 0, flap: 0, brake: 0, turbo: 0 };
export const touch = { x: 0, y: 0, yaw: 0, brake: 0, turbo: 0, active: false };
export const keys = new Set();
export const gyro = { on: false, base: null, pitch: 0, roll: 0, last: 0 };
let flapSteps = [0, .34, .67, 1], flapIdx = 0, kp = 0, kr = 0, ky = 0;

function drag(el, fn, end) { let id = null; el.addEventListener('pointerdown', e => { if (id !== null) return; id = e.pointerId; try { el.setPointerCapture(id); } catch {} fn(e); e.preventDefault(); }); el.addEventListener('pointermove', e => { if (e.pointerId === id) fn(e); }); const up = e => { if (e.pointerId !== id) return; id = null; end && end(); }; for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, up); }
export function setThrottle(v) { input.throttle = clamp(v, 0, 1); const p = Math.round(input.throttle * 100); $('gasBar').style.height = p + '%'; $('gasKnob').style.bottom = `calc(${p}% - ${p * .3}px)`; $('gasTxt').textContent = p + '%'; $('gas').setAttribute('aria-valuenow', p); }
export function setFlaps(i) { flapIdx = clamp(i, 0, flapSteps.length - 1); input.flap = flapSteps[flapIdx]; $('flapTxt').textContent = flapIdx ? flapIdx + ' de ' + (flapSteps.length - 1) : 'Arriba'; }
export function resetControls(steps, thr = 0, flap = 0) { flapSteps = steps; setThrottle(thr); setFlaps(flap); touch.x = touch.y = touch.yaw = touch.brake = 0; kp = kr = ky = 0; keys.clear(); $('freno').classList.remove('on'); $('turbo').classList.remove('on'); touch.turbo = 0; place($('stickKnob'), 0, 0); }
const place = (k, x, y) => { k.style.transform = `translate(${x}px,${y}px)`; };

export function initControls(on) {
  const st = $('stick'), kn = $('stickKnob');
  drag(st, e => { const b = st.getBoundingClientRect(), R = b.width / 2, r = R * .62; let x = (e.clientX - b.left - R) / r, y = (e.clientY - b.top - R) / r; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } touch.x = x; touch.y = y; touch.active = true; place(kn, x * r, y * r); }, () => { touch.x = touch.y = 0; touch.active = false; place(kn, 0, 0); });
  const g = $('gas'); drag(g, e => { const b = g.getBoundingClientRect(); setThrottle((b.bottom - 15 - e.clientY) / (b.height - 30)); });
  const t = $('timon'), tk = $('timonKnob'); drag(t, e => { const b = t.getBoundingClientRect(), r = b.width / 2 - 24; touch.yaw = clamp((e.clientX - b.left - b.width / 2) / r, -1, 1); place(tk, touch.yaw * r, 0); }, () => { touch.yaw = 0; place(tk, 0, 0); });
  drag($('freno'), () => { touch.brake = 1; $('freno').classList.add('on'); }, () => { touch.brake = 0; $('freno').classList.remove('on'); });
  drag($('turbo'), () => { touch.turbo = 1; $('turbo').classList.add('on'); }, () => { touch.turbo = 0; $('turbo').classList.remove('on'); });
  $('flapMas').onclick = () => setFlaps(flapIdx + 1); $('flapMenos').onclick = () => setFlaps(flapIdx - 1);
  addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return; const k = e.code; if (/^(Arrow|Space|Page)/.test(k) && document.body.dataset.ui === 'vuelo') e.preventDefault(); if (e.repeat) return; keys.add(k); if (document.body.dataset.ui !== 'vuelo') return; if (k === 'KeyF') setFlaps(flapIdx + 1); if (k === 'KeyR') setFlaps(flapIdx - 1); if (k === 'KeyC') on.camera(); if (k === 'KeyP' || k === 'Escape') on.pause(); });
  addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
}
// inclinación del teléfono respecto de la pantalla. right/up de la pantalla en ejes del equipo según su giro.
export function tilt(beta, gamma, angle) {
  const d = Math.PI / 180, b = beta * d, g = gamma * d, a = angle * d;
  const x = -Math.cos(b) * Math.sin(g), y = Math.sin(b), z = Math.cos(b) * Math.cos(g); // "arriba" del mundo visto desde el equipo
  const sx = x * Math.cos(a) - y * Math.sin(a), sy = x * Math.sin(a) + y * Math.cos(a);
  return { roll: Math.atan2(-sx, Math.hypot(sy, z)), pitch: Math.atan2(sy, z) };
}
const scrAngle = () => (screen.orientation && typeof screen.orientation.angle === 'number') ? screen.orientation.angle : (window.orientation || 0);
function onOri(e) { if (e.beta === null || e.gamma === null) return; gyro.last = performance.now(); const t = tilt(e.beta, e.gamma, scrAngle()); if (!gyro.base || gyro.ang !== scrAngle()) { gyro.base = t; gyro.ang = scrAngle(); } const dz = (v, m) => { v /= m; const s = Math.sign(v), a = Math.max(0, Math.abs(v) - .06) / .94; return s * Math.min(1, a); }; const w = v => Math.atan2(Math.sin(v), Math.cos(v)); gyro.roll = dz(w(t.roll - gyro.base.roll), .55); gyro.pitch = dz(w(t.pitch - gyro.base.pitch), .38); }
export const calibrate = () => { gyro.base = null; };
let perms = null, permState = null;
const lim = (p, ms) => Promise.race([Promise.resolve(p).catch(() => null), new Promise(r => setTimeout(r, ms, null))]);
export async function prepGyro() { try { if (window.claude && claude.use) { perms = await lim(claude.use('permissions'), 6000); if (perms && perms.state) permState = await lim(perms.state('motion'), 3000); } } catch {} }
// Devuelve null si quedó andando o un texto con el motivo.
export async function startGyro() {
  const no = 'El giroscopio no está disponible acá. Abrí el juego en el navegador del celular (Chrome o Safari). Mientras, usá la palanca.';
  const ask = async () => { for (const E of [window.DeviceOrientationEvent, window.DeviceMotionEvent]) if (E && E.requestPermission) { if (await E.requestPermission() !== 'granted') return false; } return true; };
  if (!window.DeviceOrientationEvent) return no;
  try {
    const st = permState && (permState.state || permState);
    if (st === 'unavailable') return no;
    if (perms && perms.request && st !== 'granted') { try { sessionStorage.setItem('gyro', '1'); } catch {} const r = await perms.request(['motion']); if (r === false) return 'No diste permiso para usar el giroscopio. Seguís con la palanca.'; }
    if (!await ask()) return 'No diste permiso para usar el giroscopio. Seguís con la palanca.';
  } catch { return no; }
  gyro.base = null; gyro.last = 0; addEventListener('deviceorientation', onOri);
  await new Promise(r => setTimeout(r, 1200));
  if (!gyro.last) { removeEventListener('deviceorientation', onOri); return no; }
  gyro.on = true; return null;
}
export function stopGyro() { gyro.on = false; gyro.pitch = gyro.roll = 0; removeEventListener('deviceorientation', onOri); }
export function readInput(dt, inv = 1) {
  const K = (a, b) => (keys.has(a) || keys.has(b)) ? 1 : 0, mv = (v, t, r) => v + clamp(t - v, -r * dt, r * dt);
  kp = mv(kp, K('ArrowDown', 'KeyS') - K('ArrowUp', 'KeyW'), 3.2); kr = mv(kr, K('ArrowRight', 'KeyD') - K('ArrowLeft', 'KeyA'), 3.2); ky = mv(ky, K('KeyE') - K('KeyQ'), 3);
  if (K('PageUp', 'ShiftLeft')) setThrottle(input.throttle + dt * .5); if (K('PageDown', 'ControlLeft') || keys.has('KeyZ')) setThrottle(input.throttle - dt * .5);
  const ex = v => Math.sign(v) * Math.pow(Math.abs(v), 1.5), g = gyro.on && !touch.active;
  input.pitch = clamp((kp + ex(touch.y)) * inv + (g ? ex(gyro.pitch) : 0), -1, 1); input.roll = clamp(kr + ex(touch.x) + (g ? ex(gyro.roll) : 0), -1, 1);
  input.yaw = clamp(ky + ex(touch.yaw), -1, 1); input.brake = Math.max(touch.brake, K('Space', 'KeyB')); input.turbo = Math.max(touch.turbo, K('KeyF', 'ShiftRight')); return input;
}
