// Viral videos from X and Instagram through their official developer access. Each part only runs
// once its key is added as a GitHub secret; without a key it does nothing.
//   X:         X_BEARER_TOKEN  (pay-per-use: $0.005 per post read; runs every X_EVERY_HOURS hours, default 6)
//   Instagram: IG_TOKEN + IG_USER_ID (your own Creator/Business account; Business Discovery reads other
//              professional accounts' public posts with their like counts)
// Videos are shown with each platform's own embedded player and link back to the original post.

const X_QUERIES = {   // tab -> search (English video posts, no reposts or replies)
  viral: 'has:videos -is:retweet -is:reply lang:en (breaking OR viral OR watch OR video)',
  diy: 'has:videos -is:retweet -is:reply lang:en (diy OR "how to" OR hack OR tutorial OR recipe)',
  podcasts: 'has:videos -is:retweet -is:reply lang:en (podcast OR episode OR interview)',
};

export async function xViral() {
  const token = process.env.X_BEARER_TOKEN; if (!token) return [];
  const every = +process.env.X_EVERY_HOURS || 6;
  const now = new Date(); if (now.getUTCHours() % every !== 0 || now.getUTCMinutes() >= 15) return null;   // null = keep the last results
  const rows = [];
  for (const [tab, q] of Object.entries(X_QUERIES)) {
    const u = new URL('https://api.x.com/2/tweets/search/recent');
    u.search = new URLSearchParams({ query: q, max_results: '100', sort_order: 'relevancy', 'tweet.fields': 'public_metrics,created_at,author_id,attachments',
      expansions: 'author_id,attachments.media_keys', 'user.fields': 'name,username,verified', 'media.fields': 'preview_image_url,type,duration_ms' }).toString();
    try {
      const r = await fetch(u, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20000) });
      if (!r.ok) { console.log('X:', tab, r.status); continue; }
      const j = await r.json();
      const users = new Map((j.includes?.users || []).map(x => [x.id, x]));
      const media = new Map((j.includes?.media || []).map(m => [m.media_key, m]));
      const stories = (j.data || []).map(t => {
        const m = (t.attachments?.media_keys || []).map(k => media.get(k)).find(m => m?.type === 'video');
        if (!m) return null;
        const u = users.get(t.author_id) || {};
        const views = t.public_metrics?.impression_count || 0, hours = Math.max((Date.now() - Date.parse(t.created_at)) / 3600e3, 1);
        return { id: t.id, src: 'x', title: t.text.replace(/https:\/\/t\.co\/\S+/g, '').trim().slice(0, 140), desc: '', published: t.created_at,
          views, daily: Math.round(views / Math.max(hours / 24, 1)), img: m.preview_image_url || '', outlet: u.name ? `${u.name} (@${u.username})` : 'X', url: `https://x.com/${u.username || 'i'}/status/${t.id}` };
      }).filter(Boolean).sort((a, b) => b.daily - a.daily).slice(0, 40);
      if (stories.length) rows.push({ id: 'x-' + tab, name: tab === 'viral' ? 'Viral on X' : tab === 'diy' ? 'DIY on X' : 'Podcasts on X', domain: 'x.com', topical: [tab === 'viral' ? 'top' : tab], social: 'x', stories });
    } catch (e) { console.log('X:', tab, e.name); }
  }
  return rows;
}

