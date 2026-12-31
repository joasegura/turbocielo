import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { AIRCRAFT } from './aircraft.js';
import { Flight } from './physics.js';
import * as W from './worldgen.js';
import { buildWorld } from './world3d.js';
import { Lente, patchAll } from './luz.js';
import { strobes } from './vida.js';
import { Hover } from './hover.js';
import { Estela } from './efectos.js';
import { CLIMAS } from './ambiente.js';
import * as C from './controls.js';
import * as S from './audio.js';
import { Carrera, conMejoras, oferta, plata, rango, textoObj, MEJORAS, PRECIO, COLORES } from './carrera.js';
const $ = i => document.getElementById(i), clamp = (v, a, b) => v < a ? a : v > b ? b : v, DEG = 180 / Math.PI, KMH = 3.6;
const lerpA = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
const cfg = { from: 0, to: 1, assist: true, gyro: false, invert: false, sound: true, best: {}, veh: 'avioneta', clima: 'cambia', cal: 'auto', trab: 'pasajero' };
try { Object.assign(cfg, JSON.parse(localStorage.getItem('trespistas') || '{}')); } catch {}
const save = () => { try { localStorage.setItem('trespistas', JSON.stringify(cfg)); } catch {} };
const isTouch = matchMedia('(pointer:coarse)').matches; document.body.classList.toggle('tactil', isTouch);

if (!AIRCRAFT[cfg.veh]) cfg.veh = 'avioneta'; if (cfg.clima !== 'cambia' && !CLIMAS[cfg.clima]) cfg.clima = 'cambia';
let ac = AIRCRAFT[cfg.veh], hov = false; const garage = {}, trails = []; let intro = 0, vb = 0;
const cities = W.CITIES;
let renderer, scene, cam, world, plane, parts = {}, flight, ui = 'carga', view = 0, last = 0, acc = 0, time = 0, wind = [2, 1], look = { x: 0, y: 0, t: 0 }, cs = { yaw: 0, pitch: 0, bank: 0 }, done = false, startT = 0, crashT = 0, ratio = 1, ft = 16, ftN = 0, lente, blink, level = 2, hi = true, head = { p: [0, 0, 0], v: [0, 0, 0] }, lagX = 0, bump = 0, juegoC = null;
const setUI = u => { ui = u; document.body.dataset.ui = u; };

