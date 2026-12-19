// Global Scope chat monitor (Cloudflare Worker, free plan)
// Every chat message is sent here first. The bot checks who is sending it, applies the chat
// rules, asks an AI safety model (Llama Guard on Cloudflare Workers AI) whether it is safe,
// and only then saves it to the chat. Unsafe messages are blocked and earn a strike;
// 3 strikes and the account is banned automatically.
//
// Settings (Cloudflare dashboard → this Worker → Settings):
//   Variables:  FIREBASE_PROJECT = globalscope-chat
//               ALLOWED_ORIGIN   = https://globalscopetv.com
//   Secret:     FIREBASE_SERVICE_ACCOUNT = the whole service-account JSON file from Firebase
//   Secret:     BRAVE_KEY = Brave Search API key (social media pane: TikTok, Instagram, Facebook, X; stops at 900 searches a month)
//   Secret:     YT_KEY = YouTube Data API key (for the search bar over the three big videos)
//   Binding:    AI  (Workers AI)

const STRIKES_TO_BAN = 3;
const LINK_RE = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|gg|me|ly|co|app|xyz|tv|link)\b|@[a-z0-9_.]{3,}\b|\b[\w.+-]+@[\w-]+\.[\w.]+\b|(\+?\d[\s().-]?){9,})/i;
const SLUR_RE = /\b(nigger|nigga|fag|faggot|kike|spic|chink|tranny|kys)\w*/i;
const ROOM_RE = /^(guest|cn-[A-Z]{2}|st-[A-Z]{2}|ct-[A-Z]{2}-[a-z0-9-]{1,40}|lc-[0-9b-hjkmnp-z]{4})$/;
// Llama Guard's hazard categories, in plain words for the person who was blocked
const CATS = { S1: 'violence', S2: 'crime', S3: 'sexual exploitation', S4: 'child safety', S5: 'defamation', S6: 'dangerous advice',
  S7: 'sharing private information', S8: 'intellectual property', S9: 'weapons', S10: 'hate', S11: 'self-harm', S12: 'sexual content',
  S13: 'elections', S14: 'code abuse' };
const IGNORE = new Set(['S5', 'S8', 'S13', 'S14']);   // normal chat about news, music or politics shouldn't be blocked for these

export default {
  // Runs on the Worker's schedule (Cloudflare: Settings → Trigger events → Cron, every hour):
  // chat messages older than 24 hours are deleted for good. The chat itself hides them after 1 hour.
  async scheduled(event, env, ctx) { ctx.waitUntil(purgeOldMessages(env)); },
  async fetch(req, env) {
    const cors = { 'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || '*', 'Access-Control-Allow-Headers': 'authorization, content-type',
      'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Vary': 'Origin' };
    const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } });
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    const url = new URL(req.url);
    if (url.pathname === '/health') return reply(200, { ok: true });
    if (url.pathname === '/purge') return reply(200, await purgeOldMessages(env).catch(e => ({ error: String(e).slice(0, 200) })));
    if (url.pathname === '/search') return ytSearch(url, env, cors);
    if (url.pathname === '/breaking') return breakingSearch(url, env, cors);
    if (url.pathname === '/localtopic') return localTopic(url, env, cors);
    if (url.pathname === '/topicsearch') return topicSearch(url, env, cors);
    if (url.pathname === '/outletrows') return outletRows(url, env, cors);
    if (req.method !== 'POST' || url.pathname !== '/send') return reply(404, { error: 'not found' });
    try {
      const project = env.FIREBASE_PROJECT || 'globalscope-chat';
      const uid = await verifyIdToken((req.headers.get('authorization') || '').replace(/^Bearer\s+/i, ''), project);
      if (!uid) return reply(401, { error: 'Please sign in again.' });
      const body = await req.json().catch(() => ({}));
      let room = String(body.room || ''), text = String(body.text || '').trim().replace(/\s+/g, ' ');
      if (!ROOM_RE.test(room)) return reply(400, { error: 'Unknown room.' });
      if (!text || text.length > 300) return reply(400, { error: 'Messages can be up to 300 characters.' });

      const fs = await firestore(env, project);
      const [user, banned] = await Promise.all([fs.get(`users/${uid}`), fs.get(`banned/${uid}`)]);
      if (!user) return reply(403, { error: 'Pick a nickname first.' });
      if (banned) return reply(403, { error: 'You can’t chat right now.', banned: true });
      const last = user.last ? Date.parse(user.last) : 0;
      if (Date.now() - last < 3000) return reply(429, { error: 'Slow down a little.' });
      let lat = null, lng = null;
      if (room.startsWith('lc-')) {
        if (user.adult !== true) return reply(403, { error: 'Local is for adults only.' });
        lat = Number(body.lat); lng = Number(body.lng);
        if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return reply(400, { error: 'Location is needed for Local.' });
        lat = Math.round(lat * 1000) / 1000; lng = Math.round(lng * 1000) / 1000;
      }

      // the rules: no contact details or links, no slurs
      if (LINK_RE.test(text)) return reply(400, { error: 'Links, @handles, emails and phone numbers aren’t allowed in chat.' });
      let verdict = SLUR_RE.test(text) ? { safe: false, why: 'hate' } : await aiCheck(env, text, user.nick);
      if (!verdict.safe) {
        const strikes = (user.strikes || 0) + 1;
        await fs.patch(`users/${uid}`, { strikes: { integerValue: String(strikes) } });
        await fs.create('modlog', { uid: { stringValue: uid }, nick: { stringValue: user.nick || '' }, room: { stringValue: room },
          text: { stringValue: text.slice(0, 300) }, why: { stringValue: verdict.why }, strikes: { integerValue: String(strikes) } }, ['ts']);
        if (strikes >= STRIKES_TO_BAN) {
          await fs.set(`banned/${uid}`, { by: { stringValue: 'monitor' }, why: { stringValue: verdict.why } }, ['ts']);
          return reply(403, { error: 'You’ve been removed from chat for breaking the rules.', banned: true });
        }
        return reply(400, { error: `That message was blocked by the chat monitor (${verdict.why}). Strike ${strikes} of ${STRIKES_TO_BAN}.` });
      }

      // safe: save it
      const id = crypto.randomUUID().replace(/-/g, '').slice(0, 20);
      const fields = { uid: { stringValue: uid }, nick: { stringValue: user.nick }, text: { stringValue: text } };
      if (lat !== null) { fields.lat = { doubleValue: lat }; fields.lng = { doubleValue: lng }; }
      await fs.commit([
        { update: { name: fs.name(`rooms/${room}/messages/${id}`), fields }, currentDocument: { exists: false },
          updateTransforms: [{ fieldPath: 'ts', setToServerValue: 'REQUEST_TIME' }] },
        { transform: { document: fs.name(`users/${uid}`), fieldTransforms: [{ fieldPath: 'last', setToServerValue: 'REQUEST_TIME' }] } },
      ]);
      return reply(200, { ok: true, id });
    } catch (e) {
      console.log('monitor error', e && e.stack || e);
      return reply(500, { error: 'Chat had a hiccup. Try again.' });
    }
  },
};

