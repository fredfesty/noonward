// Shared pieces for figures with a skeleton. Bind pose from src/view/rig.js: facing +x, left is +y.
import { Model, M, tint, union, sunion, sub, inter, box, cbox, cyl, cap, sphere, ellipsoid, torus, extrudeX, extrudeY, lathe, tube, move, rot, at, rep, mirX, mirY, polar, field, disp, noise3, grow, shell, stretch } from './_kit.mjs';
import { RIGS, bind } from '../../src/view/rig.js';
const { sin, cos, abs, sqrt, PI, max, min } = Math, DEG = 180 / PI, R0 = .023, opt = (res = R0, e = {}) => Object.assign({ res, ao: .9, dirt: .18, wear: .10, tex: 1.6, err: .30, aoMin: .12 }, e);
const C1 = { c: [.92, .92, .92], m: 0, r: .82, l: 2, k: 8, v: .06 }, C2 = { ...C1, k: 9 }, L1 = { c: [.9, .9, .9], m: 0, r: .5, l: 5, k: 8, v: .08 }, L2 = { ...L1, k: 9 }, SK = c => ({ c, m: 0, r: .52, l: 7, k: 1, v: .05 }), CL = c => ({ c, m: 0, r: .85, l: 2, v: .08 }), LE = c => ({ c, m: 0, r: .5, l: 5, v: .14 }), HA = c => ({ c, m: 0, r: .62, l: 2, v: .12 }), EY = { ...M.eye, r: .15 };
// elliptical cone between two heights, for coats, skirts and aprons
const cone = (x0, z0, rx0, ry0, x1, z1, rx1, ry1, r = .05) => field((x, y, z) => { const t = min(1, max(0, (z - z0) / (z1 - z0))), rx = rx0 + (rx1 - rx0) * t, ry = ry0 + (ry1 - ry0) * t, cx = x0 + (x1 - x0) * t, q = (sqrt(((x - cx) / rx) ** 2 + (y / ry) ** 2) - 1) * min(rx, ry), h = max(z0 - z, z - z1); const a = max(q + r, 0), b = max(h + r, 0); return sqrt(a * a + b * b) + min(max(q + r, h + r), 0) - r; }, [min(x0 - rx0, x1 - rx1), -max(ry0, ry1), z0, max(x0 + rx0, x1 + rx1), max(ry0, ry1), z1], .006);
const front = (n, x) => inter(n, box(x + 5, 0, 0, 5, 5, 9)); // the half of a shape in front of x
// place a shape modelled for a hanging left arm (joint at the origin, -z along the limb, +x forward) at joint i of the bind pose
const onto = (g, i, n) => { const B = bind(g)[i], a = i >= 3 && i < 9 ? g.A : i >= 9 && i < 11 ? g.L : 0; return move(rot(n, a * DEG, 0, 0), B[3], B[7], B[11]); };
const both = n => mirY(n);
function fist(g, s, mat, m, o = {}) { const f = k => m.add(both(onto(g, 5, k)), mat, .03); f(box(.0, 0, -.13 * s, .13 * s, .095 * s, .13 * s, .06 * s)); for (let i = 0; i < 4; i++) f(cap((-.10 + i * .066) * s, .03 * s, -.225 * s, (-.10 + i * .066) * s, -.075 * s, -.20 * s, .046 * s, .042 * s)); f(cap(.10 * s, -.03 * s, -.06 * s, .08 * s, -.105 * s, -.17 * s, .048 * s, .040 * s)); if (o.cuff) m.add(both(onto(g, 5, cyl(0, 0, .02, 'z', .135 * s, .06 * s, .03))), o.cuff, .02); }
// o: skin, top, sl (sleeve length 0..2), trou, boot, glove, ua, fa, th, sn (thickness)
function limbs(m, g, o) {
  const [a, b, c, t, k, n] = [o.ua || .16, o.el || .125, o.wr || .11, o.th || .20, o.kn || .155, o.sn || .13], S = o.skin, sl = o.sl ?? 1, h = g.hand || 1, A = i => n2 => both(onto(g, i, n2));
  m.add(A(3)(sunion(.10, cap(0, 0, 0, 0, 0, -g.ua, a, b), sphere(.0, .02, -.02, a * 1.18), ellipsoid(.03, 0, -g.ua * .48, a * 1.05, a, g.ua * .30))), sl > 0 ? o.top : S, o.jk ?? .10); if (sl > 0 && sl < 1) { m.paint(both(onto(g, 3, box(0, 0, -g.ua, 1, 1, g.ua * (1 - sl)))), S); m.add(A(3)(cyl(0, 0, -g.ua * sl, 'z', a * 1.14, .05, .04)), o.top, .02); }
  m.add(A(4)(sunion(.08, cap(0, 0, 0, 0, 0, -g.fa, b, c), ellipsoid(0, .01, -g.fa * .30, b * 1.18, b * 1.12, g.fa * .32))), sl > 1 ? o.top : S, .05); if (o.roll) m.add(A(4)(cyl(0, 0, -.04, 'z', b * 1.28, .07, .05)), o.top, .02); if (sl > 1) m.add(A(4)(cyl(0, 0, -g.fa + .06, 'z', c * 1.3, .06, .03)), o.cuff || o.top, .02);
  fist(g, h, o.glove || S, m, { cuff: o.gcuff });
  m.add(both(onto(g, 9, cap(0, 0, 0, 0, 0, -g.th, t, k))), o.trou, .10); m.add(both(onto(g, 10, sunion(.08, cap(0, 0, 0, 0, 0, -g.sn + .06, k, n), ellipsoid(-.04, 0, -g.sn * .32, k * 1.02, k * .98, g.sn * .3)))), o.trou, .06);
  const f = (o.foot || 1), B = bind(g)[11], bt = q => m.add(both(move(q, B[3], B[7], 0)), o.boot, .04); bt(sunion(.08, ellipsoid(.16 * f, 0, .115 * f, .25 * f, .135 * f, .115 * f), box(-.03 * f, 0, .11 * f, .15 * f, .12 * f, .11 * f, .06), cap(0, 0, .12, 0, 0, o.shaft || .34, .125 * f, n * 1.25))); m.add(both(move(box(.08 * f, 0, .035, .32 * f, .135 * f, .035, .03), B[3], B[7], 0)), o.sole || M.rubber); if (o.bcuff) m.add(both(move(cyl(0, 0, o.shaft || .34, 'z', n * 1.42, .05, .03), B[3], B[7], 0)), o.bcuff, .02);
}
function torso(m, g, o) { const w = g.sw, d = o.d || .27; m.add(sunion(.16, ellipsoid(.02, 0, g.sh - .16, d * 1.02, w * .92, .34), ellipsoid(.0, 0, (g.sp + g.sh) / 2 - .05, d * .92, w * .74, (g.sh - g.sp) * .55), ellipsoid(0, 0, g.hip + .06, d * .92, g.hw + .17, .24), both(sphere(0, w * .82, g.sh, .17))), o.top, .06); if (o.belly) m.add(ellipsoid(o.belly[0], 0, o.belly[1], o.belly[2], o.belly[3], o.belly[4]), o.top, .14); m.add(ellipsoid(-.01, 0, g.hip - .03, d * .98, g.hw + .19, .22), o.trou, .05); m.add(cap(g.nx * .5, 0, g.sh, g.nx, 0, g.nk + .14, o.nr || .15, (o.nr || .15) * .92), o.skin, .06); }
// head of radius about .32 s, centre c. Options change its character
function head(m, g, o) {
  const s = o.s || 1, S = o.skin, x = g.nx + .03, z = g.nk + .34 * s, E = (a, b, c, d, e, f) => ellipsoid(x + a * s, b * s, z + c * s, d * s, e * s, f * s), K = (a, b, c, d, e, f, r, q = r) => cap(x + a * s, b * s, z + c * s, x + d * s, e * s, z + f * s, r * s, q * s), jw = o.jaw || 1, H = o.hair || [.1, .06, .03];
  m.add(sunion(.12 * s, E(-.02, 0, .06, .30, .26 * (o.wd || 1), .31), E(.06, 0, -.17, .20, .19 * jw, .17), E(.13, 0, -.27, .11, .11 * jw, .08)), S, .05); m.add(both(E(-.02, .265 * (o.wd || 1), -.01, .055, .035, .085)), S, .03); m.add(both(E(.17, .15, -.09, .07, .07, .06)), tint(S, S.c.map((v, i) => v * [1.1, .82, .8][i])), .07);
  const ns = o.nose || [.38, .045, .06]; m.add(sunion(.05, K(.27, 0, .05, ns[0], 0, -.08, ns[1], ns[2]), both(E(ns[0] - .05, .045, -.09, .035, .03, .03))), tint(S, S.c.map((v, i) => v * [1.12, .86, .84][i])), .04);
  if (!o.noeyes) { const ey = o.eye || .066, ex = .255, yy = .112; m.add(both(E(ex - .02, yy, .035, ey, ey, ey)), EY); m.paint(both(E(ex - .02 + ey * .95, yy - .012, .03, ey * .55, ey * .55, ey * .58)), tint(M.lens, o.iris || [.10, .05, .02], { r: .1 })); m.paint(both(E(ex - .02 + ey * 1.0, yy - .012, .03, ey * .42, ey * .30, ey * .32)), M.lens); const lid = o.lid ?? .35; m.add(both(at(inter(sphere(0, 0, 0, (ey + .014) * s), box(0, 0, .5 * s, 1, 1, .5 * s - (ey * (.62 - lid)) * s)), x + (ex - .02) * s, yy * s, z + .035 * s, o.scowl ?? -16, -12, 0)), tint(S, S.c.map(v => v * .82)), .012); }
  const by = o.brow ?? .12, bt = o.browR || .026; m.add(both(K(.285, .045, by - (o.ang ?? .03), .245, .19, by + .02, bt, bt * .7)), HA(H), .02);
  if (o.mouth !== 0) m.paint(E(.30, 0, -.185 + (o.smile || 0), .06, .085, .013), tint(M.lens, [.10, .02, .02], { r: .6 })), m.add(E(.245, 0, -.215, .04, .07, .022), tint(S, S.c.map((v, i) => v * [1.05, .62, .62][i])), .03);
  if (o.mo) m.add(sunion(.05, both(K(.32, .02, -.135, .27, .15 * o.mo, -.17, .042 * o.mo, .022)), both(K(.27, .15 * o.mo, -.17, .24, .20 * o.mo, -.13, .022, .012))), HA(H), .02);
  if (o.beard) m.add(disp(sunion(.08, E(.10, 0, -.27, .20, .20, .16 * o.beard), both(E(.06, .20, -.12, .11, .07, .16)), E(.17, 0, -.34, .11, .12, .13 * o.beard)), (a, b, c) => noise3(a * 14, b * 14, c * 9), .02), HA(H), .03);
  return { x, z, E, K, s, H };
}
const cap0 = (h, z, r, mat, m) => m.add(inter(h.E(-.02, 0, .08, r, r * .9, .30), box(h.x, 0, h.z + (z + 1) * h.s, 2, 2, 1 * h.s)), mat);
const buttons = (m, xs, zs, r, mat, y = 0) => { for (let i = 0; i < zs.length; i++) m.add(sphere(xs[i] ?? xs[0], y, zs[i], r), mat); };

export { opt, C1, C2, L1, L2, SK, CL, LE, HA, EY, cone, front, onto, both, fist, limbs, torso, head, RIGS, bind };
