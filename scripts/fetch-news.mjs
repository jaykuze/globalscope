import './hard-fetch.mjs';   // hard time limit on every download (must load first)
// Collects the latest official videos from every outlet in outlets.json
// and writes the data/ folder the website reads.
// Run: node scripts/fetch-news.mjs   (Node 18+, no packages, no API key)
// Ranking: if /tmp/tranco.csv exists (the daily Tranco top-1M list), each
// outlet gets its Tranco popularity rank. The GitHub workflow downloads it.
import { talkedAbout, COUNTRIES } from './talked-about.mjs';
import { trends, viralRow, youtubePopular } from './viral.mjs';
import { topNews, topToday } from './top-viral.mjs';
import { telegramChannel, TELEGRAM } from './telegram.mjs';
import { xViral, igViral } from './social-apis.mjs';
import { isEnglish } from './is-english.mjs';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { musicChart, ytChart, genreRows, dailyViews, GENRE_TAG, genreOf } from './music-genres.mjs';
// "the latest and most viewed today": videos from the last 36 hours first; if there are fewer than `min`,
// filled with videos from the past 7 days (most watched today first), marked older so they sort after the fresh ones
const freshest = (list, min = 12) => {
  const age = x => Date.now() - new Date(x.published);
  const fresh = list.filter(x => age(x) < 36 * 36e5);
  if (fresh.length >= min) return fresh;
  const week = list.filter(x => age(x) >= 36 * 36e5 && age(x) < 7 * 864e5).sort((a, b) => (b.daily || 0) - (a.daily || 0));
  const older = list.filter(x => !(age(x) < 7 * 864e5)).sort((a, b) => age(a) - age(b));   // then as far back as needed, newest first
  return [...fresh, ...[...week, ...older].slice(0, min - fresh.length).map((x, i) => ({ ...x, older: i + 1 }))];
};

const ROOT = new URL('../', import.meta.url);
const IDS_FILE = new URL('scripts/channel-ids.json', ROOT);
const UA = { 'user-agent': 'Mozilla/5.0 (Global Scope updater)', 'accept-language': 'en-US,en;q=0.8' };
const cfg = JSON.parse(await readFile(new URL('outlets.json', ROOT), 'utf8'));
// plus the channels found automatically from YouTube's own most-popular lists (see discovered.mjs)
import { loadDiscovered, mergeDiscovered, recordDiscovered } from './discovered.mjs';
const DISCOVERED = mergeDiscovered(cfg, await loadDiscovered());
let ids = {};
try { ids = JSON.parse(await readFile(IDS_FILE, 'utf8')); } catch {}

// ---------- Tranco popularity ranks ----------
const tranco = new Map();
try {
  for (const line of (await readFile('/tmp/tranco.csv', 'utf8')).split('\n')) {
    const [r, d] = line.trim().split(',');
    if (d) tranco.set(d, +r);
  }
  console.log(`Tranco list loaded: ${tranco.size} sites`);
} catch { console.log('No Tranco list found; outlets keep their listed order.'); }
function rankOf(domain) {
  const parts = domain.split('.');
  for (let i = 0; i < parts.length - 1; i++) {
    const d = parts.slice(i).join('.');
    if (tranco.has(d)) return tranco.get(d);
  }
  return null;
}

// ---------- helpers ----------
const decode = s => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const tag = (xml, n) => { const m = xml.match(new RegExp(`<${n}[^>]*>([\\s\\S]*?)</${n}>`)); return m ? decode(m[1]).trim() : ''; };
const slug = s => s.toLowerCase().normalize('NFKD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '');
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(url, tries = 2) {
  for (let i = 0; ; i++) {
    try {
      // a hard 20-second limit on the whole download (a stalled site used to leave the builder hanging forever)
      const ctl = new AbortController(); let timer;
      const limit = new Promise((_, no) => { timer = setTimeout(() => { ctl.abort(); no(new Error('timed out ' + url)); }, 20000); });
      try {
        const res = await Promise.race([(async () => {
          const r = await fetch(url, { headers: UA, signal: ctl.signal, redirect: 'follow' });
          return { ok: r.ok, status: r.status, text: r.ok ? await r.text() : '' };
        })(), limit]);
        if (res.ok) return res.text;
        if (res.status === 404 || i >= tries - 1) throw new Error(`${res.status} ${url}`);
      } finally { clearTimeout(timer); }
    } catch (e) {
      if (i >= tries - 1 || /^404 /.test(e.message)) throw e;
    }
    await sleep(2000 + Math.random() * 1000);   // one short pause, then one retry
  }
}
const ucFrom = html => (html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/)
  || html.match(/"externalId":"(UC[\w-]{22})"/) || html.match(/"channelId":"(UC[\w-]{22})"/) || [])[1];

// Find an outlet's official YouTube channel: 1) handle given in outlets.json,
// 2) the YouTube link on the outlet's own homepage, 3) YouTube channel search.
async function channelId(name, domain, handle) {
  if (/^UC[\w-]{22}$/.test(handle || '')) return handle;   // a channel found by its YouTube ID
  const key = handle ? '@' + handle : domain;
  if (ids[key]) return ids[key];
  let uc;
  if (handle) uc = ucFrom(await get(`https://www.youtube.com/@${handle}`).catch(() => ''));
  if (!uc) {
    const home = await get(`https://${domain}/`).catch(() => '');
    const link = (home.match(/https?:\/\/(?:www\.)?youtube\.com\/(channel\/UC[\w-]{22}|@[\w.\-]+|user\/[\w\-]+|c\/[\w\-]+)/) || [])[1];
    if (link) uc = link.startsWith('channel/') ? link.slice(8) : ucFrom(await get(`https://www.youtube.com/${link}`).catch(() => ''));
  }
  if (!uc) {
    const html = await get(`https://www.youtube.com/results?search_query=${encodeURIComponent(name)}&sp=EgIQAg%253D%253D`).catch(() => '');
    uc = (html.match(/"channelId":"(UC[\w-]{22})"/) || [])[1];
  }
  if (!uc) throw new Error('no YouTube channel found');
  return (ids[key] = uc);
}

const feedErrors = {}, feedOk = {}, failedNames = [];
async function feed(url) {
  // YouTube's feeds sometimes answer 404/500 by mistake: try up to 3 times
  let xml = '';
  for (let i = 0; i < 3 && !xml; i++) {
    try {
      // hard 20-second limit on the whole download (a stalled feed used to leave the builder hanging forever)
      const ctl = new AbortController(); let timer;
      const res = await Promise.race([(async () => { const r = await fetch(url, { headers: UA, signal: ctl.signal }); return { ok: r.ok, status: r.status, text: r.ok ? await r.text() : '' }; })(),
        new Promise((_, no) => { timer = setTimeout(() => { ctl.abort(); no(Object.assign(new Error('timed out'), { name: 'TimeoutError' })); }, 20000); })]).finally(() => clearTimeout(timer));
      if (res.ok) { xml = res.text; feedOk[url] = 1; }
      else { feedErrors[res.status] = (feedErrors[res.status] || 0) + 1; await sleep(1200 + i * 1500); }
    } catch (e) { feedErrors[e.name] = (feedErrors[e.name] || 0) + 1; await sleep(1200); }
  }
  if (!xml) return [];
  try {
    return xml.split('<entry>').slice(1).map(e => ({
      id: tag(e, 'yt:videoId'),
      title: tag(e, 'title'),
      desc: firstLine(tag(e, 'media:description')),
      published: tag(e, 'published'),
      views: +((e.match(/<media:statistics[^>]*views="(\d+)"/) || [])[1] || 0)
    })).filter(v => v.id && v.title);
  } catch { return []; }
}

