// Geografía de la isla: relieve, ciudades, rutas y aeropuertos. Todo sale de fórmulas fijas,
// así el mapa pintado, el relieve 3D y los choques coinciden siempre.
export const SIZE = 24000, CELLS = 300, STEP = SIZE / CELLS, HALF = SIZE / 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hash = (x, y) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const rnd2 = hash;
export function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, o = 4) { let s = 0, a = 0.5, n = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y); n += a; a *= 0.5; const t = x * 1.6 - y * 1.2 + 17.3; y = x * 1.2 + y * 1.6 + 9.1; x = t; } return s / n; }
export function rng(seed) { let s = seed >>> 0; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const D = Math.PI / 180;

export const CITIES = [
  { id: 'alba', name: 'Puerto Alba', x: -5250, z: 3300, R: 1050, rot: 12 * D, h: 12, tall: 1.0, seed: 11,
    air: { x: -3150, z: 3150, hdg: 100 * D, len: 1000, h: 14 } },
  { id: 'sereno', name: 'Valle Sereno', x: 5050, z: 2950, R: 980, rot: -20 * D, h: 34, tall: 0.75, seed: 23,
    air: { x: 3250, z: 1650, hdg: 50 * D, len: 1000, h: 32 } },
  { id: 'claro', name: 'Monte Claro', x: 700, z: -5350, R: 900, rot: 30 * D, h: 58, tall: 0.6, seed: 37,
    air: { x: -800, z: -3550, hdg: 150 * D, len: 1000, h: 55 } }
];
for (const c of CITIES) { const a = c.air; a.fx = Math.sin(a.hdg); a.fz = -Math.cos(a.hdg); a.rx = Math.cos(a.hdg); a.rz = Math.sin(a.hdg); a.city = c; a.block = c.id === 'alba' ? 1 : 0; c.cos = Math.cos(c.rot); c.sin = Math.sin(c.rot); }
export const toAir = (a, x, z) => { const dx = x - a.x, dz = z - a.z; return [dx * a.fx + dz * a.fz, dx * a.rx + dz * a.rz]; };
export const fromAir = (a, s, l) => [a.x + a.fx * s + a.rx * l, a.z + a.fz * s + a.rz * l];
export const toCity = (c, x, z) => { const dx = x - c.x, dz = z - c.z; return [dx * c.cos + dz * c.sin, -dx * c.sin + dz * c.cos]; };
export const fromCity = (c, u, v) => [c.x + u * c.cos - v * c.sin, c.z + u * c.sin + v * c.cos];

const RIVER = [[-500, 1500], [-900, 2500], [-300, 3600], [-700, 5000], [200, 6500], [-200, 8200], [100, 10500]];
export const ROADS = [
  [[-5250, 3300], [-4300, 3950], [-2500, 4100], [-1200, 4350], [500, 4350], [2200, 3700], [3900, 3300], [5050, 2950]],
  [[-5250, 3300], [-5300, 1400], [-4300, -600], [-3000, -2300], [-2100, -3800], [-900, -5000], [700, -5350]],
  [[5050, 2950], [5300, 900], [4500, -900], [3200, -2600], [2200, -4300], [700, -5350]],
  [[-4300, 3950], [-3700, 3720], [-3190, 3446]], [[3900, 3300], [3820, 2400], [3450, 1873]], [[-900, -5000], [-1330, -4250], [-1053, -3392]]
].map(curve);
function curve(P) { // Catmull-Rom
  const o = []; for (let i = 0; i < P.length - 1; i++) { const a = P[i - 1] || P[i], b = P[i], c = P[i + 1], d = P[i + 2] || c;
    for (let k = 0; k < 10; k++) { const t = k / 10, t2 = t * t, t3 = t2 * t; o.push([0, 1].map(j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3))); } }
  o.push(P[P.length - 1]); return o;
}
export const RIV = curve(RIVER);
export function distLine(L, x, z) { let m = 1e18; for (let i = 0; i < L.length - 1; i++) { const a = L[i], b = L[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1), ex = a[0] + dx * t - x, ez = a[1] + dz * t - z, d = ex * ex + ez * ez; if (d < m) m = d; } return Math.sqrt(m); }
const MASS = [[300, 0, 1350, 380], [5600, -4200, 2300, 820], [-6000, -3600, 1900, 560], [3000, 6800, 1500, 260], [-3400, 6900, 1300, 190]];

