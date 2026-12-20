// The most-watched news videos worldwide, for the three big videos at the top of the site.
// Only newsrooms count (general news outlets and business-news channels from every country the
// site covers; no music, sports, entertainment or podcast channels). Ranked by views in the last
// 24 hours (worked out from YouTube's view counts every few hours), for videos from the last week.
export function topNews(stories, max = 50) {
  const now = Date.now(), best = new Map();
  for (const s of stories) {
    if ((s.src && s.src !== 'yt') || !s.views || !s.published) continue;
    const hours = (now - Date.parse(s.published)) / 3600e3;
    if (!(hours > 0) || hours > 24 * 7) continue;
    if (/\b(live ?stream|24\/7|live:|en vivo|en direct|ao vivo)\b/i.test(s.title)) continue;   // round-the-clock live channels aren't a story
    const perDay = s.daily ?? Math.round(s.views / Math.max(hours, 3) * 24);
    const o = best.get(s.id);
    if (!o || perDay > o.perDay) best.set(s.id, { id: s.id, title: s.title, outlet: s.outlet || '', country: s.country || '', views: s.views, perDay, published: s.published });
  }
  return [...best.values()].sort((a, b) => b.perDay - a.perDay).slice(0, max);
}

// The most-viewed videos today of any kind, for the three big videos: kworb.net's YouTube charts
// (most-viewed in the past 24 hours, worldwide and English-language) plus every video the site collects,
// ranked by views in the last 24 hours.
const UA = { 'user-agent': 'Mozilla/5.0 (compatible; GlobalScopeBot/1.0; +https://globalscopetv.com/)' };
const decode = s => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
async function chart(url) {
  try {
    const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20000) });
    if (!r.ok) return [];
    const html = await r.text(), out = [];
    for (const row of html.split(/<tr[\s>]/i).slice(1)) {
      const a = row.match(/<a[^>]+href="[^"]*(?:video\/|watch\?v=)([\w-]{11})[^"]*"[^>]*>([\s\S]*?)<\/a>/i);
      if (!a) continue;
      const nums = [...row.slice(row.indexOf(a[0]) + a[0].length).matchAll(/>\s*([\d,]{4,})\s*</g)].map(m => +m[1].replace(/,/g, '')).filter(Boolean);
      if (!nums.length) continue;
      const title = decode(a[2]), dash = title.indexOf(' - ');
      out.push({ id: a[1], title, outlet: dash > 0 ? title.slice(0, dash) : '', perDay: Math.max(...nums) });
    }
    return out;
  } catch { return []; }
}
export async function topToday(stories, isEnglish, max = 400) {
  const best = new Map(), now = Date.now();
  const add = v => { const o = best.get(v.id); if (!o || v.perDay > o.perDay) best.set(v.id, v); };
  for (const url of ['https://kworb.net/youtube/', 'https://kworb.net/youtube/realtime_anglo.html']) (await chart(url)).forEach(add);
  for (const s of stories) {
    if ((s.src && s.src !== 'yt') || !s.daily || !s.published) continue;
    if ((now - Date.parse(s.published)) / 864e5 > 14) continue;
    if (/\b(live ?stream|24\/7|en vivo|en direct|ao vivo)\b/i.test(s.title)) continue;
    add({ id: s.id, title: s.title, outlet: s.outlet || '', perDay: s.daily });
  }
  // one copy of each video: the same video posted twice (a Short and a regular upload) counts once
  const tk = v => (v.title || '').toLowerCase().replace(/#\w+/g, '').replace(/\bshorts?\b/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().slice(0, 80);
  const seen = new Set();
  const list = [...best.values()].filter(v => isEnglish(v.title)).sort((a, b) => b.perDay - a.perDay)
    .filter(v => { const k = tk(v); if (k.length >= 12 && seen.has(k)) return false; seen.add(k); return true; }).slice(0, max);
  await markShorts(list);
  return list;
}

// Tall phone videos ("Shorts") look squeezed in the three wide players, so they're marked (short: true) and the
// site leaves them out up there. youtube.com/shorts/<id> opens for a Short and redirects for a regular video.
// Answers are remembered (data/shorts-cache.json) so each video is checked once.
async function markShorts(list) {
  const { readFile, writeFile } = await import('node:fs/promises');
  const file = new URL('../data/shorts-cache.json', import.meta.url);
  let cache = {}; try { cache = JSON.parse(await readFile(file, 'utf8')); } catch {}
  const todo = list.filter(v => !(v.id in cache)).slice(0, 250);
  for (let i = 0; i < todo.length; i += 10) {
    await Promise.all(todo.slice(i, i + 10).map(async v => {
      try {
        const r = await fetch('https://www.youtube.com/shorts/' + v.id, { method: 'HEAD', redirect: 'manual', headers: UA, signal: AbortSignal.timeout(8000) });
        if (r.status === 200) cache[v.id] = 1; else if (r.status >= 300 && r.status < 400) cache[v.id] = 0;
      } catch {}
    }));
  }
  for (const v of list) if (cache[v.id] === 1) v.short = true;
  const keep = new Set(list.map(v => v.id)), slim = {};
  for (const [k, val] of Object.entries(cache)) if (keep.has(k) || Object.keys(slim).length < 3000) slim[k] = val;
  await writeFile(file, JSON.stringify(slim)).catch(() => {});
}