// ---------- AI safety check ----------
async function aiCheck(env, text, nick) {
  if (!env.AI) return { safe: true };
  try {
    const out = await env.AI.run('@cf/meta/llama-guard-3-8b', { messages: [{ role: 'user', content: text }] });
    const r = out && (out.response ?? out.result ?? out);
    let safe = true, cats = [];
    if (typeof r === 'string') { safe = !/^\s*unsafe/i.test(r); cats = r.match(/S\d+/g) || []; }
    else if (r && typeof r === 'object') { safe = r.safe !== false; cats = r.categories || []; }
    cats = cats.filter(c => !IGNORE.has(c));
    if (!safe && cats.length === 0 && typeof r === 'string' && /S\d+/.test(r)) return { safe: true };   // only ignored categories
    return safe ? { safe: true } : { safe: false, why: cats.map(c => CATS[c] || c).join(', ') || 'unsafe' };
  } catch (e) { console.log('ai error', e); return { safe: true }; }   // if the AI is down, the word filters still apply
}

// ---------- Firebase sign-in check ----------
let jwks = null, jwksAt = 0;
async function verifyIdToken(token, project) {
  const parts = token.split('.'); if (parts.length !== 3) return null;
  const head = JSON.parse(b64urlText(parts[0])), claims = JSON.parse(b64urlText(parts[1]));
  const now = Date.now() / 1000;
  if (claims.aud !== project || claims.iss !== `https://securetoken.google.com/${project}` || !claims.sub || claims.exp < now || claims.iat > now + 300) return null;
  if (!jwks || Date.now() - jwksAt > 3600e3) {
    jwks = (await (await fetch('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')).json()).keys; jwksAt = Date.now();
  }
  const jwk = jwks.find(k => k.kid === head.kid); if (!jwk || head.alg !== 'RS256') return null;
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlBytes(parts[2]), new TextEncoder().encode(parts[0] + '.' + parts[1]));
  return ok ? claims.sub : null;
}

