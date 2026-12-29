// Pictures of the real game: node tools/look.mjs '[["js run in the page", "file.jpg"], ...]' [w h] [query]. Build first.
import { open } from './shot.mjs';
const [list, w = 1280, h = 720, q = 'test=1&q=high'] = process.argv.slice(2), g = await open({ query: q, w: +w, h: +h });
// at(chapter, x, z, seconds, input): put Tamsin somewhere; cp(chapter, n): start at a checkpoint; film(k, t): a moment of a film
await g.eval(`window.at=(id,x,z,s=.6,I={})=>{T.G.opt.hints=0;T.stage(id);T.play();T.W.god=1;T.put(x,z);T.run(s,I,12)};window.cp=(id,n,s=.6,I={})=>{T.stage(id,n);T.play();T.run(s,I,8)};window.filmAt=(k,t,cp=0)=>{const F=T.FILMS[k];T.stage(F.place,cp);if(!cp&&F.x!==undefined)T.put(F.x);T.film(k,()=>{});T.G.film.t=Math.max(0,t-1);T.run(Math.min(1,t),{},14)}`);
for (const [js, f] of (list.endsWith('.mjs') ? (await import(list)).default : JSON.parse(list))) try { const r = await g.eval(js + ';null'); await g.shot(f); console.log(f, await g.eval('T.G.state+" "+T.W.s.h.x.toFixed(1)+","+T.W.s.h.z.toFixed(1)'), r ?? ''); } catch (e) { console.log(f, e.message.slice(0, 700)); }
const L = [...new Set(g.logs.filter(l => !/ReadPixels|GPU stall|gvt1/.test(l)))]; if (L.length) console.log(L.join('\n').slice(0, 3000)); g.close(); setTimeout(() => process.exit(0), 300);