// ------------------------------------------------------------ carga
async function boot() {
  const bar = v => { $('barra').style.width = Math.round(v * 100) + '%'; };
  const cvs = $('vista');
  renderer = new T.WebGLRenderer({ canvas: cvs, antialias: false, powerPreference: 'high-performance' });
  hi = !isTouch || (navigator.deviceMemory || 4) >= 6 || (/iPhone/.test(navigator.userAgent) && devicePixelRatio >= 3); ratio = Math.min(devicePixelRatio || 1, isTouch ? 1.75 : 1.5);
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.82; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.autoClear = false;
  lente = new Lente(renderer, isTouch && !hi ? 2 : 4); lente.puede = lente.on; scene = new T.Scene(); cam = new T.PerspectiveCamera(60, 1, 1.5, 45000); bar(.1);
  const g0 = await loadVehicle('avioneta'); bar(.3);
  world = await buildWorld(scene, renderer, hi, bar, [loadModel('assets/kit.json'), loadModel('assets/calle.json'), loadModel('assets/modelos.json')]);
  for (const c of cities) for (const [s, l, r] of [[60, 214, 1.7], [96, 216, 1.4]]) { const p = parkedCopy(g0.g), [x, z] = W.fromAir(c.air, s, l); p.position.set(x, c.air.h + 1.3, z); p.rotation.y = -c.air.hdg + r; scene.add(p); }
  juegoC = new Carrera(scene, cfg, { save, say, fx: S.fx, pop, combo: comboFin });
  world.ambiente.elegir(cfg.clima, true); await useVehicle(cfg.veh);
  mapImg = document.createElement('canvas'); mapImg.width = mapImg.height = 1200; mapImg.getContext('2d').drawImage(world.map.image, 0, 0, 1200, 1200);
  calidad(); C.initControls({ camera: nextView, pause }); C.prepGyro(); bindUI(); resize(); addEventListener('resize', resize);
  toMenu(); try { if (sessionStorage.getItem('gyro')) { sessionStorage.removeItem('gyro'); $('estadoGiro').textContent = 'Permiso de giroscopio guardado. Tocá Despegar.'; } } catch {} await renderer.compileAsync(scene, cam).catch(() => {}); bar(1);
  requestAnimationFrame(t => { last = t; loop(t); }); $('carga').classList.add('fuera');
}
const suelo = { ground: (x, z) => W.groundY(x, z, flight && flight.pos ? flight.pos[1] : 1e6), obstacle: W.obstacle };
async function loadVehicle(id) {
  if (garage[id]) return garage[id]; const a = AIRCRAFT[id], L = new T.TextureLoader(), tx = u => L.loadAsync(u).then(t => { t.colorSpace = T.SRGBColorSpace; t.flipY = false; t.anisotropy = 8; return t; }); const e = { parts: {} }; const old = parts; parts = e.parts;
  if (id === 'avioneta') { const [m, tf, ta] = await Promise.all([loadModel(a.model), tx('assets/fuselaje.jpg'), tx('assets/ala.jpg')]); e.g = m.scene; parts = e.parts; setupPlane(e.g, tf, ta); e.blink = strobes(e.g); }
  else { e.g = (await loadModel(a.model)).scene; setupHover(e.g, a, e.parts); e.blink = () => {}; }
  parts = old; e.g.traverse(o => o.layers.set(1)); patchAll(e.g); return garage[id] = e;
}
function setupHover(g, a, P) { const M = new Map(); g.traverse(o => { P[o.name] = o; if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; const m = o.material, k = m.uuid; if (!M.has(k)) { let n; const c = m.color.clone();
      if (/^luz/.test(m.name)) { n = new T.MeshBasicMaterial({ color: c.multiplyScalar(m.name === 'luz_prop' ? 2.6 : 3.2) }); if (m.name === 'luz_prop') P.prop = (P.prop || []).concat({ n, c: c.clone() }); }
      else if (m.name === 'vidrio') { n = new T.MeshStandardMaterial({ color: 0x0c1418, roughness: .03, metalness: .2, transparent: true, depthWrite: false }); n.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float fz=pow(1.-abs(dot(normalize(vViewPosition),normal)),3.);diffuseColor.a=mix(.42,.92,fz);\n#include <opaque_fragment>'); }; }
      else if (/^pintura/.test(m.name)) { n = hi ? new T.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: .05 }) : new T.MeshStandardMaterial(); n.color.copy(c); n.roughness = .38; n.metalness = .15; n.vertexColors = true; }
      else { n = new T.MeshStandardMaterial({ color: c, roughness: m.roughness, metalness: m.metalness, vertexColors: true }); } if (!/^(luz|vidrio)/.test(m.name)) { n.userData.k = 'uso'; n.onBeforeCompile = s => { s.uniforms.det = { value: world.det }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP;uniform sampler2D det;').replace('#include <map_fragment>', '#include <map_fragment>\nfloat u1=texture2D(det,vOP.zy*.55+vOP.x*.07).g,u2=texture2D(det,vOP.xz*.21).g,us=smoothstep(.52,.75,u1*.55+u2*.45);diffuseColor.rgb*=.90+.2*u2;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.10,.085,.07),us*.16*smoothstep(.5,-.4,vOP.y));').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor*(.7+.75*u1),.04,1.);'); }; } n.side = T.DoubleSide; n.name = m.name; M.set(k, n); } o.material = M.get(k); }); P.rot = Object.values(P).filter(o => o.name && /^rotor_-?\d+$/.test(o.name) && !o.isMesh); }
let vToken = 0;
async function useVehicle(id) { const tk = ++vToken, e = await loadVehicle(id); if (tk !== vToken) return; if (plane) scene.remove(plane); ac = conMejoras(AIRCRAFT[id], juegoC.c.mej[id]); hov = ac.kind === 'hover'; plane = e.g; parts = e.parts; blink = e.blink; pintar(juegoC.c.pint[id] || 0); scene.add(plane); flight = null; flight = new (hov ? Hover : Flight)(ac, suelo); trails.splice(0).forEach(t => t.dispose(scene)); for (const [x, y, z, c, w] of ac.trails || []) { const t = new Estela(scene, c, w); t.o = [x, y, z]; trails.push(t); } document.body.classList.toggle('flota', hov); if (view && !hov) view = 1; }
// cambia solo la pintura principal; el resto del vehículo queda igual
function pintar(i) { const c = COLORES[i][1]; plane.traverse(o => { const m = o.material; if (!m || !/^pintura(_ala)?$/.test(m.name)) return; m.userData.c0 ||= m.color.clone(); if (c) m.color.set(c); else m.color.copy(m.userData.c0); }); }
const destP = i => hov ? { x: cities[i].pad.x, z: cities[i].pad.z, h: cities[i].pad.top } : cities[i].air;
async function loadModel(u) { // el modelo viaja como texto para que también cargue en links compartidos
  const r = await fetch(u); if (!r.ok) throw new Error('modelo ' + r.status); const t = atob((await r.json()).datos), b = new Uint8Array(t.length); for (let i = 0; i < b.length; i++) b[i] = t.charCodeAt(i); return new GLTFLoader().parseAsync(b.buffer, '');
}
function setupPlane(g, tf, ta) {
  g.traverse(o => { parts[o.name] = o; if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; });
  const seen = new Set(), add = [], phys = new Map(); g.traverse(o => { if (!o.isMesh || !/^(pintura|blanco|azul)/.test(o.material.name)) return; const m = o.material, k = m.uuid; if (!phys.has(k)) { const n = hi ? new T.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: .06 }) : new T.MeshStandardMaterial(); n.name = m.name; n.color.copy(m.color); n.vertexColors = m.vertexColors; phys.set(k, n); } o.material = phys.get(k); });
  g.traverse(o => { if (!o.isMesh) return; const m = o.material; if (!seen.has(m)) { seen.add(m); if (m.name === 'pintura') m.map = tf; if (m.name === 'pintura_ala') m.map = ta; if (/^(pintura|blanco|azul)/.test(m.name)) { m.side = T.FrontSide; m.roughness = hi ? .42 : .3; } else m.side = T.DoubleSide; if (m.name === 'vidrio') { m.transparent = true; m.opacity = 1; m.depthWrite = false; m.roughness = .02; m.color.set(0x3c5058); m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float fz=pow(1.-abs(dot(normalize(vViewPosition),normal)),3.);diffuseColor.a=mix(.2,.85,fz);\n#include <opaque_fragment>'); }; } m.needsUpdate = true; } if (m.name === 'vidrio') o.castShadow = false; if (m.name === 'pintura') add.push(o); });
  const inside = new T.MeshStandardMaterial({ color: 0x4b4946, roughness: .95, side: T.BackSide }); for (const o of add) { const c = new T.Mesh(o.geometry, inside); o.add(c); }
  for (const n of ['aleron_izq', 'aleron_der', 'flap_izq', 'flap_der', 'elevador_izq', 'elevador_der', 'timon', 'tren_nariz', 'volante_izq', 'volante_der']) if (parts[n]) parts[n].userData.q = parts[n].quaternion.clone();
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.translate(128, 128); for (let i = 0; i < 360; i += 2) { const a = i / DEG, k = Math.pow(Math.abs(Math.cos(a)), 6); x.fillStyle = `rgba(40,42,46,${.05 + k * .13})`; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 118, a, a + 2.2 / DEG); x.fill(); } x.strokeStyle = 'rgba(235,190,40,.07)'; x.lineWidth = 6; x.beginPath(); x.arc(0, 0, 118, 0, 7); x.stroke();
  const disc = new T.Mesh(new T.CircleGeometry(1.03, 40), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, side: T.DoubleSide, fog: false })); disc.name = 'disco'; parts.disco = disc; parts.helice.parent.add(disc); disc.position.copy(parts.helice.position);
  pc = document.createElement('canvas'); pc.width = 1024; pc.height = 420; pt = new T.CanvasTexture(pc); pt.colorSpace = T.SRGBColorSpace; pt.flipY = false; pt.anisotropy = 4; parts.tablero.material = new T.MeshBasicMaterial({ map: pt, color: new T.Color(1.15, 1.12, 1.05), side: T.DoubleSide }); parts.tablero.castShadow = false;
  g.traverse(o => o.layers.set(1)); // capa propia: en cabina se dibuja aparte
}
function parkedCopy(p) { const c = p.clone(true); c.traverse(o => { o.layers.set(0); if (o.name === 'disco' || o.isSprite) o.visible = false; if (o.name === 'tablero') o.visible = false; }); return c; }
function resize() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); lente.size(w * ratio | 0, h * ratio | 0); cam.aspect = w / h; cam.updateProjectionMatrix(); }

// ------------------------------------------------------------ partida
function place(kind) {
  const A = destP(cfg.from), B = destP(cfg.to);
  if (hov) { const want = Math.atan2(B.x - A.x, -(B.z - A.z)), near = c => { let b = 0, m = 9; for (let q = 0; q < 4; q++) { const a = c.rot + q * Math.PI / 2, d = Math.abs(Math.atan2(Math.sin(a - want), Math.cos(a - want))); if (d < m) { m = d; b = a; } } return b; }, hd = near(cities[kind === 'aprox' ? cfg.to : cfg.from]);
    if (kind === 'aprox') { const d = 1150; flight.reset(B.x - Math.sin(hd) * d, B.z + Math.cos(hd) * d, hd, B.h + 190, 34); C.resetControls([0], .35, 0); flight.thr = .35; } else { flight.reset(A.x, A.z, hd); C.resetControls([0], 0, 0); } }
  else if (kind === 'aprox') { const a = B, hl = a.len / 2, e = a.block ? -1 : 1, [x, z] = W.fromAir(a, -e * (hl + 2700), e * 40); flight.reset(x, z, a.hdg + (e < 0 ? Math.PI : 0), a.h + 2850 * .0525, 37); C.resetControls(ac.flapSteps, .42, 1); flight.ctl.flap = .34; flight.thr = .42; }
  else { const a = A, hl = a.len / 2, e = (B.x - a.x) * a.fx + (B.z - a.z) * a.fz >= 0 ? 1 : -1, [x, z] = W.fromAir(a, e * (-hl + 45), 0); flight.reset(x, z, a.hdg + (e < 0 ? Math.PI : 0)); C.resetControls(ac.flapSteps, 0, 0); }
  flight.assist = cfg.assist; const w = Math.random() * 6.28, v = 1 + Math.random() * 1.8; wind = [Math.cos(w) * v, Math.sin(w) * v]; flight.wind = wind; flight.gust = cfg.assist ? .75 : 1.5; head.p = [0, 0, 0]; head.v = [0, 0, 0]; lagX = bump = 0; trails.forEach(t => t.clear()); intro = kind === 'aprox' ? 0 : 1;
  refT = 0; cs.yaw = flight.heading; cs.pitch = flight.pitch; cs.bank = 0; done = false; startT = 0; crashT = 0; acc = 0; look.x = look.y = 0; hudT = mapT = panT = 0; td = null; world.ambiente.alinear(flight.heading + .16); world.beam.visible = hov; world.beam.position.set(B.x, B.h, B.z);
  juegoC.apagar(); comboV = null; $('estilo').className = '';
}
function toMenu() { vb = 0; $('garaje').hidden = true; C.stopGyro(); place('pista'); setUI('menu'); $('fin').hidden = true; $('pausa').hidden = true; $('menu').hidden = false; drawMenu(); }
async function fly(kind) {
  S.sound.on = cfg.sound; if (cfg.sound) S.startAudio(); const m = $('aviso');
  if (cfg.gyro && !C.gyro.on) { $('estadoGiro').textContent = 'Activando el giroscopio…'; const e = await C.startGyro(); $('estadoGiro').textContent = ''; if (e) say(e, 7); }
  C.calibrate(); lastKind = kind; place(kind); if (!juegoC.of || juegoC.of.k !== ofK()) nuevaOferta(); juegoC.empezar(kind, hov, flight, destP(cfg.to), cities[cfg.to], cities[cfg.from]); juegoC.destino = cities[cfg.to].name; try { navigator.wakeLock?.request('screen').catch(() => {}); } catch {} $('menu').hidden = $('fin').hidden = $('pausa').hidden = true; setUI('vuelo'); if (cfg.sound) setTimeout(() => { if (ui === 'vuelo' && S.audioState() !== 'running') say('El navegador pausó el sonido. Tocá el parlante de arriba.', 7); }, 2500); if (isTouch && !hov && innerHeight > innerWidth) say('Girá el celular: apaisado se vuela más cómodo.', 5);
}
let lastKind = 'pista';
function pause() { if (ui === 'vuelo') { setUI('pausa'); $('pausa').hidden = false; $('seguir').focus({ preventScroll: true }); } else if (ui === 'pausa') resume(); }
function resume() { if (cfg.sound) S.startAudio(); $('pausa').hidden = true; C.calibrate(); setUI('vuelo'); }
function nextView() { view = (view + 1) % 2; $('btnCam').setAttribute('aria-label', view ? 'Ver desde afuera' : 'Ver desde la cabina'); }
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (ui === 'vuelo') pause(); S.quietMedia(); } });