const YT_KEY = process.env.YT_API_KEY || '';
// With a YouTube API key, the first run of each hour fetches each channel's last 50 videos
// (about 400 quota units an hour, well inside YouTube's free 10,000 a day).
const DEEP = !!YT_KEY && new Date().getUTCHours() % 6 === 0 && new Date().getUTCMinutes() < 15;   // every 6 hours (the trending charts now find today's videos)
const firstLine = d => d.split('\n').map(s => s.trim()).filter(Boolean)
  .filter(s => !/^https?:\/\/|subscribe|follow us|download the|^#|watch more|►/i.test(s))[0] || '';
const short = d => d.length > 160 ? d.slice(0, 157).trimEnd() + '…' : d;

// Channels whose rows are short (fewer than 30 videos saved) get their last 50 uploads from YouTube's API
// twice a day (1 unit each), so every row can fill to 40; the others use the free feed of the newest 15
let storedCount = null;
async function stored(domain) {
  if (!storedCount) {
    storedCount = new Map();
    const files = ['data/global.json', ...Object.keys(cfg.countries).map(c => `data/national/${c}.json`), ...cfg.local.map(m => `data/local/${slug(m.city + '-' + m.state)}.json`)];
    for (const f of files) { try { for (const o of JSON.parse(await readFile(new URL(f, ROOT), 'utf8')).outlets || []) if (o.domain) storedCount.set(o.domain, Math.max(storedCount.get(o.domain) || 0, (o.stories || []).length)); } catch {} }
  }
  return storedCount.get(domain) ?? 0;
}
async function ytStories(uc, short = false) {
  const slot = Math.floor(Date.now() / (15 * 60 * 1000)) % 48;
  if (DEEP || (YT_KEY && short && slot === (hashKey(uc) % 48))) {
    try {
      const j = JSON.parse(await get(`https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=50&playlistId=UU${uc.slice(2)}&key=${YT_KEY}`));
      return (j.items || []).map(i => i.snippet).filter(sn => sn && !/^(Private|Deleted) video$/.test(sn.title))
        .map(sn => ({ id: sn.resourceId.videoId, title: sn.title, desc: firstLine(sn.description || ''), published: sn.publishedAt }));
    } catch (e) { console.warn('  YouTube API:', e.message); }
  }
  // Free feed of the newest 15 videos
  const list = await feed(`https://www.youtube.com/feeds/videos.xml?channel_id=${uc}`);
  await sleep(2800);   // spread requests out: YouTube cuts off bursts
  return list;
}

// Dailymotion: many outlets (especially outside the US) post official videos there.
// Find the outlet's verified account once, then read its newest videos (public API, no key).
const norm = x => x.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');
async function dmUser(name, domain) {
  const key = 'dm:' + domain;
  if (key in ids) return ids[key];
  let user = null;
  try {
    const q = name.replace(/\(.*?\)/g, '').trim();
    const j = JSON.parse(await get(`https://api.dailymotion.com/users?search=${encodeURIComponent(q)}&fields=id,username,screenname,verified,videos_total,website_url&limit=10`));
    const want = norm(q), site = norm(domain.split('.')[0]);
    const root = domain.split('.').slice(-2).join('.');
    // Only the outlet's own account: it links to the outlet's website, or has exactly its name
    const hit = (j.list || []).find(u => u.verified && u.videos_total > 20 && (
      (u.website_url && new URL(u.website_url).hostname.endsWith(root)) ||
      norm(u.screenname) === want || norm(u.username) === site));
    user = hit ? hit.id : null;
  } catch {}
  ids[key] = user;
  return user;
}
async function dmStories(user) {
  try {
    const j = JSON.parse(await get(`https://api.dailymotion.com/user/${user}/videos?fields=id,title,description,created_time,views_total&sort=recent&limit=100`));
    return (j.list || []).map(v => ({ id: v.id, src: 'dm', title: v.title, desc: firstLine(v.description || ''),
      published: new Date(v.created_time * 1000).toISOString(), views: v.views_total || 0 }));
  } catch { return []; }
}

const START = Date.now(), BUDGET_MS = 13 * 60 * 1000;   // stop asking YouTube after 13 minutes
const STALE_DAYS = 180, MAX_AGE_DAYS = 365;
const newestAge = list => { const t = Math.max(0, ...list.map(v => Date.parse(v.published) || 0)); return t ? (Date.now() - t) / 864e5 : Infinity; };
// A channel whose newest video is months old is probably the wrong channel (an old namesake)
// or one that moved: look the outlet up by name on YouTube and keep whichever is newer.
async function searchChannel(name) {
  const html = await get(`https://www.youtube.com/results?search_query=${encodeURIComponent(name)}&sp=EgIQAg%253D%253D`).catch(() => '');
  return [...new Set([...html.matchAll(/"channelId":"(UC[\w-]{22})"/g)].map(m => m[1]))].slice(0, 3);
}
async function fetchFound(name, domain, handle) {
  const found = [];
  try {
    const key = handle ? '@' + handle : domain;
    let uc = await channelId(name, domain, handle), vids = await ytStories(uc, (await stored(domain)) < 30);
    if (newestAge(vids) > STALE_DAYS && !ids['checked:' + key]) {
      ids['checked:' + key] = new Date().toISOString().slice(0, 10);
      for (const alt of await searchChannel(name)) {
        if (alt === uc) continue;
        const v2 = await ytStories(alt);
        if (newestAge(v2) < newestAge(vids)) { console.log(`  ↻ ${name}: switched to a newer channel`); uc = alt; vids = v2; ids[key] = alt; }
        if (newestAge(vids) <= STALE_DAYS) break;
      }
    }
    // nothing older than a year goes on the site
    found.push(...vids.filter(v => newestAge([v]) <= MAX_AGE_DAYS));
  } catch (e) { console.warn(`  ✗ ${name} (YouTube): ${e.message}`); }
  try { const u = await dmUser(name, domain); if (u) found.push(...await dmStories(u)); } catch {}
  return found;
}
const overBudget = () => Date.now() - START > BUDGET_MS;
const cache = new Map();   // same outlet in several lists is fetched once

// ---------- Shared-out collecting ----------
// The GitHub workflow runs several collectors side by side (SHARD=0..SHARDS-1), each fetching
// its share of the channels, then one builder (SHARD_DIR=folder of their results) makes the site data.
const SHARDS = +process.env.SHARDS || 0, SHARD = +process.env.SHARD || 0, SHARD_DIR = process.env.SHARD_DIR || '';
const hashKey = k => { let h = 0; for (const c of k) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
if (SHARDS && !SHARD_DIR) {
  const targets = new Map();
  for (const c of Object.values(cfg.countries)) {
    for (const [name, domain, handle] of c.outlets) targets.set(handle || domain, [name, domain, handle]);
    for (const [name, domain, handle] of c.topical || []) targets.set(handle || domain, [name, domain, handle]);
  }
  for (const m of cfg.local) for (const [name, domain, handle] of [...m.outlets, ...(m.topical || [])]) targets.set(handle || domain, [name, domain, handle]);
  // A collector runs out of time before the end of its list, so the newsrooms (national and local) go first
  // every run and the subject channels take turns: each run starts the rest where the last one roughly stopped.
  const news = new Set([...Object.values(cfg.countries).flatMap(c => c.outlets), ...cfg.local.flatMap(m => m.outlets)].map(([, d, h]) => h || d));
  const all = [...targets].filter(([k]) => hashKey(k) % SHARDS === SHARD);
  const first = all.filter(([k]) => news.has(k)), rest = all.filter(([k]) => !news.has(k));
  const at = rest.length ? (Math.floor(Date.now() / 7200000) * 180) % rest.length : 0;   // one turn per 2-hour run
  const mine = [...first, ...rest.slice(at), ...rest.slice(0, at)];
  console.log(`Collector ${SHARD + 1} of ${SHARDS}: ${mine.length} channels`);
  const found = {}, idsBefore = JSON.stringify(ids);
  for (const [k, [name, domain, handle]] of mine) {
    if (overBudget()) { console.log('Out of time; the rest keep their earlier videos.'); break; }
    found[k] = await fetchFound(name, domain, handle);
  }
  await mkdir('/tmp/shard', { recursive: true });
  await writeFile(`/tmp/shard/shard-${SHARD}.json`, JSON.stringify({ found, ids }));
  console.log('Collected', Object.keys(found).length, 'channels.', JSON.stringify(ids) === idsBefore ? '' : '(new channel IDs found)');
  process.exit(0);
}
let SHARDED = false;
if (SHARD_DIR) {
  const { readdir } = await import('node:fs/promises');
  const files = [];
  try { for (const f of await readdir(SHARD_DIR, { recursive: true })) if (/shard-\d+\.json$/.test(f)) files.push(f); } catch {}
  for (const f of files) {
    try {
      const j = JSON.parse(await readFile(`${SHARD_DIR}/${f}`, 'utf8'));
      for (const [k, v] of Object.entries(j.found || {})) cache.set(k, Promise.resolve(v));
      Object.assign(ids, j.ids || {});
    } catch (e) { console.warn('Could not read', f, e.message); }
  }
  SHARDED = files.length > 0;
  console.log(`Building from ${files.length} collectors: ${cache.size} channels`);
}
// Last run's stories, so an outlet that fails this time keeps what it had
const previous = new Map();
async function loadPrevious(path) {
  try {
    for (const o of JSON.parse(await readFile(new URL(path, ROOT), 'utf8')).outlets || [])
      if (o.domain && o.stories?.length && !previous.has(o.domain)) previous.set(o.domain, o.stories);
  } catch {}
}
await loadPrevious('data/global.json');
for (const code of Object.keys(cfg.countries)) await loadPrevious(`data/national/${code}.json`);
for (const m of cfg.local) await loadPrevious(`data/local/${slug(m.city + '-' + m.state)}.json`);
// Story shorts: when an outlet has too few videos, fill its row from its own article feed
// (headline, summary and photo as the outlet published them, linked to the full story).
const MIN_VIDEOS = 8, MAX_ARTICLES = 12;
const strip = h => decode(String(h || '')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const httpUrl = u => /^https?:\/\//i.test(u || '') ? u : '';
async function rssUrl(domain) {
  const key = 'rss:' + domain;
  if (key in ids) return ids[key];
  let url = null;
  try {
    const home = await get(`https://${domain}/`);
    const m = home.match(/<link[^>]+type=["']application\/(?:rss|atom)\+xml["'][^>]*>/i);
    const href = m && (m[0].match(/href=["']([^"']+)["']/i) || [])[1];
    if (href) url = new URL(decode(href), `https://${domain}/`).href;
  } catch {}
  for (const guess of ['/feed', '/rss', '/rss.xml', '/feed.xml']) {
    if (url) break;
    try { const x = await get(`https://${domain}${guess}`, 1); if (/<(rss|feed)[\s>]/i.test(x)) url = `https://${domain}${guess}`; } catch {}
  }
  ids[key] = url;
  return url;
}
async function articleStories(domain) {
  const url = await rssUrl(domain);
  if (!url) return [];
  try {
    const xml = await get(url, 1);
    const items = xml.split(/<item[\s>]|<entry[\s>]/i).slice(1);
    return items.slice(0, MAX_ARTICLES).map(it => {
      const link = httpUrl(strip(tag(it, 'link'))) || httpUrl((it.match(/<link[^>]+href=["']([^"']+)["']/i) || [])[1]);
      const img = httpUrl((it.match(/<media:(?:content|thumbnail)[^>]+url=["']([^"']+)["']/i) || [])[1])
        || httpUrl((it.match(/<enclosure[^>]+url=["']([^"']+\.(?:jpe?g|png|webp)[^"']*)["']/i) || [])[1])
        || httpUrl((decode(it).match(/<img[^>]+src=["']([^"']+)["']/i) || [])[1]);
      const date = strip(tag(it, 'pubDate') || tag(it, 'published') || tag(it, 'updated') || tag(it, 'dc:date'));
      const t = Date.parse(date);
      return { id: link, src: 'article', title: strip(tag(it, 'title')), desc: strip(tag(it, 'description') || tag(it, 'summary')).slice(0, 300),
        img: decode(img || ''), published: isNaN(t) ? new Date().toISOString() : new Date(t).toISOString() };
    }).filter(a => a.id && a.title && a.desc);
  } catch { return []; }
}

// Which run this is (one every 15 minutes). Big newsrooms are fetched every run, the rest
// every other run and topic channels every fourth run, so everything fits in the time we have.
// Between fetches an outlet keeps the videos it already had.
const TURN = Math.floor(Date.now() / (15 * 60 * 1000));
async function build([name, domain, handle, daily, src], max, order, every = 1, videosOnly = false) {
  const o = { id: slug(domain + '-' + name), name, domain, rank: rankOf(domain), order,
    daily: daily ?? null, dailySource: daily ? cfg.sources[src] : null, stories: [] };
  const key = handle || domain;
  // when the collecting was shared out (see SHARDS below) every channel was fetched this run
  const resting = !SHARDED && every > 1 && (order % every) !== (TURN % every) && previous.get(domain)?.length;
  if (!cache.has(key)) cache.set(key, SHARDED ? Promise.resolve([]) : (async () => {
    if (overBudget() || resting) return [];
    return fetchFound(name, domain, handle);
  })());
  const fresh = (await cache.get(key)).filter(v => v.id && v.title && v.desc);
  if (!fresh.length && !resting) failedNames.push(name);
  // Add to what we already had, so rows keep filling up between updates
  const all = new Map();
  for (const v of [...(previous.get(domain) || []), ...fresh]) { const k = (v.src || 'yt') + ':' + v.id; all.set(k, withDaily({ ...v, desc: short(v.desc) }, all.get(k))); }
  let videos = [...all.values()].filter(v => v.src !== 'article' && newestAge([v]) <= MAX_AGE_DAYS);
  let stories = videos;
  if (videos.length < MIN_VIDEOS && !overBudget() && !videosOnly) {   // article cards only for newsrooms, not subject channels
    const arts = await articleStories(domain);
    if (arts.length) console.log(`  + ${name}: ${arts.length} story shorts from its articles`);
    stories = videos.concat(arts.map(a => ({ ...a, desc: short(a.desc) })));
  }
  // most-watched today first (views in the last 24 hours), newest first among the rest
  o.stories = stories.sort((a, b) => (b.daily || 0) - (a.daily || 0) || b.published.localeCompare(a.published)).slice(0, max);
  return o;
}
// Daily views: YouTube's feeds only give a video's total views, so each video keeps a small history
// of its total (one reading every 3 hours, the last 27 hours). Views today = total now minus the
// total 24 hours ago. A video less than a day old: all its views are today's. Until a video has a
// few hours of history, its views per day since it was posted stand in.
const HOUR = Math.floor(Date.now() / 3600e3);
function withDaily(v, old) {
  if (v.src === 'article') return v;
  const views = v.views || old?.views || 0;
  let vh = (old?.vh || v.vh || []).filter(([h]) => HOUR - h <= 27);
  if (views && (!vh.length || HOUR - vh[vh.length - 1][0] >= 3)) vh = vh.concat([[HOUR, views]]);
  const ageH = (Date.now() - Date.parse(v.published)) / 3600e3;
  let daily = 0;
  if (views) {
    const base = vh.find(([h]) => HOUR - h <= 25), span = base ? HOUR - base[0] : 0;
    if (ageH <= 24) daily = views;
    else if (span >= 3) daily = Math.max(0, Math.round((views - base[1]) / span * 24));
    else daily = Math.round(views / Math.max(ageH / 24, 1));
  }
  return { ...v, views, vh, daily };
}
// Rank: Tranco position first (lower = more traffic); unknown keeps listed order
const sortRank = list => list.sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9) || a.order - b.order);

async function pool(items, n, fn) {
  const out = []; let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); } }));
  return out;
}
const write = async (path, obj) => {
  const url = new URL(path, ROOT);
  await mkdir(new URL('./', url), { recursive: true });
  await writeFile(url, JSON.stringify(obj));
};

const updated = new Date().toISOString();
const rankSource = tranco.size ? 'Tranco list (Cloudflare Radar, Chrome UX Report and others), refreshed daily' : null;

// ---------- each country shows only its own outlets ----------
// A channel's home country comes from YouTube (the country its owner set on the channel), kept in
// scripts/channel-country.json (1 quota unit per 50 channels, only for channels we haven't looked up yet).
const CC_FILE = new URL('scripts/channel-country.json', ROOT);
let chanCountry = {};
try { chanCountry = JSON.parse(await readFile(CC_FILE, 'utf8')); } catch {}
async function lookupCountries(ucs) {
  const need = [...new Set(ucs)].filter(u => u && /^UC[\w-]{22}$/.test(u) && !(u in chanCountry));
  if (!YT_KEY || !need.length) return;
  for (let i = 0; i < need.length && i < 50 * 120; i += 50) {
    const batch = need.slice(i, i + 50);
    try {
      const j = JSON.parse(await get(`https://www.googleapis.com/youtube/v3/channels?part=snippet&maxResults=50&id=${batch.join(',')}&key=${YT_KEY}`));
      for (const u of batch) chanCountry[u] = '';
      for (const c of j.items || []) chanCountry[c.id] = (c.snippet?.country || '').toUpperCase();
    } catch (e) { if (/\b403\b/.test(e.message)) break; }
  }
  await writeFile(CC_FILE, JSON.stringify(chanCountry));
}
// Channels listed for many countries at once (streamers, kids, tech reviewers…) belong only to their home
// country; one with no country set on YouTube is treated as American (almost all of them are).
{
  const seenIn = {};
  for (const c of Object.values(cfg.countries)) for (const o of c.topical || []) if (o[2]) seenIn[o[2].toLowerCase()] = (seenIn[o[2].toLowerCase()] || 0) + 1;
  const shared = h => h && seenIn[h.toLowerCase()] >= 8;
  await lookupCountries(Object.values(cfg.countries).flatMap(c => (c.topical || []).filter(o => shared(o[2])).map(o => ids['@' + o[2]])));
  let moved = 0;
  for (const [code, c] of Object.entries(cfg.countries)) {
    const before = (c.topical || []).length;
    c.topical = (c.topical || []).filter(o => {
      if (!shared(o[2])) return true;
      const home = chanCountry[ids['@' + o[2]]] || 'US';
      return home === code;
    });
    moved += before - c.topical.length;
  }
  console.log(`Own-country outlets: ${moved} shared channels kept only in their home country`);
}

const national = {};
// countries we have no videos for yet go first, so a newly added country fills in on its first run
const hasData = code => (cfg.countries[code].outlets || []).some(o => previous.get(o[1])?.length);
for (const [code, c] of Object.entries(cfg.countries).sort((a, b) => hasData(a[0]) - hasData(b[0]))) {
  console.log('National:', c.name);
  // the three biggest newsrooms every run, the others every other run
  const general = sortRank(await pool(c.outlets, 1, (o, i) => build(o, 100, i, i < 3 ? 1 : 2)));
  // Topic channels (sports, markets, tech...) only show in their topic tabs
  const topical = sortRank(await pool(c.topical || [], 1, async ([name, domain, handle, topics], i) =>
    ({ ...(await build([name, domain, handle], 40, 100 + i, 4, true)), topical: topics.split(' ') })));   // each subject channel's 40 most-watched videos today
  national[code] = [...general, ...topical];
  await write(`data/national/${code}.json`, { updated, rankSource, outlets: national[code] });
}

// Global rows are built further down from every country's stories.
// Within a country, stories go round-robin through its outlets in rank order
// (most-visited outlet's newest story first, then the next outlet's, and so on).
function mix(outlets, max) {
  const out = [];
  for (let round = 0; out.length < max; round++) {
    let added = false;
    for (const o of outlets) {
      const s = o.stories[round];
      if (s) { out.push({ ...s, outlet: o.name }); added = true; if (out.length >= max) break; }
    }
    if (!added) break;
  }
  return out;
}
// ---------- YouTube's official trending charts, by category, for every country ----------
// The most popular videos right now on all of YouTube (any channel), ranked by YouTube on how fast they're
// being watched - mostly brand-new videos. Each topic tab gets its category's chart; Top news gets News & Politics.
// Refreshed every 3 hours (1 quota unit per country per category), kept in data/charts/_cache.json.
const CHART_CATS = { 0: 'All (the most popular videos of any kind)', 17: 'Sports', 20: 'Gaming', 26: 'Howto & Style', 28: 'Science & Technology', 24: 'Entertainment', 1: 'Film & Animation', 23: 'Comedy', 27: 'Education', 22: 'People & Blogs', 25: 'News & Politics' };
// Only charts whose YouTube category IS the subject (no keyword guessing: a keyword match put news about
// politicians into Kids). Subjects without their own YouTube category get no chart videos.
const TOPIC_CHART = {
  sports: { cats: [17] }, games: { cats: [20] }, tech: { cats: [28] },
  entertainment: { cats: [24, 23] },
};
const charts = {};   // country -> category id -> today's chart videos (with views today)
{
  const now = Date.now();
  let cc = { at: 0, regions: {} }, csnap = {};
  try { cc = JSON.parse(await readFile(new URL('data/charts/_cache.json', ROOT), 'utf8')); } catch {}
  try { csnap = JSON.parse(await readFile(new URL('data/charts/_snap.json', ROOT), 'utf8')); } catch {}
  const codes = Object.keys(cfg.countries);
  if (YT_KEY && (now - (cc.at || 0) > 2.75 * 36e5 || Object.values(cc.regions || {}).some(r => !r[0]))) {
    let ok = 0, quota = false;
    for (const code of codes) {
      if (quota) break;
      for (const cat of Object.keys(CHART_CATS)) {
        try { const v = await ytChart(code, YT_KEY, get, +cat, +cat === 0 ? 4 : 1); ((cc.regions[code] ||= {})[cat] = v); ok++; }   // 'All': 200 deep, for the three big videos
        catch (e) { if (/\b403\b/.test(e.message)) { quota = true; console.log('Charts: YouTube quota used up'); break; } }   // 400/404 = no such chart there
      }
    }
    if (ok) {
      cc.at = now;
      const next = {};
      for (const cats of Object.values(cc.regions)) for (const list of Object.values(cats)) for (const v of list) {
        v.daily = dailyViews(v.id, v.views, v.published, csnap, now);
        const s = csnap[v.id]; next[v.id] = s && now - s[1] < 26 * 36e5 ? s : [v.views, now];
      }
      await write('data/charts/_snap.json', next);
      await write('data/charts/_cache.json', cc);
    }
    console.log(`Charts: ${ok} country/category charts refreshed`);
  }
  for (const [code, cats] of Object.entries(cc.regions || {})) charts[code] = cats;
  await lookupCountries(Object.values(charts).flatMap(cats => Object.values(cats).flat().map(v => v.ch)));
  // remember which of this country's own channels are on its most-popular lists (they become tab channels)
  if (YT_KEY && cc.at === now) { const d = await recordDiscovered(charts, chanCountry, genreOf); console.log(`Discovered channels: ${DISCOVERED} in use, ${Object.values(d).reduce((t, x) => t + Object.values(x).reduce((u, y) => u + Object.keys(y).length, 0), 0)} tracked`); }
}
const NOT_SHOW = /\b(compilation|full movie|full episode|asmr)\b/i;
// today's chart videos for a topic in one country (newest 36 hours, most viewed today first)
function chartFor(code, topic) {
  const rule = TOPIC_CHART[topic] || (topic === 'top' ? { cats: [25] } : null); if (!rule || !charts[code]) return [];
  const seen = new Set(), out = [];
  for (const cat of rule.cats) for (const v of charts[code][cat] || []) {
    if (seen.has(v.id) || NOT_SHOW.test(v.title)) continue;
    const text = `${v.title} ${v.outlet} ${(v.tags || []).join(' ')}`;
    if (rule.kids ? !(v.kids || rule.re.test(text)) : rule.re && !rule.re.test(text)) continue;
    if (Date.now() - Date.parse(v.published) > 36 * 36e5) continue;
    if (v.ch && chanCountry[v.ch] && chanCountry[v.ch] !== code) continue;   // only this country's own channels
    seen.add(v.id); const { tags, descFull, kids, ...x } = v; out.push({ ...x, where: 'Trending on YouTube' });
  }
  return out.sort((a, b) => (b.daily || 0) - (a.daily || 0));
}
// each country's National page: a "Trending on YouTube" row in every topic tab, and trending news in Top news
for (const code of Object.keys(national)) {
  const name = cfg.countries[code]?.name || code, add = [];
  const news = chartFor(code, 'top');
  if (news.length) add.push({ id: 'chart-news', name: `Trending news on YouTube in ${name}`, domain: 'youtube.com', chart: true, rank: 0, stories: news.slice(0, 40) });
  for (const topic of Object.keys(TOPIC_CHART)) {
    const v = chartFor(code, topic);
    if (v.length) add.push({ id: 'chart-' + topic, name: `Trending on YouTube in ${name}`, domain: 'youtube.com', chart: true, topical: [topic], stories: v.slice(0, 40) });
  }
  // (the Trending rows were taken off at the owner's request: chart videos are no longer added to the country pages)
}
// Global: the countries the world's news is talking about most (see talked-about.mjs)
// ---------- Going viral: each country's trending searches, matched to our videos ----------
const placeName = code => cfg.countries[code]?.name || COUNTRIES.find(c => c[0] === code)?.[1] || code;
const allStories = [];
for (const outs of Object.values(national)) for (const o of outs) for (const st of o.stories || []) allStories.push({ ...st, outlet: st.outlet || o.name });
async function eachLimited(items, n, fn) { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; await fn(items[k]); } })); }
const viral = {};
const viralCodes = [...new Set([...Object.keys(cfg.countries), ...COUNTRIES.map(c => c[0])])];
await eachLimited(viralCodes, 6, async code => {
  const list = await trends(code);
  const popular = await youtubePopular(code, YT_KEY);
  if (!list.length && !popular.length) return;
  const own = new Set((national[code] || []).flatMap(o => (o.stories || []).map(x => x.id)));
  // this country's own videos first, then everyone else's
  const pool = [...allStories.filter(x => own.has(x.id)), ...allStories.filter(x => !own.has(x.id))];
  viral[code] = viralRow(placeName(code), list, pool, popular);
});
const viralOutlet = (code, place, v) => ({ id: 'viral-' + code, name: `Going viral in ${place}`, domain: `trends.google.com/trending?geo=${code}`,
  viral: true, geo: code, terms: v.terms, topical: ['social'], stories: v.stories });
