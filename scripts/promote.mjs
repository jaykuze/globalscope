// Automatic marketing: a few times a day, posts what's on Global Scope right now (the top breaking-news video
// and the most-watched videos today) to the site's own social accounts, each with a link back to the site.
// Each platform only runs once its account details are saved as GitHub secrets (Settings > Secrets > Actions):
//   Telegram:  TELEGRAM_BOT_TOKEN + TELEGRAM_CHANNEL   (a public channel, e.g. @globalscopenews; the bot is its admin)
//   Bluesky:   BSKY_HANDLE + BSKY_APP_PASSWORD         (an app password from Bluesky settings, not the real one)
//   X:         X_API_KEY + X_API_SECRET + X_ACCESS_TOKEN + X_ACCESS_SECRET  (free X developer account, read+write app)
//   Facebook:  FB_PAGE_ID + FB_PAGE_TOKEN              (the Global Scope Page, once Meta confirms the developer account)
// Posts are short, honest and link to the site; no more than 4 a day per platform, and never the same video twice.
import { readFile, writeFile } from 'node:fs/promises';
import { createHmac, randomBytes } from 'node:crypto';

const ROOT = new URL('../', import.meta.url);
const SITE = process.env.SITE_URL || 'https://jaykuze.github.io/globalscope/';
const read = async p => { try { return JSON.parse(await readFile(new URL(p, ROOT), 'utf8')); } catch { return null; } };
const env = process.env;
const LOG = new URL('data/promote-log.json', ROOT);
const log = (await read('data/promote-log.json')) || { posted: [] };
const recent = new Set(log.posted.slice(-200).map(p => p.id));
const today = new Date().toISOString().slice(0, 10);
const postsToday = log.posted.filter(p => p.at.startsWith(today)).length;
if (postsToday >= 4) { console.log('Promote: already posted 4 times today'); process.exit(0); }

// what to post: the newest breaking-news video, else the most-watched video today
const breaking = (await read('data/breaking.json'))?.world || [];
const top = (await read('data/top-viral.json'))?.videos || [];
const pick = [...breaking.map(v => ({ ...v, kind: 'breaking' })), ...top.map(v => ({ ...v, kind: 'top' }))].find(v => v.id && /^[\w-]{11}$/.test(v.id) && !recent.has(v.id));
if (!pick) { console.log('Promote: nothing new to post'); process.exit(0); }
const clean = s => String(s || '').replace(/\s+/g, ' ').replace(/#\w+/g, '').trim();
const title = clean(pick.title).slice(0, 180);
const link = `${SITE}?v=${pick.id}`;
const text = pick.kind === 'breaking'
  ? `🔴 ${title}${pick.outlet ? ` (${clean(pick.outlet)})` : ''}\n\nWatch it and the rest of today's breaking news, all in one place:`
  : `🔥 Most-watched right now: ${title}${pick.outlet ? ` (${clean(pick.outlet)})` : ''}\n\nThe world's top videos today, all in one place:`;

const done = [];
async function tryPost(name, fn) {
  try { await fn(); done.push(name); console.log(`Promote: posted to ${name}`); }
  catch (e) { console.log(`Promote: ${name} failed: ${String(e.message || e).slice(0, 200)}`); }
}

// Telegram channel
if (env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHANNEL) await tryPost('Telegram', async () => {
  const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: env.TELEGRAM_CHANNEL, text: `${text}\n${link}`, disable_web_page_preview: false }) });
  if (!r.ok) throw new Error(await r.text());
});

// Bluesky
if (env.BSKY_HANDLE && env.BSKY_APP_PASSWORD) await tryPost('Bluesky', async () => {
  const s = await (await fetch('https://bsky.social/xrpc/com.atproto.server.createSession', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ identifier: env.BSKY_HANDLE, password: env.BSKY_APP_PASSWORD }) })).json();
  if (!s.accessJwt) throw new Error('sign-in failed');
  const body = `${text}\n${link}`.slice(0, 300), enc = new TextEncoder(), start = enc.encode(body.slice(0, body.indexOf(link))).length;
  const record = { $type: 'app.bsky.feed.post', text: body, createdAt: new Date().toISOString(),
    facets: body.includes(link) ? [{ index: { byteStart: start, byteEnd: start + enc.encode(link).length }, features: [{ $type: 'app.bsky.richtext.facet#link', uri: link }] }] : [] };
  const r = await fetch('https://bsky.social/xrpc/com.atproto.repo.createRecord', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + s.accessJwt },
    body: JSON.stringify({ repo: s.did, collection: 'app.bsky.feed.post', record }) });
  if (!r.ok) throw new Error(await r.text());
});

// X (OAuth 1.0a user context, POST /2/tweets)
if (env.X_API_KEY && env.X_API_SECRET && env.X_ACCESS_TOKEN && env.X_ACCESS_SECRET) await tryPost('X', async () => {
  const url = 'https://api.x.com/2/tweets', pe = s => encodeURIComponent(s).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  const o = { oauth_consumer_key: env.X_API_KEY, oauth_nonce: randomBytes(16).toString('hex'), oauth_signature_method: 'HMAC-SHA1', oauth_timestamp: String(Math.floor(Date.now() / 1000)), oauth_token: env.X_ACCESS_TOKEN, oauth_version: '1.0' };
  const base = ['POST', pe(url), pe(Object.keys(o).sort().map(k => `${pe(k)}=${pe(o[k])}`).join('&'))].join('&');
  o.oauth_signature = createHmac('sha1', `${pe(env.X_API_SECRET)}&${pe(env.X_ACCESS_SECRET)}`).update(base).digest('base64');
  const auth = 'OAuth ' + Object.keys(o).sort().map(k => `${pe(k)}="${pe(o[k])}"`).join(', ');
  const r = await fetch(url, { method: 'POST', headers: { authorization: auth, 'content-type': 'application/json' }, body: JSON.stringify({ text: `${text.slice(0, 250)}\n${link}` }) });
  if (!r.ok) throw new Error(await r.text());
});

// Facebook Page
if (env.FB_PAGE_ID && env.FB_PAGE_TOKEN) await tryPost('Facebook', async () => {
  const r = await fetch(`https://graph.facebook.com/v21.0/${env.FB_PAGE_ID}/feed`, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ message: text, link, access_token: env.FB_PAGE_TOKEN }) });
  if (!r.ok) throw new Error(await r.text());
});

if (done.length) {
  log.posted.push({ id: pick.id, at: new Date().toISOString(), to: done });
  log.posted = log.posted.slice(-500);
  await writeFile(LOG, JSON.stringify(log));
} else console.log('Promote: no social accounts connected yet (add the GitHub secrets listed at the top of scripts/promote.mjs)');