const ofK = () => [cfg.trab, cfg.from, cfg.to, cfg.veh].join();
function nuevaOferta() { const A = destP(cfg.from), B = destP(cfg.to); juegoC.of = oferta(cfg.trab, Math.hypot(A.x - B.x, A.z - B.z), hov ? ac.hover.vmax * .92 : 47); juegoC.of.k = ofK(); }
const boton = (t, f, c = '') => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.className = c; b.onclick = f; return b; };
function garaje() {
  $('menu').hidden = true; $('garaje').hidden = false; const c = juegoC.c, id = cfg.veh, m = c.mej[id] ||= {}, pi = c.pint[id] || 0, mios = (c.cols ||= [0]); $('gNom').textContent = AIRCRAFT[id].name; $('gPlata').textContent = plata(c.$);
  const pagar = (n, f) => { if (c.$ < n) { S.fx('mal'); $('gMsg').textContent = `Te faltan ${plata(n - c.$)}. Hacé otro viaje y volvé.`; return; } c.$ -= n; f(); save(); S.fx('plata'); $('gMsg').textContent = ''; garaje(); };
  $('gMej').replaceChildren(...MEJORAS.filter(([k]) => hov || k !== 'turbo').map(([k, n, d]) => { const v = m[k] || 0, r = document.createElement('div'); r.className = 'mejora'; const a = document.createElement('div'), h = document.createElement('b'), q = document.createElement('small'), g = document.createElement('i'); h.textContent = n; q.textContent = d; g.style.setProperty('--n', v); g.setAttribute('aria-label', `Nivel ${v} de 3`); a.append(h, q, g); const b = boton(v > 2 ? 'Al máximo' : plata(PRECIO[v]), () => pagar(PRECIO[v], () => { m[k] = v + 1; useVehicle(id).then(() => { place('pista'); }); }), v < 3 && c.$ >= PRECIO[v] ? 'pri' : ''); b.disabled = v > 2; b.setAttribute('aria-label', n + ': ' + b.textContent); r.append(a, b); return r; }));
  $('gCol').replaceChildren(...COLORES.map(([n, col, pr], i) => { const tengo = mios.includes(i), b = boton('', () => { const f = () => { if (!mios.includes(i)) mios.push(i); c.pint[id] = i; pintar(i); refT = 0; }; if (tengo) { f(); save(); garaje(); } else pagar(pr, f); }, 'color'); const o = document.createElement('span'); o.style.background = col || 'conic-gradient(#0b6a70,#e2d3ae,#8a1030,#d07a10,#0b6a70)'; b.append(o, tengo ? n : plata(pr)); b.setAttribute('aria-pressed', i === pi); b.setAttribute('aria-label', n + (tengo ? '' : ', ' + plata(pr))); return b; }));
}
// carteles de estilo en vuelo
let popT = 0, comboV = null;
function pop(t, n) { $('popTxt').textContent = t + (n ? ' +' + n : ''); popT = time + 1.5; const e = $('popTxt'); e.classList.remove('salta'); void e.offsetWidth; e.classList.add('salta'); }
function comboFin(v, ok) { comboV = { t: time + 1.6, v, ok }; }
const bestK = () => (cfg.veh === 'avioneta' ? '' : cfg.veh + ':') + cfg.from + '-' + cfg.to;
async function cambiar(n) { const L = Object.keys(AIRCRAFT), id = L[(L.indexOf(cfg.veh) + n + L.length) % L.length]; cfg.veh = id; save(); $('vNom').textContent = AIRCRAFT[id].name; $('vDes').textContent = 'Cargando…'; await useVehicle(id); place('pista'); drawMenu(); }
function drawMenu() {
  for (const [id, key] of [['desde', 'from'], ['hasta', 'to']]) $(id).replaceChildren(...cities.map((c, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = c.name; b.setAttribute('aria-pressed', cfg[key] === i); b.onclick = () => { const o = key === 'from' ? 'to' : 'from'; if (cfg[o] === i) cfg[o] = cfg[key]; cfg[key] = i; save(); place('pista'); drawMenu(); }; return b; }));
  const A = destP(cfg.from), B = destP(cfg.to), d = Math.hypot(A.x - B.x, A.z - B.z), sp = hov ? ac.hover.vmax * .86 : 53; $('ruta').textContent = `${(d / 1000).toFixed(1).replace('.', ',')} km · unos ${Math.max(.5, Math.round(d / sp / 60 * 2) / 2) + ''} min`.replace('.5', ',5');
  $('vNom').textContent = ac.name; $('vDes').textContent = ac.desc; ac.stats.forEach((v, i) => $('vSt').children[i].style.setProperty('--v', Math.round(v * 100) + '%')); $('clima').replaceChildren(...[['cambia', 'Cambiante'], ...Object.entries(CLIMAS).map(([k, c]) => [k, c.name])].map(([k, n]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.setAttribute('aria-pressed', cfg.clima === k); b.onclick = () => { cfg.clima = k; save(); world.ambiente.elegir(k, k !== 'cambia'); drawMenu(); }; return b; }));
  const cr = juegoC.c, rg = rango(cr.xp); $('mPlata').textContent = plata(cr.$); $('mRango').textContent = rg.n; $('mRango').style.setProperty('--v', Math.round(rg.k * 100) + '%');
  if (!juegoC.of || juegoC.of.k !== ofK()) nuevaOferta(); $('trabajo').replaceChildren(...[['pasajero', 'Pasajero'], ['paquete', 'Paquete'], ['carrera', 'Carrera'], ['libre', 'Libre']].map(([k, n]) => { const b = boton(n, () => { cfg.trab = k; save(); drawMenu(); }); b.setAttribute('aria-pressed', cfg.trab === k); return b; })); const J = juegoC.of; $('ofTxt').textContent = J.txt; $('ofPago').textContent = J.pago ? (J.tipo === 'carrera' ? 'Oro: ' : 'Paga ') + plata(J.pago) : ''; $('ofOtro').hidden = !['pasajero', 'paquete'].includes(J.tipo);
  { const md = cr.med[cfg.veh + ':' + cfg.from + '-' + cfg.to]; if (J.tipo === 'carrera' && md) $('ofPago').textContent += ` · tu marca: ${Math.floor(md.t / 60)}:${String(Math.floor(md.t % 60)).padStart(2, '0')}`; }
  $('objs').replaceChildren(...cr.obj.map(o => { const l = document.createElement('li'), a = document.createElement('span'), b = document.createElement('b'); a.textContent = textoObj(o); b.textContent = plata(o.$); l.style.setProperty('--v', Math.round(100 * o.v / o.n) + '%'); l.append(a, b); return l; }));
  $('volar').textContent = { pasajero: 'Buscar pasajero', paquete: 'Llevar paquete', carrera: 'Correr', libre: 'Despegar' }[cfg.trab]; const b = cfg.best[bestK()]; $('record').textContent = b ? `Tu mejor aterrizaje en esta ruta: ${b}/100` : '';
  const seg = (id, val, set) => [...$(id).children].forEach(b => { b.setAttribute('aria-pressed', String(b.dataset.v) === String(val)); b.onclick = () => { set(b.dataset.v); save(); drawMenu(); }; });
  seg('modo', cfg.assist, v => cfg.assist = v === 'true'); seg('calidad', cfg.cal, v => { cfg.cal = v; calidad(); }); seg('mando', cfg.gyro, v => cfg.gyro = v === 'true');
  $('ayudaModo').textContent = hov ? (cfg.assist ? 'Se mantiene solo en el aire y amortigua los toques contra los edificios.' : 'Más inercia y derrape, y cualquier choque fuerte termina el vuelo.') : cfg.assist ? 'El avión se nivela solo al soltar la palanca. Ideal para empezar.' : 'Mandos directos: hay que compensar, coordinar con el timón y evitar la pérdida.';
}
function bindUI() {
  $('vPrev').onclick = () => cambiar(-1); $('vNext').onclick = () => cambiar(1); $('btnClima').onclick = () => { const a = world.ambiente, L = Object.keys(CLIMAS), n = L[(L.indexOf(a.id) + 1) % L.length]; a.mode = n; a.ir(n); say('Clima: ' + CLIMAS[n].name, 2); };
  $('ofOtro').onclick = () => { nuevaOferta(); drawMenu(); }; $('btnGaraje').onclick = garaje; $('gListo').onclick = () => { $('garaje').hidden = true; $('menu').hidden = false; drawMenu(); };
  $('volar').onclick = () => fly('pista'); $('practicar').onclick = () => fly('aprox'); $('btnCam').onclick = nextView; $('btnPausa').onclick = pause; $('seguir').onclick = resume; $('reiniciar').onclick = $('otra').onclick = () => fly(lastKind); $('alMenu').onclick = $('alMenu2').onclick = toMenu;
  $('btnMapa').onclick = () => { const m = $('mapaCaja'); m.classList.toggle('grande'); $('btnMapa').setAttribute('aria-pressed', m.classList.contains('grande')); mapT = 0; };
  const snd = () => { $('sonido').textContent = cfg.sound ? 'Sonido: sí' : 'Sonido: no'; $('btnSon').setAttribute('aria-label', cfg.sound ? 'Apagar sonido' : 'Encender sonido'); $('btnSon').classList.toggle('no', !cfg.sound); };
  $('sonido').onclick = $('btnSon').onclick = () => { if (cfg.sound && S.audioState() !== 'running') { S.startAudio(); say('Activando el sonido…', 2); return; } cfg.sound = S.sound.on = !cfg.sound; if (cfg.sound) S.startAudio(); else S.quietMedia(); save(); snd(); }; snd();
  $('invertir').onclick = () => { cfg.invert = !cfg.invert; save(); $('invertir').textContent = cfg.invert ? 'Palanca: arriba sube' : 'Palanca: abajo sube'; }; $('invertir').textContent = cfg.invert ? 'Palanca: arriba sube' : 'Palanca: abajo sube';
  $('calibrar').onclick = () => { C.calibrate(); resume(); say('Giroscopio centrado en esta posición.', 3); };
  const v = $('vista'); let p = null; v.addEventListener('pointerdown', e => { p = [e.pointerId, e.clientX, e.clientY]; }); v.addEventListener('pointermove', e => { if (p && p[0] === e.pointerId) { look.x += (e.clientX - p[1]) * .006; look.y = clamp(look.y + (e.clientY - p[2]) * .004, -1.1, 1.1); look.t = time + 1.6; p[1] = e.clientX; p[2] = e.clientY; } }); for (const t of ['pointerup', 'pointercancel']) v.addEventListener(t, () => p = null);
}
let sayT = 0; function say(t, s = 4) { $('aviso').textContent = t; $('aviso').classList.add('ver'); sayT = time + s; }