console.log('Going viral:', Object.keys(viral).length, 'places');
for (const code of Object.keys(cfg.countries)) {
  if (!viral[code] || !national[code]) continue;
  await write(`data/national/${code}.json`, { updated, rankSource, outlets: [viralOutlet(code, placeName(code), viral[code]), ...national[code]] });
}

const globalRows = talkedAbout(national, cfg.countries);
// the Social media tab on Global: each country's row also gets what's going viral there
for (const r of globalRows) if (viral[r.code]) r.stories.push(...viral[r.code].stories);
// Keep the Global page light: per country, the top 120 general stories and the top 40 for each tab
// (the page never shows more), without the view history used only here, and with short descriptions
const slimRow = r => {
  const per = {}, out = [];
  for (const st of r.stories || []) {
    const tags = st.topics && st.topics.length ? st.topics : ['_news'];
    if (st.viral || tags.some(t => (per[t] = (per[t] || 0) + 1) <= (t === '_news' ? 120 : 40))) {
      const { vh, ...rest } = st;
      out.push({ ...rest, desc: (rest.desc || '').slice(0, 200) });
    }
  }
  return { ...r, stories: out };
};
await write('data/global.json', { updated, rankSource, rankedBy: 'stories mentioning each country in the last 48 hours, from outlets in other countries', outlets: globalRows.map(slimRow) });

