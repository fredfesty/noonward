// The six stretches of the journey. Plain shapes and numbers; how they look is decided in src/view/places.js.
// sun: height of the sun in degrees. Shade falls to the left, and gets shorter from one chapter to the next.
const B = (x0, z0, x1, z1, k, o = {}) => ({ x0, z0, x1, z1, k, ...o });
// something tall that throws shade but stands behind the path
const S = (x, h, k = 'rib', z = 0, w = .7) => B(x - w, z, x, z + h, k, { solid: false });
const lever = (x, z, to, o = {}) => ({ type: 'lever', x, z, use: 1, to, ...o });
export const ORDER = ['edge', 'ribs', 'garden', 'cistern', 'glass', 'noon'];
export const NAMES = { edge: 'The Shade Leaves', ribs: 'The Ribs', garden: 'The Night Garden', cistern: 'The Cistern', glass: 'The Glassworks', noon: 'Noon' };
export const CHAPTERS = {
  // the city rolls on and takes its shade with it
  edge: () => ({
    sun: 24, start: [3, 0], pit: -24, veil: { x: -10, v: 6.6, go: 4 }, end: 999,
    ground: [[-60, 0], [24, 0], [24.1, 1.9], [36, 1.9], [36.1, -30], [40.9, -30], [41, 1.9], [58, 1.9], [64, 0], [84, 0], [84.1, 4], [99, 4], [99.1, -30], [104.4, -30], [104.5, 3], [126, 3], [126.1, -7], [150, -7], [150.1, 3], [230, 3]],
    boxes: [B(48, 1.9, 50.2, 3.5, 'junk'), B(71, 0, 73.4, 2.0, 'junk'), B(114, 3, 116.4, 4.8, 'junk'), B(130.5, 1.2, 151, 3.4, 'roof', { nograb: 1 })],
    cps: [{ x: 41.5, prep: (W, s) => { s.edge = 31; s.flags.veil = 1; } }, { x: 85, prep: (W, s) => { s.edge = 75; s.flags.veil = 1; } }],
    triggers: [{ id: 'fell', x: 126.2, z1: -6.5, ground: 1, run: W => W.say('film', { k: 'left' }) }],
  }),
  // bones of something enormous, and what sleeps under them
  ribs: () => ({
    sun: 30, start: [2, -9], pit: -20, end: 221,
    ground: [[-20, -9], [10, -9], [10.1, -6], [14, -6], [14.1, -2.2], [18, -2.2], [18.1, 0], [88, 0], [88.1, -3.4], [91.3, -3.4], [91.4, 0], [260, 0]],
    boxes: [B(-22, -9, -3, 14, 'rock'), S(30, 9.5), S(43, 6.6), S(57, 6.4), S(101, 7.4), B(112, 0, 113.4, 2.0, 'stone'), B(119, 0, 120.4, 2.1, 'stone'), S(131, 7.4), S(143, 6.8), S(161, 8.5, 'wreck'), S(222, 10, 'arch', 0, 3)],
    movers: [{ id: 'cloth', a: [120.5, 9, 137, 9.25], b: [137, 9, 137, 9.25], spd: .9, solid: false, look: 'cloth' }, { id: 'mast', a: [153.2, .7, 156.6, 1.3], b: [153.2, 5.2, 156.6, 5.8], spd: .7, nograb: 1, shade: false, look: 'mast' }],
    things: [{ type: 'crate', id: 'crate', x: 63.5, z: 0, w: 3, h: 3.4 }, lever(98.4, 0, ['cloth'], { once: true, look: 'cord' }), { type: 'stalker', id: 'st1', x: 114.6, hx: 114.6, x0: 104, x1: 121.5, z: 0, face: -1, st: 'wait' }, lever(152.2, 0, ['mast'], { once: true, look: 'winch', flag: 'freed' })],
    pell: { on: true, x: 155, z: 0, st: 'wait', hold: .12, face: -1 },
    cps: [{ x: 22 }, { x: 55 }, { x: 95, prep: (W, s) => { const c = s.o.find(o => o.id === 'crate'); c.x = 89.7; c.z = -3.4; } }, { x: 125, prep: (W, s) => { const c = s.o.find(o => o.id === 'crate'); c.x = 89.7; c.z = -3.4; W.get('cloth').on = true; W.get('cloth').k = 1; W.get('st1').st = 'gone'; s.o[1].used = true; } }, { x: 157.5, if: 1, prep: (W, s) => { const c = s.o.find(o => o.id === 'crate'); c.x = 89.7; c.z = -3.4; W.get('mast').on = true; W.get('mast').k = 1; W.get('cloth').k = 1; W.get('st1').st = 'gone'; s.o[1].used = s.o[3].used = true; s.p.st = 'follow'; s.fired.meet = 1; } }],
    triggers: [{ id: 'meet', x: 148, late: 1, if: (W, s) => s.flags.freed && W.get('mast').k >= 1, run: W => W.say('film', { k: 'meet' }) }, { id: 'gate', x: 158.5, late: 1, run: () => { } }],
  }),
  // flowers that only open in the dark
  garden: () => ({
    sun: 48, hides: [[117.6, 121.4], [135.4, 139.4]], start: [4, 0], pit: -20, end: 214, pell: { on: true },
    ground: [[-30, 0], [27, 0], [27.1, 9], [46, 9], [46.1, -26], [83, -26], [83.1, 9], [96, 9], [106, 5], [170, 5], [170.1, 13.5], [188, 13.5], [194, 11], [250, 11]],
    boxes: [S(14, 14, 'arch', 0, 3), B(20.6, 0, 22.6, 1.7, 'stone'), S(32.6, 7, 'stem', 9), S(45.6, 7, 'stem', 9), S(94.5, 7, 'stem', 9), S(113, 7.5, 'stem', 5), S(122, 7.5, 'stem', 5), S(131, 7.5, 'stem', 5), S(140, 7.5, 'stem', 5), S(152, 8.5, 'stem', 5), B(164.6, 5, 166.8, 6.7, 'stone'), S(169.5, 11, 'stem', 5), S(178.6, 7, 'stem', 13.5), S(188, 8, 'stem', 13.5), S(207, 8, 'stem', 11), S(219, 12, 'arch', 11, 3)],
    movers: [{ id: 'leaf', a: [44, 22.5, 60, 22.9], b: [80, 22.5, 96, 22.9], auto: 20, duty: .5, ramp: .42, solid: false, look: 'leaf' }],
    things: [{ type: 'bloom', x: 50, z: 8.6, w: 1.5 }, { type: 'bloom', x: 56, z: 9.4, w: 1.5 }, { type: 'bloom', x: 62, z: 8.8, w: 1.5 }, { type: 'bloom', x: 68, z: 9.6, w: 1.5 }, { type: 'bloom', x: 74, z: 8.8, w: 1.5 }, { type: 'bloom', x: 79.5, z: 9.2, w: 1.5 },
      { type: 'gleaner', id: 'g1', x: 136, x0: 116, x1: 144, z: 5, face: -1, st: 'walk', spd: 3.0 }, { type: 'pod', id: 'pod', x: 160, z: 12.5 }, { type: 'gleaner', id: 'g2', x: 162, x0: 157.5, x1: 163.5, z: 5, face: 1, st: 'walk', spd: 1.7, pause: 1.6, R: 11 }, lever(150.6, 5, ['pod'], { once: true, look: 'cord' })],
    cps: [{ x: 8 }, { x: 40, z: 8 }, { x: 89.5, z: 8 }, { x: 149, z: 4 }, { x: 182, z: 12 }],
    triggers: [{ id: 'g1look', x: 104, run: W => W.say('film', { k: 'harvest' }) }],
  }),
  // under the ground the light is the friend
  cistern: () => ({
    sun: 80, start: [7, 0], pit: -24, mites: true, end: 999, pell: { on: false },
    ground: [[-20, 0], [24, 0], [24.1, 3.6], [30, 3.6], [30.1, 0], [122, 0], [122.1, -26], [127, -26], [127.1, 0], [145, 0], [145.1, 3.8], [172, 3.8], [230, 3.8]],
    boxes: [B(-26, 0, -3, 30, 'wall'), B(-26, 17, 4.6, 18.4, 'roof'), B(8.4, 17, 20.7, 18.4, 'roof'), B(22.2, 17, 38.1, 18.4, 'roof'), B(39.8, 17, 85.4, 18.4, 'roof'), B(87.2, 17, 101, 18.4, 'roof'), B(102.6, 17, 119.9, 18.4, 'roof'), B(121.6, 17, 134.9, 18.4, 'roof'), B(137, 17, 152.5, 18.4, 'roof'), B(154.6, 17, 167.9, 18.4, 'roof'), B(170, 17, 176.9, 18.4, 'roof'), B(180.6, 0, 200, 30, 'wall'), B(115, 6.2, 116.6, 17, 'wall')],
    movers: [{ id: 'gate', a: [115.2, 0, 116.4, 6.4], b: [115.2, 5.9, 116.4, 12], spd: .7, look: 'gate' }, { id: 's1', a: [134.7, 16.4, 137.2, 16.9], b: [137.2, 16.4, 139.7, 16.9], auto: 5.2, duty: .55, ph: 0, ramp: .1, solid: false, look: 'shutter' }, { id: 's2', a: [152.3, 16.4, 154.8, 16.9], b: [154.8, 16.4, 157.3, 16.9], auto: 5.2, duty: .55, ph: 2.6, ramp: .1, solid: false, look: 'shutter' }, { id: 's3', a: [167.7, 16.4, 170.2, 16.9], b: [170.2, 16.4, 172.7, 16.9], auto: 5.2, duty: .55, ph: 0, ramp: .1, solid: false, look: 'shutter' }],
    things: [{ type: 'mirror', id: 'm1', x: 36.8, z: 5.6, uz: 0, use: 1, a: 125, as: [125, 48, 0], n: 0, look: 'mirror' }, { type: 'mirror', id: 'm2', x: 84.2, z: 5.6, uz: 0, use: 1, a: 130, as: [130, 0, 15.3], n: 0 }, { type: 'mirror', id: 'm3', x: 97, z: 9.1, uz: 0, use: 1, a: 180, as: [180, 60, 0], n: 0 }, { type: 'lens', id: 'l1', x: 114.4, z: 9.1, to: ['gate'], r: .8 }],
    climbs: [{ x: 178.4, z0: 3.8, z1: 31, off: 2.6 }], glow: [[4, 2, 5], [118, 1.5, 3.5], [178.4, 6, 6]],
    cps: [{ x: 34 }, { x: 81 }, { x: 119.4, prep: W => { const g = W.get('gate'); g.on = true; g.k = 1; } }, { x: 148.6, z: 3 }],
    triggers: [{ id: 'up', x: 177, z: 22, late: 1, run: W => W.say('film', { k: 'again' }) }],
  }),
  // where the harvesters melt what the sun has turned to glass
  glass: () => ({
    sun: 64, start: [4, 0], pit: -46, end: 372, pell: { on: true }, glide: { v: 10.5, to: 326, top: 24 },
    ground: [[-30, 0], [74, 0], [74.1, 10], [118, 10], [118.1, 4], [143.2, 4], [143.3, 1.2], [146.3, 1.2], [146.4, 4], [160, 4], [168, 6], [176, 6], [176.1, -60], [330, -60], [330.1, -6], [400, -6]],
    boxes: [S(12, 13, 'chimney', 0, 3), B(19, 0, 20.6, 3.6, 'brick', { solid: false }), B(27, 0, 28.6, 3.6, 'brick', { solid: false }), B(35, 0, 36.6, 3.6, 'brick', { solid: false }), B(43.5, 9, 71, 10.2, 'deck', { nograb: 1 }), B(67.2, 10.2, 68.4, 13.8, 'brick', { nograb: 1 }), B(74.6, 17, 110, 18, 'deck', { nograb: 1 }), B(83, 10, 84.4, 13.6, 'brick', { solid: false }), S(117, 7, 'chimney', 10, 2), S(134.8, 8, 'chimney', 4, 2), B(147.6, 9, 162, 10, 'deck', { nograb: 1 }), S(175, 9, 'chimney', 6, 2),
      B(205, -60, 209, -2, 'spire'), B(226, 8, 230, 60, 'spire'), B(226, -60, 230, -12, 'spire'), B(249, -60, 253, 1, 'spire'), B(270, 2, 274, 60, 'spire'), B(270, -60, 274, -19, 'spire'), B(291, -60, 295, -6, 'spire'), B(309, 9, 313, 60, 'spire'), S(341, 12, 'arch', -6, 3), S(357, 11, 'arch', -6, 2.4), S(372, 14, 'arch', -6, 4)],
    movers: [{ id: 'lift', a: [71.2, -.4, 73.8, .1], b: [71.2, 9.6, 73.8, 10.1], spd: .32, look: 'lift' }, { id: 'vines', a: [152, 4, 153.2, 9], look: 'web', shade: false }],
    things: [{ type: 'mirror', id: 'sw1', x: 40.5, z: 14, a: -150, always: 1, sweep: [-158, -96, 5.4], look: 'lamp' }, { type: 'press', x: 50, z: 0, w: 2.6, up: 6, T: 2.6, ph: 0 }, { type: 'press', x: 57, z: 0, w: 2.6, up: 6, T: 2.6, ph: 1.3 }, { type: 'press', x: 64, z: 0, w: 2.6, up: 6, T: 2.6, ph: .5 }, lever(66.9, 0, ['lift'], { look: 'winch', set: false }), lever(72.8, 0, ['lift'], { look: 'winch', ride: 'lift', set: true }), { type: 'gleaner', id: 'g3', x: 100, x0: 88, x1: 106, z: 10, face: -1, st: 'walk', spd: 3.2, pause: 1.2 }, { type: 'pod', id: 'pod2', x: 97, z: 16, look: 'crucible' }, lever(80.4, 10, ['pod2'], { once: true, look: 'cord' }),
      { type: 'mirror', id: 'm5', x: 136.4, z: 5.6, uz: 4, ur: 2.8, use: 1, a: 90, as: [90, 0], n: 0 }, { type: 'crate', id: 'c2', x: 139.8, z: 4, w: 2.6, h: 2.8 }, { type: 'web', id: 'w1', x: 152.4, z: 5.6, to: ['vines'], r: 1 }],
    cps: [{ x: 45 }, { x: 76, z: 9 }, { x: 130.4, z1: 6 }, { x: 171, z: 5, prep: W => { W.get('vines').gone = true; } }],
    triggers: [{ id: 'jumpoff', x: 175.6, late: 1, run: (W, s) => { const h = s.h; h.st = 'glide'; h.t = 0; h.vz = 7; h.vx = 9; s.p.st = 'glide'; W.say('glide'); } }],
  }),
  // straight up
  noon: () => ({
    sun: 90, hides: [[126, 131]], start: [4, 0], pit: -20, end: 9999, pell: { on: true },
    ground: [[-30, 0], [62, 0], [62.1, 5], [74, 5], [74.1, 0], [300, 0]],
    boxes: [B(-40, 14, 12, 18, 'hull', { nograb: 1 }), B(20, 11, 26, 12, 'hull', { nograb: 1 }), B(60, 14, 96, 18, 'hull', { nograb: 1 }), B(96, 0, 98, 19, 'hull'), B(98, 18, 186, 19, 'deck'), B(106, 27, 112, 27.6, 'yard', { nograb: 1, solid: false }), B(112.6, 19, 114, 22.6, 'junk', { solid: false }), B(149, 27, 157, 27.6, 'yard', { nograb: 1, solid: false }), B(166, 24.4, 174, 25, 'deck'), B(180, 19, 186, 60, 'mast', { solid: false }), B(186, 0, 188, 60, 'hull')],
    movers: [{ id: 'f1', a: [29, 11, 35, 11.5], b: [41, 11, 47, 11.5], auto: 7, duty: .5, ramp: .34, solid: false, look: 'plate' }, { id: 'f2', a: [47, 12, 52, 12.5], b: [56, 12, 61, 12.5], auto: 7, ph: 1.6, duty: .5, ramp: .34, solid: false, look: 'plate' }, { id: 'sail1', a: [112, 30, 150, 30.3], b: [149, 30, 150, 30.3], spd: .5, solid: false, look: 'sail' }, { id: 'sail2', a: [157, 32, 186, 32.3], b: [185, 32, 186, 32.3], spd: .5, solid: false, look: 'sail' }],
    things: [{ type: 'press', x: 82, z: 0, w: 3.2, up: 7, T: 3.0, ph: 0, look: 'foot' }, { type: 'press', x: 90, z: 0, w: 3.2, up: 7, T: 3.0, ph: 1.5, look: 'foot' }, { type: 'gleaner', id: 'g4', x: 138, x0: 117, x1: 147, z: 19, face: -1, st: 'walk', spd: 3.4 }, lever(110, 19, [], { once: true, flag: 'stay1', look: 'stay' }), lever(155, 19, ['sail1'], { once: true, flag: 'stay2', look: 'stay' }), lever(172.6, 25, ['sail2'], { once: true, flag: 'stay3', look: 'stay' })],
    climbs: [{ x: 94.6, z0: 0, z1: 19, off: 3 }, { x: 165.2, z0: 19, z1: 25, off: 1.5 }],
    cps: [{ x: 22 }, { x: 66, z: 4 }, { x: 106.4, z: 18 }, { x: 150, z: 18 }],
    triggers: [{ id: 'last', x: 160, late: 1, if: (W, s) => s.flags.stay1 && s.flags.stay2 && s.flags.stay3 && W.get('sail2').k >= 1, run: W => W.say('film', { k: 'end' }) }],
  }),
};