// ------------------------------------------------------------ bucle
let halt = false;
function loop(t) { if (halt) return; requestAnimationFrame(loop); const dt = Math.min(.1, (t - last) / 1000); last = t; tune(dt); frame(dt); }
function calidad() { const d = devicePixelRatio || 1; lente.on = lente.puede; if (cfg.cal === 'alta') { level = 2; ratio = Math.min(d, 2); lente.ao = true; } else if (cfg.cal === 'fluida') { level = 1; ratio = Math.min(d, 1); lente.ao = false; } else { level = 2; ratio = Math.min(d, isTouch ? 1.75 : 1.5); lente.ao = hi; } world.life.setLevel(level); world.modulos.nivel = level; ft = 16; ftN = 0; resize(); }
function tune(dt) { if (cfg.cal === 'alta' || ui !== 'vuelo' || dt <= 0 || dt > .09) return; ft += (dt * 1000 - ft) * .04; if (++ftN < 90) return; const max = Math.min(devicePixelRatio || 1, isTouch ? 1.75 : 1.5); if (ft > 24) { if (ratio > 1.05) ratio = Math.max(1, ratio * .85); else if (lente.ao) lente.ao = false; else if (level > 0) { level--; world.life.setLevel(level); world.modulos.nivel = level; if (!level) lente.on = false; } else if (ratio > .7) ratio = Math.max(.7, ratio * .85); resize(); ftN = 0; } else if (ft < 17.2 && ratio < max && ftN > 900) { ratio = Math.min(max, ratio * 1.08); resize(); ftN = 0; } }
let ldt = 0;
function frame(dt, draw = true) {
  time += dt; ldt = dt;
  if (ui === 'vuelo') { const i = C.readInput(dt, cfg.invert ? -1 : 1); sim(dt, i); }
  S.updateAudio(flight, view === 1, ui === 'vuelo' && !flight.crashed, world.ambiente.cur.rain); if (draw) { pose(dt); camera(dt); hud(dt); render(); }
}
function sim(dt, i) {
  const was = flight.pos[1]; flight.step(dt, i);
  if (!startT && flight.ias > 3) startT = time;
  for (const e of flight.events.splice(0)) { if (e.type === 'touch') { S.hit(e.vs); bump = Math.min(1, .25 + e.vs * .22); for (const g of ac.gear ? ac.gear.slice(1) : []) { v1.set(...g.p).applyQuaternion(q1.set(...flight.q)); world.life.smoke([flight.pos[0] + v1.x, flight.pos[1] + v1.y, flight.pos[2] + v1.z], flight.vel, Math.min(1, flight.ias / 30)); } if (navigator.vibrate) try { navigator.vibrate(Math.min(140, 25 + e.vs * 30)); } catch {} touchInfo(); } if (e.type === 'golpe') { juegoC.golpe(e.v); S.hit(3); bump = 1; if (navigator.vibrate) try { navigator.vibrate(60); } catch {} } if (e.type === 'crash') { S.crashSound(); crashT = time; if (navigator.vibrate) try { navigator.vibrate(200); } catch {} } }
  if (juegoC.paso(dt) === 'meta' && ui === 'vuelo' && !done) return finish(true);
  if (flight.crashed && time - crashT > 1.4 && ui === 'vuelo') return finish();
  if (flight.touch && !done && flight.onGround && flight.ias < (hov ? 2.5 : 7)) finish();
}
let td = null;
function touchInfo() { if (!flight.touch || flight.touch.seen) return; flight.touch.seen = true; td = null; for (const c of cities) { const pd = Math.hypot(flight.pos[0] - c.pad.x, flight.pos[2] - c.pad.z); if (hov && pd < c.pad.r && Math.abs(flight.pos[1] - c.pad.top) < 4) { td = { c, l: pd, d: 100, pad: true }; return; } const a = c.air, [s, l] = W.toAir(a, flight.pos[0], flight.pos[2]); if (Math.abs(s) < a.len / 2 + 40 && Math.abs(l) < 17) { const dir = flight.fwd[0] * a.fx + flight.fwd[2] * a.fz > 0 ? 1 : -1; td = { c, l, d: s * dir + a.len / 2, on: true }; } } }
function finish(meta) {
  done = true; const f = flight, rows = []; let title, text, score = null, ok = false;
  if (meta === true) { title = 'Meta'; text = ''; td = null; ok = true; }
  else if (f.crashed) { title = 'Fin del vuelo'; text = f.crashed + '.'; if (/fuerte/.test(f.crashed)) text += hov ? ' Bajá más despacio cerca de la plataforma.' : ' Antes de tocar la pista, levantá apenas el morro para bajar más despacio.'; }
  else if (!td) { title = 'Aterrizaje fuera de pista'; text = hov ? 'Quedó entero, pero hay que posarse en una plataforma.' : 'El avión quedó entero, pero hay que llegar a una pista.'; }
  else {
    const t = f.touch, pd = td.pad, sv = 45 * clamp(1 - (t.vs - .7) / 3, 0, 1), sl = 20 * clamp(1 - (Math.abs(td.l) - (pd ? 2 : 1.5)) / (pd ? 20 : 11), 0, 1), sz = 20 * (td.d < 30 ? clamp(td.d / 30, 0, 1) : clamp(1 - (td.d - 380) / 350, 0, 1)), sb = Math.max(0, 15 - 6 * t.bounces - Math.max(0, Math.abs(t.bank) * DEG - 4) * 1.5);
    score = Math.round(sv + sl + sz + sb); const dest = cities[cfg.to] === td.c; ok = true;
    title = dest ? `Llegaste a ${td.c.name}` : `Aterrizaste en ${td.c.name}`; text = score >= 85 ? 'Aterrizaje de manual.' : score >= 65 ? 'Buen aterrizaje.' : score >= 40 ? 'Llegaste bien, se puede pulir.' : 'Fue un aterrizaje duro, pero sigue entero.';
    rows.push(['Suavidad', `${t.vs.toFixed(1).replace('.', ',')} m/s al tocar`, sv / 45], ['Centrado', `a ${Math.abs(td.l).toFixed(0)} m del ${pd ? 'centro' : 'eje'}`, sl / 20], pd ? ['Tiempo', `${Math.round(time - (startT || time))} s de vuelo`, 1] : ['Zona de toque', `a ${Math.max(0, td.d).toFixed(0)} m del umbral`, sz / 20], ['Control', t.bounces ? `${t.bounces} ${t.bounces > 1 ? 'rebotes' : 'rebote'}` : 'sin rebotes', sb / 15]);
    if (dest && lastKind === 'pista') { const k = bestK(); cfg.best[k] = Math.max(cfg.best[k] || 0, score); save(); }
  }
  const cu = juegoC.cerrar({ llego: ok && td && cities[cfg.to] === td.c, choque: !!f.crashed, nota: ok ? score : 0, veh: cfg.veh, ruta: cfg.from + '-' + cfg.to }); $('cuenta').hidden = !cu;
  if (cu) { if (cu.tit) title = cu.tit; if (cu.txt) text = (text + ' ' + cu.txt).trim(); $('cuentaF').replaceChildren(...cu.F.map(([a, b]) => { const r = document.createElement('div'), n = document.createElement('span'), m = document.createElement('span'); n.textContent = a; m.textContent = '+' + plata(b); r.append(n, m); return r; })); $('cuentaT').textContent = plata(cu.tot); $('cuentaS').textContent = `Tenés ${plata(juegoC.c.$)}.` + (cu.sube ? ` Subiste a ${cu.sube}: ahora te pagan más.` : ''); if (cu.tot) setTimeout(() => S.fx('plata'), 350); }
  $('finTit').textContent = title; $('finTxt').textContent = text; $('finPts').textContent = score === null ? '' : score; $('finPtsCaja').hidden = score === null; const tt = Math.round(time - (startT || time)); $('finTiempo').textContent = `Tiempo de vuelo: ${Math.floor(tt / 60)} min ${tt % 60} s`;
  $('finFilas').replaceChildren(...rows.map(([a, b, v]) => { const r = document.createElement('div'); r.className = 'fila'; const n = document.createElement('span'), m = document.createElement('span'), q = document.createElement('i'); n.textContent = a; m.textContent = b; q.style.setProperty('--v', Math.round(v * 100) + '%'); r.append(n, m, q); return r; }));
  $('sigue').replaceChildren(); if (ok) { const here = td ? cities.indexOf(td.c) : cfg.to; if (cfg.trab !== 'libre') juegoC.of = null; cities.forEach((c, i) => { if (i === here) return; const b = document.createElement('button'); b.type = 'button'; b.className = 'pri'; b.textContent = { pasajero: 'Pasajero a ', paquete: 'Paquete a ', carrera: 'Carrera a ', libre: 'Volar a ' }[cfg.trab] + c.name; b.onclick = () => { cfg.from = here; cfg.to = i; save(); nuevaOferta(); fly('pista').then(() => juegoC.of.txt && say(juegoC.of.txt, 6)); }; $('sigue').append(b); }); }
  $('otra').textContent = lastKind === 'pista' && cfg.trab === 'carrera' ? 'Repetir carrera' : 'Repetir'; $('otra').className = ok ? '' : 'pri'; setUI('fin'); $('fin').hidden = false;
}

