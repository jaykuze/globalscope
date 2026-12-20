// Quality control: runs after every update. Goes through every video on every topic tab and takes out any
// that break its category's rules, then writes data/qc-report.json (what it took out, and which rows are
// still short of 40 videos) for the daily quality-control agent to act on.
//
// The rules:
//  - Topic tabs (country pages and the Global page): a video must come from one of that tab's own channels
//    (a channel picked for that subject in outlets.json), never a general news channel.
//  - Kids: nothing about politics, crime, violence, war, drugs or adult subjects.
//  - Women: the women's-channels rule from fetch-news (a video plainly about men is left out).
//  - Music: only songs - no talk, interviews, reactions or podcasts in the genre rows; at most 2 per artist in a genre.
//  - No video twice in the same row (same ID, or the same title under another ID, e.g. a Short and a regular upload).
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { artistKey, PER_ARTIST } from './music-genres.mjs';
import { offTopic, tvOrFilm, ENT_TRUST } from './topic-guard.mjs';
import { fitsCountry } from './lang-guard.mjs';
// music genres that are a language of their own (a country's Latin or K-Pop row keeps its songs)
const LANG_GENRES = /^(latin|k-pop|j-pop|c-pop|afrobeats?|bollywood|reggaeton|regional mexican)/i;