// ---------- Firestore (as the server, with the service account) ----------
let token = null, tokenExp = 0;
async function firestore(env, project) {
  if (!token || Date.now() > tokenExp) {
    const sa = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
    const now = Math.floor(Date.now() / 1000);
    const enc = o => b64url(new TextEncoder().encode(JSON.stringify(o)));
    const unsigned = enc({ alg: 'RS256', typ: 'JWT' }) + '.' + enc({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/datastore',
      aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 });
    const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----|\s/g, '')), c => c.charCodeAt(0));
    const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
    const sig = b64url(new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned))));
    const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${unsigned}.${sig}` });
    const j = await r.json(); if (!j.access_token) throw new Error('token: ' + JSON.stringify(j));
    token = j.access_token; tokenExp = Date.now() + 50 * 60e3;
  }
  const root = `projects/${project}/databases/(default)/documents`, api = `https://firestore.googleapis.com/v1/${root}`;
  const call = async (method, path, body) => {
    const r = await fetch(path.startsWith('http') ? path : `${api}/${path}`, { method, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
    if (r.status === 404) return null;
    const j = await r.json(); if (!r.ok) throw new Error(`firestore ${r.status}: ${JSON.stringify(j).slice(0, 300)}`); return j;
  };
  const plain = doc => { if (!doc) return null; const o = {}; for (const [k, v] of Object.entries(doc.fields || {})) o[k] = v.stringValue ?? v.booleanValue ?? (v.integerValue != null ? +v.integerValue : undefined) ?? v.doubleValue ?? v.timestampValue ?? null; return o; };
  const fs = {
    name: p => `${root}/${p}`,
    get: async p => plain(await call('GET', p)),
    patch: (p, fields) => call('PATCH', `${p}?${Object.keys(fields).map(k => 'updateMask.fieldPaths=' + k).join('&')}`, { fields }),
    set: (p, fields, stamp = []) => fs.commit([{ update: { name: fs.name(p), fields }, updateTransforms: stamp.map(f => ({ fieldPath: f, setToServerValue: 'REQUEST_TIME' })) }]),
    create: (col, fields, stamp = []) => fs.set(`${col}/${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`, fields, stamp),
    commit: writes => call('POST', `${api}:commit`, { writes }),
  };
  return fs;
}

function b64url(bytes) { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function b64urlBytes(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); }
function b64urlText(s) { return new TextDecoder().decode(b64urlBytes(s)); }

// Search bar over the three big videos: the most-viewed YouTube videos about a search, and the most-viewed
// recent News & Politics videos. Each search is remembered for 6 hours (Firestore searchcache) to save quota.
async function ytSearch(url, env, cors) {
  const h = { ...cors, 'content-type': 'application/json' };
  const out = o => new Response(JSON.stringify(o), { headers: h });
  const q = (url.searchParams.get('q') || '').trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 100);
  if (!q || !env.YT_KEY) return out({ top: [], news: [] });
  const fs = await firestore(env, env.FIREBASE_PROJECT || 'globalscope-chat');
  const doc = 'searchcache/v9-' + (q.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 90) || 'x');
  const old = await fs.get(doc).catch(() => null);
  if (old && old.json && Date.now() - Date.parse(old.at) < 6 * 3600e3) return out(JSON.parse(old.json));
  let failed = false;
  const yt = async p => { const r = await fetch('https://www.googleapis.com/youtube/v3/' + p + '&key=' + env.YT_KEY); if (!r.ok) { failed = true; return { items: [] }; } return r.json(); };
  const base = 'search?part=id&type=video&videoEmbeddable=true&safeSearch=moderate&relevanceLanguage=en&regionCode=US&maxResults=50&q=' + encodeURIComponent(q);
  const [all, pop, recent] = await Promise.all([yt(base), yt(base + '&order=viewCount'), yt(base + '&publishedAfter=' + new Date(Date.now() - 30 * 864e5).toISOString())]);
  const ids = [...new Set([...(all.items || []), ...(pop.items || []), ...(recent.items || [])].map(i => i.id.videoId).filter(Boolean))];
  const vids = [];
  for (let i = 0; i < ids.length; i += 50) { const r = await yt('videos?part=snippet,statistics,contentDetails,status&id=' + ids.slice(i, i + 50).join(',')); vids.push(...(r.items || [])); }
  const norm = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ');
  const stop = new Set('the a an and or of in on at to for with by from is are was were be about vs video videos news latest new official what who how why'.split(' '));
  const words = norm(q).split(' ').filter(w => w.length > 1 && !stop.has(w));
  const stem = w => w.length > 4 ? w.replace(/(ings?|ures?|ions?|ed|es|s)$/, '') : w;
  const close = (a, b) => { if (a === b || b.startsWith(a) || (a.length > 4 && stem(a) === stem(b))) return true; if (a.length < 4 || Math.abs(a.length - b.length) > 1) return false; let i = 0, j = 0, e = 0; while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++e > 1) return false; if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; } } return e + (a.length - i) + (b.length - j) <= 1; };
  const has = (text, w) => text.split(' ').some(x => x && close(w, x));
  const score = v => { const t = norm(v.snippet.title + ' ' + (v.snippet.tags || []).join(' ') + ' ' + v.snippet.channelTitle), d = norm(v.snippet.description); let n = 0; for (const w of words) n += has(t, w) ? 1 : has(d, w) ? 0.6 : 0; return words.length ? n / words.length : 1; };
  const rows = vids.filter(v => v.status.embeddable && (v.contentDetails.contentRating || {}).ytRating !== 'ytAgeRestricted' && v.snippet.liveBroadcastContent !== 'upcoming')
    .map(v => ({ id: v.id, title: v.snippet.title, outlet: v.snippet.channelTitle, views: +v.statistics.viewCount || 0, date: v.snippet.publishedAt, cat: v.snippet.categoryId, s: score(v) }));
  const best = Math.max(0, ...rows.map(r => r.s));
  const levels = [...new Set(rows.map(r => r.s))].filter(l => l > 0).sort((a, b) => b - a);
  const pick = (list, min) => { const l = levels.find(x => list.filter(r => r.s >= x - 1e-9).length >= min) ?? levels[levels.length - 1] ?? 1; return list.filter(r => r.s >= Math.max(l, Math.min(0.5, best)) - 1e-9 && r.s > 0); };
  const top = pick(rows, 3).sort((a, b) => b.views - a.views).slice(0, 30);
  const age = r => (Date.now() - Date.parse(r.date)) / 864e5, band = r => age(r) <= 2 ? 0 : age(r) <= 7 ? 1 : age(r) <= 30 ? 2 : 3;
  const newsy = r => r.cat === '25' || /\b(news|tv|abc|nbc|cbs|fox|cnn|wcvb|kare|ktla|wfaa|wral|wsb|wgn|pbs|npr|bbc|reuters|associated press|sky|channel \d+|\d+ ?news)\b/i.test(r.outlet);
  const news = pick(rows.filter(newsy), 1).sort((a, b) => band(a) - band(b) || b.views - a.views).slice(0, 30);
  // YouTube's own most-relevant order (what its search shows first), for when the web search has nothing
  const byId = new Map(rows.map(r => [r.id, r]));
  const rel = (all.items || []).map(i => byId.get(i.id.videoId)).filter(Boolean).slice(0, 30).map(({ s, cat, ...r }) => r);
  const social = env.BRAVE_KEY ? await braveSocial(q, env, fs, words) : [];
  const res = { top: top.map(({ s, cat, ...r }) => r), news: news.map(({ s, cat, ...r }) => r), social, rel, web: env.BRAVE_KEY ? await braveWeb(q, env, fs) : [] };
  if (!failed) await fs.patch(doc, { json: { stringValue: JSON.stringify(res) }, at: { stringValue: new Date().toISOString() } }).catch(() => {});
  return out(res);
}