export function rawHeight(x, z) {
  const r = Math.hypot(x, z), ang = Math.atan2(z, x);
  const coast = 9000 + 1700 * (fbm(Math.cos(ang) * 2.2 + 5, Math.sin(ang) * 2.2 + 5, 4) - 0.5) * 2;
  let h = 16 + 62 * smooth(0.3, 0.8, fbm(x / 1500 + 3, z / 1500 + 8, 4));
  for (const [mx, mz, s, a] of MASS) { const d2 = ((x - mx) ** 2 + (z - mz) ** 2) / (s * s); if (d2 > 7) continue; const n = fbm(x / 900 + mx, z / 900, 5), rg = 1 - Math.abs(2 * n - 1); h += a * Math.exp(-d2 * 1.1) * (0.35 + 0.95 * rg * rg); }
  const land = smooth(coast + 250, coast - 650, r); h = -38 + (h + 38) * land;
  // bahía junto a Puerto Alba
  const bay = Math.hypot(x + 7350, (z - 3500) * 0.8); h = Math.min(h, h + (-18 - h) * smooth(1250, 750, bay));
  const dr = distLine(RIV, x, z); if (dr < 800) { const w = 90 + 60 * smooth(1500, 9000, z); h += (Math.min(h, -7) - h) * smooth(w + 130, w * 0.5, dr); h = Math.min(h, h + (12 - h) * smooth(700, 200, dr) * (h > 12 ? 0.8 : 0)); }
  for (const c of CITIES) {
    const d = Math.hypot(x - c.x, z - c.z); if (d < c.R + 900) h += (c.h - h) * smooth(c.R + 800, c.R + 60, d) * (h < 0 ? smooth(-14, 0, h) : 1);
  }
  for (const c of CITIES) {
    const a = c.air, [s, l] = toAir(a, x, z), ds = Math.max(0, Math.abs(s) - a.len / 2 - 260), dl = Math.max(0, Math.abs(l) - 380), d = Math.hypot(ds, dl);
    if (d < 800) h += (a.h - h) * smooth(700, 60, d);
    const al = Math.abs(l); if (al < 900) { const lim = a.h + Math.max(0, Math.abs(s) - 700) * 0.03 + Math.max(0, al - 250) * 0.35; if (h > lim) h += (lim - h) * smooth(900, 450, al) * smooth(6000, 4200, Math.abs(s)); }
  }
  return h;
}
let H = null;
export function buildHeights() { if (H) return H; H = new Float32Array((CELLS + 1) ** 2); for (let j = 0; j <= CELLS; j++) for (let i = 0; i <= CELLS; i++) H[j * (CELLS + 1) + i] = rawHeight(i * STEP - HALF, j * STEP - HALF); return H; }
export function heightAt(x, z) { // igual que los triángulos de la malla
  const fx = (x + HALF) / STEP, fz = (z + HALF) / STEP; if (fx < 0 || fz < 0 || fx >= CELLS || fz >= CELLS) return -38;
  const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * (CELLS + 1) + i, a = H[k], b = H[k + 1], c = H[k + CELLS + 1], d = H[k + CELLS + 2];
  return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
}
export function forest(x, z) { // 0..1
  const h = heightAt(x, z); if (h < 5 || h > 520) return 0;
  let f = smooth(0.52, 0.60, fbm(x / 620 + 40, z / 620 + 7, 4) + (h > 90 ? 0.10 : 0));
  if (f <= 0) return 0;
  for (const c of CITIES) { if (Math.hypot(x - c.x, z - c.z) < c.R + 90) return 0; const [s, l] = toAir(c.air, x, z); if (Math.abs(s) < 1500 && Math.abs(l) < 330 - Math.max(0, Math.abs(s) - 800) * 0.2) return 0; }
  for (const R of ROADS) if (distLine(R, x, z) < 22) return 0;
  return f;
}
export const RUNWAY_W = 30;
export function surfaceAt(x, z) {
  for (const c of CITIES) { const [s, l] = toAir(c.air, x, z), as = Math.abs(s), hl = c.air.len / 2;
    if (as < hl + 40 && Math.abs(l) < 16) return 'pista';
    if ((as < hl && l > 102 && l < 118) || (l > 0 && l < 118 && (Math.abs(as - hl + 10) < 9 || as < 9)) || (s > -130 && s < 150 && l > 110 && l < 232)) return 'pista'; }
  return 'pasto';
}
export function ground(x, z) { const h = heightAt(x, z); return h < 0 ? { h: 0, surface: 'agua' } : { h, surface: h > 90 ? 'pasto' : surfaceAt(x, z) }; }