const ROOT = new URL('../', import.meta.url);
const read = async p => JSON.parse(await readFile(new URL(p, ROOT), 'utf8'));
const save = (p, o) => writeFile(new URL(p, ROOT), JSON.stringify(o));
const ROW_MAX = 40;
// the same video is often posted twice under different IDs (a Short and a regular upload): same title = repeat
const tkey = x => { const t = (x.title || '').toLowerCase().replace(/#\w+/g, '').replace(/\bshorts?\b/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); return t.length >= 12 ? t.slice(0, 80) : x.id; };

const NOT_FOR_KIDS = /\b(trump|biden|harris|vance|obama|election|congress|senate|impeach\w*|epstein|politic\w*|democrat\w*|republican\w*|maga|war|wars|military|missile|bomb\w*|shoot\w*|shot|gun\w*|murder\w*|kill\w*|dead|death|died|stab\w*|crime|criminal|arrest\w*|police|prison|drug\w*|cocaine|overdose|sex\w*|nsfw|porn\w*|onlyfans|nude|explicit|horror|gore|terror\w*|abuse\w*|assault\w*|suicide)\b/i;
// news about politics doesn't belong on these tabs (a channel that posts it was set up wrong or isn't what it says)
const POLITICS = /\b(trump|biden|harris|vance|obama|putin|zelensky|netanyahu|epstein|election|congress|senate|parliament|impeach\w*|veto\w*|maga|democrats?|republicans?|g20|white house|prime minister)\b/i;
const NO_POLITICS = new Set(['teens', 'health', 'diy', 'sports', 'games', 'anime', 'women', 'streamers', 'tech', 'music']);
// Finance: a business channel's political segments don't count as finance unless they're about money or markets
const FINANCE = /\b(stocks?|shares|markets?|wall street|dow|s&p|nasdaq|invest\w*|earnings|ipo|bonds?|yields?|crypto\w*|bitcoin|economy|economic|inflation|fed|interest rates?|tariffs?|trade|prices?|jobs|unemployment|gdp|recession|bank\w*|money|dollar|oil|gold|budget|tax\w*|debt|mortgage|housing|retail|sales|profit|revenue|ceo|compan(y|ies)|business|billion|million|financ\w*)\b/i;
// Women: women's-sports channels are about women by definition; everywhere else the video must mention women
const MAGAZINE = /\b(vogue|elle|cosmopolitan|glamour|allure|refinery29|bazaar|vanity fair|marie claire|instyle|people|the 19th|harper|teen vogue|e! news|access hollywood|today)\b/i;
const WOMEN_ONLY = /\b(wnba|nwsl|wta|lpga|lionesses|uswnt|matildas|women's|womens)\b/i;
const NOT_MUSIC = /\b(interview|podcast|episode|reacts?|reaction|review|explained|breakdown|analysis|documentary|trailer|behind the scenes|talks (about|with)|in conversation|q ?& ?a|vlog|unboxing|tutorial|lesson|how to|press conference|speech|red carpet|announcement)\b/i;
const MEN = /\b(men's|mens|nba|nfl|mlb|nhl|atp|pga|boys?|man|husband|father|dad|king|he|his|him)\b/i;
const WOMEN = /\b(women|woman|women's|womens|female|ladies|girls?|queen|actress|wnba|wta|lpga|nwsl|uswnt|lionesses|she|her|mom|mother|wife|sister|daughter|bride)\b/i;

const cfg = await read('outlets.json');
import { loadDiscovered, mergeDiscovered } from './discovered.mjs';
mergeDiscovered(cfg, await loadDiscovered());
// which channels belong to which subject, per country
const topicChannels = {};   // code -> topic -> Set(names)
for (const [code, c] of Object.entries(cfg.countries)) {
  const t = topicChannels[code] = {};
  for (const [name, , , topics = ''] of c.topical || []) for (const tp of topics.split(' ')) {
    const k = tp === 'finance' ? 'stocks' : tp; (t[k] ||= new Set()).add(name);
  }
}
const ok = (topic, x) => {
  const text = `${x.title || ''}`;
  if (NO_POLITICS.has(topic) && POLITICS.test(text)) return 'politics';
  if (topic === 'teens' && NOT_FOR_KIDS.test(`${text} ${(x.desc || '').slice(0, 200)}`)) return 'not for kids';
  if (topic === 'women') {
    const both = `${text} ${(x.desc || '').slice(0, 300)}`;
    // a video plainly about men (and not mentioning women) is taken out; women's sports channels are always in
    if (!WOMEN_ONLY.test(x.outlet || '') && !WOMEN.test(both) && MEN.test(text)) return 'about men';
  }
  if (topic === 'stocks' && POLITICS.test(text) && !FINANCE.test(text)) return 'politics, not finance';
  if (topic === 'entertainment' && !tvOrFilm(x)) return 'not TV, movies or radio';
  // the strict subject check (a sports video on Finance, war news on DIY...): see topic-guard.mjs
  if (topic !== 'music') {
    const g = offTopic(topic, text, topic === 'stocks' && FINANCE.test(text));
    // a TV network's or radio station's own videos are its shows, even when a show is about music or sport
    if (g && !(topic === 'entertainment' && g.startsWith('about ') && ENT_TRUST.test(String(x.outlet || '')))) return g;
  }
  return '';
};

const report = { updated: new Date().toISOString(), removedTotal: 0, removedWhy: {}, removed: [], short: [], rows: 0, full: 0 };
const removed = (where, x, why) => { report.removedTotal++; const k = why.startsWith('from ') ? 'from another channel' : why.startsWith('more than') ? 'too many from one artist' : why; report.removedWhy[k] = (report.removedWhy[k] || 0) + 1; if (report.removed.length < 500) report.removed.push({ where, id: x.id, title: (x.title || '').slice(0, 90), outlet: x.outlet, why }); };

// 1) Global page topic tabs: data/topics/<topic>.json, one row per country
for (const f of await readdir(new URL('data/topics/', ROOT))) {
  if (!f.endsWith('.json')) continue;
  const topic = f.slice(0, -5), file = `data/topics/${f}`, d = await read(file);
  let changed = false;
  for (const row of d.rows || []) {
    const mine = topicChannels[row.code]?.[topic] || new Set(row.channels || []);
    const seen = new Set();
    const keep = (row.stories || []).filter(x => {
      let why = '';
      if (seen.has(x.id) || seen.has(tkey(x))) why = 'repeat';
      else if (topic !== 'music' && x.outlet && !mine.has(x.outlet) && !(row.channels || []).includes(x.outlet)) why = `not a ${topic} channel`;
      else if (!fitsCountry(row.code, x.title)) why = 'not in the country\'s language';
      else why = ok(topic, x);
      if (why) { removed(`Global · ${topic} · ${row.name}`, x, why); return false; }
      seen.add(x.id); seen.add(tkey(x)); return true;
    });
    if (keep.length !== (row.stories || []).length) { row.stories = keep; changed = true; }
    report.rows++; if (keep.length >= ROW_MAX) report.full++; else report.short.push({ where: `Global · ${topic} · ${row.name}`, videos: keep.length });
  }
  if (changed) await save(file, d);
}

// 2) Country pages: each topic channel's row (data/national/<code>.json)
for (const f of await readdir(new URL('data/national/', ROOT))) {
  if (!f.endsWith('.json')) continue;
  const code = f.slice(0, -5), file = `data/national/${f}`, d = await read(file);
  let changed = false;
  for (const o of d.outlets || []) {
    if (!o.topical || o.viral || o.chart) {   // news outlets and "going viral" rows: the language rule only
      const before = (o.stories || []).length;
      o.stories = (o.stories || []).filter(x => x.src === 'article' || fitsCountry(code, x.title) || (removed(`${code} · ${o.name}`, { ...x, outlet: x.outlet || o.name }, 'not in the country\'s language'), false));
      if (o.stories.length !== before) changed = true;
      continue;
    }
    const topic = o.topical.includes('finance') ? 'stocks' : o.topical[0];
    const seen = new Set();
    const keep = (o.stories || []).filter(x => {
      let why = '';
      if (seen.has(x.id) || seen.has(tkey(x))) why = 'repeat';
      else if (x.outlet && x.outlet !== o.name) why = `from ${x.outlet}, not ${o.name}`;   // a channel's row holds only its own videos
      else if (x.src !== 'article' && !o.topical.includes('music') && !fitsCountry(code, x.title)) why = 'not in the country\'s language';
      else why = o.topical.map(t => ok(t, { ...x, outlet: x.outlet || o.name })).find(Boolean) || '';
      if (why) { removed(`${code} · ${o.name}`, { ...x, outlet: x.outlet || o.name }, why); return false; }
      seen.add(x.id); seen.add(tkey(x)); return true;
    });
    if (keep.length !== (o.stories || []).length) { o.stories = keep; changed = true; }
    const vids = keep.filter(x => x.src !== 'article').length;
    if (o.topical.includes('music')) continue;   // music channels feed the genre rows; they have no row of their own
    report.rows++; if (vids >= ROW_MAX) report.full++; else report.short.push({ where: `${code} · ${o.name} (${o.topical.join(' ')})`, videos: vids });
  }
  if (changed) await save(file, d);
}

// 3) Music genre rows (data/music/<code>.json): songs only
for (const f of await readdir(new URL('data/music/', ROOT))) {
  if (!f.endsWith('.json') || f.startsWith('_')) continue;
  const file = `data/music/${f}`, d = await read(file);
  let changed = false;
  for (const g of d.genres || []) {
    const seen = new Set(), per = {};
    const keep = (g.stories || []).filter(x => {
      const a = artistKey(x);
      const why = seen.has(x.id) || seen.has(tkey(x)) ? 'repeat' : NOT_MUSIC.test(x.title || '') ? 'not a song'
        : !LANG_GENRES.test(g.genre || '') && !fitsCountry(f.slice(0, -5), x.title) ? 'not in the country\'s language'
        : (per[a] || 0) >= PER_ARTIST ? `more than ${PER_ARTIST} from ${a}` : '';
      if (!why) per[a] = (per[a] || 0) + 1;
      if (why) { removed(`${f.slice(0, -5)} · Music · ${g.genre}`, x, why); return false; }
      seen.add(x.id); seen.add(tkey(x)); return true;
    });
    if (keep.length !== (g.stories || []).length) { g.stories = keep; changed = true; }
    report.rows++; if (keep.length >= ROW_MAX) report.full++; else report.short.push({ where: `${f.slice(0, -5)} · Music · ${g.genre}`, videos: keep.length });
  }
  if (changed) await save(file, d);
}

// channels with many videos taken out are probably set up wrong (wrong handle / wrong topic): listed for the QC agent
const byChan = {};
for (const r of report.removed) { const k = `${r.where.split(' · ')[0]} · ${r.outlet}`; byChan[k] = (byChan[k] || 0) + 1; }
report.suspectChannels = Object.entries(byChan).filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1]).slice(0, 50).map(([channel, removed]) => ({ channel, removed }));
// 4) Breaking news bar (data/breaking.json): every video's title must say "breaking news", no repeats,
//    and each country's / state's bar is reported if it has fewer than 40
{
  const file = 'data/breaking.json'; let b = null; try { b = await read(file); } catch {}
  if (b) {
    const BRK = /\bbreaking[\s-]+news\b/i;
    const clean = (list, where) => { const seen = new Set(); return (list || []).filter(x => {
      const why = !BRK.test(x.title || '') ? 'title does not say breaking news' : (seen.has(x.id) || seen.has(tkey(x))) ? 'repeat' : '';
      if (why) { removed(where, x, why); return false; } seen.add(x.id); seen.add(tkey(x)); return true; }); };
    b.world = clean(b.world, 'Breaking news · World');
    report.rows++; if (b.world.length >= ROW_MAX) report.full++; else report.short.push({ where: 'Breaking news · World', videos: b.world.length });
    for (const [code, list] of Object.entries(b.countries || {})) {
      b.countries[code] = clean(list, `Breaking news · ${code}`);
      report.rows++; if (b.countries[code].length >= ROW_MAX) report.full++; else report.short.push({ where: `Breaking news · ${code}`, videos: b.countries[code].length });
    }
    for (const [st, list] of Object.entries(b.states || {})) b.states[st] = clean(list, `Breaking news · US-${st}`);
    await save(file, b);
  }
}
report.short.sort((a, b) => a.videos - b.videos);
report.short = report.short.slice(0, 400);
await save('data/qc-report.json', report);
console.log(`Quality control: ${report.removedTotal} videos taken out (${JSON.stringify(report.removedWhy)}), ${report.full}/${report.rows} rows have ${ROW_MAX}`);
