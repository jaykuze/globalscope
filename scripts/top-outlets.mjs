// The Top news bar's extra outlets: each outlet's top news video (most watched today among the last 36 hours,
// else the last 7 days). world = every country's national outlets; US = every US local TV station.
import { readFile, writeFile, readdir } from 'node:fs/promises';
const ROOT = new URL('../', import.meta.url);
const now = Date.now(), age = x => now - Date.parse(x.published || 0);
function best(o) {
  const vids = (o.stories || []).filter(x => x.id && x.src !== 'article' && !x.ad && age(x) < 7 * 864e5);
  const fresh = vids.filter(x => age(x) < 36 * 36e5);
  return (fresh.length ? fresh : vids).sort((a, b) => (b.daily || 0) - (a.daily || 0))[0];
}
async function from(dir, keepCode) {
  const out = [];
  for (const f of await readdir(new URL(dir, ROOT))) {
    if (!f.endsWith('.json')) continue;
    let d; try { d = JSON.parse(await readFile(new URL(dir + f, ROOT), 'utf8')); } catch { continue; }
    for (const o of d.outlets || []) {
      if (o.topical || o.viral || o.social || o.telegram) continue;
      const x = best(o); if (!x) continue;
      out.push({ id: x.id, title: x.title, outlet: o.name, published: x.published, views: x.views || 0, daily: x.daily || 0, ...(keepCode ? { where: f.replace('.json', '') } : {}) });
    }
  }
  const seen = new Set();
  return out.sort((a, b) => (b.daily || 0) - (a.daily || 0)).filter(x => !seen.has(x.outlet.toLowerCase()) && seen.add(x.outlet.toLowerCase()) && !seen.has(x.id) && seen.add(x.id)).slice(0, 80);
}
const res = { updated: new Date().toISOString(), world: await from('data/national/', true), US: await from('data/local/') };
await writeFile(new URL('data/top-outlets.json', ROOT), JSON.stringify(res));
console.log(`Top outlets: ${res.world.length} worldwide, ${res.US.length} US local stations`);
