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
