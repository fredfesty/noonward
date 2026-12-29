// Tamsin, who mends the sail, and the gleaners in their armour of glass.
import { Model, M, tint, union, sunion, sub, inter, box, cbox, cyl, cap, sphere, ellipsoid, torus, tube, move, at, mirY, disp, noise3, grow, shell, stretch, rep, polar, lathe } from './_kit.mjs';
import { opt, SK, CL, LE, HA, cone, front, onto, both, limbs, torso, head, RIGS } from './_body.mjs';
const C1 = { c: [.92, .92, .92], m: 0, r: .82, l: 2, k: 8, v: .06 }, C2 = { ...C1, k: 9 };
const PLUM = CL([.105, .062, .135]), PLUM2 = CL([.070, .045, .095]), SAND = CL([.60, .50, .36]), RED = CL([.80, .085, .022]), HIDE = LE([.24, .115, .045]), DARK = LE([.060, .040, .038]);
const GL = { c: [.42, .72, .70], m: .15, r: .09, l: 7, v: .05 }, GL2 = { c: [.16, .34, .36], m: .3, r: .12, l: 7, v: .05 }, SHROUD = CL([.055, .066, .085]), MIR = { c: [.92, .94, .96], m: 1, r: .06, l: 7, v: 0 }, GOLD = { c: [.80, .50, .16], m: 1, r: .28, l: 7, v: .08 };
export const models = {
  c_tam: () => {
    const g = RIGS.tam, m = new Model('c_tam', opt(.021)), S = SK([.46, .245, .145]);
    limbs(m, g, { skin: S, top: PLUM, sl: 1.5, cuff: SAND, trou: PLUM2, boot: HIDE, bcuff: SAND, shaft: .44, ua: .118, el: .095, wr: .085, th: .155, kn: .122, sn: .100, foot: .86 });
    torso(m, g, { skin: S, top: PLUM, trou: PLUM2, d: .205, nr: .095 });
    // short wrapped coat, crossed in front, with a pale hem
    m.add(cone(.0, 1.12, .28, .335, .0, 1.80, .205, .235, .05), PLUM, .06); m.paint(cone(.0, 1.06, .4, .5, .0, 1.175, .4, .5, .01), SAND); m.cut(at(box(0, 0, 0, .3, .055, .30, .02), .30, .02, 1.28, 0, 0, 0)); m.add(tube([[.20, .20, 2.36, .030], [.27, .03, 2.12, .030], [.23, -.17, 1.84, .030]], 6), SAND, .02);
    // vermilion sash, needle case, spool of sail thread on the back
    m.add(stretch(cyl(0, 0, 1.73, 'z', .245, .08, .04), .95, 1.12, 1), RED, .02); m.add(sunion(.03, cap(.16, .24, 1.66, .20, .30, 1.30, .052, .035)), RED, .02); m.add(cap(.05, -.33, 1.64, .02, -.36, 1.28, .050, .045), HIDE); m.add(cyl(.05, -.33, 1.66, 'z', .058, .03, .01), M.brass);
    m.add(cyl(-.30, 0, 2.02, 'y', .155, .15, .03), SAND, .01); m.add(both(cyl(-.30, .17, 2.02, 'y', .19, .022, .01)), M.woodL); m.add(tube([[-.20, .17, 2.40, .024], [.10, .21, 2.44, .024], [.24, .12, 2.10, .024], [.20, -.02, 1.80, .024]], 5), HIDE);
    // the scarf: a thick roll round the neck and one long end that flies
    m.add(disp(sunion(.05, at(torus(0, 0, 0, 'z', .165, .085), .015, 0, 2.52, 0, -10, 0), at(torus(0, 0, 0, 'z', .15, .07), .03, 0, 2.60, 0, -14, 6)), (x, y, z) => noise3(x * 9, y * 9, z * 14), .012), RED, .02);
    m.add(sunion(.04, cap(-.13, .02, 2.52, -.25, .02, 2.44, .06, .055), torus(-.2, .02, 2.47, 'x', .05, .035)), RED, .03); // the loose end is real cloth, made in src/view/cloth.js
    const h = head(m, g, { s: .84, skin: S, hair: [.045, .022, .016], iris: [.10, .05, .02], jaw: .82, nose: [.355, .034, .046], lid: .30, ang: .015, browR: .022, smile: .003 });
    // cropped dark hair under a pale head wrap with goggles pushed up
    m.add(sunion(.05, h.E(-.09, 0, .03, .275, .285, .29), both(h.K(.10, .235, .08, .03, .265, -.14, .045, .03)), h.K(.235, .12, .20, .255, -.08, .22, .055, .05)), HA([.045, .022, .016]), .02);
    m.add(inter(h.E(-.05, 0, .10, .33, .31, .31), at(box(0, 0, .5, 1, 1, .5), h.x, 0, h.z + .13, 0, -12, 0)), SAND); m.add(h.K(-.30, 0, .10, -.42, .05, -.06, .075, .05), SAND, .04);
    m.add(both(at(cyl(0, 0, 0, 'x', .078, .035, .012), h.x + .255, .10, h.z + .235, 0, -18, 0)), M.brass); m.add(both(at(cyl(0, 0, 0, 'x', .058, .042, .01), h.x + .262, .10, h.z + .237, 0, -18, 0)), { c: [.02, .05, .06], m: 0, r: .06, l: 7, v: 0 }); return m;
  },
  // people of the city: long coats, wide hats that never needed to be wide
  c_folk: () => {
    const g = RIGS.folk, m = new Model('c_folk', opt(.027)), S = SK([.40, .22, .14]); limbs(m, g, { skin: S, top: C1, sl: 1.8, cuff: C2, trou: C2, boot: DARK, shaft: .4, ua: .13, el: .11, wr: .095, th: .16, kn: .13, sn: .105, foot: .88 }); torso(m, g, { skin: S, top: C1, trou: C2, d: .22, nr: .1 }); m.add(cone(0, .55, .36, .42, 0, 1.86, .22, .26, .05), C1, .05); m.paint(cone(0, .5, .6, .6, 0, .68, .6, .6, .01), C2); m.add(stretch(cyl(0, 0, 1.70, 'z', .27, .06, .03), .95, 1.12, 1), C2, .02); m.add(cone(0, 2.10, .33, .47, 0, 2.52, .15, .17, .05), C2, .05);
    const h = head(m, g, { s: .84, skin: S, hair: [.08, .05, .04], iris: [.10, .05, .02], jaw: .9, lid: .3 }); m.add(sunion(.04, h.E(-.08, 0, .06, .28, .29, .30), h.K(-.24, 0, -.1, -.28, 0, -.36, .1, .06)), HA([.08, .05, .04]), .02); m.add(union(cyl(h.x - .02, 0, h.z + .19, 'z', .44, .022, .015), cyl(h.x - .02, 0, h.z + .30, 'z', .22, .11, .06)), C2, .02); return m;
  },
  // three times as patient as anything alive: stilts, a shroud, plates of sun-glass and a mirror where the face should be
  c_glean: () => {
    const g = RIGS.glean, m = new Model('c_glean', opt(.034)), S = SHROUD;
    limbs(m, g, { skin: S, top: S, sl: 2, trou: S, boot: GL2, ua: .115, el: .085, wr: .08, th: .15, kn: .10, sn: .078, foot: .95, shaft: .5, glove: LE([.10, .08, .07]) });
    torso(m, g, { skin: S, top: S, trou: S, d: .27, nr: .10 }); m.add(cone(-.02, 1.45, .42, .46, .0, 3.2, .26, .32, .06), S, .06); m.add(disp(cone(.0, 3.35, .44, .66, .0, 4.12, .20, .26, .08), (x, y, z) => noise3(x * 5, y * 5, z * 3), .03), S, .05);
    // plates
    const pl = (x, y, z, a, b, w, h2) => m.add(at(cbox(0, 0, 0, .030, w, h2, .02), x, y, z, 0, a, b), GL); pl(.42, 0, 3.72, 12, 0, .26, .30); pl(.36, 0, 3.12, -6, 0, .22, .28); pl(-.42, .17, 3.66, -14, 8, .20, .36); pl(-.42, -.17, 3.66, -14, -8, .20, .36);
    m.add(both(at(cbox(0, 0, 0, .16, .035, .30, .02), .02, .62, 3.92, 30, 0, 0)), GL); m.add(both(at(cbox(0, 0, 0, .12, .03, .22, .02), .02, .73, 3.60, 24, 0, 0)), GL); m.add(both(onto(g, 9, box(.14, 0, -.55, .025, .11, .36, .02))), GL); m.add(both(onto(g, 10, box(.11, 0, -.45, .022, .09, .40, .02))), GL); m.add(both(onto(g, 4, box(0, .10, -.42, .09, .022, .32, .02))), GL);
    m.add(tube([[.30, .30, 3.98, .018], [.44, 0, 3.90, .018], [.30, -.30, 3.98, .018]], 5), GOLD); m.add(union(...[-.2, -.1, 0, .1, .2].map((y, i) => at(cbox(0, 0, -.08, .012, .028, .10 + .03 * (i % 2), .008), .43 - Math.abs(y) * .3, y, 3.82, 0, 8, 0))), GL2);
    // hood and mirror
    const z = g.nk + .30; m.add(sub(sunion(.1, ellipsoid(-.04, 0, z + .08, .34, .33, .40), cap(-.10, 0, z - .15, -.02, 0, z - .40, .26, .20)), at(cyl(0, 0, 0, 'x', .27, .22), .26, 0, z + .06)), S, .04); m.add(cyl(.20, 0, z + .06, 'x', .265, .035, .015), GOLD); m.add(cyl(.215, 0, z + .06, 'x', .235, .04, .01), MIR);
    m.add(both(tube([[-.05, .16, z + .42, .022], [-.12, .30, z + .72, .016], [-.05, .36, z + .98, .010]], 5)), GL2, .02); return m;
  },
};
