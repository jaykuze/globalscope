// Channels found automatically: every few hours the site reads YouTube's own "most popular right now"
// lists for each country and category (Gaming, Sports, Howto & Style, Science & Technology, Entertainment,
// Comedy, Music, Education/Film for kids, News). A channel from that country that keeps showing up there
// (in 2 or more different refreshes) is a channel people in that country are actually watching, so it's
// added to that country's tab for the subject. Kept in scripts/discovered.json; merged into the channel
// lists by fetch-news (and by quality control, so it knows they belong).
import { readFile, writeFile } from 'node:fs/promises';

const FILE = new URL('./discovered.json', import.meta.url);
export const CAT_TAB = { 20: 'games', 17: 'sports', 26: 'diy', 28: 'tech', 1: 'entertainment', 24: 'entertainment', 10: 'music', 25: 'news' };
const GENRE_CODE = { 'Hip-Hop & Rap': 'hiphop', 'R&B & Soul': 'rnb', 'Country': 'country', 'Pop': 'pop', 'Latin': 'latin', 'Rock & Metal': 'rock', 'Electronic & Dance': 'edm', 'Gospel & Christian': 'gospel', 'Jazz & Blues': 'jazz' };
const MIN_SEEN = 2, PER_TAB = 30;
// channels YouTube files under the wrong category: { channel id: { tab it lands on: right tab, or null = leave off } }
export const FIX_TAB = {
  'UCBRUau-a6bXukycionJueyA': { diy: 'sports' },            // Inside The Rink - figure skating
  'UCggglXd7JUKznOeUq9Xrc3A': { entertainment: null },      // Military Exposed Shorts - military clips, not TV/film
  'UC2Sd7G1KpdUoaSAU5IFZfpA': { entertainment: null },      // Poznavalkin - meme shorts
  'UCzkBz_xJGoNLr1Aj4yAtG4A': { entertainment: null },      // НОВЫЕ ШОРТЫ - meme shorts
  'UCSZ-TizEjbapKRMhW7CQYVg': { entertainment: null },    // KMS | Кругомемы - meme shorts
  'UCIuz4wTD8TP5FFtcUXC7YPw': { entertainment: null, diy: null },   // LolloRewind - streamer clips
  'UC8ICWClrtJfeN9AwzHwCvrw': { entertainment: null },      // SuperCaliver - meme shorts
  'UCH3baXFEi90YtWMhfSpWa7Q': { entertainment: null },      // Ziko - meme shorts
  'UCGd-5L6dPLS2dLURHoH12Ew': { entertainment: null },      // Scroll Stopper - meme shorts
  'UCjcZfaPzpgifneY4aZgLGrQ': { entertainment: null },      // deagzzzshorts - meme shorts
  'UCaELs8oQy816xO_7vQiNoqA': { diy: null },                // Hublot Baggins - prank/reaction shorts
  'UCefh4i4CPM4oFtCCxpg6eCQ': { tech: null },               // Boomix - not tech
  'UC0dONW_97VylCvRC0mn05rQ': { sports: null },             // Universal Cinema - film/K-pop clips, not sports
  'UCcww8Gmvm0SQEopyX7hQaRQ': { diy: null },                // Aman_fact_005 - fact/prank shorts
  'UC-R8lattMmrZdE7wTDcEtMg': { tech: null },               // iammugu - food/guessing games, not tech
  'UCnp-yh-0Psrw6KWwiO17F_w': { diy: null },                // Btalk Radar - celebrity clips, not DIY
  'UC-exOJYHyZd-PRtP0Xy3jxQ': { entertainment: null, diy: null },   // Doch die Wahrheit - viral clip shorts
  'UCLYBb1GhfsVSwCwMzbSTl5g': { entertainment: null, diy: null, sports: null },   // Hitthejackpot - skit shorts
  'UCRZBczc6EDOmjuF80-O1tdA': { entertainment: null },      // SISMA - family skit shorts
  'UCx-3ruGp7W4RQxwh8D5y7MA': { entertainment: null },      // SISMA FAMILY - family skit shorts
  'UCIxoXN-k-Hwgsfp9OU2QGKw': { entertainment: null },      // Обязательно к просмотру - meme shorts
  'UC0cx38VIfmVZva-rYnMmevQ': { entertainment: null, diy: null },   // Amandinha - meme shorts
  'UCW9QkVYeYIbaBhyJfIw-mUQ': { entertainment: 'games' },   // Leifrango - Roblox animations
  'UCLhl6kgfpPFt_kolyr8mpSQ': { entertainment: null },      // Бочило_LIVE - lifestyle vlog shorts (stays on DIY for its recipes)
  'UC9se5hEXWfcX8oAEbOdObLA': { entertainment: null, diy: null },   // La Sua Storia - skit shorts
  'UCOnzNWND8Rytz97pE0jBPpA': { entertainment: null, diy: null },   // Caso Aconteça com Você - skit shorts
  'UC7BXdXFxVgMPKmBeDgx2QrQ': { entertainment: 'podcasts', diy: null },   // MacG - Podcast and Chill (South Africa)
  'UCmsElbFaHyw8P_hKOMA-MJA': { entertainment: null, diy: null },   // Rusos Reaccionan - reaction vlogs
  'UCZfTWLrTkaoZoSx5fkrAPJA': { entertainment: null },      // hxsain - skit shorts
  'UCvQYaothkZySzTXbZEfxpKw': { entertainment: null },      // Tina & Franz - couple vlogs
  'UCWOPinglWVTwcRI1HLdQR6g': { entertainment: null },      // Vinilo&Chiqui - family skit shorts
  'UCTL7HZQsOpgzczdw_QZ0mmg': { entertainment: null },      // USLOOBI - lifestyle shorts
  'UCSLYDLh2X5BJv45A_Tz7l0g': { entertainment: null },      // Além do Porquê - curiosity shorts
  'UCQG6aq5nHUgpXqD3Ba3ax0g': { entertainment: null },      // Yola Erlianda - vlog shorts (stays on DIY)
  'UCEczWco28OE6TnENPQKYrbg': { entertainment: null },      // Sir Gronk (AU) - skit shorts
  'UCHtb5nC2wuAd6pZ22YlR-bA': { entertainment: null },      // Big Boss 2.0 (BR) - meme shorts
  'UCKMfntVg-Tr1Z3uo9vx7AYg': { entertainment: null, diy: null },   // Só Rindo (BR) - meme shorts
  'UC6_LsnvlAhwelv4dinGg0VQ': { entertainment: null },      // Brutos Shorts (BR) - meme shorts
  'UCK5dol9tQUYnFvAS3Tf1NkQ': { entertainment: null },      // Sua Vida em 3D (BR) - animated curiosity shorts
  'UCnWnuzt0qG2MjW3RVIrWxeA': { entertainment: null },      // Mundo Em 3D (BR) - animated curiosity shorts
  'UCx2qA_FZrO-WRJOPV0o1SHg': { entertainment: null },      // Diogo Matheus (BR) - skit shorts
  'UCgyHfURgVpfPzn1n1jSVTRQ': { entertainment: null },      // Bernardo Andréia (BR) - family skit shorts
  'UC2utXu3EPDNDIx4QucNLdzQ': { entertainment: null },      // el_chow_ (ES) - skit shorts
  'UCgIB_TLvtPj7j0sxrzZ6vEQ': { entertainment: null },      // WahSabiii (CA) - skit shorts
  'UCFmZpY9faecZKMgRQibR_uA': { news: null },               // Viet TV Australia - Vietnamese, not for the AU row
  'UCmUYSnWpnE55sT-E1JRQFMw': { news: null },               // Евгений Шмидт - Russian vlogger, not German news
  'UCUoZ0VRxIqJJAdmpPqohuxA': { news: null },               // Akhbar Italia - Arabic-language channel, not for the Italy row
  'UC8JmlGkmU3tkqg2vg5eEFuQ': { news: null },               // Миша Бур - Russian-language channel, not for the Germany row
};
const fixTab = (uc, t) => (FIX_TAB[uc] && t in FIX_TAB[uc]) ? FIX_TAB[uc][t] : t;

