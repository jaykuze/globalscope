// Music tab: for each country, YouTube's own official Music chart (the most popular music videos there,
// from the YouTube Data API, chart=mostPopular, videoCategoryId=10), sorted into genres.
// Genres are ranked by how many views their videos got today, and inside each genre the videos are
// ranked by today's views. Only public, embeddable videos are kept.
// Cost: 2 quota units per country (two pages of 50), refreshed every 3 hours.

export const GENRES = [
  ['Hip-Hop & Rap', /\b(hip ?hop|rap|rapper|trap|drill|freestyle|cypher|grime|phonk|lil |yeat|drake|kendrick|travis scott|21 savage|nba youngboy|youngboy|gunna|lil baby|lil durk|playboi carti|central cee|glorilla|sexyy red|cardi b|nicki minaj|megan thee stallion|doja cat|j\. ?cole|eminem|tyler,? the creator|asap|a\$ap|kanye|metro boomin|polo g|rod wave|kodak black|ice spice|latto|moneybagg|key glock|nle choppa|lil wayne|50 cent|snoop dogg|offset|quavo|don toliver|young thug)\b/i],
  ['R&B & Soul', /\b(r&b|rnb|r and b|soul|neo[- ]soul|sza|brent faiyaz|summer walker|jhené aiko|jhene aiko|daniel caesar|giveon|h\.e\.r\.|kehlani|chris brown|usher|the weeknd|bryson tiller|victoria monét|muni long|leon thomas|coco jones|alicia keys|beyonc[eé]|frank ocean|6lack|ari lennox|lucky daye)\b/i],
  ['Country', /\b(country|bluegrass|americana|honky|nashville|morgan wallen|luke combs|zach bryan|chris stapleton|jelly roll|lainey wilson|kane brown|luke bryan|post malone country|bailey zimmerman|shaboozey|thomas rhett|carrie underwood|dolly parton|cody johnson|riley green|megan moroney|warren zeiders|koe wetzel|hardy|parker mccollum|ella langley|tucker wetmore)\b/i],
  ['Latin', /\b(reggaet[oó]n|reggaeton|latin|latino|bachata|salsa|cumbia|corridos?|corrido tumbado|regional mexican|mariachi|banda|norte[ñn]o|dembow|urbano|bad bunny|karol g|peso pluma|feid|j balvin|rauw alejandro|anuel|ozuna|maluma|daddy yankee|shakira|myke towers|young miko|fuerza regida|grupo frontera|junior h|natanael cano|eslabon armado|carin le[oó]n|bizarrap|tito double p|xavi|becky g|nicky jam|sech|jhayco|quevedo|rosal[ií]a)\b/i],
  ['K-Pop', /\b(k-?pop|kpop|bts|blackpink|twice|stray kids|seventeen|newjeans|aespa|le ?sserafim|itzy|enhypen|txt|tomorrow x together|ateez|nmixx|babymonster|illit|kiss of life|jennie|lalisa|ros[eé]|jisoo|jungkook|jimin|v \(bts\)|suga|agust d|j-hope|bigbang|g-dragon|exo|red velvet|nct|riize|zerobaseone|boynextdoor|tws|katseye|hybe|jyp|sm entertainment|yg entertainment)\b/i],
  ['Afrobeats & Amapiano', /\b(afrobeats?|afro[- ]?pop|amapiano|afro house|naija|burna boy|wizkid|davido|rema|asake|ayra starr|tems|omah lay|fireboy|ckay|kizz daniel|tyla|olamide|seyi vibez|shallipopi|kabza|focalistic|diamond platnumz|black sherif|sarkodie|stonebwoy)\b/i],
  ['Rock & Metal', /\b(rock|metal|punk|grunge|emo|hardcore|metalcore|alt[- ]rock|alternative rock|guitar solo|foo fighters|linkin park|metallica|green day|bring me the horizon|sleep token|bad omens|imagine dragons|twenty one pilots|arctic monkeys|red hot chili peppers|ac\/dc|nirvana|slipknot|korn|evanescence|paramore|my chemical romance|falling in reverse|five finger death punch|måneskin|maneskin|the rolling stones|guns n'? roses|iron maiden|pearl jam)\b/i],
  ['Electronic & Dance', /\b(edm|electronic|techno|house music|deep house|tech house|trance|dubstep|drum ?(and|&|n) ?bass|dnb|remix|dj set|boiler room|festival set|tomorrowland|ultra music|calvin harris|david guetta|martin garrix|marshmello|skrillex|fred again|tiësto|tiesto|kygo|avicii|alan walker|zedd|diplo|fisher|john summit|dom dolla|chris lake|swedish house mafia|peggy gou|charlotte de witte|disclosure|odesza|illenium)\b/i],
  ['Gospel & Christian', /\b(gospel|worship|christian|praise|hillsong|elevation worship|maverick city|bethel music|kirk franklin|forrest frank|brandon lake|phil wickham|lauren daigle|for king (and|&) country|cece winans|tasha cobbs|chandler moore|jesus|hallelujah)\b/i],
  ['Reggae & Dancehall', /\b(reggae|dancehall|soca|ska|dub\b|vybz kartel|popcaan|shenseea|skillibeng|masicka|bob marley|damian marley|chronic law|valiant|koffee|sean paul)\b/i],
  ['Bollywood & Indian', /\b(bollywood|punjabi|bhangra|tollywood|kollywood|hindi song|tamil song|telugu song|desi|filmi|lyrical video|arijit singh|diljit|sidhu moose wala|karan aujla|ap dhillon|badshah|shreya ghoshal|a\.? ?r\.? rahman|anirudh|t-series|tseries|zee music|saregama|sony music india|speed records|tips official)\b/i],
  ['J-Pop & Anime', /\b(j-?pop|jpop|anime|opening|ending theme|vocaloid|hatsune miku|yoasobi|ado\b|kenshi yonezu|official hige dandism|king gnu|mrs\.? green apple|aimer|creepy nuts|fujii kaze|vaundy|one ok rock|babymetal|city pop)\b/i],
  ['Arabic & Middle East', /\b(arabic|khaleeji|mahraganat|egyptian song|amr diab|nancy ajram|mohamed ramadan|wegz|elissa|marwan pablo|tamer hosny|cairokee|ragheb alama|haifa)\b|[\u0600-\u06FF]{3,}/],
  ['Jazz & Blues', /\b(jazz|blues|swing|bossa nova|big band|smooth jazz|lofi jazz|norah jones|samara joy|laufey|gregory porter|kenny g|b\.?b\.? king)\b/i],
  ['Classical & Film Scores', /\b(classical|symphony|orchestra|piano concerto|concerto|sonata|philharmonic|opera|aria|soundtrack|film score|hans zimmer|john williams|ludovico einaudi|mozart|beethoven|bach|chopin|vivaldi)\b/i],
  ['Pop', /\b(pop|taylor swift|sabrina carpenter|billie eilish|chappell roan|olivia rodrigo|ariana grande|dua lipa|harry styles|ed sheeran|the weeknd|bruno mars|lady gaga|benson boone|tate mcrae|gracie abrams|charli xcx|selena gomez|justin bieber|miley cyrus|katy perry|rihanna|adele|shawn mendes|coldplay|alex warren|teddy swims|hozier|noah kahan|lizzo|camila cabello|ed sheeran|zara larsson|rosé|addison rae|lorde|halsey|sia|jonas brothers|one direction|niall horan|louis tomlinson|ellie goulding|sam smith|lewis capaldi|raye|calum scott|myles smith)\b/i],
];
export const OTHER = 'More top hits';

// first genre whose words appear in the title, then the tags, then the channel name, then the description
export const GENRE_TAG = { hiphop: 'Hip-Hop & Rap', rnb: 'R&B & Soul', country: 'Country', pop: 'Pop', latin: 'Latin', rock: 'Rock & Metal', edm: 'Electronic & Dance', gospel: 'Gospel & Christian', jazz: 'Jazz & Blues' };
export function genreOf(v) {
  if (v.genre) return v.genre;   // an artist's own channel: its genre is set in outlets.json
  const fields = [v.title || '', (v.tags || []).join(' '), v.outlet || '', (v.descFull || v.desc || '').slice(0, 400)];
  for (const f of fields) for (const [g, re] of GENRES) if (re.test(f)) return g;
  return null;
}

const DAY = 864e5;
// today's views: from how much the count grew since the last time we looked (if at least 2 hours ago),
// otherwise the video's average per day so far (a brand-new video's whole count is today's)
export function dailyViews(id, views, published, snap, now) {
  const s = snap[id];
  if (s && now - s[1] >= 2 * 36e5 && views >= s[0]) return Math.round((views - s[0]) / ((now - s[1]) / DAY));
  const age = Math.max(1, (now - new Date(published)) / DAY);
  return Math.round(views / age);
}

export const musicChart = (region, key, get) => ytChart(region, key, get, 10, 2);
// YouTube's official most-popular chart for one category in one country (1 quota unit per page of 50)
export async function ytChart(region, key, get, cat, pages = 1) {
  const out = [];
  let page = '';
  for (let p = 0; p < pages; p++) {
    const url = `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics,status,contentDetails&chart=mostPopular${cat ? '&videoCategoryId=' + cat : ''}&maxResults=50&regionCode=${region}&key=${key}${page ? '&pageToken=' + page : ''}`;
    let j; try { j = JSON.parse(await get(url)); } catch (e) { if (!out.length) throw e; break; }
    for (const v of j.items || []) {
      const st = v.status || {};
      if (st.privacyStatus !== 'public' || st.embeddable === false || v.contentDetails?.contentRating?.ytRating) continue;
      const blocked = v.contentDetails?.regionRestriction;
      if (blocked && ((blocked.blocked || []).includes(region) || (blocked.allowed && !blocked.allowed.includes(region)))) continue;
      out.push({ id: v.id, title: v.snippet.title, outlet: v.snippet.channelTitle, ch: v.snippet.channelId, published: v.snippet.publishedAt, kids: !!st.madeForKids,
        views: +(v.statistics?.viewCount || 0), tags: (v.snippet.tags || []).slice(0, 25),
        descFull: (v.snippet.description || '').slice(0, 400), desc: (v.snippet.description || '').split('\n').find(s => s.trim() && !/^https?:/.test(s.trim()))?.slice(0, 120) || '' });
    }
    page = j.nextPageToken; if (!page) break;
  }
  return out;
}

// sort a list of videos (chart + the country's music channels) into ranked genre rows
// who the artist is: the channel (minus "VEVO" / "- Topic"); for a label or curator channel, the name before " - " in the title
const LABELISH = /\b(records|recordings|music|entertainment|label|vevo|official|tv|media|worldwide|lemonade|colors|hybe|smtown|jyp|yg|t-series|universal|sony|warner|atlantic|interscope|columbia|republic|capitol|island|ultra|insomniac|monstercat|spinnin|genius|tiny desk|first take)\b/i;
export function artistKey(v) {
  const ch = (v.outlet || '').replace(/vevo$/i, '').replace(/\s*-\s*topic$/i, '').trim();
  const m = (v.title || '').match(/^(.+?)\s+[-–—|]\s+/) || (v.title || '').match(/^([^'"‘“「]{2,40}?)\s*['"‘“「]/);   // "Artist - Song" or K-pop style "Artist 'Song'"
  const who = m && (LABELISH.test(v.outlet || '') || !ch) ? m[1] : ch;
  return who.replace(/\(.*?\)/g, ' ').toLowerCase().replace(/\s*(feat\.?|ft\.?|featuring|x|&|,|with)\s.*$/i, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim() || (v.outlet || '').toLowerCase();
}
export const PER_ARTIST = 2;   // the owner's rule: at most 2 videos from one artist in a genre row
export function genreRows(videos, max = 30, pool = [], min = 12) {
  const byChannel = {};   // a channel's videos that name no genre take that channel's usual genre
  for (const v of videos) { const g = genreOf(v); v._g = g; if (g) (byChannel[v.outlet] ||= {})[g] = ((byChannel[v.outlet] ||= {})[g] || 0) + 1; }
  const groups = {};
  const seen = new Set();
  for (const v of videos) {
    if (seen.has(v.id)) continue; seen.add(v.id);
    let g = v._g;
    if (!g && byChannel[v.outlet]) g = Object.entries(byChannel[v.outlet]).sort((a, b) => b[1] - a[1])[0][0];
    g ||= OTHER;
    const { _g, tags, descFull, genre, ...clean } = v;
    (groups[g] ||= []).push(clean);
  }
  // top up: fill each genre to at least `min` videos from the pool (sorted by views today), marked as from elsewhere
  if (pool.length) {
    const extra = [...pool].sort((a, b) => (b.daily || 0) - (a.daily || 0));
    for (const v of extra) {
      if (seen.has(v.id)) continue;
      const g = genreOf(v); if (!g || !groups[g] || groups[g].length >= min) continue;
      seen.add(v.id); const { tags, descFull, _g, genre, ...clean } = v; groups[g].push({ ...clean, elsewhere: true });
    }
  }
  return Object.entries(groups).map(([genre, list]) => {
    const local = list.filter(x => !x.elsewhere);   // a genre's rank here counts only this country's own chart views
    list.sort((a, b) => (!!a.elsewhere - !!b.elsewhere) || (b.daily || 0) - (a.daily || 0));
    list.forEach(x => delete x.elsewhere);
    { const per = {}; for (let i = 0; i < list.length; i++) { const a = artistKey(list[i]); per[a] = (per[a] || 0) + 1; if (per[a] > PER_ARTIST) list.splice(i--, 1); } }
    return { genre, daily: local.reduce((t, x) => t + (x.daily || 0), 0), stories: list.slice(0, max) };
  }).filter(r => r.stories.length >= 8)   // a genre with only a handful of songs here isn't shown (a row looks broken with 1)
    .sort((a, b) => (a.genre === OTHER) - (b.genre === OTHER) || b.daily - a.daily);
}
