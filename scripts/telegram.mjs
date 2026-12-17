// Videos from public, verified Telegram channels, read from Telegram's own public web pages
// (t.me/s/<channel>: "the contents of public channels can be seen on the Web without a Telegram account").
// Only channels with Telegram's verified badge are used. Each video keeps its channel name and links to the post.
const UA = { 'user-agent': 'Mozilla/5.0 (compatible; GlobalScopeBot/1.0; +https://jaykuze.github.io/globalscope/)', 'accept-language': 'en' };
const text = s => s.replace(/<br\s*\/?>/g, ' ').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const num = s => { const m = /([\d.]+)\s*([KM]?)/i.exec(s || ''); if (!m) return 0; return Math.round(+m[1] * (m[2].toUpperCase() === 'M' ? 1e6 : m[2].toUpperCase() === 'K' ? 1e3 : 1)); };

async function page(name, before) {
  const r = await fetch(`https://t.me/s/${name}${before ? `?before=${before}` : ''}`, { headers: UA, signal: AbortSignal.timeout(15000) });
  return r.ok ? r.text() : '';
}

export async function telegramChannel(name, pages = 3) {
  const out = []; let title = name, verified = false, before = 0;
  for (let p = 0; p < pages; p++) {
    let html; try { html = await page(name, before); } catch { break; }
    if (!html) break;
    if (p === 0) {
      title = text((/class="tgme_channel_info_header_title"[^>]*>([\s\S]*?)<\/div>/.exec(html) || [])[1] || name);
      verified = /tgme_channel_info_header_title[\s\S]{0,400}?verified-icon/.test(html);
      if (!verified) return { name, title, verified, videos: [] };
    }
    const msgs = html.split('tgme_widget_message_wrap').slice(1);
    let minId = Infinity;
    for (const m of msgs) {
      const post = (/data-post="([^"]+)"/.exec(m) || [])[1]; if (!post) continue;
      const id = +post.split('/')[1]; if (id < minId) minId = id;
      const video = (/<video[^>]+src="([^"]+)"/.exec(m) || [])[1];
      if (!video || !/tgme_widget_message_video_player/.test(m)) continue;
      const thumb = (/tgme_widget_message_video_thumb"[^>]*background-image:url\('([^']+)'\)/.exec(m) || [])[1] || '';
      const when = (/<time[^>]+datetime="([^"]+)"/.exec(m) || [])[1];
      const views = num(text((/class="tgme_widget_message_views">([^<]+)</.exec(m) || [])[1] || ''));
      const words = text((/class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/.exec(m) || [])[1] || '');
      if (!when) continue;
      const ageH = Math.max((Date.now() - Date.parse(when)) / 3600e3, 1);
      out.push({ id: post, src: 'tg', title: (words.split(/(?<=[.!?])\s/)[0] || title).slice(0, 140), desc: words.slice(0, 200),
        published: new Date(when).toISOString(), views, daily: ageH <= 24 ? views : Math.round(views / (ageH / 24)),
        img: thumb, video, outlet: title });
    }
    if (!isFinite(minId) || msgs.length < 5) break;
    before = minId;
  }
  return { name, title, verified, videos: out };
}

// Which verified channels feed which tab (Social media, DIY)
export const TELEGRAM = {
  social: ['telegram', 'durov', 'nytimes', 'TRTWorld', 'washingtonpost', 'skynews', 'guardian', 'bloomberg', 'AJENews_Official', 'insiderpaper', 'businessinsider', 'usatoday', 'politico', 'newsweek'],
  diy: ['TelegramTips'],
};
