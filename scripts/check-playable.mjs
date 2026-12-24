// Tests every YouTube video in the site's data before it goes live, and takes out any that
// can't actually be played on the site: deleted, private, embedding turned off by the owner,
// age-restricted (YouTube won't play those in other sites), blocked in the US, or a premiere
// that hasn't started yet. Results are remembered in data/playable.json (good ones re-checked
// once a day, bad ones every 3 days) so each run only tests new videos.
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const DATA = join(ROOT, 'data');
const CACHE = join(DATA, 'playable.json');
const KEY = process.env.YT_API_KEY || '';
const NOW = Date.now(), DAY = 864e5;
const YT_ID = /^[A-Za-z0-9_-]{11}$/;
// fetch with a hard time limit on the whole download (a stalled connection can't hang the run)
async function hardFetch(url, ms) {
  const ctl = new AbortController(); let t;
  try {
    return await Promise.race([(async () => { const r = await fetch(url, { signal: ctl.signal }); return { ok: r.ok, status: r.status, body: await r.text() }; })(),
      new Promise((_, no) => { t = setTimeout(() => { ctl.abort(); no(new Error('timed out')); }, ms); })]);
  } finally { clearTimeout(t); }
}
const isYt = o => o && typeof o === 'object' && typeof o.id === 'string' && YT_ID.test(o.id) && (o.src == null || o.src === 'yt');

async function files(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...await files(p));
    else if (e.name.endsWith('.json') && p !== CACHE) out.push(p);
  }
  return out;
}
function walk(o, fn) {
  if (Array.isArray(o)) { o.forEach(x => walk(x, fn)); return; }
  if (o && typeof o === 'object') { fn(o); for (const v of Object.values(o)) walk(v, fn); }
}

let cache = {};
try { cache = JSON.parse(await readFile(CACHE, 'utf8')); } catch {}
const docs = [];
const ids = new Set();
for (const f of await files(DATA)) {
  let j; try { j = JSON.parse(await readFile(f, 'utf8')); } catch { continue; }
  docs.push([f, j]);
  walk(j, o => { if (isYt(o)) ids.add(o.id); });
}
const due = [...ids].filter(id => { const c = cache[id]; return !c || NOW - c.at > (c.ok ? DAY : 3 * DAY); });
console.log(`Playable check: ${ids.size} YouTube videos, ${due.length} to test`);

// With the YouTube key: 50 videos per request, full check
async function byApi(list) {
  let tested = 0;
  for (let i = 0; i < list.length; i += 50) {
    const batch = list.slice(i, i + 50);
    let j;
    try {
      const r = await hardFetch(`https://www.googleapis.com/youtube/v3/videos?part=status,contentDetails,snippet&fields=items(id,status(uploadStatus,privacyStatus,embeddable),contentDetails(regionRestriction,contentRating/ytRating),snippet/liveBroadcastContent)&id=${batch.join(',')}&key=${KEY}`, 20000);
      if (!r.ok) { console.log('Playable check: YouTube said', r.status, r.body.slice(0, 160)); return tested; }   // quota or key trouble: leave the rest untested (kept)
      j = JSON.parse(r.body);
    } catch (e) { console.log('Playable check:', e.message); continue; }
    const got = new Map((j.items || []).map(v => [v.id, v]));
    for (const id of batch) {
      const v = got.get(id);
      let why = '';
      if (!v) why = 'deleted or private';
      else {
        const s = v.status || {}, cd = v.contentDetails || {}, rr = cd.regionRestriction || {};
        if (s.privacyStatus && s.privacyStatus !== 'public' && s.privacyStatus !== 'unlisted') why = s.privacyStatus;
        else if (s.embeddable === false) why = 'embedding off';
        else if (s.uploadStatus && !['processed', 'uploaded'].includes(s.uploadStatus)) why = s.uploadStatus;
        else if (cd.contentRating?.ytRating === 'ytAgeRestricted') why = 'age-restricted';
        else if ((rr.blocked || []).includes('US') || (rr.allowed && !rr.allowed.includes('US'))) why = 'blocked in US';
        else if (v.snippet?.liveBroadcastContent === 'upcoming') why = 'not started yet';
      }
      cache[id] = why ? { ok: false, at: NOW, why } : { ok: true, at: NOW };
      tested++;
    }
  }
  return tested;
}
// Without a key: YouTube's public embed check (catches deleted, private and embedding off)
async function byOembed(list) {
  list = list.slice(0, 4000);
  let i = 0, tested = 0;
  await Promise.all(Array.from({ length: 16 }, async () => {
    while (i < list.length) {
      const id = list[i++];
      try {
        const r = await hardFetch(`https://www.youtube.com/oembed?format=json&url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3D${id}`, 12000);
        if (r.ok) cache[id] = { ok: true, at: NOW };
        else if (r.status === 401 || r.status === 403) cache[id] = { ok: false, at: NOW, why: 'embedding off' };
        else if (r.status === 404 || r.status === 400) cache[id] = { ok: false, at: NOW, why: 'deleted or private' };
        else continue;   // YouTube busy: try again next run
        tested++;
      } catch {}
    }
  }));
  return tested;
}
const tested = due.length ? (KEY ? await byApi(due) : await byOembed(due)) : 0;

