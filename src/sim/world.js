// The rules of the world. x to the right, z up; everything that matters happens in one plane, so light and shade can be
// worked out exactly: a point is in the shade when the straight line from it to the sun meets something.
// Everything that changes lives in `s`, which is plain data: a checkpoint is simply a copy of it.
import { clamp, lerp, sat, abs, min, max, hypot, sign, cos, sin, PI, approach, smooth } from '../core/math.js';
import { CHAPTERS } from './chapters.js';

export const DT = 1 / 60;
const RUN = 8.2, SNEAK = 2.8, GRAV = 32, JUMP = 13.8, TALL = 2.9, LOW = 1.55, HW = 0.55, FOOT = 0.27, STEP = 0.62, REACH = 3.35, SPRING = 19.5;
export const BURN = 1.75, COOL = 0.8, BITE = 3.3; // seconds of full sun, seconds to cool down, seconds alone in the dark
export const CAN = { r: 2.75, h: 3.0 }; // Pell's canopy: radius, height of the hub

export class World {
  constructor(id, from = 0) {
    this.L = CHAPTERS[id](); this.id = id; const L = this.L; this.ev = []; this.t = 0; this.deaths = 0; this.retry = 0; this.film = null; this.done = false;
    const a = L.sun * PI / 180; this.sx = cos(a); this.sz = sin(a); if (L.sun === 90) this.sx = 0;
    // the outline of the ground, and the straight pieces that can block light
    const G = this.G = L.ground; this.segs = []; for (let i = 0; i < G.length - 1; i++) this.segs.push([G[i][0], G[i][1], G[i + 1][0], G[i + 1][1]]);
    this.boxes = L.boxes || []; this.s = {
      h: { x: L.start[0], z: L.start[1], vx: 0, vz: 0, face: 1, st: 'ground', t: 0, heat: 0, dark: 0, low: false, coy: 0, buf: 0, fall: L.start[1], land: 0, sun: 0 },
      p: { on: !!L.pell, x: L.start[0] - 2, z: L.start[1], vz: 0, face: 1, st: 'follow', k: 0, t: 0, stuck: 0, ...(L.pell || {}) },
      m: (L.movers || []).map(m => ({ k: 0, on: false, ...m })), o: (L.things || []).map((o, i) => ({ i, k: 0, t: 0, ...o })), fired: {}, flags: {}, veil: L.veil ? 0 : null, edge: L.veil ? L.veil.x : 0, zr: L.start[1], cp: 0, clock: 0,
    };
    for (const m of this.s.m) this.place(m); for (const o of this.s.o) if (o.type === 'crate') { o.vz = 0; }
    this.cps = L.cps || []; this.veilAt(); this.rays(); this.save(); if (from > 0) this.jumpTo(from);
  }
  say(e, o = {}) { this.ev.push({ e, ...o }); }
  // ---------------------------------------------------------------- checkpoints
  save() { this.saved = structuredClone(this.s); }
  restore() { this.s = structuredClone(this.saved); this.retry++; this.dead = false; this.rays(); this.say('back'); }
  // start somewhere in the middle (chapter menu, tests): the chapter says what must already have happened by then
  jumpTo(n) { const c = this.cps[n - 1]; if (!c) return; if (c.prep) c.prep(this, this.s); const h = this.s.h; h.x = c.at ? c.at[0] : c.x; h.z = c.at ? c.at[1] : c.z !== undefined ? this.floor(h.x, c.z + 1.6, .1).z : this.gz(h.x); h.fall = h.z; if (this.s.p.on) { this.s.p.x = h.x - 1.5; this.s.p.z = this.floor(h.x - 1.5, h.z + 1, 99).z; } for (let i = 0; i < n; i++) this.s.fired['cp' + i] = 1; for (const t of this.L.triggers || []) if (t.x < h.x - .5 && !t.late) this.s.fired[t.id] = 1; this.s.cp = n; for (const m of this.s.m) this.place(m); this.s.zr = h.z; this.veilAt(); this.rays(); this.save(); }
  get(id) { return this.s.m.find(m => m.id === id) || this.s.o.find(o => o.id === id); }
  // ---------------------------------------------------------------- shapes
  gz(x) { const G = this.G; if (x <= G[0][0]) return G[0][1]; for (let i = 0; i < G.length - 1; i++) if (x <= G[i + 1][0]) { const a = G[i], b = G[i + 1]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0] || 1e-6); } return G[G.length - 1][1]; }
  place(m) { const k = m.ease === 0 ? m.k : smooth(0, 1, m.k), a = m.a, b = m.b || m.a; m.x0 = lerp(a[0], b[0], k); m.z0 = lerp(a[1], b[1], k); m.x1 = lerp(a[2], b[2], k); m.z1 = lerp(a[3], b[3], k); }
  // all solid boxes right now
  *solids(skip) { for (const b of this.boxes) if (b.solid !== false) yield b; for (const m of this.s.m) if (m.solid !== false && !m.gone && m !== skip) yield m; for (const o of this.s.o) if (o.type === 'crate' && o !== skip) yield this.cr(o); }
  cr(o) { return { x0: o.x - o.w / 2, x1: o.x + o.w / 2, z0: o.z, z1: o.z + o.h, crate: o }; }
  // highest thing to stand on at x, no higher than z + up
  floor(x, z, up = STEP, w = FOOT, skip = null) {
    let b = -1e9, ref = null; for (const q of [x - w, x, x + w]) { const g = this.gz(q); if (g <= z + up && g > b) b = g; }
    const c = this.gz(x); if (b < c && c <= z + up) b = c;
    for (const q of this.solids(skip)) if (x + w > q.x0 && x - w < q.x1 && q.z1 <= z + up && q.z1 > b) { b = q.z1; ref = q; }
    for (const o of this.s.o) if (o.type === 'bloom' && o.k > .55 && abs(x - o.x) < o.w + w * .5 && o.z <= z + up * .6 && o.z > b) { b = o.z; ref = o; }
    return { z: b, ref };
  }
  // does a body fit here?
  blocked(x, z, tall, skip = null, up = STEP) {
    if (this.gz(x - HW) > z + up || this.gz(x + HW) > z + up || this.gz(x) > z + up) return this.G;
    for (const q of this.solids(skip)) if (!q.oneway && x + HW > q.x0 && x - HW < q.x1 && z + up < q.z1 && z + tall > q.z0) return q; return null;
  }
  // the top of whatever stands in the way at x
  topAt(x) { let t = max(this.gz(x - HW), this.gz(x), this.gz(x + HW)); const h = this.s.h; for (const q of this.solids()) if (x + HW > q.x0 && x - HW < q.x1 && q.z1 <= h.z + STEP && q.z1 > t) t = q.z1; return t; }
  // nothing may stay inside her: whatever has moved into her pushes her out sideways
  pushOut() {
    const h = this.s.h; if (h.st !== 'ground' && h.st !== 'air') return; const tall = h.low ? LOW : TALL - .1;
    for (const q of this.solids()) { if (q.oneway || h.z + STEP >= q.z1 || h.z + tall <= q.z0) continue; const l = h.x + HW - q.x0, r = q.x1 - (h.x - HW); if (l <= .02 || r <= .02) continue; const d = l < r ? -min(l, .12) : min(r, .12), n = h.x + d; if (!this.blocked(n, h.z, tall, q)) { h.x = n; if (h.vx * d < 0) h.vx = 0; } }
  }
  // ---------------------------------------------------------------- light
  rays() { // everything that throws shade, as line pieces
    const B = this.occ = []; const box = q => { B.push([q.x0, q.z1, q.x1, q.z1], [q.x0, q.z0, q.x0, q.z1], [q.x1, q.z0, q.x1, q.z1], [q.x0, q.z0, q.x1, q.z0]); };
    for (const b of this.boxes) if (b.shade !== false) box(b); for (const m of this.s.m) if (m.shade !== false && !m.gone && m.x1 - m.x0 > .02) box(m); for (const o of this.s.o) { if (o.type === 'crate') box(this.cr(o)); if (o.type === 'line') B.push(o.p); }
    const c = this.canopy(); if (c) B.push(c); const v = this.veilSeg(); if (v) B.push(v);
  }
  // the edge of the city's shade follows the lie of the land, so that a climb never costs more than the time it takes
  veilAt() { const s = this.s; if (this.L.veil) s.veil = s.edge - (s.zr + 1.5) * this.sx / this.sz; }
  veilSeg() { const v = this.s.veil; if (v === null || v === undefined) return null; const X = v + this.sx * 70, Z = this.sz * 70; return [X, Z, X + this.sz * 200, Z - this.sx * 200]; }
  canopy() { const p = this.s.p; if (!p.on || p.k < .6 || p.st === 'glide') return null; const r = CAN.r * p.k, z = p.z + CAN.h; return [p.x - this.sz * r, z + this.sx * r, p.x + this.sz * r, z - this.sx * r]; }
  hitSeg(x, z, dx, dz, s, far) { const ex = s[2] - s[0], ez = s[3] - s[1], d = dx * ez - dz * ex; if (abs(d) < 1e-9) return far; const ax = s[0] - x, az = s[1] - z, t = (ax * ez - az * ex) / d, u = (ax * dz - az * dx) / d; return t > 1e-3 && t < far && u >= 0 && u <= 1 ? t : far; }
  // how far a ray gets
  cast(x, z, dx, dz, far = 200) { let t = far; for (const s of this.segs) t = this.hitSeg(x, z, dx, dz, s, t); for (const s of this.occ) t = this.hitSeg(x, z, dx, dz, s, t); return t; }
  lit(x, z) { const dx = this.sx, dz = this.sz; for (const s of this.occ) if (this.hitSeg(x, z, dx, dz, s, 400) < 400) return false; for (const s of this.segs) if (this.hitSeg(x, z, dx, dz, s, 400) < 400) return false; return true; }
  // light that comes from mirrors: list of [x0, z0, x1, z1]
  beams() {
    const out = [], M = this.s.o.filter(o => o.type === 'mirror'); for (const o of M) o.fed = o.always || this.lit(o.x, o.z) ? 1 : 0;
    for (let pass = 0; pass < 4; pass++) for (const o of M) { if (!o.fed || o.fed > 1) continue; o.fed = 2; const a = o.a * PI / 180, dx = cos(a), dz = sin(a); let t = this.cast(o.x + dx * .5, o.z + dz * .5, dx, dz, o.far || 60) + .5, hit = null;
      for (const q of this.s.o) { if (q === o || (q.type !== 'mirror' && q.type !== 'lens' && q.type !== 'web')) continue; if (q.type === 'web' && q.k >= 1) continue; const ux = q.x - o.x, uz = q.z - o.z, l = ux * dx + uz * dz; if (l > .6 && l < t && abs(ux * dz - uz * dx) < (q.r || .9)) { t = l; hit = q; } }
      out.push([o.x, o.z, o.x + dx * t, o.z + dz * t, hit ? hit.i : -1]); if (hit) { if (hit.type === 'mirror') { if (!hit.fed) hit.fed = 1; } else hit.hot = 1; } }
    return out;
  }
  segDist(x, z, b) { const dx = b[2] - b[0], dz = b[3] - b[1], t = sat(((x - b[0]) * dx + (z - b[1]) * dz) / (dx * dx + dz * dz || 1)); return hypot(x - b[0] - dx * t, z - b[1] - dz * t); }
  // ---------------------------------------------------------------- one step. I: x, y, j (held), J (pressed), a (held), A (pressed), C (pressed)
  step(I) {
    const s = this.s, h = s.h, L = this.L; this.t += DT; s.clock += DT; if (this.film || this.done) return;
    if (this.dead) { this.dead.t += DT; if (this.dead.t > (this.dead.k === 'burn' ? 1.35 : 1.2)) this.restore(); return; }
    // machines
    for (const m of s.m) { const ox = m.x0, oz = m.z1, k0 = m.k; if (m.auto) { const u = ((s.clock + (m.ph || 0)) % m.auto) / m.auto, d = m.duty || .5, r = m.ramp || .12; m.k = u < d ? sat(u / r) : 1 - sat((u - d) / r); } else { const w = m.on ? 1 : 0; if (m.k !== w) { m.k = approach(m.k, w, DT * (m.on ? m.spd || 1 : m.back || m.spd || 1)); if (m.k === w) this.say('stop', { x: m.x0, z: m.z0, id: m.id }); } } this.place(m); if (m.solid !== false && !m.gone && h.x + FOOT > m.x0 && h.x - FOOT < m.x1 && h.z + STEP < m.z1 && h.z + TALL > m.z0 && m.z1 < oz && !m.auto) { m.k = k0; this.place(m); } m.dx = m.x0 - ox; m.dz = m.z1 - oz; }
    if (s.veil !== null) { const v = L.veil; if (h.st === 'ground') s.zr = approach(s.zr, h.z, DT * 6); if (h.x > v.go || s.flags.veil) { s.flags.veil = 1; s.edge += (v.v + clamp((h.x - s.edge - 10) * .35, 0, 1.6)) * DT; } this.veilAt(); }
    this.rays(); this.crates(); this.beam = this.beams(); this.hero(I); if (this.dead) return; this.pell(I); this.things(); this.heat();
    for (const t of L.triggers || []) if (!s.fired[t.id] && h.x > t.x && (t.x1 === undefined || h.x < t.x1) && (t.z === undefined || h.z > t.z) && (t.z1 === undefined || h.z < t.z1) && (!t.ground || h.st === 'ground') && (!t.if || t.if(this, s))) { s.fired[t.id] = 1; t.run(this, s); if (this.film) return; }
    this.cps.forEach((c, i) => { if (!s.fired['cp' + i] && h.x > c.x && (c.z === undefined || h.z > c.z) && (c.z1 === undefined || h.z < c.z1) && (c.x1 === undefined || h.x < c.x1) && h.st === 'ground' && h.heat < .35 && !this.dead) { s.fired['cp' + i] = 1; s.cp = i + 1; h.heat = 0; h.dark = 0; if (s.veil !== null && s.veil !== undefined) s.edge = Math.min(s.edge, h.x - 10); this.save(); this.say('cp', { n: i + 1 }); } });
    if (L.end && h.x > L.end && h.st === 'ground') { this.done = true; this.say('end'); }
  }
  kill(k, o = {}) { if (this.dead || this.god) return; this.dead = { k, t: 0, ...o }; this.deaths++; this.s.h.vx = 0; this.say('die', { k, x: this.s.h.x, z: this.s.h.z }); }
  crates() { for (const o of this.s.o) { if (o.type !== 'crate') continue; let f = -1e9; for (let i = 0; i <= 6; i++) f = max(f, this.gz(o.x + (i / 6 - .5) * (o.w - .3))); for (const q of this.solids(o)) if (q.x1 > o.x - o.w / 2 + .1 && q.x0 < o.x + o.w / 2 - .1 && q.z1 <= o.z + .5) f = max(f, q.z1); if (o.z > f + .01 || o.vz) { o.vz -= GRAV * DT; o.z += o.vz * DT; if (o.z <= f) { if (o.vz < -4) this.say('thud', { x: o.x, z: f, k: 1 }); o.z = f; o.vz = 0; } } else o.z = f; } }
  // ---------------------------------------------------------------- Tamsin
  hero(I) {
    const h = this.s.h, s = this.s; h.t += DT; h.buf = I.J ? .13 : h.buf - DT; const ix = abs(I.x) > .3 ? sign(I.x) : 0, tall = h.low ? LOW : TALL; h.useful = null;
    const to = (st, o) => { h.st = st; h.t = 0; Object.assign(h, o); };
    switch (h.st) {
      case 'ground': {
        const want = I.y < -.5; if (want) h.low = true; else if (h.low && !this.blocked(h.x, h.z, TALL)) h.low = false; if (h.land > 0) h.land -= DT;
        const sp = h.land > 0 ? 1.5 : h.low ? SNEAK : RUN * min(1, abs(I.x) * 1.05); let push = null; h.push = 0;
        // things to lean on
        if (ix && !h.low) { const b = this.blocked(h.x + ix * .16, h.z, tall); if (b && b.crate) push = b.crate; } if (!push && I.a && !h.low) for (const o of s.o) if (o.type === 'crate' && abs(o.z - h.z) < .5 && abs(abs(o.x - h.x) - o.w / 2 - HW) < .35) { h.face = sign(o.x - h.x); if (ix) push = o; }
        if (push) { const pull = sign(push.x - h.x) !== ix, v = 3.3, d = ix * v * DT, c = this.cr(push); h.push = pull ? -1 : 1; let ok = push.vz === 0 && !(pull && this.blocked(h.x + d, h.z, tall, c.crate)); const e = ix > 0 ? c.x1 + d : c.x0 + d; if (this.gz(e) > push.z + .3) ok = false; for (const q of this.solids(push)) if (e > q.x0 && e < q.x1 && q.z1 > push.z + .2 && q.z0 < push.z + push.h) ok = false;
          if (ok) { push.x += d; h.x += d; h.vx = ix * v; push.moved = this.t; } else { h.vx = 0; h.push *= .5; } }
        else { h.vx = approach(h.vx, ix * sp, DT * (ix ? 60 : 52)); if (ix) h.face = ix; this.moveX(h, tall); }
        // carried by lifts
        const f = this.floor(h.x, h.z, STEP); if (f.ref && f.ref.dx) h.x += f.ref.dx; if (f.z > h.z - (h.vz <= 0 ? .5 : .05) - (f.ref && f.ref.dz < 0 ? .3 : 0)) { h.z = f.z; h.coy = .09; h.fall = h.z; } else { h.coy -= DT; if (h.coy <= 0 || f.z < h.z - 1) { to('air', { vz: 0 }); break; } }
        for (const c of this.L.climbs || []) if (abs(h.x - c.x) < .7 && ((I.y > .5 && h.z < c.z1 - 1 && h.z > c.z0 - 1) || (I.y < -.5 && abs(h.z - c.z1) < .4))) { if (I.y < 0) h.z -= .7; h.low = false; to('climb', { x: c.x, vx: 0, vz: 0, c }); return; }
        if (h.buf > 0 && !this.blocked(h.x, h.z + .1, LOW) && !h.push) { h.buf = 0; h.low = false; to('air', { vz: JUMP, coy: 0, jumped: true }); this.say('jump', { x: h.x, z: h.z }); break; }
        // things to use
        for (const o of s.o) if (o.use && !o.used && abs(o.x - h.x) < (o.ur || (o.type === 'mirror' ? 1.8 : 1.4)) && abs((o.uz ?? o.z) - h.z) < 1.6) { h.useful = o; if (I.A) { to('use', { u: o.i, vx: 0, face: sign(o.x - h.x) || h.face }); this.say('use', { x: o.x, z: o.z, k: o.type }); } }
        break; }
      case 'use': { const o = s.o[h.u], f = this.floor(h.x, h.z, STEP); if (f.z > h.z - .5) { h.z = f.z; h.fall = h.z; if (f.ref && f.ref.dx) h.x += f.ref.dx; } if (h.t > .32 && !h.did) { h.did = 1; this.operate(o); } if (h.t > .6) { h.did = 0; to('ground'); } break; }
      case 'air': {
        h.vx = approach(h.vx, ix * RUN, DT * (ix ? 34 : 9)); if (ix) h.face = ix; h.vz = max(h.vz - GRAV * DT * (h.vz > 0 && !I.j && h.jumped ? 1.75 : 1), -30); this.moveX(h, TALL - .15); let nz = h.z + h.vz * DT; h.fall = max(h.fall, h.z);
        if (h.vz > 0) { const b = this.blocked(h.x, nz, TALL); if (b && b.z0 !== undefined && b.z0 > h.z + 1.2) { h.vz = 0; nz = h.z; } }
        const p = s.p; if (h.vz < 0 && p.on && p.k > .8 && p.st === 'open' && abs(h.x - p.x) < 2.3) { const T = p.z + CAN.h - (h.x - p.x) * (this.sx / this.sz) * .6 + .1; if (h.z >= T - .3 && nz <= T) { h.vz = SPRING; h.fall = h.z; h.jumped = false; p.dip = 1; this.say('spring', { x: p.x, z: T }); h.z = T; break; } }
        const f = this.floor(h.x, max(h.z, nz), .12); if (h.vz <= 0 && nz <= f.z) { const drop = h.fall - f.z; h.z = f.z; h.jumped = false; to('ground', { vz: 0 }); this.say('land', { x: h.x, z: h.z, k: drop }); if (drop > 12) this.kill('fall'); else if (drop > 6.5) { h.land = .4; h.vx *= .3; } if (f.ref && f.ref.type === 'bloom') f.ref.dip = 1; break; }
        h.z = nz; if (h.z < (this.L.pit ?? -30)) { this.kill('pit'); break; }
        for (const c of this.L.climbs || []) if (I.y > .5 && abs(h.x - c.x) < .6 && h.z < c.z1 - 1 && h.z > c.z0 - 1) { to('climb', { x: c.x, vx: 0, vz: 0, c }); return; }
        const d = ix || (abs(h.vx) > 1 ? sign(h.vx) : 0); if (d && h.vz < 7 && h.t > .06) { const e = this.ledge(h, d); if (e && e.z - 2.75 < this.floor(e.x - d * .52, h.z, .1).z - .1) { h.x = e.x - d * .52; to('pull', { px: h.x, pz: h.z, ex: e.x, ez: e.z, face: d, vx: 0, vz: 0 }); this.say('grab', { x: e.x, z: e.z }); } else if (e) { to('hang', { x: e.x - d * .52, z: e.z - 2.75, vx: 0, vz: 0, face: d, ex: e.x, ez: e.z, id: e.id }); this.say('grab', { x: e.x, z: e.z }); } }
        break; }
      case 'hang': { const m = h.id && this.get(h.id); if (m) { h.z += m.dz || 0; h.x += m.dx || 0; h.ez += m.dz || 0; h.ex += m.dx || 0; } if (I.y < -.5 || (ix && ix !== h.face && h.t > .15)) { to('air', { vz: 0, fall: h.z, t: -.25 }); break; } if (h.t > .12 && (h.buf > 0 || I.y > .5 || ix === h.face)) { h.buf = 0; to('pull', { px: h.x, pz: h.z }); this.say('pull', { x: h.x, z: h.z }); } break; }
      case 'pull': { const u = min(1, h.t / .52); h.z = lerp(h.pz, h.ez, smooth(0, .70, u)); h.x = lerp(h.px, h.ex + h.face * .5, smooth(.56, 1, u)); if (u >= 1) { h.z = h.ez; h.fall = h.z; h.low = !!this.blocked(h.x, h.z, TALL); to('ground', { vz: 0, vx: h.face * 2 }); } break; }
      case 'climb': { const c = h.c; h.vz = (I.y > .4 ? 1 : I.y < -.4 ? -1 : 0) * 4.6; h.z += h.vz * DT; h.fall = h.z; if (h.buf > 0 && ix) { h.buf = 0; to('air', { vz: 8, vx: ix * 6, jumped: false, face: ix }); break; } if (h.z >= c.z1 - .1) { h.z = c.z1; to('ground', { x: c.x + (c.off || 0), vz: 0 }); } const f = this.floor(h.x, h.z + .1, .1); if (I.y < 0 && h.z <= f.z + .05) { h.z = f.z; to('ground', { vz: 0 }); } break; }
      case 'glide': { const g = this.L.glide; h.vx = approach(h.vx, g.v, DT * 6); h.vz = approach(h.vz, I.y > .3 || I.j ? 5.2 : I.y < -.3 ? -9 : -1.6, DT * 22); h.x += h.vx * DT; h.z += h.vz * DT; h.z = min(h.z, g.top); h.face = 1; h.fall = h.z; s.p.x = h.x; s.p.z = h.z + 1.2; if (this.blocked(h.x + .4, h.z + .4, TALL + 1.4) || this.blocked(h.x + .4, h.z, 1.2)) { this.kill('crash'); break; } if (h.z < (this.L.pit ?? -30)) this.kill('pit'); if (h.x > g.to) { s.p.st = 'follow'; s.p.z = h.z; to('air', { vz: -1 }); } break; }
      case 'film': break;
    }
    this.pushOut(); if (h.z < (this.L.pit ?? -30) && !this.dead) this.kill('pit');
  }
  moveX(h, tall) {
    const nx = h.x + h.vx * DT, air = h.st === 'air'; if (!this.blocked(nx, h.z, tall, null, air ? .06 : STEP)) { h.x = nx; return; }
    if (air && !this.blocked(nx, h.z, tall)) { // the feet are just below an edge: step onto it on the way down, wait for them to clear it on the way up
      if (h.vz > 1) return; const t = this.topAt(nx); if (t > h.z && t <= h.z + STEP && !this.blocked(nx, t, LOW)) { h.x = nx; h.z = t; return; } }
    h.vx = 0;
  }
  // an edge the hands can reach
  ledge(h, d) {
    let best = null; const see = (x, z, id) => { const r = z - h.z; if (r > 1.5 && r < REACH && (!best || z < best.z)) { if (!this.blocked(x + d * .55, z + .02, LOW)) best = { x, z, id }; } };
    // ground: look for a steep rise close by
    const a = this.gz(h.x + d * .45), b = this.gz(h.x + d * 1.0); if (b - a > 1.2 || b - h.z > 1.5) { let x = h.x + d * .3; const T = b; while (this.gz(x) < T - .12 && abs(x - h.x) < 1.1) x += d * .04; see(x, this.gz(x + d * .1)); }
    for (const q of this.solids()) if (!q.nograb) { const e = d > 0 ? q.x0 : q.x1; if (abs(e - (h.x + d * HW)) < .32) see(e, q.z1, q.id); } return best;
  }
  // a film has ended (or was skipped): what is different now
  after(k) { const s = this.s; if (k === 'left' || k === 'again' || k === 'end') { this.done = true; this.say('end'); } if (k === 'meet') { s.p.st = 'follow'; s.p.k = 0; s.p.x = 153; s.p.face = -1; } if (s.h.st === 'film') s.h.st = 'ground'; }
  operate(o) {
    if (o.type === 'mirror') { o.n = ((o.n || 0) + 1) % o.as.length; o.at = o.as[o.n]; return; } o.on = !o.on; if (o.once) o.used = true; this.say('lever', { x: o.x, z: o.z, on: o.on });
    for (const id of o.to || []) { const m = this.get(id); if (!m) continue; if (m.type === 'pod') m.drop = 1; else m.on = o.set === undefined ? !m.on : o.set; this.say('move', { x: m.x0 ?? m.x, z: m.z0 ?? m.z, id }); }
    if (o.flag) this.s.flags[o.flag] = 1;
  }
  // ---------------------------------------------------------------- Pell
  pell(I) {
    const p = this.s.p, h = this.s.h; if (!p.on) return; p.t += DT; p.dip = max(0, (p.dip || 0) - DT * 2.6); const say = k => this.say(k, { x: p.x, z: p.z });
    if (h.st === 'glide') { p.st = 'glide'; p.k = approach(p.k, 1, DT * 4); return; } if (p.st === 'wait') { p.k = approach(p.k, p.hold || 0, DT * 4); return; }
    if (I.C && p.st === 'flit') p.q = 1; else if (I.C) { if (p.st === 'open') { p.st = 'follow'; say('fold'); } else if (h.st === 'ground' && abs(p.x - h.x) < 9 && abs(p.z - h.z) < 1.2) { p.st = 'come'; p.t = 0; p.tx = h.x; say('call'); } else { say('nope'); } }
    if (p.st === 'open') { p.k = approach(p.k, 1, DT * 7); const f = this.floor(p.x, p.z, .4); if (f.ref && f.ref.dx) p.x += f.ref.dx; if (f.z > p.z - 1) p.z = f.z; else p.st = 'follow'; if (abs(h.x - p.x) > 26) p.st = 'follow'; return; }
    p.k = approach(p.k, 0, DT * 5);
    if (p.st === 'flit') { const u = min(1, p.t / p.d); p.x = lerp(p.fx, p.tx, u); p.z = lerp(p.fz, p.tz, u) + sin(u * PI) * p.up; p.k = max(p.k, sin(u * PI) * .8); if (u >= 1) { p.vz = 0; p.st = p.q ? 'open' : 'follow'; if (p.q) say('open'); p.q = 0; } return; }
    const tx = p.st === 'come' ? p.tx : h.x - h.face * 1.9, dx = tx - p.x, v = p.st === 'come' ? 13 : min(9.2, abs(dx) * 3.2); if (abs(dx) > .12) { const d = sign(dx), nx = p.x + d * min(abs(dx), v * DT), z = this.gz(nx + d * .3); p.face = d; let ok = z < p.z + .8; for (const q of this.solids()) if (nx + .5 > q.x0 && nx - .5 < q.x1 && q.z1 > p.z + .7 && q.z0 < p.z + 1.6) ok = false; if (this.floor(nx, p.z, .8).z < p.z - 2.2) ok = false; p.run = ok ? v : 0; if (ok) { p.x = nx; p.stuck = 0; } else p.stuck += DT; } else { p.run = 0; if (p.st === 'come') { p.st = 'open'; say('open'); return; } p.face = h.face; }
    const f = this.floor(p.x, p.z, .8); if (f.z < p.z - .02) { p.vz -= GRAV * DT * .6; p.z = max(f.z, p.z + p.vz * DT); } else { p.z = f.z; p.vz = 0; } if (f.ref && f.ref.dx) p.x += f.ref.dx;
    if (p.st === 'come' && p.t > .9) { p.st = 'open'; say('open'); return; } // close enough
    if (h.st === 'ground' && (p.stuck > .35 || abs(p.x - h.x) > 14 || (abs(p.z - h.z) > 1.4 && p.t > .5)) ) { const sx = h.x - h.face * 1.2, fz = this.floor(sx, h.z, .8), good = fz.z > h.z - .8 && !this.blocked(sx, fz.z, 1.4), X = good ? sx : h.x; Object.assign(p, { q: p.st === 'come' ? 1 : 0, st: 'flit', t: 0, d: clamp(hypot(X - p.x, h.z - p.z) / 13, .45, 1.5), fx: p.x, fz: p.z, tx: X, tz: good ? fz.z : h.z, up: 1.6 + max(0, h.z - p.z) * .15, stuck: 0, face: sign(X - p.x) || 1 }); say('flit'); }
  }
  // ---------------------------------------------------------------- everything else that lives or moves
  things() {
    const s = this.s, h = s.h, body = z => h.z + z; for (const o of s.o) switch (o.type) {
      case 'lever': if (o.ride) { const m = this.get(o.ride); o.z = m.z1; } break;
      case 'mirror': if (o.at !== undefined) o.a = approach(o.a, o.at, DT * (o.spd || 95)); if (o.sweep) { const w = o.sweep; o.a = w[0] + (w[1] - w[0]) * (.5 - .5 * cos((s.clock + (o.ph || 0)) / w[2] * 2 * PI)); } break;
      case 'bloom': { const L = this.lit(o.x - o.w * .4, o.z + .4) || this.lit(o.x + o.w * .4, o.z + .4); const was = o.k; o.k = approach(o.k, L ? 0 : 1, DT * (L ? .34 : 2.2)); if (was < .55 && o.k >= .55) this.say('bloom', { x: o.x, z: o.z }); if (was > .55 && o.k <= .55) this.say('wilt', { x: o.x, z: o.z }); o.dip = max(0, (o.dip || 0) - DT * 2.5); break; }
      case 'lens': o.k = approach(o.k, o.hot ? 1 : 0, DT * (o.hot ? .75 : .5)); if (o.k >= 1 && !o.done) { o.done = 1; this.say('lens', { x: o.x, z: o.z }); for (const id of o.to || []) this.get(id).on = true; } o.hot = 0; break;
      case 'web': if (o.hot && o.k < 1) { o.k = min(1, o.k + DT * .9); if (o.k >= 1) { this.say('web', { x: o.x, z: o.z }); for (const id of o.to || []) this.get(id).gone = true; } } o.hot = 0; break;
      case 'pod': if (o.drop && !o.down) { o.vz = (o.vz || 0) - GRAV * DT; o.z += o.vz * DT; const f = this.gz(o.x); if (o.z <= f) { o.z = f; o.down = 1; this.say('smash', { x: o.x, z: f }); for (const g of s.o) if (g.type === 'gleaner' && abs(g.x - o.x) < 2.6) { g.st = 'down'; g.t = 0; this.say('gfall', { x: g.x, z: g.z }); } if (abs(h.x - o.x) < 1.6 && h.z < f + 3) this.kill('hit'); } } break;
      case 'stalker': this.stalker(o); break; case 'gleaner': this.gleaner(o); break;
      case 'press': { const u = ((s.clock + (o.ph || 0)) % o.T) / o.T; const was = o.k; o.k = u < .62 ? 0 : u < .78 ? smooth(.62, .78, u) * .12 : u < .82 ? lerp(.12, 1, ((u - .78) / .04) ** 2) : u < .9 ? 1 : 1 - (u - .9) / .1; if (was < 1 && o.k >= 1) this.say('thud', { x: o.x, z: o.z, k: 2 }); const b = o.z + o.up * (1 - o.k); if (o.k > .13 && u < .86 && abs(h.x - o.x) < o.w / 2 + .3 && h.z + (h.low ? LOW : TALL) > b && h.z < b + 2) this.kill('hit'); break; }
    }
  }
  stalker(o) {
    const h = this.s.h; o.t += DT; if (o.st === 'gone') return; const dark = x => !this.lit(x, o.z + .5) && !this.lit(x, o.z + 2.1); o.z = this.gz(o.x);
    if (o.st === 'burn') { o.k += DT / 1.1; o.x += o.v * DT * .4; if (o.k >= 1) { o.st = 'gone'; } return; }
    if (!dark(o.x)) { o.hurt = (o.hurt || 0) + DT; let d = 0; for (let r = .5; r < 6; r += .5) { if (o.x + r < o.x1 && dark(o.x + r)) { d = 1; break; } if (o.x - r > o.x0 && dark(o.x - r)) { d = -1; break; } } if (d && o.hurt < .8) { o.v = d * 9; o.x += o.v * DT; } else { o.st = 'burn'; o.k = 0; o.v = sign(h.x - o.x); this.say('screech', { x: o.x, z: o.z }); } return; } o.hurt = 0;
    const dx = h.x - o.x, see = h.x > o.x0 && h.x < o.x1 && abs(h.z - o.z) < 5 && h.st !== 'film'; let v = 0; if (see) { if (!o.seen) { o.seen = 1; o.t = 0; this.say('hiss', { x: o.x, z: o.z }); } if (o.t > .5) v = sign(dx) * min(o.spd || 6.6, abs(dx) * 6); } else { if (o.seen && o.t > 1) o.seen = 0; const b = (o.hx ?? o.x) - o.x; v = abs(b) > .3 ? sign(b) * 2 : 0; }
    if (v && !dark(o.x + sign(v) * 1.25)) { v = 0; o.edge = 1; } else o.edge = 0; o.v = approach(o.v || 0, v, DT * 30); const nx = o.x + o.v * DT; if (abs(this.gz(nx + sign(o.v)) - o.z) < 1.6 && nx > o.x0 - 2 && nx < o.x1 + 2) o.x = nx; if (abs(dx) > .2) o.face = sign(dx);
    if (abs(h.x - o.x) < 1.25 && h.z < o.z + 2.2 && h.z > o.z - 1.5 && h.st !== 'film') { o.bite = 1; this.kill('bite', { x: o.x }); }
  }
  gleaner(o) {
    const h = this.s.h; o.t += DT; o.z = this.floor(o.x, o.z + .5, .6).z; if (o.st === 'down') return; if (o.sleep) return; const R = o.R || 13, ex = o.x + o.face * .6, ez = o.z + 4.1, tx = h.x - ex, tz = h.z + 1.5 - ez, d = hypot(tx, tz); let see = false; h.hid = h.low && h.st === 'ground' && (this.L.hides || []).some(q => h.x > q[0] && h.x < q[1]); if (!h.hid && sign(tx) === o.face && d < R && abs(tz) < d * .75 && h.st !== 'film') { see = this.cast(ex, ez, tx / d, tz / d, d) >= d - .3; } o.see = see;
    if (o.st === 'aim') { o.ax = lerp(o.ax, h.x, .12); o.az = lerp(o.az, h.z + 1.5, .12); o.k = min(1, o.k + DT / .55); if (!see) { o.lost = (o.lost || 0) + DT; if (o.lost > 1.1) { o.st = 'walk'; o.t = 0; o.k = 0; this.say('lost', { x: o.x, z: o.z }); } } else o.lost = 0; if (o.k >= 1 && see) { h.heat += DT * 1.9; h.beam = 1; } return; }
    o.k = max(0, o.k - DT * 2); if (see) { o.warn = (o.warn || 0) + DT; if (o.warn > .30) { o.st = 'aim'; o.warn = 0; o.k = 0; o.ax = h.x; o.az = h.z + 1.5; this.say('spot', { x: o.x, z: o.z }); } return; } o.warn = max(0, (o.warn || 0) - DT);
    if (o.st === 'turn') { if (o.t > (o.pause || 1.1)) { o.face = -o.face; o.st = 'walk'; o.t = 0; } return; } o.x += o.face * (o.spd || 2.6) * DT; if ((o.face > 0 && o.x > o.x1) || (o.face < 0 && o.x < o.x0)) { o.st = 'turn'; o.t = 0; }
  }
  // sun on the skin, and what waits in the dark
  heat() {
    const h = this.s.h, zs = h.low ? [.3, .9, 1.4] : h.st === 'glide' ? [] : [.3, 1.5, 2.6]; let n = 0; if (this.L.mild === undefined) for (const z of zs) if (this.lit(h.x, h.z + z)) n++; h.sun = n / 3;
    let q = n === 3 ? 1 : n === 2 ? .65 : 0; for (const b of this.beam) { if (this.segDist(h.x, h.z + 1.4, b) < .95 || this.segDist(h.x, h.z + .5, b) < .6) { q = max(q, 2.4); h.beam = 1; } }
    if (q) h.heat += DT * q / BURN; else if (!h.beam) h.heat = max(0, h.heat - DT / COOL); h.beam = 0; if (h.heat >= 1) { this.kill('burn'); return; }
    if (this.L.mites) { let safe = n > 0; for (const d of [-2.8, -1.9, -1, 1, 1.9, 2.8]) if (!safe && this.lit(h.x + d, h.z + 1.4)) safe = true; for (const b of this.beam) if (this.segDist(h.x, h.z + 1.5, b) < 4.6) safe = true; for (const g of this.L.glow || []) if (hypot(h.x - g[0], h.z + 1.4 - g[1]) < g[2]) safe = true; h.dark = safe ? max(0, h.dark - DT / .5) : h.dark + DT / BITE; if (h.dark >= 1) this.kill('mites'); }
  }
}
export { TALL, LOW, RUN, JUMP, HW };
