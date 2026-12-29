// How the six places look: ground, cut-away earth, buildings, scattered things, light and sky.
// The plane of the game is y = 0. The camera stands at negative y and looks along +y.
import { KIND as K } from '../gfx/ground.js';
import { trs, mulT, sin, cos, abs, min, max, floor, sat, lerp, smooth, hypot, PI, TAU, makeRng, hash1 } from '../core/math.js';
const nz = (x, y) => { const i = floor(x), j = floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), h = (a, b) => hash1(a * 1.37 + b * 57.31); return lerp(lerp(h(i, j), h(i + 1, j), u), lerp(h(i, j + 1), h(i + 1, j + 1), u), v) * 2 - 1; };
const fb = (x, y) => nz(x, y) * .6 + nz(x * 2.1 + 9, y * 2.1) * .28 + nz(x * 4.3, y * 4.3 + 5) * .12;
const FRONT = -1.7, ROWS = [FRONT, -1.45, -.9, 0, .9, 2, 3.4, 5.2, 7.5, 10.5, 14, 19, 26, 36, 52, 80, 130, 220], DOWN = [0, .2, .55, 1.1, 2, 3.6, 6, 9.5, 15, 24];
export class Mesh {
  constructor() { this.v = []; this.i = []; this.n = 0; }
  // nu x nv points; P(i, j) gives [x, y, z]; UV(i, j) gives [u, v]; X(i, j) the extra channel
  grid(nu, nv, P, col, kind, o = {}) {
    const p = []; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) p.push(P(i, j)); const at = (i, j) => p[min(nv - 1, max(0, j)) * nu + min(nu - 1, max(0, i))], s = o.flip ? -1 : 1, v0 = this.n;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = at(i - 1, j), b = at(i + 1, j), c = at(i, j - 1), d = at(i, j + 1), ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2]; let x = (uy * vz - uz * vy) * s, y = (uz * vx - ux * vz) * s, z = (ux * vy - uy * vx) * s; const l = hypot(x, y, z) || 1, q = at(i, j), uv = o.uv ? o.uv(i, j) : [q[0], q[1]]; const cl = typeof col === 'function' ? col(i, j) : col; this.v.push(q[0], q[1], q[2], x / l, y / l, z / l, uv[0], uv[1], o.x ? o.x(i, j) : 0, kind, cl[0], cl[1], cl[2], o.pm || 0); }
    for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) { const a = v0 + j * nu + i; this.i.push(a, a + 1, a + nu, a + 1, a + nu + 1, a + nu); } this.n += nu * nv;
  }
  quad(a, b, c, d, col, kind, uv, o = {}) { const P = [a, b, d, c], U = [uv[0], uv[1], uv[3], uv[2]]; this.grid(2, 2, (i, j) => P[j * 2 + i], col, kind, { ...o, uv: (i, j) => U[j * 2 + i] }); }
  // a block between two corners, faces painted from their own measures
  slab(x0, y0, z0, x1, y1, z1, col, kind, o = {}) {
    const t = o.top ?? kind, tc = o.topc || col, f = (a, b, c, d, w, h, k = kind, cc = col, u0 = 0, v0 = 0) => this.quad(a, b, c, d, cc, k, [[u0, v0], [u0 + w, v0], [u0 + w, v0 + h], [u0, v0 + h]], o);
    f([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], x1 - x0, z1 - z0, kind, col, x0, z0); f([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], y1 - y0, z1 - z0, kind, col, y0, z0); f([x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], y1 - y0, z1 - z0, kind, col, y0, z0); f([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], x1 - x0, y1 - y0, t, tc, x0, y0); f([x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [x0, y0, z0], x1 - x0, y1 - y0, kind, col, x0, y0);
  }
  done() { return { v: new Float32Array(this.v), i: new Uint32Array(this.i), solid: 0 }; }
}
// the outline of the ground pulled out into depth, with a cut face towards the camera
function land(m, G, o) {
  const gz = x => { if (x <= G[0][0]) return G[0][1]; for (let i = 0; i < G.length - 1; i++) if (x <= G[i + 1][0]) { const a = G[i], b = G[i + 1]; return lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0] || 1e-6)); } return G[G.length - 1][1]; };
  const amp = y => (y < 1 ? .035 * sat(-y + .2) + .02 : .02 + (o.amp ?? 1) * smooth(1, 13, y)), f = o.freq ?? .11, rise = y => (o.rise ?? .035) * max(0, y - 1.5) * smooth(1.5, 9, y);
  const Z = (x, z, y) => { const k = smooth(o.b0 ?? 16, o.b1 ?? 44, y), h = z + rise(min(y, 40)) + fb(x * f + 3, y * f) * amp(y) + (y > 1 ? abs(fb(x * f * .4, y * f * .4 + 7)) * amp(y) * 1.2 : 0); return lerp(h, (o.farz ?? 0) + fb(x * .02, y * .02) * (o.far ?? 3), k) - (y === FRONT ? .10 : y === -1.45 ? .02 : 0); };
  const R = o.rows || ROWS, X = [], add = (a, b) => { const v = abs(b[0] - a[0]) < .3, L = hypot(b[0] - a[0], b[1] - a[1]), n = max(2, min(400, Math.ceil(L / (v ? 1.2 : 1.6)) + 1)); return { v, n, a, b }; };
  for (let i = 0; i < G.length - 1; i++) X.push(add(G[i], G[i + 1]));
  for (const s of X) {
    const { a, b, n, v } = s, up = b[1] > a[1], P = (i, j) => { const t = i / (n - 1), y = R[j]; if (!v) { const x = lerp(a[0], b[0], t); return [x, y, Z(x, lerp(a[1], b[1], t), y)]; } const za = Z(a[0], a[1], y), zb = Z(b[0], b[1], y), z = lerp(za, zb, t), k = sin(t * PI) ** .5 * (.10 + .9 * smooth(1.2, 8, y)); return [lerp(a[0], b[0], t) + fb(z * .45 + a[0], y * .4) * k * .55 + (up ? -1 : 1) * abs(fb(z * .9, y * .8 + a[0])) * k * .22, y, z]; };
    if (v) m.grid(n, R.length, P, o.wallc || o.cut, o.wall ?? K.STRATA, { uv: (i, j) => [R[j], P(i, 0)[2]], x: (i, j) => max(0, max(a[1], b[1]) - P(i, j)[2]) * .55, pm: o.wpm }); else m.grid(n, R.length, P, o.col, a[1] < -20 ? K.STRATA : o.top, { pm: o.pm, x: () => a[1] < -20 ? 14 : 0 });
    if (v) { const zt = max(P(0, 0)[2], P(n - 1, 0)[2]) - .06, zl = min(a[1], b[1]), x0 = min(a[0], b[0]) - .04, x1 = max(a[0], b[0]) + .04, q = [0, .5, 1, ...DOWN.slice(1)], zz = j => j < 3 ? lerp(zt, zl - .05, j / 2) : zl - .05 - DOWN[j - 2]; m.grid(2, q.length, (i, j) => [i ? x1 : x0, FRONT + .06 - max(0, zt - zz(j)) * .01, zz(j)], o.cut, K.STRATA, { flip: true, uv: (i, j) => [i ? x1 : x0, zz(j)], x: (i, j) => max(0, zt - zz(j)) }); }
    if (!v) m.grid(n, DOWN.length, (i, j) => { const q = P(i, 0), d = DOWN[j]; return [q[0], FRONT - .06 * min(j, 1) - d * .05 - (j > 0 ? abs(fb(q[0] * .5, (q[2] - d) * .55)) * .55 * min(1, d) : 0), q[2] - d]; }, o.cut, K.STRATA, { flip: true, uv: (i, j) => [P(i, 0)[0], -DOWN[j]], x: (i, j) => DOWN[j] });
  }
  return { gz, Z };
}
const N3 = v => { const l = hypot(...v); return v.map(x => x / l); };
// shared light: a white sun low enough to hurt, and the blue of the shade
const light = (a, o) => Object.assign({ L: N3([cos(a * PI / 180), -.20, sin(a * PI / 180)]), key: [11, 8.6, 5.4], sky: [.30, .40, .82], gnd: [.34, .22, .20], fillD: N3([-.5, -.8, .25]), fill: [.10, .15, .32], rim: [.55, .55, .9], envK: [3, 2.5, 1.7], envS: [.35, .42, .75], envR: [.5, .4, .4], fogA: [.05, .055, .16], fogK: [2.9, 1.6, .74], fog: [.0036, 0, 9, .55], exp: .60, bloom: .16, sat: 1.10, con: 1.05, vig: .42, skZ: [.022, .030, .14], skH: [1.35, .56, .22], skK: [.9, .7, .5], skC: [1, .92, .82], skS: [.55, 0, .75, .0015], skM: [0, 0, 1, 0], far: 320, far3: [.62, .30, .27], farK: .013, focus: null, shX: 26, shY: 20, shZ: 17, air: .010 }, o);
export const PLACES = {};
const place = (id, f) => { PLACES[id] = f; };
// scattering: kinds is a list of [mesh, weight, size low, size high, tint]
function scatter(P, r, x0, x1, n, y0, y1, kinds, o = {}) { const tot = kinds.reduce((a, k) => a + k[1], 0); for (let i = 0; i < n; i++) { const x = r.range(x0, x1), y = y0 + (y1 - y0) * r() ** (o.pow || 1.6); let q = r() * tot, k = kinds[0]; for (const c of kinds) { q -= c[1]; if (q <= 0) { k = c; break; } } const z = P.Z(x, P.gz(x), y); if (z < -14 || (o.ok && !o.ok(x, y))) continue; if (abs(P.gz(x - .8) - P.gz(x + .8)) > 1) continue; const s = r.range(k[2], k[3]) * (1 + max(0, y - 8) * .02); P.put(k[0], x, y, z - .05 * s, s, r() * TAU, { tint: k[4] && k[4].map(c => c * r.range(.8, 1.15)), ...(k[5] || {}) }); } }
class Place {
  constructor(id, L) { this.id = id; this.m = new Mesh(); this.st = []; this.L = L; }
  put(n, x, y, z, s = 1, yaw = 0, o = null, sy = s, sz = s, pitch = 0, roll = 0) { this.st.push({ n, x, M: trs(x, y, z, yaw, pitch, roll, s, sy, sz), o, r: 6 + 12 * max(s, sz) }); }
  land(o) { const q = land(this.m, this.L.ground, o); this.gz = q.gz; this.Z = q.Z; }
  // dark shapes close to the lens
  near(r, x0, x1, step, kinds, o = {}) { for (let x = x0; x < x1; x += r.range(step * .6, step * 1.4)) { const k = r.pick(kinds), g = this.gz(x); if (g < -14) continue; this.put('z_' + k[0], x, r.range(-7.5, -4.5), g + r.range(-3.4, -2.2) + (k[4] || 0), r.range(k[1], k[2]), r() * TAU, { tint: (k[3] || [.05, .045, .07]), glow: .5 }); } }
}
// ---------------------------------------------------------------- 1. the salt plain at the edge of the city's shade
place('edge', L => {
  const P = new Place('edge', L), r = makeRng(11), SALT = [.80, .73, .66], RK = [.42, .30, .26]; P.land({ top: K.SALT, col: SALT, cut: [.50, .36, .30], wallc: [.52, .37, .31], amp: 1.1, rise: .05, farz: 1.5, far: 4 });
  scatter(P, r, -30, 228, 210, 2.4, 40, [['crystal', 5, .5, 1.5, [.86, .80, .74]], ['rock1', 2, .5, 1.6, RK], ['rock3', 2, .5, 1.5, RK], ['tuft', 3, .7, 1.4, [.36, .25, .18]]]); scatter(P, r, -30, 228, 60, 6, 40, [['rock2', 2, 1.2, 3.2, RK], ['pillar1', 1, .35, .8, RK]]); P.near(r, -30, 226, 17, [['rock2', 1.5, 2.6], ['crystal', 2, 3.2], ['tuft', 2.4, 3.6]]);
  for (let i = 0; i < 26; i++) P.put(i % 3 ? 'butte' : 'pillar1', -60 + i * 14 + r.range(-6, 6), r.range(70, 160), 0, r.range(.8, 2.6), r() * TAU, { tint: RK }, undefined, r.range(.6, 1.8));
  P.E = light(24, { fog: [.0040, -2, 8, .6], skM: [-.32, .30, .10, .42] }); P.dust = [1, .85, .6]; P.cam = { d: 30, h: 5.6 }; P.city = 1; return P;
});
// ---------------------------------------------------------------- 2. bones in the sand
place('ribs', L => {
  const P = new Place('ribs', L), r = makeRng(23), SAND = [.70, .46, .26], RK = [.40, .235, .165]; P.land({ top: K.SAND, col: SAND, cut: [.44, .255, .17], amp: 1.9, freq: .075, rise: .05, farz: 4, far: 10 });
  scatter(P, r, -18, 250, 120, 2.6, 36, [['rock1', 2, .5, 1.5, RK], ['rock3', 2, .5, 1.4, RK], ['tuft', 4, .7, 1.6, [.42, .27, .12]], ['spinebone', 1.4, .35, .8]]);
  // the skeleton: rows of ribs further back, following the ones that give shade
  for (let i = 0; i < 20; i++) { const x = 20 + i * 7.4; P.put('rib', x + r.range(-1, 1), r.range(8, 11), P.Z(x, 0, 9) - .6, 1.15, 0, null, 1.15, r.range(.8, 1.25), 0, r.range(-.12, .05)); if (i % 2) P.put('rib', x + 3, r.range(17, 22), P.Z(x, 0, 19) - 1, 1.5, PI, null, 1.5, r.range(1.2, 1.7), 0, r.range(-.15, .05)); if (i % 3 === 0) P.put('spinebone', x + 2, 13.5, P.Z(x, 0, 13.5) + .3, 1.7, r.range(-.3, .3)); } P.put('skull', 186, 12, P.Z(186, 0, 12) - .9, 1.35, -.5); P.put('skull', 74, 26, 1, 2.2, -2.5, null, 2.2, 2.2, .1); P.put('cart', 163.4, 3.9, .1, 1.1, .4); P.put('junk', 158.6, 3.6, .1, .9, .5);
  for (let i = 0; i < 22; i++) P.put(i % 3 ? 'butte' : 'pillar2', -50 + i * 16 + r.range(-7, 7), r.range(70, 170), 2, r.range(1, 3), r() * TAU, { tint: RK }, undefined, r.range(.8, 2.2)); P.near(r, -14, 250, 19, [['rock2', 1.5, 2.8], ['tuft', 2.4, 3.8], ['rib', .5, .7, [.10, .08, .07], -1.6]]);
  P.E = light(30, { key: [11.5, 8.4, 4.9], fogA: [.07, .08, .13], fogK: [2.8, 1.8, .85], skZ: [.075, .085, .30], skH: [1.30, .60, .34], far3: [.70, .36, .30], fog: [.0040, 0, 8, .6], sky: [.26, .40, .74], skM: [.35, .36, .06, .4] }); P.dust = [1, .74, .42]; P.cam = { d: 30, h: 5.8 }; return P;
});
// ---------------------------------------------------------------- 3. the garden that lives by night
place('garden', L => {
  const P = new Place('garden', L), r = makeRng(37), RK = [.11, .13, .19]; P.land({ top: K.LOAM, col: [.055, .125, .115], cut: [.13, .12, .16], wallc: [.13, .13, .17], pm: 1.4, amp: 1.3, rise: .06, farz: 6, far: 8 });
  scatter(P, r, -28, 248, 300, 2.3, 24, [['fern', 6, .8, 2.0], ['shroom', 3, .7, 1.7], ['rock1', 1.4, .5, 1.4, RK], ['tuft', 3, .8, 1.5, [.10, .22, .16]]], { pow: 1.8 }); for (let i = 0; i < 46; i++) { const x = -30 + i * 6.3 + r.range(-2, 2), y = r.range(9, 46); if (P.gz(x) < -14 && y < 20) continue; P.put(i % 3 ? 'stem' : 'trunk', x, y, P.Z(x, P.gz(x), y) - .5, r.range(.9, 1.5), r() * TAU, null, undefined, r.range(.9, 1.7)); }
  for (const x of [30, 41, 88, 92, 108, 127, 146, 158, 174, 184, 197, 212]) P.put('vine', x + r.range(-1, 1), r.range(5, 9), 38, 1.1, r() * TAU); P.near(r, -26, 248, 12, [['fernk', 2.2, 3.4, [.008, .03, .035], -1.2], ['fernk', 2.6, 3.8, [.02, .012, .04], -1.4]]); for (let i = 0; i < 16; i++) P.put('butte', -50 + i * 22, r.range(80, 150), 0, r.range(1.5, 3.4), r() * TAU, { tint: [.20, .20, .30] }, undefined, r.range(1.5, 3));
  P.E = light(48, { key: [9.5, 7.9, 4.4], sky: [.085, .19, .40], gnd: [.045, .085, .10], fill: [.04, .10, .17], rim: [.3, .75, .9], envS: [.12, .20, .36], fogA: [.008, .030, .060], fogK: [1.5, 1.5, .85], fog: [.0050, 2, 9, .5], exp: .80, skZ: [.006, .010, .040], skH: [.050, .15, .19], far3: [.026, .085, .130], farK: .030, skM: [-.2, .42, .09, .5], bloom: .2 }); P.glows = P.st.filter(q => q.n === 'shroom' && q.M[7] < 9).filter((q, i) => i % 2 === 0).map((q, i) => [q.x, q.M[7] - .6, q.M[11] + 1.0, ...(i % 3 ? [2.6, 11, 8.5] : [8.5, 3, 12]), 4.2]); P.dust = [.5, 1, .75]; P.cam = { d: 30, h: 6 }; P.dim = 9; return P;
});
// ---------------------------------------------------------------- 4. what is left of the water
place('cistern', L => {
  const P = new Place('cistern', L), r = makeRng(41), ST = [.36, .34, .31], RK = [.26, .25, .25]; const rows = [FRONT, -1.45, -.9, 0, .9, 2, 3.4, 5.2, 7.2]; P.land({ top: K.MASON, col: ST, cut: [.22, .19, .19], wall: K.MASON, wallc: ST, pm: 2.2, wpm: 2.2, amp: .12, rise: 0, rows, b0: 99, b1: 100 }); const m = P.m;
  m.quad([-26, 7.2, -26], [200, 7.2, -26], [200, 7.2, 31], [-26, 7.2, 31], ST, K.MASON, [[-26, -26], [200, -26], [200, 31], [-26, 31]], { pm: 3 });
  // columns and arches along the back wall
  for (let x = -20; x < 180; x += 10) { m.slab(x - 1.1, 5.2, -26, x + 1.1, 7.4, 13.2, [.40, .37, .33], K.MASON, { pm: 3 }); const n = 13; m.grid(n, 2, (i, j) => { const a = i / (n - 1) * PI, R = 3.9; return [x + 5 - cos(a) * R, j ? 5.4 : 7.2, 9.6 + sin(a) * R * .92]; }, [.42, .39, .34], K.MASON, { pm: 3, uv: (i, j) => [i * 1.0, j * 2] }); m.grid(n, 2, (i, j) => { const a = i / (n - 1) * PI, R = 3.9; return j ? [x + 5 - cos(a) * R, 5.4, 9.6 + sin(a) * R * .92] : [x + 5 - cos(a) * 3.9, 5.4, 16.9]; }, [.40, .37, .33], K.MASON, { pm: 3, uv: (i, j) => { const a = i / (n - 1) * PI; return [x + 5 - cos(a) * 3.9, j ? 9.6 + sin(a) * 3.6 : 16.9]; } }); }
  for (const b of L.boxes) { if (b.k === 'roof') m.slab(b.x0, FRONT, b.z0, b.x1, 7.4, b.z1, [.33, .31, .29], K.MASON, { pm: 3 }); else m.slab(b.x0, FRONT, max(b.z0, -2), b.x1, 7.2, b.z1, ST, K.MASON, { pm: 3 }); }
  // fallen stones below the holes, plants that lean into the light, and the sand that ran in
  for (const x of [6.5, 21.4, 39, 86.3, 101.8, 120.8, 136, 153.5, 169, 178.6]) { const z = P.gz(x + 1.6) < -9 ? P.gz(x - 4) : P.gz(x); for (let i = 0; i < 4; i++) P.put(r.pick(['rock1', 'rock3']), x + r.range(-2, 2), r.range(2.8, 6), z, r.range(.3, .8), r() * TAU, { tint: RK }); for (let i = 0; i < 3; i++) P.put('fern', x + r.range(-1.6, 1.6), r.range(2.2, 5), z, r.range(.6, 1.2), r() * TAU); P.put('vine', x + r.range(-.8, .8), r.range(3, 6), 18, .7, r() * TAU, null, .7, r.range(.18, .4)); }
  for (let i = 0; i < 26; i++) { const x = r.range(-2, 180); if (P.gz(x) < -9) continue; P.put(r.pick(['block', 'rock2', 'rock1']), x, r.range(3.4, 6), P.gz(x) - .2, r.range(.5, 1.1), r() * TAU, { tint: RK }, undefined, undefined, r.range(-.2, .2), r.range(-.2, .2)); } P.near(r, 0, 178, 21, [['block', 1.1, 1.8], ['rock2', 1.4, 2.2]]);
  P.E = light(80, { key: [15, 12.4, 8.2], sky: [.045, .070, .105], gnd: [.030, .035, .042], fill: [.030, .050, .075], fillD: N3([.3, -.8, .4]), rim: [.20, .32, .42], envK: [1, .9, .7], envS: [.06, .09, .13], envR: [.1, .1, .1], fogA: [.006, .012, .022], fogK: [4.2, 3.3, 1.9], fog: [.0055, 2, 40, .5], exp: .92, skZ: [.02, .03, .05], skH: [.02, .03, .05], far3: [.02, .03, .05], farK: 0, skS: [0, 0, 0, 0], bloom: .24, vig: .6 }); P.dust = [1, .9, .7]; P.cam = { d: 33, h: 5.6 }; P.indoor = 1; return P;
});
// ---------------------------------------------------------------- 5. furnaces, and the sea of glass behind them
place('glass', L => {
  const P = new Place('glass', L), r = makeRng(53), GR = [.075, .095, .10], RK = [.20, .13, .12]; P.land({ top: K.FUSED, col: GR, cut: [.20, .12, .11], wallc: [.22, .135, .12], pm: .7, amp: .8, rise: .03, farz: 2, far: 5 }); const m = P.m, ok = (x, y) => !(x > 176 && x < 330), G1 = [.10, .30, .26], G2 = [.34, .16, .06];
  for (const b of L.boxes) if (b.k === 'deck') { m.slab(b.x0, -1.5, b.z0 + .02, b.x1, 5, b.z1, [.19, .17, .17], K.HULL, { top: K.PLATE, topc: [.22, .20, .19] }); for (let x = b.x0 + 2; x < b.x1; x += 6) P.put('girder', x + 1, -1.2, b.z0 - 1.2, 1); }
  for (const [x, y, s] of [[22, 11, 1.5], [56, 13, 1.8], [84, 14, 1.6], [126, 12, 1.5], [152, 15, 1.9]]) P.put('chimney', x, y, P.Z(x, P.gz(x), y) - .5, s, 0, null, s, s * 1.15); scatter(P, r, -28, 175, 120, 2.6, 36, [['shard', 4, .5, 1.3, G1], ['shard', 2, .5, 1.1, G2], ['rock1', 2, .5, 1.3, RK], ['junk', .8, .6, .9]]); scatter(P, r, 331, 398, 50, 2.6, 36, [['shard', 4, .6, 1.8, G1], ['rock2', 2, .7, 2, RK]]);
  for (let i = 0; i < 60; i++) { const x = -40 + i * 7.6 + r.range(-3, 3), y = r.range(ok(x) ? 40 : 14, 130); P.put('spire', x, y, x > 170 && x < 335 ? -48 : -6, r.range(.6, 1.5), r() * TAU, { tint: r() < .2 ? G2 : G1.map(c => c * r.range(.6, 1.2)) }, undefined, r.range(.7, 1.9)); } for (let i = 0; i < 46; i++) { const y = 19 + 80 * r() ** 1.5, k = r.range(1.0, 1.7) * (1 + y * .008); P.put('spire', 172 + i * 3.7 + r.range(-3, 3), y, -46, k, r() * TAU, { tint: r() < .18 ? [.42, .20, .07] : [.10, .34, .30].map(c => c * r.range(.6, 1.3)) }, undefined, r.range(.7, 1.75) + y * .008); } P.near(r, -26, 172, 18, [['shard', 1.5, 2.3, [.03, .055, .06], -1.6], ['rock2', 1.4, 2.4]]);
  P.lamps = [[24, 9, 5], [56, 10, 5], [86, 10, 14], [126, 9, 8], [152, 11, 9]]; P.E = light(64, { key: [11, 8, 5], sky: [.36, .34, .56], gnd: [.42, .20, .12], fill: [.20, .11, .10], rim: [.75, .5, .45], fogA: [.08, .045, .08], fogK: [2.6, 1.5, .72], fog: [.0042, 0, 11, .6], skZ: [.075, .022, .085], skH: [1.30, .42, .13], far3: [.46, .17, .17], skM: [.1, .34, .12, .45], envK: [4, 3.2, 2], envS: [.55, .5, .8], envR: [1.2, .5, .2] }); P.dust = [1, .6, .3]; P.cam = { d: 31, h: 5.8 }; return P;
});
// ---------------------------------------------------------------- 6. the city, with the sun straight above it
place('noon', L => {
  const P = new Place('noon', L), r = makeRng(67), SALT = [.84, .74, .60], RK = [.44, .30, .22]; P.land({ top: K.SALT, col: SALT, cut: [.52, .36, .26], amp: 1.0, rise: .045, farz: 2, far: 4 }); const m = P.m, HU = [.20, .165, .16];
  scatter(P, r, -28, 298, 150, 2.6, 36, [['crystal', 4, .5, 1.4, [.9, .8, .68]], ['rock1', 2, .5, 1.5, RK], ['tuft', 2, .7, 1.2, [.38, .26, .16]]], { ok: (x, y) => x < 58 || y > 30 }); const pl = (b, y0, y1, c = HU, k = K.HULL, o = {}) => m.slab(b.x0, y0, b.z0, b.x1, y1, b.z1, c, k, o);
  for (const b of L.boxes) { if (b.k === 'hull' && b.z0 > 5) pl(b, -1.6, 24); else if (b.k === 'hull') pl(b, b.x0 > 150 ? -1.6 : -1.2, 24); else if (b.k === 'deck') { pl(b, -1.5, b.x0 < 120 ? 24 : 3, [.26, .16, .10], K.HULL, { top: K.PLANK, topc: [.27, .165, .095] }); } else if (b.k === 'yard') { m.slab(b.x0, -.3, b.z0, b.x1, .9, b.z1, [.24, .14, .08], K.PLANK); } }
  // under the hull: wheels, girders, pipes
  for (let i = 0; i < 4; i++) P.put('wheel', -34 + i * 15, 12, 6.6, .95, 0, null, .95, .95, i * .7); for (const x of [68, 84]) P.put('wheel', x, 13, 6.8, .95, 0, null, .95, .95, x); for (let x = 60; x < 96; x += 4) P.put('girder', x + 2, 1.5, 12.8, 1); for (let x = -38; x < 12; x += 4) P.put('girder', x + 2, 1.5, 12.8, 1);
  // streets on the deck
  for (let i = 0; i < 7; i++) P.put(i % 2 ? 'row1' : 'row2', 104 + i * 13.5, 9.5 + (i % 3), 19, 1.0, 0); for (let i = 0; i < 8; i++) P.put(i % 2 ? 'row2' : 'row1', 98 + i * 13, 17 + (i % 2) * 2, 19, 1.35, 0); for (let x = 102; x < 184; x += 4) if (!(x > 162 && x < 170)) P.put('rail', x, 4.6, 19, 1); for (let x = 101; x < 186; x += 12) P.put('lantern', x, 4.6, 22.4, 1.2); for (let z = 19; z < 70; z += 10) P.put('mastp', 183, 1.4, z, 1.6); P.put('mastp', 132, 14, 19, 1.4); P.put('mastp', 132, 14, 33, 1.4); for (const [x, z] of [[170, 19]]) for (let k = 0; k < 2; k++) m.slab(x - 3.6 + k * 6.6, 1.5, z, x - 3 + k * 6.6, 2.1, z + 5.6, [.24, .14, .08], K.PLANK);
  for (const x of [107, 119.5, 123.8, 143, 147.4, 160.5, 178]) P.put('hide', x, 3.4, 19, .95, r.range(-.25, .25)); P.near(r, -26, 60, 18, [['rock2', 1.5, 2.6], ['crystal', 2, 3]]); for (let i = 0; i < 18; i++) P.put('butte', -60 + i * 22, r.range(90, 170), 0, r.range(1, 2.6), r() * TAU, { tint: RK });
  P.E = light(90, { key: [12.5, 10.4, 7.2], L: N3([.001, -.17, 1]), sky: [.34, .40, .74], gnd: [.50, .36, .28], fill: [.16, .16, .26], fogA: [.07, .09, .16], fogK: [1.1, 1.1, 1.0], fog: [.0030, 0, 24, .5], skZ: [.01, .20, .62], skH: [1.15, 1.02, .80], far3: [.74, .66, .64], farK: .010, skS: [.25, 0, .75, .0015] }); P.dust = [1, .9, .7]; P.cam = { d: 32, h: 5.8 }; return P;
});
void mulT;
