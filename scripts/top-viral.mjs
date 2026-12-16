// The most viral videos worldwide, best first, for the three big videos at the top of the site.
// Ranked by views per day from two places:
//  - kworb.net's charts of the most-viewed YouTube videos in the past 24 hours (worldwide, and
//    the English-language chart), built from YouTube's public view counts
//  - every video the site collects from about 600 outlets' YouTube channels: YouTube's feeds give
//    each video's view count, which is turned into views per day since it was posted (last 3 days)
const UA = { 'user-agent': 'Mozilla/5.0 (compatible; GlobalScopeBot/1.0; +https://jaykuze.github.io/globalscope/)' };
const CHARTS = [
  ['https://kworb.net/youtube/', 'Most viewed on YouTube worldwide, past 24 hours'],
  ['https://kworb.net/youtube/realtime_anglo.html', 'Most viewed English videos on YouTube, past 24 hours'],
];
const decode = s => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();

async function chart(url, label) {
  try {
    const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20000) });
    if (!r.ok) { console.log('Top viral: chart', url, r.status); return []; }
    const html = await r.text(), out = [];
    for (const row of html.split(/<tr[\s>]/i).slice(1)) {
      const a = row.match(/<a[^>]+href="[^"]*(?:video\/|watch\?v=)([\w-]{11})[^"]*"[^>]*>([\s\S]*?)<\/a>/i);
      if (!a) continue;
      const after = row.slice(row.indexOf(a[0]) + a[0].length);
      const nums = [...after.matchAll(/>\s*([\d,]{4,})\s*</g)].map(m => +m[1].replace(/,/g, '')).filter(Boolean);
      if (!nums.length) continue;
      const title = decode(a[2]);
      const dash = title.indexOf(' - ');
      out.push({ id: a[1], title, outlet: dash > 0 ? title.slice(0, dash) : '', perDay: Math.max(...nums), source: label });
    }
    console.log(`Top viral: ${out.length} videos from ${url}`);
    return out;
  } catch (e) { console.log('Top viral: chart failed', url, e.name); return []; }
}

export async function topViral(stories, max = 200) {
  const now = Date.now(), best = new Map();
  const add = v => { const o = best.get(v.id); if (!o || v.perDay > o.perDay) best.set(v.id, v); };
  for (const [url, label] of CHARTS) (await chart(url, label)).forEach(add);
  for (const s of stories) {
    if ((s.src && s.src !== 'yt') || !s.views || !s.published) continue;
    const hours = (now - Date.parse(s.published)) / 3600e3;
    if (!(hours > 0) || hours > 72) continue;
    add({ id: s.id, title: s.title, outlet: s.outlet || '', perDay: Math.round(s.views / Math.max(hours, 3) * 24),
      views: s.views, published: s.published, source: 'YouTube view count since posted' });
  }
  return [...best.values()].sort((a, b) => b.perDay - a.perDay).slice(0, max);
}