// Take the unplayable ones out of every list and save the files that changed
const bad = id => cache[id] && !cache[id].ok;
let removed = 0, changed = 0;
for (const [f, j] of docs) {
  let dirty = false;
  walk(j, o => {
    for (const [k, v] of Object.entries(o)) {
      if (!Array.isArray(v) || !v.some(isYt)) continue;
      const keep = v.filter(x => !(isYt(x) && bad(x.id)));
      if (keep.length !== v.length) { removed += v.length - keep.length; o[k] = keep; dirty = true; }
    }
  });
  if (dirty) { await writeFile(f, JSON.stringify(j)); changed++; }
}
// forget videos that left the site more than a week ago
for (const [id, c] of Object.entries(cache)) if (!ids.has(id) && NOW - c.at > 7 * DAY) delete cache[id];
await writeFile(CACHE, JSON.stringify(cache));
const why = {}; for (const c of Object.values(cache)) if (!c.ok) why[c.why] = (why[c.why] || 0) + 1;
console.log(`Playable check: tested ${tested}, took out ${removed} entries from ${changed} files. Not playable:`, why);

// ---------- Search list for the search bar over the three big videos ----------
// Every playable video from every source the site follows, once each, with how many views it got
// in the last 24 hours and whether it comes from a newsroom (for the "news coverage" pane).
{
  const all = new Map();
  const add = (x, outlet, news) => {
    if (!isYt(x) || bad(x.id) || !x.title) return;
    const daily = +(x.daily ?? x.perDay ?? 0) || 0, views = +(x.views || 0) || 0;
    const old = all.get(x.id);
    if (!old) all.set(x.id, [x.id, String(x.title).slice(0, 140), String(x.outlet || outlet || '').slice(0, 60), daily, views, news ? 1 : 0, x.published ? x.published.slice(0, 10) : '']);
    else { old[3] = Math.max(old[3], daily); old[4] = Math.max(old[4], views); if (news) old[5] = 1; }
  };
  for (const [f, j] of docs) {
    const rel = f.slice(DATA.length + 1);
    if (/^(national|local)\//.test(rel)) for (const o of j.outlets || []) for (const x of o.stories || []) add(x, o.name, !o.viral && !(o.topical || []).length);
    else if (/^top-news\//.test(rel)) for (const x of j.videos || []) add(x, '', true);
    else walk(j, o => { for (const v of Object.values(o)) if (Array.isArray(v)) for (const x of v) add(x, '', false); });
  }
  // social posts the site follows (Instagram, X): [id, title, outlet, daily, views, 2 (= social), date, src, url]
  for (const [f, j] of docs) walk(j, o => {
    if (!['ig', 'x'].includes(o.src) || !o.id || !o.title || !o.url) return;
    const k = o.src + ':' + o.id;
    if (!all.has(k)) all.set(k, [o.id, String(o.title).slice(0, 140), String(o.outlet || '').slice(0, 60), +o.daily || 0, +o.views || 0, 2, (o.published || '').slice(0, 10), o.src, o.url]);
  });
  const list = [...all.values()].sort((a, b) => b[3] - a[3] || b[4] - a[4]);
  await writeFile(join(DATA, 'search.json'), JSON.stringify({ updated: new Date().toISOString(), fields: ['id', 'title', 'outlet', 'daily', 'views', 'news', 'date'], videos: list }));
  console.log(`Search list: ${list.length} videos (${list.filter(v => v[5]).length} from newsrooms)`);
  // The search bar's own list: only the newest (last 3 days, newest first, at most 12,000), so a search on a
  // phone downloads about 1 MB instead of the whole 18 MB list
  const since = new Date(Date.now() - 3 * 864e5).toISOString().slice(0, 10);
  const recent = list.filter(v => v[6] && v[6] >= since).sort((a, b) => (b[6] > a[6] ? 1 : b[6] < a[6] ? -1 : 0) || b[3] - a[3]).slice(0, 12000);
  await writeFile(join(DATA, 'search-recent.json'), JSON.stringify({ updated: new Date().toISOString(), fields: ['id', 'title', 'outlet', 'daily', 'views', 'news', 'date'], videos: recent }));
  console.log(`Search list (newest): ${recent.length} videos since ${since}`);
}

// ---------- Which news channels are national and which are local (for the search panes) ----------
{
  const cfg = JSON.parse(await readFile(join(ROOT, 'outlets.json'), 'utf8'));
  const national = new Set(['CNN', 'Fox News', 'MSNBC', 'MS NOW', 'NBC News', 'ABC News', 'CBS News', 'CBS Mornings', 'CBS Evening News', 'TODAY', 'Good Morning America',
    'NBC Nightly News', 'ABC World News Tonight', 'NewsNation', 'PBS NewsHour', 'Bloomberg Television', 'CNBC', 'CNBC Television', 'Reuters', 'Associated Press', 'BBC News',
    'Sky News', 'Al Jazeera English', 'The Wall Street Journal', 'The New York Times', 'Washington Post', 'USA TODAY', 'NPR', 'Fox Business', 'Newsmax', '60 Minutes',
    'Face the Nation', 'Meet the Press', 'Dateline NBC', 'Inside Edition', 'Court TV', 'Law&Crime Network', 'The Hill', 'Forbes', 'Guardian News', 'Global News', 'CTV News',
    'CBC News', 'ABC News (Australia)', 'Yahoo Finance', 'Scripps News', 'LiveNOW from FOX', 'FOX 10 Phoenix', 'Bloomberg Originals', 'Vox', 'VICE News', 'Daily Mail', 'The Independent']);
  for (const c of Object.values(cfg.countries)) for (const o of c.outlets || []) national.add(o[0]);
  const local = new Set();
  for (const m of cfg.local) for (const o of m.outlets || []) { local.add(o[0]); national.delete(o[0]); }
  ['LiveNOW from FOX'].forEach(n => national.add(n));
  await writeFile(join(DATA, 'news-outlets.json'), JSON.stringify({ national: [...national], local: [...local] }));
  console.log(`News outlets: ${national.size} national, ${local.size} local`);
}