export async function loadDiscovered() { try { return JSON.parse(await readFile(FILE, 'utf8')); } catch { return {}; } }

// add the discovered channels to cfg (in place): topic channels to countries.<code>.topical, news channels to .outlets
export function mergeDiscovered(cfg, disc) {
  let n = 0;
  for (const [code, tabs] of Object.entries(disc)) {
    const c = cfg.countries[code]; if (!c) continue;
    const have = new Set([...(c.topical || []), ...(c.outlets || [])].map(o => String(o[2] || o[1] || '').toLowerCase()));
    const names = new Set([...(c.topical || []), ...(c.outlets || [])].map(o => String(o[0]).toLowerCase()));
    for (const [tab, chans] of Object.entries(tabs)) {
      const best = Object.entries(chans).filter(([, v]) => v.n >= MIN_SEEN).sort((a, b) => b[1].n - a[1].n || b[1].views - a[1].views).slice(0, PER_TAB);
      for (const [uc, v] of best) {
        const t = fixTab(uc, tab); if (!t) continue;
        if (have.has(uc.toLowerCase()) || names.has(String(v.name).toLowerCase())) continue;
        const entry = [v.name, 'youtube.com/channel/' + uc, uc];
        if (t === 'news') (c.outlets ||= []).push(entry);
        else (c.topical ||= []).push([...entry, t === 'music' && v.genre ? `music g:${v.genre}` : t]);
        have.add(uc.toLowerCase()); n++;
      }
    }
  }
  return n;
}

// record this refresh's chart channels (only channels from that same country)
export async function recordDiscovered(charts, chanCountry, genreOf) {
  const disc = await loadDiscovered(), now = Date.now();
  for (const [code, cats] of Object.entries(charts)) {
    for (const [cat, list] of Object.entries(cats)) {
      let tab = CAT_TAB[cat];
      for (const v of list || []) {
        if (!v.ch || chanCountry[v.ch] !== code) continue;   // only channels that say they're from this country
        let t = tab;
        if ((+cat === 27 || +cat === 1) && v.kids) t = 'teens';   // made-for-kids education / animation channels
        t = fixTab(v.ch, t);
        if (!t) continue;
        const slot = ((disc[code] ||= {})[t] ||= {});
        const e = slot[v.ch] ||= { name: v.outlet, n: 0, views: 0, last: 0 };
        if (now - e.last > 2 * 36e5) e.n++;   // counts separate refreshes, not repeats within one
        e.last = now; e.name = v.outlet; e.views = Math.max(e.views, v.daily || 0);
        if (t === 'music') { const g = GENRE_CODE[genreOf(v)]; if (g) e.genre = g; }
      }
    }
  }
  // forget channels not seen for 30 days
  for (const tabs of Object.values(disc)) for (const chans of Object.values(tabs)) for (const [uc, e] of Object.entries(chans)) if (now - e.last > 30 * 864e5) delete chans[uc];
  await writeFile(FILE, JSON.stringify(disc));
  return disc;
}