// ------------------------------------------------------------ avión y cámara
const X = new T.Vector3(1, 0, 0), q1 = new T.Quaternion(), v1 = new T.Vector3(), v2 = new T.Vector3(), v3 = new T.Vector3(); let spin = 0;
const turn = (n, a, ax = X) => { const p = parts[n]; if (p) p.quaternion.copy(p.userData.q).multiply(q1.setFromAxisAngle(ax, a)); };
const Y = new T.Vector3(0, 1, 0), Z = new T.Vector3(0, 0, 1);
function pose(dt) {
  const f = flight, c = f.ctl; plane.position.set(...f.pos); plane.quaternion.set(...f.q);
  if (hov) { const on = ui === 'vuelo' || ui === 'menu'; if (on) for (const r of parts.rot) r.rotation.y += dt * (18 + 30 * f.thr); const p = .55 + .25 * f.thr + f.turbo * 1.3 + Math.sin(time * 31) * .05; for (const q of parts.prop || []) q.n.color.copy(q.c).multiplyScalar(p); if (f.onGround || ui === 'menu') plane.position.y += Math.sin(time * 1.6) * .03; shake(dt); plane.updateMatrixWorld(); const pw = ui === 'vuelo' ? clamp((f.tas - 14) / 55, 0, 1) * (.35 + .65 * f.turbo + .25 * f.thr) : 0; for (const t of trails) { v1.set(...t.o).applyMatrix4(plane.matrixWorld); t.update(v1.x, v1.y, v1.z, cam.position, view ? 0 : pw, time); } return; }
  turn('aleron_der', -c.ail * ac.maxAil); turn('aleron_izq', c.ail * ac.maxAil); for (const s of ['izq', 'der']) { turn('flap_' + s, c.flap * ac.flapDeg / DEG); turn('elevador_' + s, -c.elev * ac.maxElev); turn('volante_' + s, -c.ail * .9, Z); }
  turn('timon', c.rud * ac.maxRud); turn('tren_nariz', f.onGround ? -c.rud * .3 : 0, Y);
  const live = ui === 'vuelo' || ui === 'menu'; if (live && !f.crashed) spin += f.rpm / 60 * 6.283 * Math.min(dt, .02); parts.helice.rotation.z = -spin; const k = clamp((f.rpm - 500) / 700, 0, 1); parts.disco.material.opacity = k; parts.disco.rotation.z = -spin * .13; parts.palas.visible = k < .8; blink(time, true); shake(dt);
}
// el cuerpo del piloto reacciona a las fuerzas; todo vibra con el motor, el aire y la pista
function shake(dt) {
  const f = flight, g = f.gf, h = head, to = [clamp(-g[0] * .05, -.05, .05), clamp(-(g[1] - 1) * .055, -.07, .05), clamp(-g[2] * .10, -.05, .06)]; dt = Math.min(dt, .04); for (let n = 0; n < 2; n++) for (let i = 0; i < 3; i++) { h.v[i] += ((to[i] - h.p[i]) * 130 - h.v[i] * 13) * dt / 2; h.p[i] += h.v[i] * dt / 2; }
  bump *= Math.exp(-dt * 5); const c = ui === 'vuelo' && !f.crashed ? 1 : 0, r = f.onGround ? Math.min(1, f.ias / 28) : 0, a = Math.hypot(...f.tc) / 1.2, st = f.stallWarn ? .7 : 0; h.k = c * ((hov ? .04 + f.turbo * .55 : .10 + .10 * f.thr) + r * .75 + st + bump * 2.4 + a * .22);
  lagX += (clamp(-g[2] * 1.5 - .1, -1, 1.2) - lagX) * (1 - Math.exp(-dt * 1.6));
}
const jit = (a, b) => Math.sin(time * a + b) * .6 + Math.sin(time * a * 1.73 + b * 2.1) * .4;
function camera(dt) {
  const f = flight, port = cam.aspect < 1; if (time > look.t) { const k = Math.exp(-dt * 3); look.x *= k; look.y *= k; }
  if (ui === 'menu') { const a = time * .07 + f.heading + 2.5, R = ac.show * (port ? 1.5 : 1); v1.set(...f.pos); cam.position.set(v1.x + Math.sin(a) * R, v1.y + R * .16 + Math.sin(time * .1) * .6, v1.z - Math.cos(a) * R); cam.up.copy(Y); cam.fov = port ? 62 : 42; cam.near = 1; cam.updateProjectionMatrix(); cam.lookAt(v1.x, v1.y + .3, v1.z); const s = port ? 0 : innerWidth * .19; cam.setViewOffset(innerWidth, innerHeight, -s, port ? innerHeight * .29 : 0, innerWidth, innerHeight); return; }
  if (cam.view && cam.view.enabled) cam.clearViewOffset();
  if (view === 1) { cam.fov = port ? 78 : 64; v1.set(ac.eye[0] + head.p[0] + jit(71, 0) * head.k * .0028, ac.eye[1] + head.p[1] + jit(83, 2) * head.k * .0045, ac.eye[2] + head.p[2]).applyQuaternion(plane.quaternion).add(plane.position); cam.position.copy(v1); q1.setFromEuler(new T.Euler((port ? -.12 : -.15) - look.y + head.p[1] * .35 + jit(77, 4) * head.k * .0016, -look.x, head.p[0] * .5 + jit(59, 1) * head.k * .0012, 'YXZ')); cam.quaternion.copy(plane.quaternion).multiply(q1); }
  else {
    const sp = Math.hypot(...f.vel), tr = sp > 12 ? Math.atan2(f.vel[0], -f.vel[2]) : f.heading, k = 1 - Math.exp(-dt * (hov ? 4.2 : 3.2)); cs.yaw = lerpA(cs.yaw, lerpA(f.heading, tr, .4), k); cs.pitch += ((sp > 12 ? Math.asin(clamp(f.vel[1] / sp, -1, 1)) * .55 + f.pitch * .3 : 0) - cs.pitch) * k; cs.bank += (f.bank - cs.bank) * k;
    if (intro > 0 && ui === 'vuelo') intro = Math.max(0, intro - dt / 3.4); const iz = intro * intro * (3 - 2 * intro); const y = cs.yaw + look.x + iz * 1.75, p = clamp(cs.pitch - look.y * .9, -1.2, .9), bk = (ac.chase.back + lagX) * (port ? 1.35 : 1), up = ac.chase.up * (1 - iz * .7); v1.set(Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p));
    cam.position.set(...f.pos).addScaledVector(v1, -bk).add(v2.set(0, up, 0)); const g = Math.max(W.groundY(cam.position.x, cam.position.z, cam.position.y + 1).h, 0) + 1.2; if (cam.position.y < g) cam.position.y = g;
    cam.up.set(0, 1, 0).applyAxisAngle(v1, cs.bank * ac.chase.roll); cam.fov = (port ? 68 : 56) + clamp(sp - 30, 0, 60) * .16 + (hov ? f.turbo * 11 : 0); cam.lookAt(v3.set(...f.pos).addScaledVector(v1, 14).add(v2.set(0, port ? -1 : .6, 0)));
    cam.position.x += jit(23, 1) * head.k * .022 + f.tb[0] * .05; cam.position.y += jit(29, 3) * head.k * .03 - f.tb[1] * .09;
  }
  cam.near = 1.5; cam.updateProjectionMatrix();
}
// la ciudad se refleja en la pintura: una cara del cubo por vez para no frenar el juego
let espejo = null;
function reflejar(todo) {
  if (!espejo) { const rt = new T.WebGLCubeRenderTarget(hi ? 128 : 64, { type: T.HalfFloatType }), cc = new T.CubeCamera(1.2, 6000, rt); cc.coordinateSystem = renderer.coordinateSystem; cc.updateCoordinateSystem(); cc.children.forEach(k => k.layers.set(0)); espejo = { rt, cc, i: 0, out: null, n: 0 }; }
  const e = espejo, w = world, hid = [w.ambiente.rain, w.ambiente.snow, w.beam], vis = hid.map(o => o.visible), au = renderer.shadowMap.autoUpdate, tg = renderer.getRenderTarget(); hid.forEach(o => o.visible = false); renderer.shadowMap.autoUpdate = false; e.cc.position.set(flight.pos[0], flight.pos[1] + 1.2, flight.pos[2]); e.cc.updateMatrixWorld(true);
  for (let k = 0; k < (todo ? 6 : 1); k++) { renderer.setRenderTarget(e.rt, e.i); renderer.clear(); renderer.render(scene, e.cc.children[e.i]); e.i = (e.i + 1) % 6; }
  if (todo || e.i === 0) { e.out = world.pm.fromCubemap(e.rt.texture, e.out); if (e.veh !== plane) { e.veh = plane; plane.traverse(o => { if (o.isMesh && o.material.isMeshStandardMaterial) { o.material.envMap = e.out.texture; o.material.envMapIntensity = 1.5; o.material.needsUpdate = true; } }); } }
  renderer.setRenderTarget(tg); renderer.shadowMap.autoUpdate = au; hid.forEach((o, i) => o.visible = vis[i]);
}
let refT = 0;
function render() {
  cam.updateMatrixWorld(); const cock = view === 1 && ui !== 'menu', h = flight.agl || 1; world.update(cam.position, plane.position, time, wind, clamp(48 + h * 1.7, 48, 900), cam); world.life.update(ui === 'pausa' ? 0 : ldt, time, cam.position, h, wind); juegoC.dibujar(time, cam.position);
  const am = world.ambiente; world.steamH.value = lente.rt.height * cam.projectionMatrix.elements[5] * .5; am.update(ui === 'pausa' ? 0 : ldt, cam.position, ui === 'vuelo' ? flight.vel : [0, 0, 0], wind, world.steamH.value);
  const sv = ui === 'vuelo' ? clamp((flight.tas - (hov ? 38 : 45)) / 95, 0, .8) + (hov ? flight.turbo * .55 : 0) : 0; vb += (sv - vb) * Math.min(1, ldt * 4); lente.mC.uniforms.vb.value = level > 0 ? vb : 0;
  { let m = 1e9; for (const c of cities) m = Math.min(m, Math.hypot(cam.position.x - c.x, cam.position.z - c.z) / c.R); am.ciudad = clamp((2.3 - m) / 1.4, 0, 1); }
  if (refT < 2) { if (++refT === 2) reflejar(true); } else if (level === 2 && ui !== 'pausa' && renderer.info.render.frame % 3 === 0) reflejar(false); if (cock && !hov) cam.layers.set(0);
  lente.render(() => {
    if (!cock || hov) { if (cock) cam.layers.set(0); else cam.layers.enableAll(); cam.near = hov ? .8 : 1.5; cam.updateProjectionMatrix(); renderer.render(scene, cam); return; }
    if (!cock) { cam.layers.enableAll(); renderer.render(scene, cam); return; }
    cam.layers.set(0); cam.near = 2.5; cam.updateProjectionMatrix(); renderer.render(scene, cam); renderer.clearDepth(); panel(); cam.layers.set(1); cam.near = .04; cam.far = 60; cam.updateProjectionMatrix(); renderer.render(scene, cam); cam.far = 45000;
  }, time, cam, cock && !hov);
}

