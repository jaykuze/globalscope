// Live on Kick and Twitch: the most-watched live streams right now, for the Streamers tab.
// Official APIs only (free developer apps), official embedded players on the site. Nothing is scraped.
//   Kick:   app at https://kick.com/settings/developer  -> GitHub secrets KICK_CLIENT_ID, KICK_CLIENT_SECRET
//   Twitch: app at https://dev.twitch.tv/console/apps  -> GitHub secrets TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET
// Without the secrets it does nothing (and the site shows no Kick/Twitch rows).
// Safety: streams marked mature are left out, and so are gambling, adult and "hot tub"-type categories and titles.
import { readFile, writeFile } from 'node:fs/promises';

const FILE = new URL('../data/streams.json', import.meta.url);
const MAX = 100;   // all of the top 100, so every tab (games, music, sports...) gets its own live row
const BAD = /\b(slots?|casino|gambl\w*|betting|bets?|poker|roulette|blackjack|stake\.com|crypto casino|pools?,? hot tubs?|hot tub|asmr|lingerie|onlyfans|18\+|nsfw|adult|sexy|bikini)\b/i;
const old = await readFile(FILE, 'utf8').then(JSON.parse).catch(() => ({}));
const out = { updated: new Date().toISOString(), kick: old.kick || [], twitch: old.twitch || [] };
const form = o => new URLSearchParams(o).toString();

async function kick() {
  const id = process.env.KICK_CLIENT_ID, secret = process.env.KICK_CLIENT_SECRET;
  if (!id || !secret) return console.log('Kick: no developer app yet (KICK_CLIENT_ID / KICK_CLIENT_SECRET), skipped');
  const t = await fetch('https://id.kick.com/oauth/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: form({ grant_type: 'client_credentials', client_id: id, client_secret: secret }) });
  if (!t.ok) return console.log('Kick: token', t.status, (await t.text()).slice(0, 200));
  const { access_token } = await t.json();
  const r = await fetch('https://api.kick.com/public/v1/livestreams?sort=viewer_count&limit=100', { headers: { authorization: 'Bearer ' + access_token, accept: 'application/json' } });
  if (!r.ok) return console.log('Kick: livestreams', r.status, (await r.text()).slice(0, 200));
  const list = (await r.json()).data || [];
  out.kick = list.filter(s => s.slug && !s.has_mature_content && !BAD.test(`${s.stream_title} ${s.category?.name || ''} ${(s.custom_tags || []).join(' ')}`))
    .sort((a, b) => b.viewer_count - a.viewer_count).slice(0, MAX)
    .map(s => ({ src: 'kick', id: s.slug, outlet: s.slug, title: s.stream_title || s.slug, viewers: s.viewer_count, img: s.thumbnail || s.profile_picture || '',
      cat: s.category?.name || '', lang: s.language || '', published: s.started_at || '', url: 'https://kick.com/' + s.slug }));
  // Double-check: ask Kick about each channel directly (50 at a time) and keep only the ones that say they're live right now
  const fresh = [];
  for (let i = 0; i < out.kick.length; i += 50) {
    const q = out.kick.slice(i, i + 50).map(s => 'slug=' + encodeURIComponent(s.id)).join('&');
    const c = await fetch('https://api.kick.com/public/v1/channels?' + q, { headers: { authorization: 'Bearer ' + access_token, accept: 'application/json' } });
    if (!c.ok) { console.log('Kick: live double-check', c.status, (await c.text()).slice(0, 200), '- list left as is'); return console.log('Kick:', list.length, 'live,', out.kick.length, 'kept'); }
    for (const ch of (await c.json()).data || []) if (ch.slug && ch.stream?.is_live) fresh.push(ch);
  }
  const live = new Map(fresh.map(ch => [ch.slug.toLowerCase(), ch]));
  const before = out.kick.length;
  out.kick = out.kick.filter(s => live.has(s.id.toLowerCase())).map(s => { const st = live.get(s.id.toLowerCase()).stream;
    return { ...s, viewers: st.viewer_count ?? s.viewers, img: st.thumbnail || s.img }; });
  console.log('Kick:', list.length, 'live,', before, 'kept,', before - out.kick.length, 'dropped by the live double-check,', out.kick.length, 'shown');
}

async function twitch() {
  const id = process.env.TWITCH_CLIENT_ID, secret = process.env.TWITCH_CLIENT_SECRET;
  if (!id || !secret) return console.log('Twitch: no developer app yet (TWITCH_CLIENT_ID / TWITCH_CLIENT_SECRET), skipped');
  const t = await fetch('https://id.twitch.tv/oauth2/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: form({ grant_type: 'client_credentials', client_id: id, client_secret: secret }) });
  if (!t.ok) return console.log('Twitch: token', t.status, (await t.text()).slice(0, 200));
  const { access_token } = await t.json();
  const r = await fetch('https://api.twitch.tv/helix/streams?first=100', { headers: { authorization: 'Bearer ' + access_token, 'client-id': id } });
  if (!r.ok) return console.log('Twitch: streams', r.status, (await r.text()).slice(0, 200));
  const list = (await r.json()).data || [];
  out.twitch = list.filter(s => s.user_login && !s.is_mature && !BAD.test(`${s.title} ${s.game_name} ${(s.tags || []).join(' ')}`))
    .sort((a, b) => b.viewer_count - a.viewer_count).slice(0, MAX)
    .map(s => ({ src: 'twitch', id: s.user_login, outlet: s.user_name || s.user_login, title: s.title || s.user_name, viewers: s.viewer_count,
      img: String(s.thumbnail_url || '').replace('{width}', '440').replace('{height}', '248'), cat: s.game_name || '', lang: s.language || '',
      published: s.started_at || '', url: 'https://www.twitch.tv/' + s.user_login }));
  console.log('Twitch:', list.length, 'live,', out.twitch.length, 'kept');
}

await kick().catch(e => console.log('Kick:', e.message));
await twitch().catch(e => console.log('Twitch:', e.message));
// a list older than 75 minutes is out of date (those people may have stopped streaming): drop it
for (const k of ['kick', 'twitch']) if (out[k] === old[k] && old.updated && Date.now() - Date.parse(old.updated) > 75 * 60e3) out[k] = [];
if (out.kick === old.kick && out.twitch === old.twitch && old.updated) out.updated = old.updated;
await writeFile(FILE, JSON.stringify(out));