// Social media pane: the most-viewed TikTok / Instagram / Facebook / X videos about a search, through Brave's video search
async function braveSocial(q, env, fs, words) {
  const cdoc = 'searchcache/_brave-' + new Date().toISOString().slice(0, 7);
  const c = await fs.get(cdoc).catch(() => null); let used = +(c && c.n) || 0;
  if (used >= 900) return [];
  const dbg = [];
  const call = async site => { used++; const r = await fetch('https://api.search.brave.com/res/v1/' + (/tiktok|instagram/.test(site) ? 'web' : 'videos') + '/search?count=20&country=US&search_lang=en&safesearch=moderate&spellcheck=0&q=' + encodeURIComponent(q + ' site:' + site), { headers: { 'X-Subscription-Token': env.BRAVE_KEY, accept: 'application/json' } }); const j = r.ok ? await r.json() : { results: [], e: (await r.text()).slice(0, 160) }; dbg.push(site + ':' + r.status + ':' + (j.results || []).length + (j.e ? ':' + j.e : '')); return j.results || (j.web && j.web.results) || []; };
  const plat = u => { u = String(u || ''); let m; if ((m = u.match(/tiktok\.com\/@[^/]+\/video\/(\d+)/))) return ['tiktok', m[1]]; if ((m = u.match(/instagram\.com\/(?:[^/]+\/)?(?:reels?|p|tv)\/([\w-]+)/))) return ['ig', m[1]]; if ((m = u.match(/(?:x|twitter)\.com\/[^/]+\/status\/(\d+)/))) return ['x', m[1]]; if (/facebook\.com\/.*(videos|watch|reel|share\/v)/.test(u)) return ['fb', u]; return null; };
  const nm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ');
  const ok = t => { if (!words.length) return true; const n = nm(t); return words.filter(w => n.includes(w.slice(0, Math.max(4, w.length - 1)))).length >= Math.ceil(words.length / 2); };
  let rows = (await Promise.all([call('tiktok.com'), call('instagram.com')])).flat().filter(r => plat(r.url));
  if (rows.length < 3 && used < 900) rows = rows.concat((await Promise.all([call('facebook.com'), call('x.com')])).flat().filter(r => plat(r.url)));
  await fs.patch(cdoc, { n: { integerValue: String(used) }, last: { stringValue: dbg.join(' ') } }).catch(() => {});
  const seen = new Set();
  return rows.filter(r => ok(r.title + ' ' + (r.description || ''))).map(r => { const p = plat(r.url); return { src: p[0], id: p[1], url: r.url, title: r.title, outlet: (r.video && r.video.creator) || (r.meta_url && r.meta_url.hostname) || '', views: +(r.video && r.video.views) || 0, date: r.page_age || '' }; }).filter(v => !seen.has(v.src + v.id) && seen.add(v.src + v.id)).sort((a, b) => b.views - a.views).slice(0, 20);
}

// Breaking news for one place: a YouTube search for "breaking news" + the place, newest first (last 3 days).
// Keeps only videos whose TITLE says "breaking news" and whose title or description names the place.
// Cached 3 hours per place in Firestore (about 101 quota units per new place).
async function breakingSearch(url, env, cors) {
  const h = { ...cors, 'content-type': 'application/json' };
  const out = o => new Response(JSON.stringify(o), { headers: h });
  const place = (url.searchParams.get('place') || '').trim().slice(0, 60);
  const must = (url.searchParams.get('must') || place).toLowerCase().split('|').map(w => w.trim()).filter(w => w.length > 1).slice(0, 12);
  const region = (url.searchParams.get('region') || 'US').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2) || 'US';
  if (!env.YT_KEY) return out({ videos: [] });
  const fs = await firestore(env, env.FIREBASE_PROJECT || 'globalscope-chat');
  const doc = 'searchcache/brk1-' + (region + '-' + place.toLowerCase()).replace(/[^a-z0-9]+/g, '-').slice(0, 90);
  const old = await fs.get(doc).catch(() => null);
  if (old && old.json && Date.now() - Date.parse(old.at) < 3 * 3600e3) return out(JSON.parse(old.json));
  let failed = false;
  const yt = async p => { const r = await fetch('https://www.googleapis.com/youtube/v3/' + p + '&key=' + env.YT_KEY); if (!r.ok) { failed = true; return { items: [] }; } return r.json(); };
  const after = new Date(Date.now() - 3 * 864e5).toISOString();
  const s = await yt('search?part=id&type=video&order=date&maxResults=50&videoEmbeddable=true&safeSearch=moderate&regionCode=' + region + '&publishedAfter=' + after + '&q=' + encodeURIComponent('"breaking news"' + (place ? ' ' + place : '')));
  const ids = (s.items || []).map(i => i.id.videoId).filter(Boolean);
  const vids = ids.length ? (await yt('videos?part=snippet,statistics,status&id=' + ids.join(','))).items || [] : [];
  const esc = w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = must.length ? new RegExp('(^|[^\\p{L}])(' + must.map(esc).join('|') + ')([^\\p{L}]|$)', 'iu') : null;
  const videos = vids.filter(v => v.status.embeddable && /breaking[\s-]+news/i.test(v.snippet.title) && (!re || re.test(v.snippet.title + ' ' + (v.snippet.description || '').slice(0, 300))))
    .map(v => ({ id: v.id, title: v.snippet.title, outlet: v.snippet.channelTitle, published: v.snippet.publishedAt, views: +v.statistics.viewCount || 0 }))
    .sort((a, b) => Date.parse(b.published) - Date.parse(a.published)).slice(0, 40);
  const res = { place, videos };
  if (!failed) await fs.patch(doc, { json: { stringValue: JSON.stringify(res) }, at: { stringValue: new Date().toISOString() } }).catch(() => {});
  return out(res);
}