// ---- ciudades en damero: cuadras de 110 m
export const BLOCK = 110, STREET = 15;
export function buildCity(c) {
  if (c.blocks) return c;
  const r = rng(c.seed), n = Math.ceil(c.R / BLOCK); c.blocks = []; c.buildings = []; c.houses = []; c.trees = []; c.signs = []; c.roofs = []; c.steam = []; c.tops = []; c.grid = new Map();
  const pu = 0, pv = 0, [px, pz] = fromCity(c, pu, pv); c.pad = { x: px, z: pz, r: 23, top: c.h + 96 + 34 * c.tall, city: c };
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
    const u = i * BLOCK, v = j * BLOCK, [x, z] = fromCity(c, u, v), d = Math.hypot(u, v), lim = c.R * (0.70 + 0.42 * fbm(x / 420, z / 420, 2));
    if (d > lim) continue; const [s, l] = toAir(c.air, x, z); if (Math.abs(s) < 1300 && Math.abs(l) < 330) continue;
    if (Math.min(heightAt(x - 80, z), heightAt(x + 80, z), heightAt(x, z - 80), heightAt(x, z + 80)) < 4) continue;
    if (Math.abs(heightAt(x, z) - c.h) > 3) continue;
    const e = d / c.R, key = i + ',' + j, cell = []; c.grid.set(key, cell);
    const center = i === 0 && j === 0, bulevar = i === 0 || j === 0, plaza = center || (e > 0.4 && r() < 0.05); c.blocks.push({ u, v, e, plaza, i, j });
    const I = BLOCK - STREET - 7, h2 = I / 2;
    const add = (bu, bv, w, dp, h, kind, oy = 0) => { const b = { u: bu, v: bv, w, d: dp, h, kind, tone: r(), y: c.h, oy }; cell.push(b); c.buildings.push(b); return b; };
    const sign = (b, big) => { const f = Math.floor(r() * 4), vert = r() < 0.55, y = b.oy + 8 + r() * Math.max(4, Math.min(b.h, 150) * 0.75 - 8), side = f % 2 ? b.w / 2 : b.d / 2; c.signs.push({ u: b.u + (f === 1 ? side + 0.5 : f === 3 ? -side - 0.5 : (r() - 0.5) * b.w * 0.6), v: b.v + (f === 0 ? side + 0.5 : f === 2 ? -side - 0.5 : (r() - 0.5) * b.d * 0.6), y: c.h + y, f, vert, s: (big ? 1.5 : 1) * (0.7 + r() * 0.7), id: Math.floor(r() * 8), t: r() }); };
    // aparatos, balcones y cajas pegadas a las fachadas
    const bits = (b, q) => { for (let k = 0; k < q; k++) { const f = Math.floor(r() * 4), w = 2 + r() * 7, h = 2 + r() * 10, t = 1.2 + r() * 2.2, y = 4 + r() * Math.max(3, b.h - h - 6), along = (r() - 0.5) * ((f % 2 ? b.d : b.w) - w); add(b.u + (f === 1 ? b.w / 2 + t / 2 : f === 3 ? -b.w / 2 - t / 2 : along), b.v + (f === 0 ? b.d / 2 + t / 2 : f === 2 ? -b.d / 2 - t / 2 : along), f % 2 ? t : w, f % 2 ? w : t, h, r() < 0.5 ? 3 : 0, b.oy + y); } };
    if (plaza) { for (let k = 0; k < (center ? 14 : 26); k++) c.trees.push([u + (r() - 0.5) * I * 0.95, v + (r() - 0.5) * I * 0.95, 6 + r() * 5]); continue; }
    if (bulevar && e < 0.8) { // avenida ancha: canteros y pabellones bajos
      for (const sd of [-1, 1]) if (r() < 0.55) { const L = I * (0.3 + r() * 0.3), o = sd * I * 0.26, H = 5 + r() * 9, b = i === 0 ? add(u + o, v, 18, L, H, 0) : add(u, v + o, L, 18, H, 0); if (r() < 0.7) sign(b); }
      for (let k = 0; k < 16; k++) c.trees.push([u + (r() - 0.5) * I * 0.95, v + (r() - 0.5) * I * 0.95, 6 + r() * 5]);
    } else if (e < 0.42) {
      const k = r() < 0.45 ? 1 : 2, w = I / k, core = Math.pow(Math.max(0, 1 - e / 0.5), 0.7);
      for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) {
        const bw = w * (0.74 + r() * 0.2), bd = w * (0.74 + r() * 0.2), H = (58 + r() * r() * 190 * core + 70 * core + (k === 1 ? 45 : 0)) * c.tall, cu = u + (a - (k - 1) / 2) * w, cv = v + (b - (k - 1) / 2) * w, k0 = r() < 0.4 ? 1 : r() < 0.45 ? 2 : 0, kind = k0 === 1 && H > 105 && (i + j + a + b) % 3 ? ((i + j + a) % 2 ? 2 : 0) : k0;
        const p = add(cu, cv, bw, bd, 12 + r() * 16, r() < 0.5 ? 1 : 0), f1 = 0.72 + r() * 0.16, t1 = add(cu, cv, bw * f1, bd * f1, H * (0.55 + r() * 0.25), kind), f2 = f1 * (0.62 + r() * 0.24), t2 = add(cu + (r() - 0.5) * bw * 0.12, cv + (r() - 0.5) * bd * 0.12, bw * f2, bd * f2, H, kind);
        if (r() < 0.5) add(cu + bw * f1 * 0.5, cv, 3, bd * 0.3, H * 0.8, 3); add(cu, cv, bw * f2 * 0.5, bd * f2 * 0.45, 5, 3, H - 1); c.roofs.push([t2.u, t2.v, c.h + H, bw * f2, bd * f2], [t1.u, t1.v, c.h + t1.h, bw * f1, bd * f1, bw * f2]); const an = 10 + r() * 26; add(t2.u, t2.v, 0.7, 0.7, an, 3, H); c.tops.push([t2.u, t2.v, c.h + H + an]);
        bits(t1, 7); bits(t2, 4); sign(p); sign(t1, true); if (r() < 0.6) sign(t1, true); if (r() < 0.4) c.steam.push([cu + bw * f1 * 0.35, cv + bd * f1 * 0.35, c.h + t1.h]);
      }
    } else if (e < 0.80) {
      for (let side = 0; side < 4; side++) { let p = -h2; const lim2 = side % 2 ? h2 - 18 : h2; if (side % 2) p += 18;
        while (p < lim2 - 9) { const w = Math.min(lim2 - p, 13 + r() * 16), dp = 15 + r() * 6; if (r() < 0.92) { const H = (r() < 0.2 * (1.5 - e) ? 42 + r() * 74 : 9 + r() * 27 * (1.35 - e)) * (0.6 + 0.4 * c.tall), q = p + w / 2, o = h2 - dp / 2; const [bu, bv, bw, bd] = side === 0 ? [q, -o, w - 0.6, dp] : side === 1 ? [o, q, dp, w - 0.6] : side === 2 ? [q, o, w - 0.6, dp] : [-o, q, dp, w - 0.6]; const b = add(u + bu, v + bv, bw, bd, H, r() < 0.3 ? 1 : 0); if (H > 14) c.roofs.push([b.u, b.v, c.h + H, bw, bd]); if (H > 40) { add(b.u, b.v, bw * 0.4, bd * 0.4, 4, 3, H - 0.5); c.tops.push([b.u, b.v, c.h + H + 5]); bits(b, 3); sign(b, true); } else if (r() < 0.35) sign(b); if (r() < 0.06) c.steam.push([b.u, b.v, c.h + H]); } p += w; } }
      for (let k = 0; k < 3; k++) c.trees.push([u + (r() - 0.5) * 34, v + (r() - 0.5) * 34, 5 + r() * 4]);
    } else {
      for (let a = 0; a < 4; a++) for (const sd of [-1, 1]) { if (r() < 0.14) continue; const w = 10 + r() * 5, dp = 9 + r() * 4, h = 3.2 + (r() < 0.25 ? 2.6 : 0), b = { u: u + (a - 1.5) * I / 4 + (r() - 0.5) * 4, v: v + sd * (h2 - 11 - r() * 5), w, d: dp, h, tone: r(), kind: 9, y: c.h, oy: 0 }; c.houses.push(b); cell.push({ ...b, h: h + 2.5 }); }
      for (let k = 0; k < 9; k++) c.trees.push([u + (r() - 0.5) * I, v + (r() - 0.5) * 34, 4 + r() * 5]);
    }
  }
  // puentes entre torres vecinas
  for (const b of c.blocks) for (const [di, dj] of [[1, 0], [0, 1]]) { const k = (b.i + di) + ',' + (b.j + dj), o = c.grid.get(k); if (!o || b.e > 0.4 || r() > 0.42 || b.i * b.j === 0 || (b.i + di) * (b.j + dj) === 0 || (b.i === 0 && b.j === 0) || (b.i + di === 0 && b.j + dj === 0)) continue; const y = 26 + r() * 52, q = { u: b.u + di * BLOCK / 2, v: b.v + dj * BLOCK / 2, w: di ? 62 : 7, d: dj ? 62 : 7, h: 5, kind: 2, tone: r(), y: c.h, oy: y }; c.buildings.push(q); c.grid.get(b.i + ',' + b.j).push(q); o.push(q); }
  return c;
}
// piso considerando las plataformas elevadas
export function groundY(x, z, y) { for (const c of CITIES) { const p = c.pad; if (p && y > p.top - 2.5 && Math.hypot(x - p.x, z - p.z) < p.r) return { h: p.top, surface: 'pista', pad: c }; } return ground(x, z); }
// ---- edificios del aeropuerto, en ejes de la pista: s a lo largo, l hacia la derecha
export const AIR_BOX = [
  { s: 10, l: 262, w: 78, d: 26, h: 9, kind: 'terminal' }, { s: 78, l: 262, w: 9, d: 9, h: 24, kind: 'torre' },
  { s: -92, l: 268, w: 34, d: 30, h: 10, kind: 'hangar' }, { s: -132, l: 268, w: 34, d: 30, h: 10, kind: 'hangar' }, { s: 128, l: 268, w: 40, d: 32, h: 11, kind: 'hangar' }
];
export function obstacle(x, y, z) {
  for (const c of CITIES) {
    if (!c.grid || y > c.h + 420) continue; { const p = c.pad, d = Math.hypot(x - p.x, z - p.z); if (y < p.top - 0.3 && (d < 5.5 || (d < p.r && y > p.top - 4))) return 'Chocaste contra la plataforma'; } const [u, v] = toCity(c, x, z);
    if (Math.abs(u) < c.R + 100 && Math.abs(v) < c.R + 100) { const L = c.grid.get(Math.round(u / BLOCK) + ',' + Math.round(v / BLOCK)); if (L) for (const b of L) if (y < b.y + b.oy + b.h && y > b.y + b.oy - 0.5 && Math.abs(u - b.u) < b.w / 2 && Math.abs(v - b.v) < b.d / 2) return 'Chocaste contra un edificio'; }
    const [s, l] = toAir(c.air, x, z); if (l > 200 && l < 320 && Math.abs(s) < 300) for (const b of AIR_BOX) if (y < c.air.h + b.h && Math.abs(s - b.s) < b.w / 2 && Math.abs(l - b.l) < b.d / 2) return 'Chocaste contra el aeropuerto';
  }
  return null;
}