const stateTrends = {};
const STATE_NAMES = {AL:'Alabama',AK:'Alaska',AZ:'Arizona',AR:'Arkansas',CA:'California',CO:'Colorado',CT:'Connecticut',DE:'Delaware',DC:'Washington, DC',FL:'Florida',GA:'Georgia',HI:'Hawaii',ID:'Idaho',IL:'Illinois',IN:'Indiana',IA:'Iowa',KS:'Kansas',KY:'Kentucky',LA:'Louisiana',ME:'Maine',MD:'Maryland',MA:'Massachusetts',MI:'Michigan',MN:'Minnesota',MS:'Mississippi',MO:'Missouri',MT:'Montana',NE:'Nebraska',NV:'Nevada',NH:'New Hampshire',NJ:'New Jersey',NM:'New Mexico',NY:'New York',NC:'North Carolina',ND:'North Dakota',OH:'Ohio',OK:'Oklahoma',OR:'Oregon',PA:'Pennsylvania',RI:'Rhode Island',SC:'South Carolina',SD:'South Dakota',TN:'Tennessee',TX:'Texas',UT:'Utah',VT:'Vermont',VA:'Virginia',WA:'Washington',WV:'West Virginia',WI:'Wisconsin',WY:'Wyoming'};
// Local TV: a quarter of the areas each run (each area refreshes about hourly) Every area's viral row is refreshed every run.
const turn = Math.floor(Date.now() / (15 * 60 * 1000)) % 4;
const stateNews = {};   // each state's local news videos (for the big videos at the top, tailored to where a visitor is)
for (const [n, m] of cfg.local.entries()) {
  const file = `data/local/${slug(m.city + '-' + m.state)}.json`;
  let exists = true; try { await readFile(new URL(file, ROOT)); } catch { exists = false; }
  let outs;
  if (exists && n % 4 !== turn && !SHARDED) {
    try { outs = JSON.parse(await readFile(new URL(file, ROOT), 'utf8')).outlets.filter(o => !o.viral); } catch { continue; }
  } else {
    console.log('Local:', m.city, m.state);
    outs = sortRank(await pool(m.outlets, 1, (o, i) => build(o, 30, i)));
    const topical = await pool(m.topical || [], 1, async ([name, domain, handle, topics], i) =>
      ({ ...(await build([name, domain, handle], 30, 100 + i, 2, true)), topical: topics.split(' ') }));
    outs = [...outs, ...topical.filter(o => o.stories.length)];
  }
  // what's going viral in this state (fetched once per state)
  const geo = 'US-' + m.state;
  if (!(geo in stateTrends)) stateTrends[geo] = await trends(geo);
  const local = outs.flatMap(o => (o.stories || []).map(x => ({ ...x, outlet: o.name })));
  const v = viralRow(STATE_NAMES[m.state] || m.state, stateTrends[geo].length ? stateTrends[geo] : await trends('US'), [...local, ...allStories]);
  if (v.stories.length) outs = [viralOutlet(geo, STATE_NAMES[m.state] || m.state, v), ...outs];
  for (const o of outs) if (!o.viral && !o.topical) for (const st of o.stories || []) (stateNews[m.state] = stateNews[m.state] || []).push({ ...st, outlet: st.outlet || o.name });
  await write(file, { updated, rankSource, outlets: outs });
}

