// Strict subject check, shared by quality control (and copied in index.html for the page itself):
// a video whose TITLE is clearly about another subject (a sports video on Finance), or about politics, war or
// crime, stays off a subject tab unless its title is clearly about that tab's subject too.
// On Kids, politics, war and crime are never allowed.
export const STRONG = {
  sports: /\b(nfl|nba|mlb|nhl|wnba|mls|ncaa|ufc|wwe|fifa|uefa|premier league|champions league|la liga|serie a|bundesliga|super bowl|world cup|olympics?|touchdowns?|quarterbacks?|playoffs?|grand slam|wimbledon|formula 1|f1|grand prix|boxing|football|soccer|basketball|baseball|hockey|tennis|golf|cricket|rugby|highlights|figure ?skating|ice skating|f[úu]tbol|futebol|fu(ß|ss)ball|calcio|tenis|baloncesto|wickets?|golazo)\b/i,
  stocks: /\b(stock market|stocks?|wall street|dow jones|s&p 500|nasdaq|earnings|ipo|bitcoin|crypto\w*|ethereum|interest rates?|federal reserve|inflation|recession|mortgage rates?|investing|investors?|economy|gdp)\b/i,
  tech: /\b(artificial intelligence|generative ai|ai (tools?|models?|agents?|chatbots?|startups?)|chatgpt|openai|nvidia|iphone|android|smartphones?|software|semiconductors?|cybersecurity|robots?|gadgets?|tech|technology|unboxing)\b/i,
  music: /\b(official (music )?video|official audio|lyrics?|lyric video|album|music video|concert|tiny desk|live performance|rapper|singer|ft\.|feat\.|remix|grammys?)\b/i,
  games: /\b(video ?games?|gaming|gameplay|football manager|ea ?(sports )?fc ?\d*|fifa ?\d{2}|madden|nba ?2k\d*|mlb the show|f1 ?\d{2}|gran turismo|forza|ultimate team|pack opening|rocket league|playstation|ps5|xbox|nintendo|fortnite|minecraft|roblox|call of duty|gta ?(5|6|v|vi)|esports|let'?s play|speedrun)\b/i,
  anime: /\b(anime|manga|crunchyroll|one piece|naruto|demon slayer|jujutsu kaisen|dragon ball)\b/i,
  health: /\b(health|hospitals?|doctors?|diseases?|cancer|vaccines?|covid|mental health|medical|surgery|nutrition|workouts?|fitness)\b/i,
};
export const POLITICS = /\b(trump|biden|kamala|vance|obama|putin|zelensk\w*|netanyahu|congress|senate|senators?|elections?|campaign(s|ing)?|democrats?|republicans?|gop|white house|parliament|prime minister|presidential|lawmakers?|impeach\w*|midterms?|ballot|maga|ukrain\w*|ucrani\w*|ucr[âa]ni\w*|gaza|hamas|hezbollah|nato|otan|senado|parlament\w*|congreso|congresso|elecci[oó]n\w*|elei[çc][õo]\w*|wahlkampf|[ée]lections?|bundestag|world wars?|wwi{1,2}|ww ?[12]|nazis?|holocaust|troops|military|warships?|warplanes?|wartime)\b|ウクライナ|우크라이나|乌克兰|烏克蘭|украин|путин|зеленск|выбор|選挙|선거|选举/i;
export const CRIME = /\b(shooting|shot dead|gunman|gunfire|killed|killing|murder\w*|homicide|stabb\w*|arrested|charged with|police chase|manhunt|kidnap\w*|assault\w*|rape|missiles?|airstrikes?|bombing|terror\w*|massacre|hostages?|deadly|asesinat\w*|homicidio|assassinat\w*|getötet|ermordet)\b|убит|убийств|殺害|살해|谋杀/i;
// Entertainment is TV, movies and radio only: a video counts if its title is about a film, a show or radio, or it
// comes from a studio, streaming service, TV network or radio station (whose videos are their shows)
export const TVFILM = /\b(radio|radio shows?|on air|live lounge|breakfast show|morning show|rádio|rundfunk|movies?|films?|cinema|box office|trailers?|teaser|tv shows?|tv series|series|season \d+|episodes?|premiere|sitcom|k-?drama|drama series|telenovela|soap opera|netflix|hbo|disney\+?|prime video|hulu|apple tv\+?|peacock|paramount\+?|hollywood|bollywood|nollywood|tollywood|actors?|actress\w*|the cast|director|oscars?|emmys?|golden globes?|baftas?|cannes|sundance|red carpet|official clip|behind the scenes|late night|tonight show|película|pelicula|serie|temporada|capítulo|filme|novela|kino|staffel|folge|série|épisode|saison|dizi|bölüm|fragman|sinetron|drakor|tayang)\b|映画|ドラマ|番組|드라마|영화|예능|电影|电视剧|फ़िल्म|फिल्म|सीरियल|एपिसोड|فيلم|مسلسل|سریال|סרט |סרטים|סדרה|פרק \d|фильм|сериал/i;
export const ENT_TRUST = /\b(radio|gnt|multishow|gma|abs-cbn|kapamilya|kan 11|keshet|reshet|big brother|nollywood|fm|nrj|los40|los 40|triple j|iheart\w*|siriusxm|sirius xm|hot 97|power 10\d(\.\d)?|the breakfast club|kiss|capital|bbc radio|1live|cadena|europa fm|antena 3 radio|rtl 102|virgin radio|z100|kiis|sunrise|netflix|hbo|max|youku|iqiyi|viu|wetv|mango tv|tencent video|zee5|hotstar|jiocinema|sonyliv|hoichoi|shemaroo|globoplay|vix|rtve|antena 3|atresplayer|movistar|crave|stan|showtime|starz|amc|fx|bravo|tlc|bet|mtv|disney|pixar|marvel|lucasfilm|prime video|amazon mgm|hulu|apple tv|peacock|paramount|warner bros|universal pictures|sony pictures|lionsgate|a24|20th century|focus features|neon|movieclips|rotten tomatoes|fandango|imdb|trailers?|tonight show|late show|late night|jimmy kimmel|saturday night live|snl|the daily show|graham norton|bbc one|bbc three|itv|channel 4|nbc|abc|cbs|fox|tv|televisi[oó]n|television|telemundo|univision|televisa|globo|caracol|rcn|kanal|canal|rtl|zdf|ard|npo|mediaset|rai|tf1|france\.tv|tv asahi|fuji|nippon|kbs|mbc|sbs|jtbc|tvn|star plus|zee|sony entertainment|colors|showmax|movies?|films?|cinema|studios?|trans ?7|rcti|sctv|indosiar|prosieben|love island|comedy central|sony sab|las estrellas|televen|comedy club|el hormiguero|just for laughs|taarak mehta|9now|\d+ ?fm)\b|телеканал|канал|телебачення|квартал|камеди/i;
export const tvOrFilm = (x, outlet) => TVFILM.test(`${x.title || ''} ${String(x.desc || '').slice(0, 200)}`) || ENT_TRUST.test(String(outlet || x.outlet || ''));
// subjects that naturally take in others (a podcast can be about anything)
export const MIXES = { entertainment: [], streamers: '*', games: ['streamers', 'anime', 'tech', 'sports'], anime: ['games'], tech: ['games', 'stocks'], stocks: ['tech'], diy: ['tech'], health: ['sports'], women: '*', teens: '*', podcasts: '*' };

// own: does the title clearly belong to this tab? (the tab's own keyword list)
export function offTopic(topic, title, own = false) {
  if (topic === 'finance') topic = 'stocks';
  if (topic === 'top' || topic === 'live' || topic === 'news' || topic === 'social' || topic === 'music' || String(topic).startsWith('g:')) return '';   // (music has its own song check)
  title = String(title || '');
  own = own || !!STRONG[topic]?.test(title);
  if (topic === 'podcasts') return '';   // a podcast is a podcast, whatever it talks about (politics and true crime are big podcast subjects)
  if (POLITICS.test(title)) { if (topic === 'teens' || !own) return 'politics or war'; }
  if (CRIME.test(title)) { if (topic === 'teens' || !own) return 'crime'; }
  if (own) return '';
  const ok = MIXES[topic]; if (ok === '*') return '';
  for (const [k, r] of Object.entries(STRONG)) if (k !== topic && !(ok || []).includes(k) && r.test(title)) return `about ${k === 'stocks' ? 'finance' : k}, not ${topic === 'stocks' ? 'finance' : topic}`;
  return '';
}
