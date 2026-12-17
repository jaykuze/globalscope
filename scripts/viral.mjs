// "Going viral": what people in each place are searching for right now (Google Trends'
// public trending feed), matched to the videos we already collect. Trends we have no video
// for yet show the news story behind them. With a YouTube API key, each country's
// most-popular YouTube videos are added too.

const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; GlobalScopeBot/1.0; +https://jaykuze.github.io/globalscope/)' };
const tag = (s, t) => { const m = s.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)); return m ? m[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim() : ''; };
const decode = s => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'");

export async function trends(geo) {
  try {
    const r = await fetch(`https://trends.google.com/trending/rss?geo=${encodeURIComponent(geo)}`, { headers: UA, signal: AbortSignal.timeout(12000) });
    if (!r.ok) return [];
    const xml = await r.text();
    return xml.split('<item>').slice(1).map(it => ({
      term: decode(tag(it, 'title')),
      traffic: tag(it, 'ht:approx_traffic'),
      published: new Date(tag(it, 'pubDate') || Date.now()).toISOString(),
      news: it.split('<ht:news_item>').slice(1).map(n => ({
        title: decode(tag(n, 'ht:news_item_title')),
        url: decode(tag(n, 'ht:news_item_url')),
        img: decode(tag(n, 'ht:news_item_picture')),
        source: decode(tag(n, 'ht:news_item_source'))
      })).filter(n => n.title && /^https?:\/\//.test(n.url))
    })).filter(t => t.term);
  } catch { return []; }
}

const fold = s => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
const SKIP = new Set(['vs', 'v', 'the', 'and', 'of', 'de', 'la', 'el', 'le', 'der', 'die', 'das', 'en', 'y', 'e', 'a']);
// does this story mention every word of the trending search?
function matcher(term) {
  const t = fold(term);
  if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}]/u.test(t)) return text => fold(text).includes(t.replace(/\s+/g, ''));
  const words = t.split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 1 && !SKIP.has(w));
  if (!words.length) return () => false;
  const res = words.map(w => new RegExp(`(?<![\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'u'));
  return text => { const f = fold(text); return res.every(r => r.test(f)); };
}

/**
 * Build the "Going viral in <place>" row.
 * list: trends from trends(); pool: stories to search (each with title, desc, outlet); popular: YouTube most-popular videos
 */
export function viralRow(place, list, pool, popular = []) {
  const stories = [], seen = new Set();
  const add = s => { if (s && s.id && !seen.has(s.id)) { seen.add(s.id); stories.push(s); } };
  const terms = [];
  for (const tr of list) {
    const test = matcher(tr.term);
    const vids = pool.filter(s => s.src !== 'article' && test(`${s.title} ${s.desc || ''}`))
      .sort((a, b) => (b.daily || 0) - (a.daily || 0) || String(b.published).localeCompare(String(a.published))).slice(0, 4);   // most-watched today first
    vids.forEach(v => add({ ...v, where: `Trending: ${tr.term}`, topics: ['social'], viral: tr.term }));
    // no video yet: the news story behind the trend, as the outlet published it
    if (!vids.length) for (const n of tr.news.slice(0, 2)) add({ id: n.url, src: 'article', title: n.title, desc: `Trending search in ${place}${tr.traffic ? ` · ${tr.traffic} searches` : ''}`,
      img: n.img, outlet: n.source, published: tr.published, where: `Trending: ${tr.term}`, topics: ['social'], viral: tr.term });
    terms.push({ term: tr.term, traffic: tr.traffic, videos: vids.length });
  }
  popular.forEach(v => add({ ...v, where: v.where || 'Popular on YouTube', topics: ['social'], viral: 'YouTube' }));
  return { terms, stories };
}

// YouTube's own most-popular list for a country (needs a YouTube API key; 1 quota unit per call)
export async function youtubePopular(region, key) {
  if (!key) return [];
  try {
    const r = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=snippet&chart=mostPopular&maxResults=25&regionCode=${region}&key=${key}`, { signal: AbortSignal.timeout(12000) });
    if (!r.ok) return [];
    const j = await r.json();
    return (j.items || []).map(v => ({ id: v.id, title: v.snippet.title, desc: (v.snippet.description || '').split('\n')[0].slice(0, 200),
      published: v.snippet.publishedAt, outlet: v.snippet.channelTitle, where: 'Popular on YouTube' }));
  } catch { return []; }
}
