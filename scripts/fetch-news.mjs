// Collects the latest official videos from every outlet in outlets.json
// and writes the data/ folder the website reads.
// Run: node scripts/fetch-news.mjs   (Node 18+, no packages, no API key)
// Ranking: if /tmp/tranco.csv exists (the daily Tranco top-1M list), each
// outlet gets its Tranco popularity rank. The GitHub workflow downloads it.
import { talkedAbout } from './talked-about.mjs';
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const ROOT = new URL('../', import.meta.url);
const IDS_FILE = new URL('scripts/channel-ids.json', ROOT);
const UA = { 'user-agent': 'Mozilla/5.0 (Global Scope updater)', 'accept-language': 'en-US,en;q=0.8' };
const cfg = JSON.parse(await readFile(new URL('outlets.json', ROOT), 'utf8'));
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
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(15000), redirect: 'follow' });
      if (r.ok) return r.text();
      if (r.status === 404 || i >= tries - 1) throw new Error(`${r.status} ${url}`);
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
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(15000) });
      if (r.ok) { xml = await r.text(); feedOk[url] = 1; }
      else { feedErrors[r.status] = (feedErrors[r.status] || 0) + 1; await sleep(1200 + i * 1500); }
    } catch (e) { feedErrors[e.name] = (feedErrors[e.name] || 0) + 1; await sleep(1200); }
  }
  if (!xml) return [];
  try {
    return xml.split('<entry>').slice(1).map(e => ({
      id: tag(e, 'yt:videoId'),
      title: tag(e, 'title'),
      desc: firstLine(tag(e, 'media:description')),
      published: tag(e, 'published')
    })).filter(v => v.id && v.title);
  } catch { return []; }
}

const YT_KEY = process.env.YT_API_KEY || '';
// With a YouTube API key, the first run of each hour fetches each channel's last 50 videos
// (about 400 quota units an hour, well inside YouTube's free 10,000 a day).
const DEEP = !!YT_KEY && new Date().getUTCMinutes() < 15;
const firstLine = d => d.split('\n').map(s => s.trim()).filter(Boolean)
  .filter(s => !/^https?:\/\/|subscribe|follow us|download the|^#|watch more|►/i.test(s))[0] || '';
const short = d => d.length > 160 ? d.slice(0, 157).trimEnd() + '…' : d;

async function ytStories(uc) {
  if (DEEP) {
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
    const j = JSON.parse(await get(`https://api.dailymotion.com/user/${user}/videos?fields=id,title,description,created_time&sort=recent&limit=100`));
    return (j.list || []).map(v => ({ id: v.id, src: 'dm', title: v.title, desc: firstLine(v.description || ''),
      published: new Date(v.created_time * 1000).toISOString() }));
  } catch { return []; }
}

const START = Date.now(), BUDGET_MS = 13 * 60 * 1000;   // stop asking YouTube after 12 minutes
const overBudget = () => Date.now() - START > BUDGET_MS;
const cache = new Map();   // same outlet in several lists is fetched once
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
async function build([name, domain, handle, daily, src], max, order, every = 1) {
  const o = { id: slug(domain + '-' + name), name, domain, rank: rankOf(domain), order,
    daily: daily ?? null, dailySource: daily ? cfg.sources[src] : null, stories: [] };
  const key = handle || domain;
  const resting = every > 1 && (order % every) !== (TURN % every) && previous.get(domain)?.length;
  if (!cache.has(key)) cache.set(key, (async () => {
    if (overBudget() || resting) return [];
    const found = [];
    try { found.push(...await ytStories(await channelId(name, domain, handle))); } catch (e) { console.warn(`  ✗ ${name} (YouTube): ${e.message}`); }
    try { const u = await dmUser(name, domain); if (u) found.push(...await dmStories(u)); } catch {}
    return found;
  })());
  const fresh = (await cache.get(key)).filter(v => v.id && v.title && v.desc);
  if (!fresh.length && !resting) failedNames.push(name);
  // Add to what we already had, so rows keep filling up between updates
  const all = new Map();
  for (const v of [...(previous.get(domain) || []), ...fresh]) all.set((v.src || 'yt') + ':' + v.id, { ...v, desc: short(v.desc) });
  let videos = [...all.values()].filter(v => v.src !== 'article');
  let stories = videos;
  if (videos.length < MIN_VIDEOS && !overBudget()) {
    const arts = await articleStories(domain);
    if (arts.length) console.log(`  + ${name}: ${arts.length} story shorts from its articles`);
    stories = videos.concat(arts.map(a => ({ ...a, desc: short(a.desc) })));
  }
  o.stories = stories.sort((a, b) => b.published.localeCompare(a.published)).slice(0, max);
  return o;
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

const national = {};
// countries we have no videos for yet go first, so a newly added country fills in on its first run
const hasData = code => (cfg.countries[code].outlets || []).some(o => previous.get(o[1])?.length);
for (const [code, c] of Object.entries(cfg.countries).sort((a, b) => hasData(a[0]) - hasData(b[0]))) {
  console.log('National:', c.name);
  // the three biggest newsrooms every run, the others every other run
  const general = sortRank(await pool(c.outlets, 1, (o, i) => build(o, 100, i, i < 3 ? 1 : 2)));
  // Topic channels (sports, markets, tech...) only show in their topic tabs
  const topical = sortRank(await pool(c.topical || [], 1, async ([name, domain, handle, topics], i) =>
    ({ ...(await build([name, domain, handle], 100, 100 + i, 4)), topical: topics.split(' ') })));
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
// Global: the countries the world's news is talking about most (see talked-about.mjs)
const globalRows = talkedAbout(national, cfg.countries);
await write('data/global.json', { updated, rankSource, rankedBy: 'stories mentioning each country in the last 48 hours, from outlets in other countries', outlets: globalRows });

// Local TV: a quarter of the areas each run (each area refreshes about hourly)
const turn = Math.floor(Date.now() / (15 * 60 * 1000)) % 4;
for (const [n, m] of cfg.local.entries()) {
  const file = `data/local/${slug(m.city + '-' + m.state)}.json`;
  let exists = true; try { await readFile(new URL(file, ROOT)); } catch { exists = false; }
  if (exists && n % 4 !== turn) continue;
  console.log('Local:', m.city, m.state);
  await write(`data/local/${slug(m.city + '-' + m.state)}.json`, { updated, rankSource, outlets: sortRank(await pool(m.outlets, 1, (o, i) => build(o, 30, i))) });
}

console.log('Feed errors this run:', JSON.stringify(feedErrors));
await write('data/updated.json', { updated, rankSource, feedErrors, fetched: Object.keys(feedOk).length, failed: failedNames });
await writeFile(IDS_FILE, JSON.stringify(ids, null, 2));
console.log('Done.');