// ------------------------------------------------------------ instrumentos
let pc, pt, panT = 0, mapImg, mapT = 0;
function dial(x, cx, cy, r, name, a0, a1, v0, v1_, val, step, big, fmt) {
  x.save(); x.translate(cx, cy); x.fillStyle = '#0c0d0f'; x.beginPath(); x.arc(0, 0, r, 0, 7); x.fill(); x.lineWidth = 5; x.strokeStyle = '#4a4d52'; x.stroke(); x.strokeStyle = x.fillStyle = '#f2f2ee'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `${r * .2}px B612, sans-serif`;
  for (let v = v0; v <= v1_ + 1e-6; v += step) { const a = (a0 + (a1 - a0) * (v - v0) / (v1_ - v0)) / DEG, B = Math.abs(v / big - Math.round(v / big)) < 1e-6; x.lineWidth = B ? 3.5 : 1.6; x.beginPath(); x.moveTo(Math.sin(a) * r * .92, -Math.cos(a) * r * .92); x.lineTo(Math.sin(a) * r * (B ? .78 : .84), -Math.cos(a) * r * (B ? .78 : .84)); x.stroke(); if (B) x.fillText(fmt ? fmt(v) : v, Math.sin(a) * r * .62, -Math.cos(a) * r * .62); }
  x.fillStyle = '#a9adb2'; x.font = `${r * .14}px B612, sans-serif`; x.fillText(name, 0, r * .32); const a = (a0 + (a1 - a0) * (clamp(val, v0, v1_) - v0) / (v1_ - v0)) / DEG; x.rotate(a); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(-4, r * .15); x.lineTo(-3, -r * .75); x.lineTo(0, -r * .84); x.lineTo(3, -r * .75); x.lineTo(4, r * .15); x.fill(); x.beginPath(); x.arc(0, 0, r * .08, 0, 7); x.fill(); x.restore();
}
function panel() {
  if (time < panT) return; panT = time + .06; const f = flight, x = pc.getContext('2d'); x.fillStyle = '#23262a'; x.fillRect(0, 0, 1024, 420); const r = 92;
  dial(x, 106, 108, r, 'KM/H', 20, 330, 0, 300, f.ias * KMH, 10, 50);
  x.save(); x.beginPath(); x.arc(312, 108, r, 0, 7); x.fillStyle = '#4a4d52'; x.fill(); x.beginPath(); x.arc(312, 108, r - 4, 0, 7); x.clip(); x.translate(312, 108); x.rotate(-f.bank); const py = f.pitch * DEG * 2.6; x.fillStyle = '#3d86c6'; x.fillRect(-150, -300 + py, 300, 300); x.fillStyle = '#7a4f2a'; x.fillRect(-150, py, 300, 300); x.strokeStyle = '#fff'; x.lineWidth = 3; x.beginPath(); x.moveTo(-150, py); x.lineTo(150, py); for (const p of [-20, -10, 10, 20]) { x.moveTo(-24, py - p * 2.6); x.lineTo(24, py - p * 2.6); } x.stroke(); x.restore(); x.strokeStyle = '#ffb020'; x.lineWidth = 6; x.beginPath(); x.moveTo(262, 108); x.lineTo(294, 108); x.lineTo(312, 122); x.lineTo(330, 108); x.lineTo(362, 108); x.stroke();
  const alt = Math.max(0, f.pos[1]); dial(x, 518, 108, r, 'METROS', 0, 360, 0, 1000, alt % 1000, 20, 100, v => v === 1000 ? '' : v / 100); x.fillStyle = '#000'; x.fillRect(486, 62, 64, 26); x.fillStyle = '#fff'; x.font = '20px B612, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(Math.round(alt), 518, 76);
  dial(x, 106, 310, r, 'RPM x100', -130, 130, 0, 30, f.rpm / 100, 1, 5);
  x.save(); x.translate(312, 310); x.fillStyle = '#0c0d0f'; x.beginPath(); x.arc(0, 0, r, 0, 7); x.fill(); x.lineWidth = 5; x.strokeStyle = '#4a4d52'; x.stroke(); x.save(); x.rotate(-f.heading); x.fillStyle = x.strokeStyle = '#f2f2ee'; for (let i = 0; i < 36; i++) { x.lineWidth = i % 3 ? 1.6 : 3.5; x.beginPath(); x.moveTo(0, -r * .92); x.lineTo(0, -r * (i % 3 ? .84 : .78)); x.stroke(); if (i % 3 === 0) { x.font = '20px B612, sans-serif'; x.fillText({ 0: 'N', 9: 'E', 18: 'S', 27: 'O' }[i] || i, 0, -r * .6); } x.rotate(10 / DEG); } x.restore(); x.fillStyle = '#ffb020'; x.beginPath(); x.moveTo(0, -34); x.lineTo(8, 26); x.lineTo(-8, 26); x.fill(); x.restore();
  dial(x, 518, 310, r, 'M/S', -90 - 160, -90 + 160, -10, 10, f.vel[1], 1, 5);
  x.save(); x.beginPath(); x.rect(650, 30, 340, 360); x.fillStyle = '#000'; x.fill(); x.clip(); drawMap(x, 820, 210, 340, 360, 3600, true); x.restore(); x.strokeStyle = '#4a4d52'; x.lineWidth = 8; x.strokeRect(650, 30, 340, 360); pt.needsUpdate = true;
}
function drawMap(x, cx, cy, w, h, rad, rotar) { // rad: metros del centro al borde; 0 = isla entera
  const f = flight, full = !rad, k = full ? Math.min(w, h) / 21500 : Math.min(w, h) / 2 / rad, ox = full ? 0 : f.pos[0], oz = full ? 0 : f.pos[2], S_ = W.SIZE * k; x.save(); x.translate(cx, cy); if (rotar) x.rotate(-f.heading); x.fillStyle = '#22393e'; x.fillRect(-w * 2, -h * 2, w * 4, h * 4); x.drawImage(mapImg, (-W.HALF - ox) * k, (-W.HALF - oz) * k, S_, S_);
  const P = (X_, Z_) => [(X_ - ox) * k, (Z_ - oz) * k], u = Math.min(w, h) / 150; if (juegoC.activa) { x.fillStyle = '#ffc93a'; for (const m of juegoC.L) if (!m[3]) { const [a, b] = P(m[0], m[2]); if (Math.abs(a) < w && Math.abs(b) < h) x.fillRect(a - .8 * u, b - .8 * u, 1.6 * u, 1.6 * u); } juegoC.A.forEach((q, i) => { if (i < juegoC.e.i) return; const [a, b] = P(q.p[0], q.p[2]); x.beginPath(); x.arc(a, b, (i === juegoC.e.i ? 4 : 2.6) * u, 0, 7); x.strokeStyle = i === juegoC.e.i ? '#ff6a2b' : '#fff'; x.lineWidth = 1.5 * u; x.stroke(); }); } const A = destP(cfg.to), [ax, az] = P(A.x, A.z), [px, pz] = P(f.pos[0], f.pos[2]); x.strokeStyle = '#ff6a2b'; x.lineWidth = 1.6 * u; x.setLineDash([5 * u, 4 * u]); x.beginPath(); x.moveTo(px, pz); x.lineTo(ax, az); x.stroke(); x.setLineDash([]);
  cities.forEach((c, i) => { const a = c.air; for (const [lw, col] of [[4.6 * u, '#111'], [2.8 * u, i === cfg.to ? '#ff6a2b' : '#fff']]) { x.lineWidth = lw; x.strokeStyle = col; x.beginPath(); x.moveTo(...P(...W.fromAir(a, -Math.max(500, 5 * u / k), 0))); x.lineTo(...P(...W.fromAir(a, Math.max(500, 5 * u / k), 0))); x.stroke(); } const [lx, lz] = P(full ? c.x : a.x, full ? c.z : a.z); x.save(); x.translate(lx, lz); if (rotar) x.rotate(f.heading); x.font = `bold ${full ? 7.5 * u : 9.5 * u}px B612, sans-serif`; x.textAlign = 'center'; x.lineWidth = 3 * u; x.strokeStyle = 'rgba(8,16,24,.85)'; x.strokeText(c.name, 0, -9 * u); x.fillStyle = '#fff'; x.fillText(c.name, 0, -9 * u); x.restore(); });
  x.translate(px, pz); x.rotate(f.heading); x.fillStyle = '#fff'; x.strokeStyle = '#101820'; x.lineWidth = 1.6 * u; x.beginPath(); x.moveTo(0, -8 * u); x.lineTo(5.5 * u, 6 * u); x.lineTo(0, 3 * u); x.lineTo(-5.5 * u, 6 * u); x.closePath(); x.stroke(); x.fill(); x.restore();
}
let hudT = 0; const txt = (i, t) => { const e = $(i); if (e.textContent !== t) e.textContent = t; };
function hud() {
  if (time > sayT) $('aviso').classList.remove('ver'); if (ui === 'menu') return; const f = flight, D0 = destP(cfg.to), mt = juegoC.meta(), A = mt ? { x: mt.p[0], z: mt.p[2], h: mt.p[1] - 25 } : D0, dx = A.x - f.pos[0], dz = A.z - f.pos[2], d = Math.hypot(dx, dz), br = Math.atan2(dx, -dz) - f.heading;
  { const u = lente.mC.uniforms.ce.value; u.set(.5, .52); }
  $('flecha').style.transform = `rotate(${br}rad)`;
  v1.set(A.x, A.h + 25, A.z).project(cam); const mk = $('marca'), vis = ui === 'vuelo' && d > (mt ? 60 : 900) && v1.z < 1 && Math.abs(v1.x) < .96 && v1.y > -.5 && v1.y < .72; mk.style.opacity = vis ? 1 : 0; if (vis) mk.style.transform = `translate(${(v1.x + 1) / 2 * innerWidth}px,${(1 - v1.y) / 2 * innerHeight}px)`;
  if (time > popT) $('popTxt').classList.remove('salta'); { const e = juegoC.e, on = juegoC.activa && e.pot > 0, K = $('estilo'); if (on) { K.className = 'ver'; txt('comboTxt', `x${e.mult} · ${Math.round(e.pot)}`); $('comboBar').style.transform = `scaleX(${clamp((e.vence - e.t) / 3.6, 0, 1)})`; } else if (comboV && time < comboV.t) { K.className = 'ver ' + (comboV.ok ? 'bien' : 'mal'); txt('comboTxt', comboV.ok ? `+${Math.round(comboV.v)} de estilo` : 'Combo perdido'); $('comboBar').style.transform = 'scaleX(0)'; } else K.className = time < popT ? 'solo' : ''; }
  if (time < hudT) return; hudT = time + .1; { const q = juegoC.estado(); $('labor').hidden = !q; if (q) { txt('laborTxt', q[0]); txt('laborMon', q[2].replace(' · ', '')); $('laborBar').hidden = q[1] === null; $('laborBar').style.setProperty('--v', Math.round(q[1] || 0) + '%'); $('laborBar').classList.toggle('baja', q[1] < 40 && cfg.trab !== 'carrera'); } }
  txt('vel', Math.round(f.ias * KMH) + ''); txt('alt', Math.round(Math.max(0, f.pos[1] - (hov ? 0 : 1.2))) + ''); if (hov) { const r = f.pos[1] - A.h; txt('vs', (r > 0 ? '+' : '−') + Math.abs(Math.round(r))); } if (!hov) txt('vs', (f.vel[1] > .05 ? '+' : '') + (Math.abs(f.vel[1]) < .05 ? '0,0' : f.vel[1].toFixed(1).replace('.', ',').replace('-', '−'))); txt('vsL', hov ? 'm s/ destino' : 'm/s vert.'); txt('rum', String(Math.round(f.heading * DEG) % 360).padStart(3, '0') + '°');
  txt('destino', mt ? 'Próximo aro' : cities[cfg.to].name); txt('dist', (d / 1000).toFixed(1).replace('.', ',') + ' km' + (hov ? ` · ${f.pos[1] < A.h ? '↑' : '↓'}${Math.abs(Math.round(f.pos[1] - A.h))} m` : '') + (f.tas > 25 && d > 900 && !(hov && cam.aspect < 1) ? ` · ${Math.floor(d / f.tas / 60)}:${String(Math.round(d / f.tas) % 60).padStart(2, '0')} min` : '')); txt('marcaTxt', mt ? `Aro ${juegoC.e.i + 1} · ${Math.round(d)} m` : cities[cfg.to].name + ' ' + (d / 1000).toFixed(1).replace('.', ',') + ' km');
  $('vel').parentElement.classList.toggle('mal', f.stallWarn || f.ias > ac.vNever); $('perdida').hidden = !(f.stallWarn && ui === 'vuelo');
  // senda de planeo hacia la pista más alineada
  let g = null, al = false; if (!f.onGround && !hov) for (const c of cities) { const a = c.air, [s, l] = W.toAir(a, f.pos[0], f.pos[2]), dir = s < 0 ? 1 : -1; if (a.block === dir) continue; const r = Math.abs(s) - a.len / 2, hd = (f.fwd[0] * a.fx + f.fwd[2] * a.fz) * dir; if (r > -250 && r < 5000 && hd > .8 && Math.abs(l) < 120 + Math.max(r, 0) * .28) { g = world.papi(a, dir, f.pos); al = l * dir; } }
  $('senda').hidden = g === null; if (g !== null) { [...$('luces').children].forEach((e, i) => e.className = g > [3.5, 3.17, 2.83, 2.5][i] ? 'b' : 'r'); txt('sendaTxt', g > 3.5 ? 'Alto' : g < 2.5 ? 'Bajo' : 'En senda'); txt('sendaLat', Math.abs(al) < 9 ? 'centrado' : al > 0 ? 'pista a la izquierda' : 'pista a la derecha'); }
  if (ui === 'vuelo') coach(f, Math.hypot(D0.x - f.pos[0], D0.z - f.pos[2]), g); if (time > mapT) { mapT = time + .2; const c = $('mapa'), b = c.getBoundingClientRect(), r = Math.min(2, devicePixelRatio || 1), w = Math.round(b.width * r), h = Math.round(b.height * r); if (w && (c.width !== w || c.height !== h)) { c.width = w; c.height = h; } if (w) { const big = $('mapaCaja').classList.contains('grande'); drawMap(c.getContext('2d'), w / 2, h / 2, w, h, big ? 0 : 2600, !big); } }
}
function coach(f, d, g) {
  if (hov) { const r = f.pos[1] - destP(cfg.to).h, v = f.tas; let t = ''; if (juegoC.meta() && f.airT > 6) { txt('guia', ''); $('guia').style.visibility = 'hidden'; return; } if (f.crashed) t = ''; else if (f.onGround && !f.touch) t = isTouch ? 'Subí el acelerador para despegar.' : 'Shift acelera, flecha abajo sube, F es turbo.'; else if (f.airT < 9 && d > 3000) t = 'Palanca abajo sube, arriba baja. Mantené Turbo para ir a fondo.'; else if (d < 1500 && v > 60) t = 'Ya llegás: soltá el acelerador y usá Freno.'; else if (d < 400 && r > 45) t = 'Frená sobre el haz de luz y bajá.'; else if (d < 23 && r < 45) t = v > 8 ? 'Frená antes de tocar.' : 'Bajá suave hasta la plataforma.'; else if (d < 400) t = r < 3 ? 'Subí: la plataforma está más arriba.' : v < 3 ? 'Dale un toque de acelerador hacia la plataforma.' : 'Despacio hasta quedar sobre la plataforma.'; else if (d < 1500 && r < 20) t = 'Subí un poco: la plataforma está más arriba.'; txt('guia', t); $('guia').style.visibility = t ? 'visible' : 'hidden'; return; }
  let t = ''; const v = f.ias, K = isTouch ? (C.gyro.on ? 'incliná el celu hacia vos' : cfg.invert ? 'llevá la palanca hacia arriba' : 'llevá la palanca hacia abajo') : (cfg.invert ? 'flecha arriba' : 'flecha abajo');
  if (f.crashed) t = ''; else if (f.onGround && !f.touch) t = f.thr < .5 && v < 5 ? (isTouch ? 'Subí el acelerador al 100%.' : 'Acelerá al 100% con Shift.') : v > ac.vRotate ? `Ahora despegá: ${K}.` : 'Mantené el avión en el centro de la pista.';
  else if (f.onGround) t = v > 7 ? (isTouch ? 'Acelerador en 0 y mantené Freno.' : 'Acelerador en 0 (Ctrl o Z) y freno con Espacio.') : '';
  else if (f.touch && f.airT < 4) t = ''; else if (g !== null && f.agl < 7.5) t = 'Acelerador en 0 y levantá apenas el morro.';
  else if (g !== null) t = v > 44 ? 'Bajá la velocidad a unos 120 km/h.' : f.ctl.flap < .6 ? 'Sacá flaps para bajar más lento.' : v < 29 ? 'Muy lento: sumá acelerador.' : 'Bajá siguiendo la senda: dos luces blancas y dos rojas.';
  else if (f.agl < 120 && d > 3000) t = 'Seguí subiendo y buscá la flecha de tu destino.'; else if (d < 3200 && g === null) t = 'Ponete en línea con la pista y empezá a bajar.';
  txt('guia', t); $('guia').style.visibility = t ? 'visible' : 'hidden';
}
window.juego = { frame, get carr() { return juegoC; }, drawMenu, garaje, finish, foto(p, l, f) { cam.clearViewOffset(); cam.position.set(...p); cam.up.set(0, 1, 0); cam.fov = f; cam.near = .3; cam.updateProjectionMatrix(); cam.lookAt(...l); cam.updateMatrixWorld(); world.update(cam.position, cam.position, time, wind, 170, cam); world.life.update(0, time, cam.position, 0, wind); const v = view; view = 0; render(); view = v; }, get f() { return flight; }, cfg, C, W, fly, toMenu, setView: v => view = v, get ui() { return ui; }, useVehicle, get world() { return world; }, get hov() { return hov; }, destP, set intro(v) { intro = v; }, get info() { return renderer.info.render; }, stop() { halt = true; }, place, set time(v) { time = v; } };
boot().catch(e => { console.error(e); $('cargaTxt').textContent = /webgl/i.test(e && e.message) ? 'Este navegador no pudo iniciar los gráficos 3D (WebGL). Probá con Chrome o Safari actualizado.' : 'No se pudo cargar el juego. Revisá la conexión y recargá la página.'; $('barra').parentElement.hidden = true; });