// What a web search's Videos results show for the words (Brave Search, ranked like Google's video tab):
// videos from YouTube, Dailymotion, TikTok, Instagram, X and Facebook, in the search engine's own order.
async function braveWeb(q, env, fs) {
  const cdoc = 'searchcache/_brave-' + new Date().toISOString().slice(0, 7);
  const c = await fs.get(cdoc).catch(() => null); const used = +(c && c.n) || 0;
  if (used >= 900) return [];
  const r = await fetch('https://api.search.brave.com/res/v1/videos/search?count=50&country=US&search_lang=en&safesearch=moderate&spellcheck=0&q=' + encodeURIComponent(q), { headers: { 'X-Subscription-Token': env.BRAVE_KEY, accept: 'application/json' } });
  await fs.patch(cdoc, { n: { integerValue: String(used + 1) } }).catch(() => {});
  if (!r.ok) return [];
  const j = await r.json(), out = [];
  for (const v of j.results || []) {
    const u = String(v.url || ''); let m, s = null;
    if ((m = u.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([\w-]{11})/))) s = ['yt', m[1]];
    else if ((m = u.match(/dailymotion\.com\/video\/([a-z0-9]+)/i))) s = ['dm', m[1]];
    else if ((m = u.match(/tiktok\.com\/@[^/]+\/video\/(\d+)/))) s = ['tiktok', m[1]];
    else if ((m = u.match(/instagram\.com\/(?:[^/]+\/)?(?:reels?|p|tv)\/([\w-]+)/))) s = ['ig', m[1]];
    else if ((m = u.match(/(?:x|twitter)\.com\/[^/]+\/status\/(\d+)/))) s = ['x', m[1]];
    else if (/facebook\.com\/.+\/videos?\//.test(u) || /fb\.watch/.test(u)) s = ['fb', u];
    if (s) out.push({ src: s[0], id: s[1], url: u, title: v.title, outlet: (v.video && v.video.creator) || (v.meta_url && v.meta_url.hostname) || '', date: v.page_age || v.age || '' });
    if (out.length >= 39) break;
  }
  return out;
}

