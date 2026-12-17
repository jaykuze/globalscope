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

// Big public professional Instagram accounts to read (viral clips, DIY, podcasts)
const IG_ACCOUNTS = {
  viral: ['ladbible', 'unilad', 'complex', 'worldstar', 'dailymail', 'cnn', 'nbcnews', 'bbcnews', 'nowthisnews', 'theshaderoom'],
  diy: ['5.min.crafts', 'tasty', 'thehomedepot', 'bonappetitmag', 'buzzfeedtasty', 'diyideas'],
  podcasts: ['joerogan', 'diaryofaceo', 'flagrant', 'clubshayshay', 'theovon', 'hubermanlab'],
};
export async function igViral() {
  const token = process.env.IG_TOKEN, me = process.env.IG_USER_ID; if (!token || !me) return [];
  const rows = [];
  for (const [tab, names] of Object.entries(IG_ACCOUNTS)) {
    const stories = [];
    for (const name of names) {
      const fields = `business_discovery.username(${name}){name,username,media.limit(12){id,media_type,media_product_type,caption,permalink,thumbnail_url,timestamp,like_count,comments_count}}`;
      try {
        const r = await fetch(`https://graph.facebook.com/v27.0/${me}?fields=${encodeURIComponent(fields)}&access_token=${token}`, { signal: AbortSignal.timeout(20000) });
        if (!r.ok) { console.log('Instagram:', name, r.status, (await r.text()).slice(0, 200)); continue; }
        const bd = (await r.json()).business_discovery; if (!bd) continue;
        for (const m of bd.media?.data || []) {
          if (m.media_type !== 'VIDEO') continue;
          const hours = Math.max((Date.now() - Date.parse(m.timestamp)) / 3600e3, 1);
          stories.push({ id: m.id, src: 'ig', title: (m.caption || '').split('\n')[0].slice(0, 140), desc: '', published: m.timestamp,
            views: m.like_count || 0, daily: Math.round((m.like_count || 0) / Math.max(hours / 24, 1)), img: m.thumbnail_url || '', outlet: `${bd.name || bd.username} (@${bd.username})`, url: m.permalink });
        }
      } catch (e) { console.log('Instagram:', name, e.name); }
    }
    stories.sort((a, b) => b.daily - a.daily);
    if (stories.length) rows.push({ id: 'ig-' + tab, name: tab === 'viral' ? 'Viral on Instagram' : tab === 'diy' ? 'DIY on Instagram' : 'Podcasts on Instagram', domain: 'instagram.com', topical: [tab === 'viral' ? 'top' : tab], social: 'ig', stories: stories.slice(0, 40) });
  }
  return rows;
}
