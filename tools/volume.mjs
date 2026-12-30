// Works the volume rows in the real page with real mouse clicks and keys: down must go down, up must go up, and the ends must hold.
import { open } from './shot.mjs';
let bad = 0; const g = await open({ query: 'test=1&q=low', w: 1280, h: 720 });
const step = () => g.eval('T.R.mute=true;T.frame(1/60,T.input.poll());T.frame(1/60,T.input.poll());0'), val = k => g.eval(`T.G.opt.${k}`), heard = k => g.eval(k === 'mus' ? 'T.A().mv' : 'T.A().sv');
const click = async (x, y) => { for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await g.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); await step(); };
const press = async code => { const vk = { ArrowLeft: 37, ArrowRight: 39, ArrowDown: 40 }[code]; for (const type of ['keyDown', 'keyUp']) await g.send('Input.dispatchKeyEvent', { type, code, key: code, windowsVirtualKeyCode: vk }); await step(); };
const spot = (k, side) => g.eval(`(()=>{const u=T.ui,b=u.btn.find(b=>b.id==='${k}'),r=u.c.getBoundingClientRect(),s=r.height/720;return [r.left+b.${side}*s,r.top+(b.y+b.h/2)*s]})()`);
await g.eval(`T.G.back='title';T.go('options');0`); await step(); await step();
const see = async (what, k, act, want) => { const a = await val(k), h = await heard(k); await act(); const b = await val(k), i = await heard(k), ok = b === want(a) && Math.sign(i - h) === Math.sign(b - a); if (!ok) bad++; console.log(ok ? 'ok ' : 'BAD', k, what, a, '->', b, ' loudness', h?.toFixed(3), '->', i?.toFixed(3)); };
for (const k of ['mus', 'sfx']) for (const start of [5, 10, 1, 0]) {
  const set = () => g.eval(`T.G.opt.${k}=${start};0`).then(step), dn = a => Math.max(0, a - 1), up = a => Math.min(10, a + 1);
  await set(); await see('click left arrow ', k, async () => click(...await spot(k, 'xl')), dn);
  await set(); await see('click right arrow', k, async () => click(...await spot(k, 'xr')), up);
  await set(); await see('key left         ', k, () => press('ArrowLeft'), dn);
  await set(); await see('key right        ', k, () => press('ArrowRight'), up);
}
for (const k of ['mus', 'sfx']) { await g.eval(`T.G.opt.${k}=5;0`).then(step); await see('click the word  ', k, async () => { const [x, y] = await spot(k, 'x'); await click(x + 40, y); }, a => a); }
// the graphics row: one step at a time, and never round from the lightest to the heaviest
for (const [side, want] of [['xl', 'low'], ['xr', 'medium'], ['xl', 'low']]) { await click(...await spot('gfx', side)); const q = await g.eval('T.G.q'); if (q !== want) bad++; console.log(q === want ? 'ok ' : 'BAD', 'graphics', side, '->', q); }
await g.eval('T.R.mute=false;T.frame(1/60,T.none());0'); await g.shot(process.argv[2] || '/tmp/volume.jpg');
console.log(bad ? bad + ' wrong' : 'volume and graphics go the right way'); g.close(); setTimeout(() => process.exit(bad ? 1 : 0), 500);