// Local page: videos for one tab's subject in one city or state (YouTube results of a web video search, kept a day and shared)
async function localTopic(url, env, cors) {
const out = o => new Response(JSON.stringify(o), { headers: { ...cors, 'content-type': 'application/json' } });
const place = (url.searchParams.get('place') || '').replace(/[^\p{L}\p{N} ,.'-]/gu, '').trim().slice(0, 60), topic = url.searchParams.get('topic') || '';
const Q = { top: 'news', stocks: 'business news', tech: 'tech news', sports: 'sports', entertainment: 'TV movies film', music: 'rapper music video', health: 'health news', women: 'women', teens: 'kids family fun', streamers: 'streamer', podcasts: 'podcast' };
const T = { stocks: /\b(business|econom\w*|jobs?|compan(y|ies)|market|money|invest\w*|real estate|housing|homes?|banks?|tax(es)?|budget|automakers?|gm|ford|stellantis|startups?|deals?|prices?|layoffs?|hiring|restaurants?|stores?|retail|development|wages?|finance|financial)\b/i, tech: /\b(tech|technology|ai|artificial intelligence|startups?|software|apps?|robots?|robotics|ev|evs|electric vehicles?|chips?|cyber\w*|innovation|data cent(er|re)s?|internet|broadband|computers?|digital|engineers?|autonomous|self-driving)\b/i, sports: /\b(sports?|games?|team|wins?|beat|vs\.?|score|highlights?|nfl|nba|mlb|nhl|wnba|mls|ncaa|coach|players?|football|basketball|baseball|hockey|soccer|boxing|playoffs?|season|draft|athletes?|high school)\b/i, health: /\b(health\w*|hospitals?|doctors?|medical|medicine|flu|covid|clinics?|nurses?|disease|mental|wellness|fitness|patients?|cancer|vaccines?|care)\b/i, women: /\b(women|woman|female|girls?|ladies|lady|moms?|mothers?|she|her|sisters?|wife|daughters?|queen)\b/i, entertainment: /\b(tv|television|movies?|films?|shows?|actors?|actress|premiere|series|netflix|hbo|hulu|theat(er|re)|cinema|comedy|comedians?|celebrit\w*|hollywood|filming|festival)\b/i, music: /\b(music|songs?|rappers?|rap|official (music )?video|albums?|concerts?|singers?|bands?|hip ?hop|freestyle|cypher|r&b|gospel|jazz|dj|performs?|live performance)\b/i, teens: /\b(kids?|children|child|family|families|teens?|students?|youth|toddlers?|preschool|elementary)\b/i, streamers: /\b(stream(er|ers|ing)?|twitch|kick|live|gaming|gamer|irl)\b/i, podcasts: /\b(podcasts?|episode|ep\.? ?\d+|show|interview|talks?)\b/i };
if (!place || !Q[topic] || !env.BRAVE_KEY) return out({ videos: [] });
const fs = await firestore(env, env.FIREBASE_PROJECT || 'globalscope-chat');
const doc = 'searchcache/loc5-' + (topic + '-' + place.toLowerCase()).replace(/[^a-z0-9]+/g, '-').slice(0, 90);
const old = await fs.get(doc).catch(() => null), oldRes = old && old.json ? JSON.parse(old.json) : null;
if (oldRes && Date.now() - Date.parse(old.at) < (oldRes.videos.length >= 20 ? 24 : 3) * 3600e3) return out(oldRes);
const cdoc = 'searchcache/_brave-' + new Date().toISOString().slice(0, 7);
const c = await fs.get(cdoc).catch(() => null); let used = +(c && c.n) || 0;
if (used >= 900) return out(oldRes || { videos: [] });
const city = place.split(',')[0].trim();
const cityRe = new RegExp('(^|[^\\p{L}])' + city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^\\p{L}]|$)', 'iu');
const adult = /\b(murder|shot|shooting|killed|dead|death|stabb|sex|rape|assault|arrest|drugs?|gun|crash|abuse)\b/i;
const seen = new Set(), videos = [];
const search = async fresh => {
used++;
const r = await fetch('https://api.search.brave.com/res/v1/videos/search?count=50&country=US&search_lang=en&spellcheck=0' + (fresh ? '&freshness=pm' : '') + '&safesearch=' + (topic === 'teens' ? 'strict' : 'moderate') + '&q=' + encodeURIComponent(city + ' ' + Q[topic] + ' site:youtube.com'), { headers: { 'X-Subscription-Token': env.BRAVE_KEY, accept: 'application/json' } });
if (!r.ok) return;
const j = await r.json();
for (const v of j.results || []) {
const m = String(v.url || '').match(/(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([\w-]{11})/);
if (!m || seen.has(m[1])) continue;
const title = String(v.title || '').replace(/\s*-\s*YouTube$/, ''), text = title + ' ' + (v.description || '') + ' ' + ((v.video && v.video.creator) || '');
if (!cityRe.test(text)) continue;
if (T[topic] && !T[topic].test(text)) continue;
if (/become human/i.test(text) || /[\u0400-\u04ff\u0600-\u06ff\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]/.test(title)) continue;
if (topic === 'entertainment' && T.sports.test(title)) continue;
if (topic === 'teens' && /\b(concerts?|tour|rappers?|club|party|bars?|nightlife|explicit)\b/i.test(text)) continue;
if (topic === 'teens' && adult.test(text)) continue;
seen.add(m[1]);
videos.push({ src: 'yt', id: m[1], title, outlet: (v.video && v.video.creator) || '', published: v.page_age || '', views: 0, daily: 0, local: 1 });
}
};
await search(true);
if (videos.length < 30 && used < 900) await search(false);
await fs.patch(cdoc, { n: { integerValue: String(used) } }).catch(() => {});
if (env.YT_KEY && videos.length) { try { const yr = await fetch('https://www.googleapis.com/youtube/v3/videos?part=statistics,snippet&id=' + videos.slice(0, 50).map(x => x.id).join(',') + '&key=' + env.YT_KEY); if (yr.ok) { const st = new Map(((await yr.json()).items || []).map(i => [i.id, i])); for (const x of videos) { const i = st.get(x.id); if (i) { x.views = +i.statistics.viewCount || 0; x.published = i.snippet.publishedAt; x.outlet = i.snippet.channelTitle; x.daily = Math.round(x.views / Math.max(1, (Date.now() - Date.parse(x.published)) / 864e5)); } } } } catch (e) {} }
videos.sort((a, b) => b.views - a.views || String(b.published).localeCompare(String(a.published)));
const res = { place, topic, videos: videos.slice(0, 40) };
await fs.patch(doc, { json: { stringValue: JSON.stringify(res) }, at: { stringValue: new Date().toISOString() } }).catch(() => {});
return out(res);
}

// National page: "latest news on <subject> in <country>" (YouTube results of a web video search, ranked by views, kept a day and shared)
async function topicSearch(url, env, cors) {
const out = o => new Response(JSON.stringify(o), { headers: { ...cors, 'content-type': 'application/json' } });
const place = (url.searchParams.get('place') || '').replace(/[^\p{L}\p{N} ,.'-]/gu, '').trim().slice(0, 60), topic = url.searchParams.get('topic') || '';
const W = { top: '', stocks: 'finance', tech: 'technology', diy: 'DIY', sports: 'sports', music: 'music', entertainment: 'entertainment', streamers: 'streamers', podcasts: 'podcasts', games: 'video games', anime: 'anime', health: 'health', women: 'women', teens: 'kids' };
if (!place || !(topic in W) || !env.BRAVE_KEY) return out({ videos: [] });
const q = 'latest news ' + (W[topic] ? 'on ' + W[topic] + ' ' : '') + 'in ' + place;
const fs = await firestore(env, env.FIREBASE_PROJECT || 'globalscope-chat');
const doc = 'searchcache/nat1-' + (topic + '-' + (url.searchParams.get('local') === '1' ? 'l-' : '') + place.toLowerCase()).replace(/[^a-z0-9]+/g, '-').slice(0, 90);
const old = await fs.get(doc).catch(() => null), oldRes = old && old.json ? JSON.parse(old.json) : null;
if (oldRes && Date.now() - Date.parse(old.at) < (oldRes.videos.length >= 20 ? 24 : 3) * 3600e3) return out(oldRes);
const cdoc = 'searchcache/_brave-' + new Date().toISOString().slice(0, 7);
const c = await fs.get(cdoc).catch(() => null); let used = +(c && c.n) || 0;
if (used >= 900) return out(oldRes || { videos: [] });
const adult = /\b(murder|shot|shooting|killed|dead|death|stabb|sex|rape|assault|arrest|drugs?|gun|crash|abuse|war|bomb|attack)\b/i;
const local = url.searchParams.get('local') === '1', city = place.split(',')[0].trim();
const cityRe = new RegExp('(^|[^\\p{L}])' + city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^\\p{L}]|$)', 'iu');
const seen = new Set(), videos = [];
const search = async fresh => {
used++;
const r = await fetch('https://api.search.brave.com/res/v1/videos/search?count=50&spellcheck=0' + (fresh ? '&freshness=pm' : '') + '&safesearch=' + (topic === 'teens' ? 'strict' : 'moderate') + '&q=' + encodeURIComponent(q + ' site:youtube.com'), { headers: { 'X-Subscription-Token': env.BRAVE_KEY, accept: 'application/json' } });
if (!r.ok) return;
const j = await r.json();
for (const v of j.results || []) {
const m = String(v.url || '').match(/(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([\w-]{11})/);
if (!m || seen.has(m[1])) continue;
const title = String(v.title || '').replace(/\s*-\s*YouTube$/, '');
if (topic === 'teens' && adult.test(title + ' ' + (v.description || ''))) continue;
if (local && !cityRe.test(title + ' ' + (v.description || '') + ' ' + ((v.video && v.video.creator) || ''))) continue;
seen.add(m[1]);
videos.push({ src: 'yt', id: m[1], title, outlet: (v.video && v.video.creator) || '', published: v.page_age || '', views: 0, daily: 0, searched: 1 });
}
};
await search(true);
if (videos.length < 30 && used < 900) await search(false);
await fs.patch(cdoc, { n: { integerValue: String(used) } }).catch(() => {});
if (env.YT_KEY && videos.length) { try { const yr = await fetch('https://www.googleapis.com/youtube/v3/videos?part=statistics,snippet&id=' + videos.slice(0, 50).map(x => x.id).join(',') + '&key=' + env.YT_KEY); if (yr.ok) { const st = new Map(((await yr.json()).items || []).map(i => [i.id, i])); for (const x of videos) { const i = st.get(x.id); if (i) { x.views = +i.statistics.viewCount || 0; x.published = i.snippet.publishedAt; x.outlet = i.snippet.channelTitle; x.daily = Math.round(x.views / Math.max(1, (Date.now() - Date.parse(x.published)) / 864e5)); } } } } catch (e) {} }
videos.sort((a, b) => b.views - a.views || String(b.published).localeCompare(String(a.published)));
const res = { place, topic, q, videos: videos.slice(0, 40) };
await fs.patch(doc, { json: { stringValue: JSON.stringify(res) }, at: { stringValue: new Date().toISOString() } }).catch(() => {});
return out(res);
}

// Local topic tabs, step 2: take the outlets the "latest news on <subject> in <city>" search found (in the order
// it found them) and ask each outlet's own YouTube channel for its newest videos on that subject.
// Official YouTube Data API only, about 2 quota units per outlet (no extra Brave searches); kept 12 hours.
async function outletRows(url, env, cors) {
const out = o => new Response(JSON.stringify(o), { headers: { ...cors, 'content-type': 'application/json' } });
const place = (url.searchParams.get('place') || '').replace(/[^\p{L}\p{N} ,.'-]/gu, '').trim().slice(0, 60), topic = url.searchParams.get('topic') || '';
const R = { stocks: /\b(business|econom\w*|financ\w*|jobs?|compan(y|ies)|markets?|money|invest\w*|real estate|housing|homes?|banks?|tax(es)?|budget|prices?|startups?|layoffs?|hiring|retail|stores?|restaurants?|automakers?|wages?|rent|mortgage|stocks?|development|dollars?|\$\d)/i,
  tech: /\b(tech\w*|startups?|ai|artificial intelligence|robot\w*|software|apps?|internet|cyber\w*|data|electric vehicles?|evs?|innovation|science|gadgets?|computers?|phones?)\b/i,
  sports: /\b(sports?|game|games|team|coach\w*|players?|season|playoffs?|score\w*|win|wins|loss|nfl|nba|mlb|nhl|mls|ncaa|football|basketball|baseball|hockey|soccer|golf|boxing|lions|tigers|pistons|red wings|wolverines|spartans|high school)\b/i,
  entertainment: /\b(movies?|films?|tv|shows?|actors?|actress|celebrit\w*|concerts?|festivals?|theat(er|re)|comedy|premiere|entertainment|events?)\b/i,
  music: /\b(music|songs?|singers?|rappers?|albums?|concerts?|tour|bands?|hip hop|jazz|official video|live performance)\b/i,
  health: /\b(health\w*|hospitals?|doctors?|medic\w*|nurses?|patients?|flu|covid|vaccines?|cancer|disease|mental health|wellness|fitness|clinics?)\b/i,
  women: /\b(women|woman|girls?|female|mothers?|moms?|she|her)\b/i,
  teens: /\b(kids?|children|family|families|students?|schools?|teens?|youth|toys?|fun)\b/i,
  streamers: /\b(stream\w*|twitch|kick|gaming|gamers?|live)\b/i,
  podcasts: /\b(podcasts?|episode|ep\.?\s?\d+|interview|talk|show)\b/i };
if (!place || !R[topic] || !env.YT_KEY) return out({ outlets: [] });
const fs = await firestore(env, env.FIREBASE_PROJECT || 'globalscope-chat');
const doc = 'searchcache/out1-' + (topic + '-' + place.toLowerCase()).replace(/[^a-z0-9]+/g, '-').slice(0, 90);
const old = await fs.get(doc).catch(() => null);
if (old && old.json && Date.now() - Date.parse(old.at) < 12 * 3600e3) return out(JSON.parse(old.json));
// step 1: the outlets the search found (the same cached search the Local page already shows)
const first = await (await topicSearch(new URL('https://x/topicsearch?local=1&topic=' + topic + '&place=' + encodeURIComponent(place)), env, cors)).json().catch(() => ({ videos: [] }));
const found = (first.videos || []).filter(v => v.src === 'yt' && v.id);
if (!found.length) return out({ outlets: [] });
const yt = async p => { const r = await fetch('https://www.googleapis.com/youtube/v3/' + p + '&key=' + env.YT_KEY); if (!r.ok) throw new Error('yt ' + r.status); return r.json(); };
try {
  const info = await yt('videos?part=snippet&id=' + found.slice(0, 50).map(v => v.id).join(','));
  const chOf = new Map((info.items || []).map(v => [v.id, { ch: v.snippet.channelId, name: v.snippet.channelTitle }]));
  const order = [], seenCh = new Set();
  for (const v of found) { const c = chOf.get(v.id); if (c && c.ch && !seenCh.has(c.ch)) { seenCh.add(c.ch); order.push(c); } }
  const city = place.split(',')[0].trim(), state = (place.split(',')[1] || '').trim();
  const esc = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const cityRe = new RegExp('(^|[^\\p{L}])(' + esc(city) + ')([^\\p{L}]|$)', 'iu');
  const localName = new RegExp('(^|[^\\p{L}])(' + [city, state].filter(Boolean).map(esc).join('|') + ')([^\\p{L}]|$)|\\b[KW][A-Z]{2,3}\\b', 'u');
  const newsroom = /\b(news|tv|channel \d+|local \d+|fox \d+|cbs|nbc|abc|press|times|post|tribune|herald|radio|public media)\b/i;
  const outlets = [];
  // step 2: each outlet's own newest uploads (2 quota units), kept when they're on the subject
  for (const c of order.slice(0, 12)) {
    const pl = await yt('playlistItems?part=contentDetails&maxResults=50&playlistId=UU' + c.ch.slice(2)).catch(() => ({ items: [] }));
    const ids = (pl.items || []).map(i => i.contentDetails.videoId).filter(Boolean);
    if (!ids.length) continue;
    const vs = await yt('videos?part=snippet,statistics,status,contentDetails&id=' + ids.join(',')).catch(() => ({ items: [] }));
    const isLocal = localName.test(c.name), isNews = newsroom.test(c.name);
    const videos = (vs.items || []).filter(v => v.status.embeddable && (v.contentDetails.contentRating || {}).ytRating !== 'ytAgeRestricted' && v.snippet.liveBroadcastContent !== 'upcoming')
      .filter(v => { const t = v.snippet.title + ' ' + String(v.snippet.description || '').slice(0, 300), on = R[topic].test(t);
        return isLocal ? on : (cityRe.test(t) && (on || !isNews)); })
      .map(v => ({ src: 'yt', id: v.id, title: v.snippet.title, outlet: c.name, published: v.snippet.publishedAt, views: +v.statistics.viewCount || 0, daily: 0 }));
    // the outlet's videos from the search come first, then its own newest on the subject
    const fromSearch = found.filter(v => (chOf.get(v.id) || {}).ch === c.ch).map(v => ({ ...v, outlet: c.name }));
    const have = new Set(fromSearch.map(v => v.id));
    const all = [...fromSearch, ...videos.filter(v => !have.has(v.id))].slice(0, 40);
    if (all.length) outlets.push({ name: c.name, ch: c.ch, videos: all });
  }
  const res = { place, topic, outlets };
  await fs.patch(doc, { json: { stringValue: JSON.stringify(res) }, at: { stringValue: new Date().toISOString() } }).catch(() => {});
  return out(res);
} catch (e) { return out(old && old.json ? JSON.parse(old.json) : { outlets: [] }); }
}

// ---------- chat clean-up: delete messages older than 24 hours ----------
const KEEP_MS = 24 * 3600e3;
async function purgeOldMessages(env) {
  const project = env.FIREBASE_PROJECT || 'globalscope-chat';
  const fs = await firestore(env, project);
  const root = `projects/${project}/databases/(default)/documents`, api = `https://firestore.googleapis.com/v1/${root}`;
  const cutoff = new Date(Date.now() - KEEP_MS).toISOString();
  const rooms = []; let pageToken = '';
  do {   // room documents are never written, only their messages, so list the "missing" ones too
    const r = await fetch(`${api}/rooms?showMissing=true&pageSize=300&mask.fieldPaths=__name__${pageToken ? '&pageToken=' + pageToken : ''}`, { headers: { authorization: `Bearer ${token}` } });
    const j = await r.json(); if (!r.ok) throw new Error('rooms ' + r.status);
    for (const d of j.documents || []) rooms.push(d.name.split('/').pop());
    pageToken = j.nextPageToken || '';
  } while (pageToken && rooms.length < 3000);
  let deleted = 0;
  for (const room of rooms) {
    for (let round = 0; round < 10; round++) {
      const r = await fetch(`${api}/rooms/${room}:runQuery`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'messages' }], select: { fields: [{ fieldPath: '__name__' }] },
          where: { fieldFilter: { field: { fieldPath: 'ts' }, op: 'LESS_THAN', value: { timestampValue: cutoff } } }, limit: 400 } }) });
      const rows = await r.json(); if (!r.ok) throw new Error('query ' + r.status);
      const names = rows.map(x => x.document?.name).filter(Boolean);
      if (!names.length) break;
      await fs.commit(names.map(n => ({ delete: n })));
      deleted += names.length;
      if (names.length < 400) break;
    }
  }
  return { rooms: rooms.length, deleted };
}
