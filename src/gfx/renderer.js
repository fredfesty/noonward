// Deferred HDR renderer: shadows, occlusion, volumetric light, hundreds of point lights, temporal anti-aliasing, bloom.
import { gl, canvas, caps, Program, programs, tex, freeTex, fbo, freeFbo, target, tri, blend } from './gl.js';
import * as G from './shaders_gen.js';
import * as S from './shaders.js';
import * as W from './ground.js';
import { simpler } from './lod.js';
import { m4, perspective, ortho, lookAt, mul4, inv4, hypot, min, max, floor, clamp, PI } from '../core/math.js';

const IN = 28, FXN = 16, ZERO = new Array(12).fill(0);
export const FX = { GLOW: 0, SPARK: 1, FIRE: 2, SMOKE: 3, RING: 4, FLASH: 5, ORB: 6, NEEDLE: 7, BOLT: 8, WAVE: 9, HELIX: 10, RICO: 11, FLAME: 12, EXHAUST: 13, PLASMA: 14, CHARGE: 15, ARC: 16, SHIELD: 17, MOTE: 18, BEAM: 19, AIM: 20, HALO: 21, EMBER: 22, RETICLE: 23, BUBBLE: 24 };
// px: most pixels to work out per frame, lod: how long (in 720ths of the picture's height) a triangle's side may be before a finer model is taken
export const QUALITY = {
  ultra: { scale: 1, fog: 28, shadow: 3072, ao: 1, det: 1024, fire: 2048, lod: 1.6 },
  high: { scale: 0.9, fog: 18, shadow: 2048, ao: 1, det: 1024, fire: 2048, lod: 2.2 },
  medium: { scale: 0.72, fog: 12, shadow: 1536, ao: 1, det: 512, fire: 1024, lod: 3, px: 1500000 },
  low: { scale: 0.8, fog: 7, shadow: 1024, ao: 0, det: 512, fire: 512, lod: 19, px: 560000, lite: 1 },
};