// Big public professional Instagram accounts to read, per tab (Business Discovery can only read
// Business/Creator accounts; any name that isn't one is skipped). Refreshed once an hour.
const IG_ACCOUNTS = {
  top: ['ladbible', 'unilad', 'complex', 'worldstar', 'dailymail', 'cnn', 'nbcnews', 'bbcnews', 'theshaderoom', 'abcnews', 'foxnews', 'reuters', 'nytimes'],
  music: ['billboard', 'rollingstone', 'genius', 'vevo', 'complexmusic', 'xxl', 'hotnewhiphop', 'nprmusic', 'colorsxstudios'],
  sports: ['espn', 'bleacherreport', 'nba', 'nfl', 'mlb', 'nhl', 'sportscenter', 'houseofhighlights', 'fifaworldcup', 'championsleague', 'overtime', 'ufc'],
  entertainment: ['variety', 'people', 'netflix', 'hollywoodreporter', 'entertainmenttonight', 'nbcsnl', 'fallontonight', 'rottentomatoes'],
  games: ['playstation', 'xbox', 'gamespot', 'fortnite', 'minecraft', 'rockstargames', 'callofduty', 'thegameawards'],
  anime: ['crunchyroll', 'vizmedia', 'animenewsnetwork', 'aniplexusa'],
  tech: ['mkbhd', 'verge', 'techcrunch', 'wired', 'engadget', 'unboxtherapy', 'cnet', 'nasa'],
  stocks: ['cnbc', 'bloombergbusiness', 'wsj', 'yahoofinance', 'businessinsider', 'forbes', 'financialtimes'],
  health: ['menshealthmag', 'womenshealthmag', 'clevelandclinic', 'mayoclinic', 'who'],
  women: ['glamourmag', 'cosmopolitan', 'harpersbazaarus', 'wnba', 'nwsl', 'allure', 'refinery29'],
  teens: ['teenvogue', 'mrbeast', 'dudeperfect', 'markrober', 'crashcourse'],
  diy: ['5.min.crafts', 'tasty', 'bonappetitmag', 'buzzfeedtasty'],
  podcasts: ['joerogan', 'diaryofaceo', 'clubshayshay', 'theovon', 'hubermanlab'],
};
const IG_NAMES = { top: 'Viral on Instagram', music: 'Music on Instagram', sports: 'Sports on Instagram', entertainment: 'Entertainment on Instagram',
  games: 'Video games on Instagram', anime: 'Anime on Instagram', tech: 'Tech on Instagram', stocks: 'Finance on Instagram', health: 'Health on Instagram',
  women: 'Women on Instagram', teens: 'Teens on Instagram', diy: 'DIY on Instagram', podcasts: 'Podcasts on Instagram' };
export async function igViral(lastAt = 0) {
  const token = process.env.IG_TOKEN, me = process.env.IG_USER_ID; if (!token || !me) return [];
  if (Date.now() - lastAt < 55 * 60e3) return null;   // once an hour (null = keep the last results)
  const rows = [];
  let calls = 0, failed = 0;
  for (const [tab, names] of Object.entries(IG_ACCOUNTS)) {
    const stories = [];
    for (const name of names) {
      const fields = `business_discovery.username(${name}){name,username,media.limit(12){id,media_type,media_product_type,caption,permalink,media_url,thumbnail_url,timestamp,like_count,comments_count}}`;
      try {
        calls++;
        const r = await fetch(`https://graph.facebook.com/v27.0/${me}?fields=${encodeURIComponent(fields)}&access_token=${token}`, { signal: AbortSignal.timeout(20000) });
        if (!r.ok) {
          failed++; const t = await r.text(); console.log('Instagram:', name, r.status, t.slice(0, 160));
          // Meta has blocked the app ("API access blocked", 5258005): stop at once and keep the last posts,
          // so each run only knocks once instead of sending ~100 refused requests (which can keep the block on)
          if (/5258005|API access blocked/i.test(t)) { console.log('Instagram: blocked by Meta, stopped after 1 request; keeping the last posts'); return null; }
          if (/rate limit|#4\b|#17\b|#32\b/i.test(t)) break; continue;
        }
        const bd = (await r.json()).business_discovery; if (!bd) continue;
        for (const m of bd.media?.data || []) {
          if (m.media_type !== 'VIDEO') continue;
          const hours = Math.max((Date.now() - Date.parse(m.timestamp)) / 3600e3, 1);
          stories.push({ id: m.id, src: 'ig', title: (m.caption || '').split('\n')[0].slice(0, 140), desc: '', published: m.timestamp,
            views: m.like_count || 0, daily: Math.round((m.like_count || 0) / Math.max(hours / 24, 1)), img: m.thumbnail_url || '', video: m.media_url || '', outlet: `${bd.name || bd.username} (@${bd.username})`, url: m.permalink });
        }
      } catch (e) { failed++; console.log('Instagram:', name, e.name); }
    }
    stories.sort((a, b) => b.daily - a.daily);
    if (stories.length) rows.push({ id: 'ig-' + tab, name: IG_NAMES[tab] || 'Instagram', domain: 'instagram.com', topical: [tab], social: 'ig', stories: stories.slice(0, 40) });
  }
  console.log(`Instagram: ${calls} accounts checked, ${failed} skipped, ${rows.length} rows`);
  return rows;
}