// the most-viewed videos today of any kind (top 300 played, the rest spares), for the three big videos
{
  const every = [];
  for (const outs of Object.values(national)) for (const o of outs) if (!o.viral) for (const st of o.stories || []) every.push({ ...st, outlet: st.outlet || o.name });
  for (const list of Object.values(stateNews)) every.push(...list);
  // YouTube's own 'most popular right now' list for every country (any kind of video) joins the pool
  for (const [code, cats] of Object.entries(charts)) for (const v of cats[0] || []) every.push({ ...v, src: 'yt', country: code });
  const top = await topToday(every, isEnglish, 400);
  if (top.length) await write('data/top-viral.json', { updated, rankedBy: 'views in the last 24 hours: YouTube 24-hour charts (kworb.net) and YouTube view counts of every channel the site follows', videos: top });
  console.log(`Top today: ${top.length} videos`);
}
// Tailored to where a visitor is: the most-watched English news videos today for each country, and
// for each US state from its local stations (the page adds the country's and the world's after them)
{
  const slim = v => ({ id: v.id, title: v.title, outlet: v.outlet, perDay: v.perDay });
  const NEWSY = new Set(['stocks', 'finance']);
  for (const [code, outs] of Object.entries(national)) {
    const news = [];
    // the country's own outlets only (news and topic channels, any language): the top 3 big videos on its National page
    for (const o of outs) { if (o.viral) continue; for (const st of o.stories || []) if (st.src !== 'article') news.push({ ...st, outlet: st.outlet || o.name }); }
    // plus YouTube's own most-popular-right-now list for this country (any kind of video), from this country's channels
    for (const v of charts[code]?.[0] || []) if (!(v.ch && chanCountry[v.ch] && chanCountry[v.ch] !== code)) news.push({ ...v, src: 'yt' });
    const tk = x => (x.title || '').toLowerCase().replace(/#\w+/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().slice(0, 80);
    const seenT = new Set();
    const top = topNews(news, 400).filter(x => { const k = tk(x); if (k.length >= 12 && seenT.has(k)) return false; seenT.add(k); return true; }).slice(0, 300).map(slim);
    if (top.length) await write(`data/top-news/${code}.json`, { updated, videos: top });
  }
  for (const [st, news] of Object.entries(stateNews)) {
    const top = topNews(news.filter(x => isEnglish(x.title)), 200).map(slim);
    if (top.length) await write(`data/top-news/US-${st}.json`, { updated, videos: top });
  }
}
// Breaking news bar (the row at the top of every page): ONLY videos whose title says "breaking news",
// newest first, up to 40 - for the world, each country (its own outlets) and each US state (its local stations)
{
  const BREAKING = /\bbreaking[\s-]+news\b/i;
  const slimB = x => ({ id: x.id, title: x.title, outlet: x.outlet, published: x.published, views: x.views, daily: x.daily, src: x.src, thumb: x.thumb, url: x.url });
  const pick = list => { const seen = new Set(), out = [];
    for (const x of list.filter(x => x.id && x.src !== 'article' && BREAKING.test(x.title || '') && x.published).sort((a, b) => Date.parse(b.published) - Date.parse(a.published))) {
      const k = (x.title || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
      if (seen.has(x.id) || seen.has(k)) continue; seen.add(x.id); seen.add(k); out.push(slimB(x)); if (out.length >= 40) break; }
    return out; };
  const countries = {}, world = [];
  for (const [code, outs] of Object.entries(national)) {
    const all = [];
    for (const o of outs) for (const st of o.stories || []) all.push({ ...st, outlet: st.outlet || o.name });
    for (const v of charts[code]?.[0] || []) if (!(v.ch && chanCountry[v.ch] && chanCountry[v.ch] !== code)) all.push({ ...v, src: 'yt' });
    countries[code] = pick(all); world.push(...all);
  }
  const states = {};
  for (const [st, news] of Object.entries(stateNews)) { states[st] = pick(news); world.push(...news); }
  // a country's bar also takes breaking news from anywhere that is clearly ABOUT that country (its name in the title)
  const ABOUT = { US: 'united states|u\\.s\\.a?\\.?|usa|america|american|americans|washington|white house|pentagon|congress|trump|biden', GB: 'united kingdom|u\\.k\\.|uk|britain|british|england|london|starmer', IN: 'india|indian|modi|delhi|mumbai', CA: 'canada|canadian|ottawa|carney', AU: 'australia|australian|canberra|sydney', JP: 'japan|japanese|tokyo', CN: 'china|chinese|beijing|xi jinping', RU: 'russia|russian|moscow|putin|kremlin', DE: 'germany|german|berlin', FR: 'france|french|paris|macron', BR: 'brazil|brazilian|lula', MX: 'mexico|mexican|sheinbaum', KR: 'south korea|korean|seoul', IL: 'israel|israeli|netanyahu|gaza', UA: 'ukraine|ukrainian|kyiv|zelensky', ID: 'indonesia|indonesian|jakarta|prabowo', NG: 'nigeria|nigerian|lagos|abuja', ZA: 'south africa|south african|johannesburg|ramaphosa', PH: 'philippines|filipino|manila|marcos', TR: 'turkey|turkish|türkiye|ankara|erdogan', SA: 'saudi', IT: 'italy|italian|rome|meloni', ES: 'spain|spanish|madrid', NL: 'netherlands|dutch|amsterdam', IE: 'ireland|irish|dublin', PK: 'pakistan|pakistani|islamabad', EG: 'egypt|egyptian|cairo', AR: 'argentina|argentine|milei', CH: 'switzerland|swiss' };
  for (const code of Object.keys(countries)) {
    const words = ABOUT[code] || (cfg.countries[code]?.name || '').toLowerCase().replace(/[^a-z ]/g, '');
    if (!words) continue;
    const re = new RegExp('(^|[^\\p{L}])(' + words + ')([^\\p{L}]|$)', 'iu');
    const own = new Set(countries[code].map(x => x.id));
    countries[code] = pick([...countries[code], ...world.filter(x => !own.has(x.id) && re.test(x.title || ''))]);
  }
  // + a YouTube search for "breaking news" + the country, newest first (last 3 days), so each country's bar
  // reaches 40: the US every refresh, 3 other countries in turn (about 400 quota units a refresh)
  // (turned off: the Breaking news bar is gone and these searches used up YouTube's free daily limit)
  if (false && YT_KEY) {
    const BC = new URL('data/breaking-search.json', ROOT);
    let bc = {}; try { bc = JSON.parse(await readFile(BC, 'utf8')); } catch {}
    const order = Object.keys(countries).filter(c => c !== 'US').sort((a, b) => (bc[a]?.at || 0) - (bc[b]?.at || 0));
    const todo = [...(Date.now() - (bc.US?.at || 0) > 2.5 * 36e5 ? ['US'] : []), ...order.filter(c => Date.now() - (bc[c]?.at || 0) > 20 * 36e5).slice(0, 2)];
    for (const code of todo) {
      const name = cfg.countries[code]?.name || code;
      try {
        const after = new Date(Date.now() - 7 * 864e5).toISOString();   // the past week (newest first), so a bar can reach 40
        // the US gets three wordings of the question (more candidates to reach 40); other countries one
        const qs = code === 'US' ? ['"breaking news" United States', '"breaking news" US', '"breaking news" America'] : ['"breaking news" ' + name];
        const ids = [...new Set((await Promise.all(qs.map(q => get(`https://www.googleapis.com/youtube/v3/search?part=id&type=video&order=date&maxResults=50&videoEmbeddable=true&safeSearch=moderate&regionCode=${code}&publishedAfter=${after}&q=${encodeURIComponent(q)}&key=${YT_KEY}`).then(JSON.parse).catch(() => ({}))))).flatMap(s => (s.items || []).map(i => i.id.videoId)).filter(Boolean))].slice(0, 150);
        const v = [];
        for (let i = 0; i < ids.length; i += 50) v.push(...(JSON.parse(await get(`https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics,status&id=${ids.slice(i, i + 50).join(',')}&key=${YT_KEY}`)).items || []));
        bc[code] = { at: Date.now(), videos: v.filter(x => x.status?.embeddable !== false).map(x => ({ id: x.id, title: x.snippet.title, outlet: x.snippet.channelTitle, published: x.snippet.publishedAt, views: +(x.statistics?.viewCount || 0), src: 'yt', desc: (x.snippet.description || '').slice(0, 300), ch: x.snippet.channelId })) };
      } catch (e) { console.log('Breaking search', code, String(e.message).slice(0, 200)); if (/\b403\b/.test(e.message)) break; }
    }
    console.log('Breaking search done:', todo.join(' ') || 'nothing due', bc.US?.videos?.length || 0, 'US candidates');
    await writeFile(BC, JSON.stringify(bc));
    await lookupCountries(Object.values(bc).flatMap(x => (x.videos || []).map(v => v.ch)));
    for (const code of Object.keys(countries)) {
      const words = ABOUT[code] || (cfg.countries[code]?.name || '').toLowerCase().replace(/[^a-z ]/g, '');
      if (!words || !bc[code]?.videos) continue;
      const re = new RegExp('(^|[^\\p{L}])(' + words + ')([^\\p{L}]|$)', 'iu');
      // about this country: it names the country, or it's from one of this country's own channels
      // and not from a channel based in another country, and (for English-speaking countries) in English
      const english = ['US', 'GB', 'CA', 'AU', 'IE', 'NG', 'ZA'].includes(code);
      const found = bc[code].videos.filter(x => (re.test(`${x.title} ${x.desc || ''}`) || (x.ch && chanCountry[x.ch] === code))
        && !(x.ch && chanCountry[x.ch] && chanCountry[x.ch] !== code) && (!english || isEnglish(x.title))).map(({ desc, ch, ...x }) => x);
      const have = new Set(countries[code].map(x => x.id));
      countries[code] = pick([...countries[code], ...found.filter(x => !have.has(x.id))]);
    }
  }
  const b = { updated, world: pick(world), countries, states };
  await write('data/breaking.json', b);
  console.log(`Breaking news: ${b.world.length} worldwide, US ${countries.US?.length || 0}`);
}
// Topic tabs on the Global page: each country's own specialist channels for that subject (sports
// networks, business TV, hospitals...), its most-watched videos today first, countries ranked the same way
{
  const TOPIC_TABS = ['sports', 'stocks', 'tech', 'health', 'diy', 'entertainment', 'music', 'streamers', 'podcasts', 'games', 'anime', 'women', 'teens'];   // 'teens' is the Kids tab (17 and under)   // 'stocks' is the Finance tab (stock-market and business channels)
  const slim = ({ vh, desc, ...x }) => ({ ...x, desc: (desc || '').slice(0, 120) });
  for (const topic of TOPIC_TABS) {
    const rows = [];
    for (const [code, outs] of Object.entries(national)) {
      const own = outs.filter(o => (o.topical || []).includes(topic) || (topic === 'stocks' && (o.topical || []).includes('finance')));
      const seen = new Set(), stories = [];
      // Women tab: only videos with women in them (drop ones plainly about men, e.g. men's fashion week, a men's match)
      const WOMEN = /\b(women|woman|women's|womens|female|ladies|lady|girls?|she|her|queen|princess|actress|mom|mother|wife|sister|daughter|bride|wnba|wta|lpga|nwsl|uswnt|lionesses)\b/i;
      const MEN = /\b(men's|mens|man's|male|boys?|gentlemen|groom|king|prince|actor|dad|father|husband|brother|son|he|his|him|nba|atp|pga|mls)\b/i;
      const keep = x => topic !== 'women' || WOMEN.test(`${x.title} ${(x.desc || '').slice(0, 200)}`) || !MEN.test(x.title);
      const tk = x => (x.title || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().slice(0, 80);   // same video posted twice under different IDs
      for (const o of own) for (const x of o.stories || []) if (x.id && x.src !== 'article' && !seen.has(x.id) && !seen.has(tk(x)) && keep(x)) { seen.add(x.id); if (tk(x).length >= 12) seen.add(tk(x)); stories.push({ ...x, outlet: x.outlet || o.name }); }
      const latest = freshest(stories, 40); stories.length = 0; stories.push(...latest);
      stories.sort((a, b) => (a.older || 0) - (b.older || 0) || (b.daily || 0) - (a.daily || 0));   // fresh by views today, then the fill in its order
      const daily = stories.reduce((t, x) => t + (x.daily || 0), 0);
      if (stories.length) rows.push({ code, name: cfg.countries[code].name, daily, channels: own.map(o => o.name), stories: stories.slice(0, 40).map(slim) });
    }
    rows.sort((a, b) => b.daily - a.daily);
    await write(`data/topics/${topic}.json`, { updated, rows });
  }
}
// record labels / performance channels post music videos, not news; titles like these are songs, not talk
const MUSIC_LABEL = /\b(t-series|colors|hybe|smtown|lyrical lemonade|vevo|universal music|sony music|warner|the first take|tiny desk|zee music|saregama|speed records|tips)\b/i;
const MUSIC_VIDEO = /(official (music )?video|official audio|official mv|m\/v|\bmv\b|lyric video|lyrics|visualizer|\(audio\)|\bversion\b|\bfeat\.|\bft\.|\bremix\b|tiny desk concert|the first take)/i;
const NOT_MUSIC = /\b(interview|podcast|episode|ep\.? ?\d|reacts?|reaction|review|explained|breakdown|analysis|documentary|trailer|teaser|behind the scenes|bts footage|talks (about|with)|in conversation|q ?& ?a|vlog|unboxing|tutorial|lesson|how to|tiktok compilation|compilation|stream highlights?|livestream|live stream|full show|press conference|speech|award(s)? (show|speech)|red carpet|announcement|shorts?\b.*#)\b/i;
// Music tab: each country's top genres ranked by today's views, and the most-viewed videos today in each genre
// (YouTube's official Music chart for that country every 3 hours, plus the country's music channels)
{
  const now = Date.now();
  let cache = { at: 0, regions: {} }, snap = {};
  try { cache = JSON.parse(await readFile(new URL('data/music/_chart.json', ROOT), 'utf8')); } catch {}
  try { snap = JSON.parse(await readFile(new URL('data/music/_snap.json', ROOT), 'utf8')); } catch {}
  const codes = Object.keys(cfg.countries);
  const refresh = YT_KEY && (now - (cache.at || 0) > 2.75 * 36e5 || Object.keys(cache.regions || {}).length < codes.length / 2);
  if (refresh) {
    let ok = 0;
    for (const code of codes) {
      try { const vids = await musicChart(code, YT_KEY, get); if (vids.length) { cache.regions[code] = vids; ok++; } }
      catch (e) { console.log('Music chart', code, e.message); if (/\b403\b/.test(e.message)) break; }   // 403 = quota used up (try next time); 400 = no chart for that country
    }
    if (ok) {
      cache.at = now;
      // today's views from how much each video grew since the last chart
      const next = {};
      for (const vids of Object.values(cache.regions)) for (const v of vids) {
        v.daily = dailyViews(v.id, v.views, v.published, snap, now);
        const s = snap[v.id]; next[v.id] = s && now - s[1] < 26 * 36e5 ? s : [v.views, now];
      }
      await write('data/music/_snap.json', next);
      await write('data/music/_chart.json', cache);
    }
    console.log(`Music chart: ${ok} countries refreshed`);
  }
  await lookupCountries(Object.values(cache.regions || {}).flat().map(v => v.ch));
  const slimM = ({ vh, desc, ...x }) => ({ ...x, desc: (desc || '').slice(0, 120) });
  const world = [], worldNews = [];
  for (const code of codes) {
    const chart = (cache.regions[code] || []).map(v => ({ ...v, where: 'YouTube Music chart' }));
    // strictly music videos: only YouTube's Music chart (music category), minus talk, interviews, podcasts, reactions
    const all = chart.filter(v => !NOT_MUSIC.test(v.title));
    // more music videos for fuller genre rows: this country's own music channels, only videos that are clearly songs
    // plus the artists' own channels (genre set in outlets.json), going back as far as needed to fill each genre to 40
    for (const o of national[code] || []) if ((o.topical || []).includes('music')) {
      const g = GENRE_TAG[((o.topical || []).find(t => t.startsWith('g:')) || '').slice(2)];
      for (const x of o.stories || [])
        if (x.id && x.src !== 'article' && !NOT_MUSIC.test(x.title) && (g || MUSIC_VIDEO.test(x.title)) && !all.some(c => c.id === x.id)) all.push({ ...x, outlet: x.outlet || o.name, ...(g ? { genre: g } : {}) });
    }
    world.push(...all);
    // a genre with only a few chart videos here is topped up with the same genre's biggest videos today from other countries' charts
    const genres = genreRows(all, 40).map(g => ({ ...g, stories: g.stories.map(slimM) }));   // the country's own chart (what people there listen to) + its artists
    // Music news row: music news, podcasts, interviews, award shows and concert news from the music channels
    // (Billboard, Rolling Stone, GRAMMYs, MTV, BET, Genius...) plus the chart's own talk videos, newest + most watched today
    const talk = [...chart.filter(v => NOT_MUSIC.test(v.title))];
    for (const o of national[code] || []) if ((o.topical || []).includes('music')) for (const x of o.stories || []) if (x.id && x.src !== 'article' && (NOT_MUSIC.test(x.title) || (!MUSIC_LABEL.test(o.name) && !MUSIC_VIDEO.test(x.title)))) talk.push({ ...x, outlet: x.outlet || o.name });
    const tseen = new Set(), news = freshest(talk.filter(x => !tseen.has(x.id) && tseen.add(x.id)), 12).sort((a, b) => (b.daily || 0) - (a.daily || 0)).slice(0, 30)
      .map(({ tags, descFull, ...x }) => slimM(x));
    worldNews.push(...news);
    if (genres.length) await write(`data/music/${code}.json`, { updated, name: cfg.countries[code].name, news, genres });
  }
  const wseen = new Set(), wlist = world.filter(v => !wseen.has(v.id) && wseen.add(v.id));
  const wg = genreRows(wlist).map(g => ({ ...g, stories: g.stories.map(slimM) }));
  const wn = new Set(), wnews = worldNews.filter(x => !wn.has(x.id) && wn.add(x.id)).sort((a, b) => (b.daily || 0) - (a.daily || 0)).slice(0, 30);
  if (wg.length) await write('data/music/WORLD.json', { updated, name: 'the world', news: wnews, genres: wg });
  console.log(`Music genres: ${codes.filter(c => cache.regions[c]).length} countries with charts, world ${wg.length} genres`);
}
// Verified public Telegram channels (Social media and DIY tabs), from Telegram's own public web pages
{
  const rows = [];
  for (const [tab, names] of Object.entries(TELEGRAM)) for (const name of names) {
    try {
      const c = await telegramChannel(name);
      if (c.verified && c.videos.length) rows.push({ id: 'tg-' + name, name: `${c.title} · Telegram`, domain: 't.me/' + name, topical: [tab], telegram: true,
        stories: c.videos.sort((a, b) => (b.daily || 0) - (a.daily || 0)).slice(0, 30) });
    } catch (e) { console.log('Telegram', name, e.name); }
  }
  console.log(`Telegram: ${rows.length} channels, ${rows.reduce((t, r) => t + r.stories.length, 0)} videos`);
  if (rows.length) await write('data/telegram.json', { updated, rows });
}
// X and Instagram (only once their keys are added as GitHub secrets)
{
  let old = [], igAt = 0; try { const j = JSON.parse(await readFile(new URL('data/social.json', ROOT), 'utf8')); old = j.rows || []; igAt = j.igAt || 0; } catch {}
  const x = await xViral(), ig = await igViral(igAt);
  if (ig !== null) igAt = Date.now();
  const rows = [...(x === null ? old.filter(o => o.social === 'x') : x), ...(ig === null ? old.filter(o => o.social === 'ig') : ig)];
  if (rows.length) { await write('data/social.json', { updated, igAt, rows }); console.log(`Social: ${rows.length} rows from X/Instagram`); }
}
console.log('Feed errors this run:', JSON.stringify(feedErrors));
await write('data/updated.json', { updated, rankSource, feedErrors, fetched: SHARDED ? cache.size : Object.keys(feedOk).length, collectors: SHARDED ? 'parallel' : 'single', failed: failedNames });
await writeFile(IDS_FILE, JSON.stringify(ids, null, 2));
console.log('Done.');