// models that keep their looks longer (above 1) or can be made simpler sooner (below 1)
const KEEP = { hide: 2.4, junk: 3, crate: 3, lens: 2, mirror: 2, rib: 1.2, rib2: 1.2, crystal: .8, row1: .55, row2: .55, wheel: .7, stem: 1.1, butte: .35, pillar1: .6, pillar2: .6, spire: .8, trunk: .7, p_petal: 1.6, petal: 1.3, mastp: .7, rail: .8, girder: .7, fern: 1.1, z_far: 1 };
export class Renderer {
  constructor() {
    this.canvas = canvas; this.q = Object.assign({}, QUALITY.low); this.vars = {}; this.eye = [0, -30, 6]; this.meshes = {}; this.lists = new Map(); this.frame = 0; this.stats = { gpu: 0 };
    this.fxA = [new Float32Array(FXN * 4096), new Float32Array(FXN * 2048), new Float32Array(FXN * 4096)]; this.fxN = [0, 0, 0]; this.lA = new Float32Array(8 * 256); this.lN = 0; this.dA = new Float32Array(8 * 64); this.dN = 0;
    this.V = m4(); this.P = m4(); this.PJ = m4(); this.VP = m4(); this.VPn = m4(); this.PVP = m4(); this.IVP = m4(); this.IVPn = m4(); this.SV = m4(); this.SP = m4(); this.SVP = m4(); this.reset = true; this.dyn = 1;
    const P = this.p = {};
    P.detH = new Program('detailH', G.DETAIL_H); P.detN = new Program('detailN', G.DETAIL_N); P.env = new Program('env', G.ENV); P.fire = new Program('fire', G.FIRE); P.noise = new Program('noise', G.NOISETEX);
    P.shadow = new Program('shadow', S.SHADOW_FS, S.SHADOW_VS); P.ssk = new Program('shadowskin', S.SHADOW_FS, S.SHADOW_VS, '#define SKIN\n'); P.ao = new Program('ao', S.AO_FS); P.aob = new Program('aoblur', S.AOBLUR_FS); P.fogup = new Program('fogup', S.FOGUP_FS);
    P.pl = new Program('points', S.PL_FS, S.PL_VS); P.taa = new Program('taa', S.TAA_FS); P.fx = new Program('fx', S.FX_FS, S.FX_VS); P.dist = new Program('distort', S.DIST_FS, S.DIST_VS); P.down = new Program('down', S.DOWN_FS); P.up = new Program('up', S.UP_FS); P.final = new Program('final', S.FINAL_FS); P.copy = new Program('copy', S.COPY_FS); P.cau = new Program('caustic', S.CAUSTIC_FS); P.gsh = new Program('gshadow', W.GSHADOW_FS, W.GSHADOW_VS); P.cast = new Program('cast', W.GSHADOW_FS, W.CAST_VS);
  }
  // the programs that differ from one quality to the next
  variant(q) {
    const l = q.lite ? 1 : 0, D = l ? '#define LITE\n' : '', V = this.vars, get = (k, f) => V[k] || (V[k] = f());
    return { gbuf: get('gb' + l, () => new Program('gbuffer', S.GBUF_FS, S.GBUF_VS, D)), gsk: get('gs' + l, () => new Program('gbufskin', S.GBUF_FS, S.GBUF_VS, D + '#define SKIN\n')), grd: get('gr' + l, () => new Program('ground', W.GROUND_FS, W.GROUND_VS, D)), light: get('li' + l, () => new Program('light', S.LIGHT_FS, undefined, D)), fog: get('fo' + q.fog, () => new Program('fog', S.FOG_FS, undefined, `#define STEPS ${q.fog}\n`)) };
  }
  // change over once the graphics driver has the programs ready, so that the game never stands still for it
  setQuality(name) { const q = QUALITY[name], v = this.variant(q); this.want = { q, v }; }
  swap() { const w = this.want; if (!w || !Object.values(w.v).every(p => p.ready || p.done())) return false; for (const p of Object.values(w.v)) p.finish(); Object.assign(this.p, w.v); const { det, fire } = this.q; this.q = Object.assign({}, w.q, { det, fire }); this.want = null; if (this.shN !== this.q.shadow) this.setShadow(this.q.shadow); this.W = 0; return true; }
  // how fast is this card? Milliseconds for a small, fixed piece of work
  bench() { const t = tex(192, 192, 'rgba8'), f = fbo([t]), b = new Uint8Array(4), p = this.p.fire, go = () => { const a = performance.now(); target(f); p.use({ uSeed: 1 }); tri(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); return performance.now() - a; }; blend(null); gl.disable(gl.DEPTH_TEST); go(); const ms = min(go(), go(), go()); freeFbo(f); freeTex(t); return ms; }
  async init(assets, tick = () => { }, pick = () => 'ultra') {
    const wait = async (list, a, b) => { for (let i = 0; i < list.length; i++) { let n = 0; while (!list[i].done() && n++ < 2000) await tick(a + (b - a) * i / list.length, true); list[i].finish(); } };
    await wait([this.p.fire], .02, .05); this.speed = this.bench(); const name = pick(this.speed); this.quality = name; this.q = Object.assign({}, QUALITY[name]); Object.assign(this.p, this.variant(this.q)); await tick(.06);
    this.loadMeshes(assets); await tick(0.2); await wait([...programs], .2, .6); await tick(0.6); gl.disable(gl.DITHER); await this.makeTextures(tick); await tick(0.9); this.makeBuffers(); this.setShadow(this.q.shadow);
  }
  // ---------------------------------------------------------------- resources
  loadMeshes(list, skins = null) {
    if (!skins) { const s = list.filter(m => this.skins && this.skins(m.name)); if (s.length) { this.loadMeshes(s, this.skins); list = list.filter(m => !s.includes(m)); } }
    // how far the lower part of a model reaches from its own upright axis
    this.wide = this.wide || {}; for (const m of list) { let q = 0; for (let i = 0; i < m.n; i++) { const z = m.bb[2] + m.pos[i * 3 + 2] * (m.bb[5] - m.bb[2]) / 65535; if (z < -.3 || z > 4) continue; const x = m.bb[0] + m.pos[i * 3] * (m.bb[3] - m.bb[0]) / 65535, y = m.bb[1] + m.pos[i * 3 + 1] * (m.bb[4] - m.bb[1]) / 65535; q = max(q, x * x + y * y); } this.wide[m.name] = Math.sqrt(q); }
    const chain = []; if (!skins) { list = list.slice(); for (const m of [...list]) { const L = simpler(m); L.forEach((q, i) => { q.name = m.name + '#' + (i + 1); list.push(q); }); if (L.length) chain.push([m.name, m.e, L.map(q => [q.name, q.e])]); } }
    let nv = 0, ni = 0; for (const m of list) { nv += m.n; ni += m.m; }
    const vb = new ArrayBuffer(nv * 20), u16 = new Uint16Array(vb), i16 = new Int16Array(vb), u8 = new Uint8Array(vb), ib = new Uint32Array(ni); let v0 = 0, i0 = 0;
    for (const m of list) {
      for (let i = 0; i < m.n; i++) { const o = (v0 + i) * 10; u16[o] = m.pos[i * 3]; u16[o + 1] = m.pos[i * 3 + 1]; u16[o + 2] = m.pos[i * 3 + 2]; i16[o + 4] = m.nrm[i * 2]; i16[o + 5] = m.nrm[i * 2 + 1]; const b = o * 2 + 12; for (let k = 0; k < 4; k++) { u8[b + k] = m.col[i * 4 + k]; u8[b + 4 + k] = m.par[i * 4 + k]; } }
      for (let i = 0; i < m.m; i++) ib[i0 + i] = m.idx[i] + v0;
      this.meshes[m.name] = { name: m.name, first: i0 * 4, count: m.m, b0: m.bb.slice(0, 3), b1: [m.bb[3] - m.bb[0], m.bb[4] - m.bb[1], m.bb[5] - m.bb[2]], bb: m.bb, tex: m.tex || 1, skin: !!skins, data: new Float32Array(IN * 16), n: 0, off: 0, vao: null }; v0 += m.n; i0 += m.m;
    }
    for (const [n, e, L] of chain) { const b = this.meshes[n], f = KEEP[n] || 1; b.e = e * f; b.lods = L.map(([k, q]) => { const l = this.meshes[k]; l.e = q * f; return l; }); b.lods.forEach((l, i) => { l.low = b.lods[min(i + 1, b.lods.length - 1)]; }); b.low = b.lods[0]; }
    // near things first, so the depth test can skip whatever they hide
    const rank = n => /^(b_|s_)/.test(n) ? 5 : 1; this.order = Object.values(this.meshes).sort((a, b) => rank(a.name) - rank(b.name));
    this.tris = (this.tris || 0) + ni / 3; const vao = gl.createVertexArray(); for (const m of list) this.meshes[m.name].vao = vao; gl.bindVertexArray(vao); const B = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, B); gl.bufferData(gl.ARRAY_BUFFER, vb, gl.STATIC_DRAW);
    const at = (l, n, t, norm, off) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, t, norm, 20, off); }; at(0, 3, gl.UNSIGNED_SHORT, true, 0); at(1, 2, gl.SHORT, true, 8); at(2, 4, gl.UNSIGNED_BYTE, true, 12); at(3, 4, gl.UNSIGNED_BYTE, true, 16);
    if (skins) { const wb = new Uint8Array(nv * 8); let q = 0; for (const m of list) { wb.set(skins(m.name)(m), q * 8); q += m.n; } const W2 = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, W2); gl.bufferData(gl.ARRAY_BUFFER, wb, gl.STATIC_DRAW); gl.enableVertexAttribArray(11); gl.vertexAttribPointer(11, 4, gl.UNSIGNED_BYTE, false, 8, 0); gl.enableVertexAttribArray(12); gl.vertexAttribPointer(12, 4, gl.UNSIGNED_BYTE, true, 8, 4); }
    const I = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, I); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ib, gl.STATIC_DRAW);
    if (!this.iB) { this.iB = gl.createBuffer(); this.iCap = 0; this.iD = new Float32Array(IN * 1024); } for (let l = 4; l < 11; l++) { gl.enableVertexAttribArray(l); gl.vertexAttribDivisor(l, 1); } gl.bindVertexArray(null);
  }
  makeBuffers() {
    const mk = (attrs) => { const v = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b); for (let i = 0; i < attrs; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, attrs * 16, i * 16); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null); return { v, b }; };
    this.bD = new Float32Array(384 * 48); this.bT = tex(48, 96, 'rgba32f', { filter: 'nearest' }); this.bN = 0; this.makeSoft(); this.fxV = mk(4); this.lV = mk(2); this.dV = mk(2);
  }
  makeSoft() {
    this.cD = new Float32Array(9000); this.kV = new Float32Array(14 * 4000); this.kX = new Uint32Array(20000); this.cN = this.kN = this.kI = this.kS = 0; const vao = this.kA = gl.createVertexArray(); this.kB = gl.createBuffer(); this.kE = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.kB); [[0, 3, 0], [1, 3, 12], [2, 4, 24], [3, 4, 40]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 56, o); }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.kE);
    this.cA = gl.createVertexArray(); this.cB = gl.createBuffer(); gl.bindVertexArray(this.cA); gl.bindBuffer(gl.ARRAY_BUFFER, this.cB); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0); gl.bindVertexArray(null);
  }
  softUp() { if (this.kI) { gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, this.kB); gl.bufferData(gl.ARRAY_BUFFER, this.kV.subarray(0, this.kN * 14), gl.DYNAMIC_DRAW); gl.bindVertexArray(this.kA); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.kE); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, this.kX.subarray(0, this.kI), gl.DYNAMIC_DRAW); gl.bindVertexArray(null); } if (this.cN) { gl.bindBuffer(gl.ARRAY_BUFFER, this.cB); gl.bufferData(gl.ARRAY_BUFFER, this.cD.subarray(0, this.cN * 3), gl.DYNAMIC_DRAW); } }
  drawSoft(n) { if (!n) return; gl.bindVertexArray(this.kA); gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_INT, 0); gl.bindVertexArray(null); }
  async makeTextures(tick) {
    const { det, fire } = this.q, p = this.p, mip = s => floor(Math.log2(s)) + 1, one = (pr, t, u, o) => { const f = fbo([t], null, o); target(f); pr.use(u); tri(); freeFbo(f); },
      // the slow ones piece by piece: a weak card that is kept busy too long at once is reset by its driver
      slowly = async (pr, t, u, o, k, a, b) => { for (let y = 0; y < k; y++) { const f = fbo([t], null, o); target(f); gl.enable(gl.SCISSOR_TEST); pr.use(u); for (let x = 0; x < k; x++) { gl.scissor(floor(x * f.w / k), floor(y * f.h / k), Math.ceil(f.w / k), Math.ceil(f.h / k)); tri(); gl.flush(); } gl.disable(gl.SCISSOR_TEST); freeFbo(f); await tick(a + (b - a) * (y + 1) / k); } }; blend(null); gl.disable(gl.DEPTH_TEST);
    this.det = tex(det, det, 'rgba8', { layers: 8, mips: mip(det), wrap: 'repeat', filter: 'mip', aniso: this.q.lite ? 0 : 4 }); const H = tex(det, det, 'rgba16f', { wrap: 'repeat' });
    for (let l = 0; l < 8; l++) { await slowly(p.detH, H, { uL: l }, undefined, 2, .6 + l * .015, .61 + l * .015); await slowly(p.detN, this.det, { uH: H, uL: l, uN: det }, { layer: l }, 2, .61 + l * .015, .615 + l * .015); } gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.det.t); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); freeTex(H);
    this.envT = tex(256, 256, 'rgba16f', { mips: 7, filter: 'mip' }); for (let m = 0; m < 7; m++) one(p.env, this.envT, { uR: m / 6 }, { mip: m });
    this.fire = tex(fire, fire, 'rgba8', { layers: 2 }); for (let l = 0; l < 2; l++) await slowly(p.fire, this.fire, { uSeed: l + 1 }, { layer: l }, 8, .74 + l * .07, .81 + l * .07);
    this.noise = tex(512, 512, 'rgba8', { mips: 10, wrap: 'repeat', filter: 'mip' }); one(p.noise, this.noise, {}); gl.bindTexture(gl.TEXTURE_2D, this.noise.t); gl.generateMipmap(gl.TEXTURE_2D);
    this.cau = tex(512, 512, 'rgba16f', { mips: 10, wrap: 'repeat', filter: 'mip' }); this.cauF = fbo([this.cau]);
  }
  // ---------------------------------------------------------------- the current track: geometry from view/worldmesh.js
  setGround(g) {
    if (this.gr) { gl.deleteVertexArray(this.gr.vao); gl.deleteBuffer(this.gr.vb); gl.deleteBuffer(this.gr.ib); } if (!g) { this.gr = null; return; }
    const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, g.v, gl.STATIC_DRAW); [[0, 3, 0], [1, 3, 12], [2, 4, 24], [3, 4, 40]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 56, o); }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.i, gl.STATIC_DRAW); gl.bindVertexArray(null);
    this.gr = { vao, vb, ib, n: g.i.length, solid: g.solid ?? g.i.length };
  }
  drawGround(pr, all) { const g = this.gr; if (!g) return; gl.bindVertexArray(g.vao); gl.drawElements(gl.TRIANGLES, all ? g.n : g.solid, gl.UNSIGNED_INT, 0); gl.bindVertexArray(null); }
  setShadow(n) { if (this.sh) { freeTex(this.sh); freeFbo(this.shF); } this.sh = tex(n, n, 'd32', { compare: true, filter: 'linear' }); this.shF = fbo([], this.sh); this.shN = n; }
  resize(W, H) { // output size in device pixels
    const px = this.q.px || 1e9, fit = min(1, Math.sqrt(px / (W * H * this.q.scale ** 2))) * this.q.scale * this.dyn, w = max(320, Math.round(W * fit)), h = max(180, Math.round(H * fit)); if (this.q.lite) { const k = min(1, 1.25 * w / W); W = Math.round(W * k); H = Math.round(H * k); } if (this.W === W && this.H === H && this.w === w && this.h === h) return; this.W = W; this.H = H; this.w = w; this.h = h; if (this.canvas.width !== W) this.canvas.width = W; if (this.canvas.height !== H) this.canvas.height = H;
    if (this.T) { for (const k in this.T) freeTex(this.T[k]); for (const k in this.F) freeFbo(this.F[k]); for (const b of this.bl) { freeTex(b.t); freeFbo(b.f); } } const hw = (w + 1) >> 1, hh = (h + 1) >> 1;
    const T = this.T = { g0: tex(w, h, 'rgba8', { filter: 'nearest' }), g1: tex(w, h, 'rgba16f', { filter: 'nearest' }), g2: tex(w, h, 'r11g11b10', { filter: 'nearest' }), vel: tex(w, h, 'rg16f', { filter: 'nearest' }), d: tex(w, h, 'd32', { filter: 'nearest' }), ao0: tex(hw, hh, 'rg16f'), ao1: tex(hw, hh, 'rg16f'), fog: this.q.lite ? tex((hw + 1) >> 1, (hh + 1) >> 1, 'rgba16f') : tex(hw, hh, 'rgba16f'), lit: tex(w, h, 'rgba16f'), h0: tex(w, h, 'rgba16f'), h1: tex(w, h, 'rgba16f'), hdr: tex(w, h, 'rgba16f'), ds: tex(hw, hh, 'rg16f') };
    this.F = { g: fbo([T.g0, T.g1, T.g2, T.vel], T.d), ao0: fbo([T.ao0]), ao1: fbo([T.ao1]), fog: fbo([T.fog]), lit: fbo([T.lit]), h0: fbo([T.h0]), h1: fbo([T.h1]), hdr: fbo([T.hdr]), ds: fbo([T.ds]) };
    this.bl = []; let bw = hw, bh = hh; for (let i = 0; i < 7 && min(bw, bh) > 4; i++) { const t = tex(bw, bh, 'rgba16f'); this.bl.push({ t, f: fbo([t]), w: bw, h: bh }); bw = (bw + 1) >> 1; bh = (bh + 1) >> 1; } this.reset = true;
  }
  // ---------------------------------------------------------------- submission
  // where the next picture is taken from: decides how fine each model is drawn, and on weak cards what can be left out
  look(cam) { const n = v => { const l = hypot(...v) || 1; return v.map(q => q / l); }, f = n([0, 1, 2].map(k => cam.at[k] - cam.eye[k])), u = cam.up || [0, 0, 1], t = Math.tan(cam.fov / 2); this.eye = cam.eye; this.lodK = 360 / t; this.view = this.q.lite ? { e: cam.eye, f, r: n([f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]]), w: t * this.w / this.h * 1.04 } : null; }
  begin() { for (const k in this.meshes) this.meshes[k].n = 0; this.fxN[0] = this.fxN[1] = this.fxN[2] = 0; this.lN = 0; this.dN = 0; this.bN = 0; this.cN = 0; this.kN = 0; this.kI = 0; this.kS = 0; }
  // fr: 16 bone matrices now, pv: the same a frame ago (flat arrays)
  body(name, now, prev, o) { const r = this.bN++; if (r >= 48) return; this.bD.set(now, r * 384); this.bD.set(prev, r * 384 + 192); this.mesh(name, ZERO, Object.assign({}, o, { vx: r, vy: 0, vz: 0 })); }
  // T: 3x4 transform. o: flash, glow, burn, wobble, seed, hero, vx, vy, vz (movement since last frame)
  mesh(name, T, o = null) {
    let m = this.meshes[name]; if (!m && name.startsWith('z_') && this.meshes[name.slice(2)]) { m = this.meshes[name] = Object.assign({}, this.meshes[name.slice(2)], { name, data: new Float32Array(IN * 16), n: 0 }); this.order.push(m); if (m.lods) m.lods = m.lods.map((l, i) => { const c = this.meshes[name + '#' + (i + 1)] = Object.assign({}, l, { name: name + '#' + (i + 1), data: new Float32Array(IN * 16), n: 0 }); this.order.push(c); return c; }); } if (!m) { if (!this.warned) this.warned = {}; if (!this.warned[name]) { this.warned[name] = 1; console.warn('missing mesh ' + name); } return; }
    if (this.view && T !== ZERO) { // wholly outside the picture, and too far away for its shadow to fall into it
      const B = m.bb, V = this.view, sx = hypot(T[0], T[4], T[8]), sy = hypot(T[1], T[5], T[9]), sz = hypot(T[2], T[6], T[10]), a = (B[0] + B[3]) / 2, b = (B[1] + B[4]) / 2, c = (B[2] + B[5]) / 2, R = hypot((B[3] - B[0]) * sx, (B[4] - B[1]) * sy, (B[5] - B[2]) * sz) / 2, x = T[0] * a + T[1] * b + T[2] * c + T[3] - V.e[0], y = T[4] * a + T[5] * b + T[6] * c + T[7] - V.e[1], z = T[8] * a + T[9] * b + T[10] * c + T[11] - V.e[2];
      const f = x * V.f[0] + y * V.f[1] + z * V.f[2], u = Math.abs(x * V.r[0] + y * V.r[1] + z * V.r[2]); if (f < -R || u > max(f, 0) * V.w + R * 1.15 + (y < 0 ? 1 : 5)) return; }
    if (m.lods) { const e = this.eye, d = hypot(T[3] - e[0], T[7] - e[1], T[11] - e[2]), k = this.lodK * hypot(T[0], T[4], T[8]) / max(d, 1); let g = -1; while (g + 1 < m.lods.length && m.lods[g + 1].e * k < this.q.lod) g++; if (g >= 0) m = m.lods[g]; }
    let i = m.n * IN; if (i + IN > m.data.length) { const d = new Float32Array(m.data.length * 2); d.set(m.data); m.data = d; } const d = m.data; m.n++; for (let k = 0; k < 12; k++) d[i + k] = T[k];
    if (o) { d[i + 12] = o.vx || 0; d[i + 13] = o.vy || 0; d[i + 14] = o.vz || 0; d[i + 15] = o.fade !== undefined && o.fade < 1 ? -1 - o.fade : (o.flash || 0); d[i + 16] = o.glow === undefined ? 1 : o.glow; d[i + 17] = o.burn || 0; d[i + 18] = o.wobble || 0; d[i + 19] = min(o.seed || 0, 0.99) + (o.hero ? 1 : 0); }
    if (!o) { d[i + 12] = d[i + 13] = d[i + 14] = d[i + 15] = 0; d[i + 16] = 1; d[i + 17] = d[i + 18] = d[i + 19] = 0; } const c = o && o.tint, q = o && o.tint2; d[i + 20] = c ? c[0] : 1; d[i + 21] = c ? c[1] : 1; d[i + 22] = c ? c[2] : 1; d[i + 24] = q ? q[0] : 1; d[i + 25] = q ? q[1] : 1; d[i + 26] = q ? q[2] : 1;
  }
  fx(layer, type, x, y, z, hw, hh, rot, age, r, g, b, a, seed = 0, p1 = 0, p2 = 0, soft = -1) {
    let A = this.fxA[layer], i = this.fxN[layer]++ * FXN; if (i + FXN > A.length) { const n = new Float32Array(A.length * 2); n.set(A); A = this.fxA[layer] = n; }
    A[i] = x; A[i + 1] = y; A[i + 2] = z; A[i + 3] = type; A[i + 4] = hw; A[i + 5] = hh; A[i + 6] = rot; A[i + 7] = age; A[i + 8] = r; A[i + 9] = g; A[i + 10] = b; A[i + 11] = a; A[i + 12] = seed; A[i + 13] = p1; A[i + 14] = p2; A[i + 15] = soft;
  }
  // shade throwers nobody sees: line pieces in the plane of the game, pulled out sideways from y0 to y1
  cast(s, y0 = -14, y1 = 14) {
    const L = hypot(s[2] - s[0], s[3] - s[1]), n = max(1, Math.ceil(L / 4)), D = this.cD, need = (this.cN + n * 6) * 3; if (need > D.length) { this.cD = new Float32Array(max(need, D.length * 2)); this.cD.set(D); } const A = this.cD; let o = this.cN * 3;
    for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, x0 = s[0] + (s[2] - s[0]) * a, z0 = s[1] + (s[3] - s[1]) * a, x1 = s[0] + (s[2] - s[0]) * b, z1 = s[1] + (s[3] - s[1]) * b; for (const [x, y, z] of [[x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y0, z0], [x1, y1, z1], [x0, y1, z0]]) { A[o++] = x; A[o++] = y; A[o++] = z; } } this.cN += n * 6;
  }
  // cloth and other soft sheets made anew every frame: nu x nv points, P(i, j) gives [x, y, z, nx, ny, nz]. Sheets that throw shade come first
  sheet(nu, nv, P, col, kind, o = {}) {
    const v0 = this.kN, nn = nu * nv, ni = (nu - 1) * (nv - 1) * 6; if ((v0 + nn) * 14 > this.kV.length) { const a = new Float32Array(this.kV.length * 2 + nn * 14); a.set(this.kV); this.kV = a; } if (this.kI + ni > this.kX.length) { const a = new Uint32Array(this.kX.length * 2 + ni); a.set(this.kX); this.kX = a; }
    const V = this.kV, X = this.kX; let q = v0 * 14; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = P(i, j); for (let k = 0; k < 6; k++) V[q++] = p[k]; V[q++] = (o.u ?? 1) * i / (nu - 1); V[q++] = (o.v ?? 1) * j / (nv - 1); V[q++] = o.extra || 0; V[q++] = kind; V[q++] = col[0]; V[q++] = col[1]; V[q++] = col[2]; V[q++] = o.param || 0; }
    let t = this.kI; for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) { const a = v0 + j * nu + i; X[t++] = a; X[t++] = a + 1; X[t++] = a + nu; X[t++] = a + 1; X[t++] = a + nu + 1; X[t++] = a + nu; } this.kN += nn; this.kI += ni; if (!o.noshade) this.kS = this.kI;
  }
  light(x, y, z, rad, r, g, b, air = 1) { if (this.lN >= 256) return; const i = this.lN++ * 8, A = this.lA; A[i] = x; A[i + 1] = y; A[i + 2] = z; A[i + 3] = rad; A[i + 4] = r; A[i + 5] = g; A[i + 6] = b; A[i + 7] = air; }
  distort(x, y, z, rad, k, type = 0, seed = 0) { if (this.dN >= 64) return; const i = this.dN++ * 8, A = this.dA; A[i] = x; A[i + 1] = y; A[i + 2] = z; A[i + 3] = rad; A[i + 4] = k; A[i + 5] = type; A[i + 6] = seed; A[i + 7] = 0; }
  // ---------------------------------------------------------------- frame
  drawMeshes(pr, shadow, skin = false) {
    if (skin) { if (!this.bN) return; pr.set({ uBones: this.bT }); }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.iB); const u = pr.u; let cur = null;
    for (const m of this.order) { if (!m.n || m.skin !== skin || (shadow && m.name.startsWith('z_'))) continue; if (m.vao !== cur) gl.bindVertexArray(cur = m.vao); for (let l = 0; l < 7; l++) gl.vertexAttribPointer(4 + l, 4, gl.FLOAT, false, IN * 4, m.off + l * 16); gl.uniform3fv(u.uB0.l, m.b0); gl.uniform3fv(u.uB1.l, m.b1); if (!shadow) gl.uniform1f(u.uTexS.l, m.tex); const g = shadow && m.low || m; gl.drawElementsInstanced(gl.TRIANGLES, g.count, gl.UNSIGNED_INT, g.first, m.n); }
    gl.bindVertexArray(null);
  }
  render(cam, E, time, dt) {
     if (this.mute) return; // tests that only need the logic
    const { p, T, F, w, h } = this, fr = this.frame++, tq = this.timerStart(); gl.disable(gl.SCISSOR_TEST); gl.colorMask(true, true, true, true);
    // matrices
    const asp = w / h, near = 0.6, far = E.far || 160; perspective(this.P, cam.fov, asp, near, far); lookAt(this.V, cam.eye, cam.at, cam.up); mul4(this.VPn, this.P, this.V); this.PJ.set(this.P);
    const hal = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = floor(i / b); } return r; }, jx = (hal((fr % 8) + 1, 2) - 0.5) * 2 / w, jy = (hal((fr % 8) + 1, 3) - 0.5) * 2 / h; this.PJ[8] = jx; this.PJ[9] = jy; mul4(this.VP, this.PJ, this.V); inv4(this.IVP, this.VP); if (this.reset || cam.cut) { this.PVP.set(this.VPn); }
    const V3 = this.V, CR = [V3[0], V3[4], V3[8]], CU = [V3[1], V3[5], V3[9]], Z = [near, far], px = [1 / w, 1 / h];
    // instances
    if (this.bN) { gl.bindTexture(gl.TEXTURE_2D, this.bT.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 48, this.bN * 2, gl.RGBA, gl.FLOAT, this.bD, 0); }
    let tot = 0; for (const k in this.meshes) tot += this.meshes[k].n; if (this.iD.length < tot * IN) this.iD = new Float32Array(tot * IN * 2); let o = 0; for (const k in this.meshes) { const m = this.meshes[k]; if (!m.n) continue; m.off = o * 4; this.iD.set(m.data.subarray(0, m.n * IN), o); o += m.n * IN; }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.iB); if (this.iCap < o) { this.iCap = max(o * 2, 4096); } gl.bufferData(gl.ARRAY_BUFFER, this.iCap * 4, gl.DYNAMIC_DRAW); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.iD, 0, o);
    const sea = E.sea || [0, 0, .1, 0], sp = E.spot, water = { uCau: this.cau, uSea: sea, uSpP: sp ? sp.p : [0, 0, 0, 1], uSpD: sp ? sp.d : [1, 0, 0, .9], uSpC: sp ? sp.c : [0, 0, 0, 0] }; if (sea[0] > 0 || sea[1] > 0) { gl.disable(gl.DEPTH_TEST); blend(null); target(this.cauF); p.cau.use({ uTime: time }); tri(); gl.bindTexture(gl.TEXTURE_2D, this.cau.t); gl.generateMipmap(gl.TEXTURE_2D); }
    this.softUp();
    // shadow map, snapped to texels
    const L = E.L, c = E.focus || [cam.at[0], cam.at[1], -8], hx = E.shX || 34, hy = E.shY || 24, hz = E.shZ || 15; lookAt(this.SV, [c[0] + L[0] * 80, c[1] + L[1] * 80, c[2] + L[2] * 80], c, [0, 1, 0.01]); let r = 0, u = 0, z0 = 1e9, z1 = -1e9; const s = this.SV; for (let i = 0; i < 8; i++) { const x = (i & 1 ? hx : -hx), y = (i & 2 ? hy : -hy), z = (i & 4 ? hz : -hz); r = max(r, Math.abs(s[0] * x + s[4] * y + s[8] * z)); u = max(u, Math.abs(s[1] * x + s[5] * y + s[9] * z)); const d = s[2] * x + s[6] * y + s[10] * z; z0 = min(z0, d); z1 = max(z1, d); }
    const tx = 2 * r / this.shN, ty = 2 * u / this.shN, ox = s[0] * c[0] + s[4] * c[1] + s[8] * c[2], oy = s[1] * c[0] + s[5] * c[1] + s[9] * c[2], sx = ox - Math.round(ox / tx) * tx, sy = oy - Math.round(oy / ty) * ty; ortho(this.SP, -r - sx, r - sx, -u - sy, u - sy, 80 - z1 - 6, 80 - z0 + 2); mul4(this.SVP, this.SP, this.SV);
    target(this.shF); gl.depthMask(true); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); blend(null); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.6, 3); gl.disable(gl.CULL_FACE); p.shadow.use({ uVP: this.SVP, uTime: time }); this.drawMeshes(p.shadow, true); p.ssk.use({ uVP: this.SVP, uTime: time }); this.drawMeshes(p.ssk, true, true); p.gsh.use({ uVP: this.SVP }); if (this.gr && this.gr.solid) this.drawGround(p.gsh, false); this.drawSoft(this.kS); if (this.cN) { p.cast.use({ uVP: this.SVP }); gl.bindVertexArray(this.cA); gl.drawArrays(gl.TRIANGLES, 0, this.cN); gl.bindVertexArray(null); } gl.disable(gl.POLYGON_OFFSET_FILL);
    // g-buffer
    target(F.g); gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]); gl.clearBufferfv(gl.COLOR, 1, [0, 0, 1, 0]); gl.clearBufferfv(gl.COLOR, 2, [0, 0, 0, 0]); gl.clearBufferfv(gl.COLOR, 3, [0, 0, 0, 0]); gl.clearBufferfv(gl.DEPTH, 0, [1]); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    p.gbuf.use({ uVP: this.VP, uVPn: this.VPn, uPVP: this.PVP, uTime: time, uDet: this.det, uNoise: this.noise, uCam: cam.eye }); this.drawMeshes(p.gbuf, false); p.gsk.use({ uVP: this.VP, uVPn: this.VPn, uPVP: this.PVP, uTime: time, uDet: this.det, uNoise: this.noise, uCam: cam.eye }); this.drawMeshes(p.gsk, false, true); if (this.gr) { gl.disable(gl.CULL_FACE); p.grd.use({ uVP: this.VP, uVPn: this.VPn, uPVP: this.PVP, uTime: time, uDet: this.det, uNoise: this.noise, uCam: cam.eye, uWet: E.wet || 0, uNight: E.night || 0, uScr: E.scroll || 0 }); this.drawGround(p.grd, true); this.drawSoft(this.kI); } gl.disable(gl.CULL_FACE); gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    // occlusion
    target(F.ao0); if (this.q.ao) { p.ao.use({ uD: T.d, uN: T.g1, uIVP: this.IVP, uPx: px, uZ: Z, uF: 0.5 / Math.tan(cam.fov / 2), uFrame: fr }); tri(); target(F.ao1); p.aob.use({ uT: T.ao0, uDir: [2 / w, 0] }); tri(); target(F.ao0); p.aob.set({ uT: T.ao1, uDir: [0, 2 / h] }); tri(); } else { p.ao.use({ uD: T.d, uN: T.g1, uIVP: this.IVP, uPx: px, uZ: Z, uF: 0, uFrame: fr }); tri(); }
    // volumetric light
    const sh = { uSh: this.sh, uSVP: this.SVP, uShT: 1 / this.shN }; target(F.fog); p.fog.use(Object.assign({ uD: T.d, uNoise: this.noise, uIVP: this.IVP, uCam: cam.eye, uFogA: E.fogA, uFogK: E.fogK, uFog: E.fog, uTime: time, uFrame: fr, uWind: E.wind || [1, 0.3], uL: L }, sh, water)); tri();
    // surfaces lit by sun, fill, sky
    target(F.lit); p.light.use(Object.assign({ uG0: T.g0, uG1: T.g1, uG2: T.g2, uD: T.d, uAO: T.ao0, uEnv: this.envT, uNoise: this.noise, uIVP: this.IVP, uCam: cam.eye, uL: L, uKey: E.key, uSky: E.sky, uGnd: E.gnd, uFillD: E.fillD, uFill: E.fill, uRim: E.rim, uEnvK: E.envK, uEnvS: E.envS, uEnvR: E.envR, uFrame: fr, uTime: time, uDeep: E.deep || [1, 1, 1, 50], uSkZ: E.skZ || [.01, .015, .03], uSkH: E.skH || [.04, .05, .08], uSkK: E.skK || [.1, .1, .12], uSkC: E.skC || [1, 1, 1], uSkS: E.skS || [0, 0, 1, .002], uSkM: E.skM || [0, 0, 1, 0], uSkB: E.skB || [0, 0, 0, 0], uPrev: fr & 1 ? T.h0 : T.h1, uPVPc: this.PVP, uVPc: this.VPn, uRf: this.reset ? [0, 0] : [E.refl || 0, E.reflK || 0], uFar: E.far3 || E.skH || [0, 0, 0], uFarK: E.farK || 0 }, sh, water)); tri();
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.SRC_ALPHA, gl.ZERO, gl.ONE); p.fogup.use({ uT: T.fog, uAO: T.ao0, uD: T.d, uPx: [1 / T.fog.w, 1 / T.fog.h], uZ: Z }); tri();
    // point lights
    if (this.lN) { blend('add'); gl.bindVertexArray(this.lV.v); gl.bindBuffer(gl.ARRAY_BUFFER, this.lV.b); gl.bufferData(gl.ARRAY_BUFFER, this.lA.subarray(0, this.lN * 8), gl.DYNAMIC_DRAW); p.pl.use({ uV: this.V, uPr: [this.P[0], this.P[5]], uG0: T.g0, uG1: T.g1, uD: T.d, uAO: T.ao0, uFogT: T.fog, uIVP: this.IVP, uCam: cam.eye, uPx: px, uAir: E.air ?? 0.008 }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.lN); gl.bindVertexArray(null); }
    // temporal resolve
    blend(null); const a = fr & 1, hO = a ? F.h1 : F.h0, tO = a ? T.h1 : T.h0, tI = a ? T.h0 : T.h1; target(hO); p.taa.use({ uC: T.lit, uH: tI, uVel: T.vel, uD: T.d, uPx: px, uReset: this.reset || cam.cut ? 1 : 0 }); tri(); this.reset = false;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, hO.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, F.hdr.f); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    // sprites, beams, particles
    target(F.hdr); blend('pre'); p.fx.use({ uVP: this.VPn, uCam: cam.eye, uCR: CR, uCU: CU, uD: T.d, uNoise: this.noise, uFire: this.fire, uPx: px, uZ: Z, uTime: time, uAmb: E.sky, uKeyC: E.key }); gl.bindVertexArray(this.fxV.v); gl.bindBuffer(gl.ARRAY_BUFFER, this.fxV.b);
    for (let l = 0; l < 3; l++) if (this.fxN[l]) { gl.bufferData(gl.ARRAY_BUFFER, this.fxA[l].subarray(0, this.fxN[l] * FXN), gl.DYNAMIC_DRAW); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.fxN[l]); } gl.bindVertexArray(null);
    target(F.ds); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); if (this.dN) { blend('add'); p.dist.use({ uVP: this.VPn, uCR: CR, uCU: CU, uNoise: this.noise, uTime: time }); gl.bindVertexArray(this.dV.v); gl.bindBuffer(gl.ARRAY_BUFFER, this.dV.b); gl.bufferData(gl.ARRAY_BUFFER, this.dA.subarray(0, this.dN * 8), gl.DYNAMIC_DRAW); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.dN); gl.bindVertexArray(null); }
    // bloom
    blend(null); let src = T.hdr; this.bl.forEach((b, i) => { target(b.f); p.down.use({ uT: src, uPx: [1 / src.w, 1 / src.h], uFirst: i === 0 ? 1 : 0 }); tri(); src = b.t; }); blend('add'); for (let i = this.bl.length - 1; i > 0; i--) { const b = this.bl[i], t = this.bl[i - 1]; target(t.f); p.up.use({ uT: b.t, uPx: [1 / b.w, 1 / b.h], uK: E.bloomSpread ?? 0.85 }); tri(); }
    // grade and output
    blend(null); target(null, this.W, this.H); p.final.use({ uT: T.hdr, uB: this.bl[0].t, uDs: T.ds, uPx: px, uRes: [this.W, this.H], uTint: E.tint || [1, 1, 1], uLift: E.lift || [0, 0, 0], uExp: E.exp ?? 1, uBl: (E.bloom ?? 0.10) / 3, uCa: E.ca ?? 1, uVig: E.vig ?? 0.45, uSat: E.sat ?? 1.08, uCon: E.con ?? 1.06, uGrain: E.grain ?? 0.022, uTime: time, uFade: E.fade ?? 1, uFlash: E.flash || 0, uFlashC: E.flashC || [1, 1, 1], uCrt: E.crt ? 1 : 0, uSharp: E.sharp ?? 0.55, uWob: E.wob || 0 }); tri();
    this.PVP.set(this.VPn); this.timerEnd(tq);
  }
  timerStart() { const t = caps.timer; if (!t) return null; this.tq = this.tq || []; while (this.tq.length && gl.getQueryParameter(this.tq[0], gl.QUERY_RESULT_AVAILABLE)) { const q = this.tq.shift(); if (!gl.getParameter(t.GPU_DISJOINT_EXT)) { const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; this.stats.gpu += (ms - this.stats.gpu) * 0.1; this.stats.last = ms; } gl.deleteQuery(q); } if (this.tq.length > 6) return null; const q = gl.createQuery(); gl.beginQuery(t.TIME_ELAPSED_EXT, q); return q; }
  timerEnd(q) { if (q) { gl.endQuery(caps.timer.TIME_ELAPSED_EXT); this.tq.push(q); } }
}
export { caps };
