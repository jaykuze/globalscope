// Global page: countries ranked by how much the world's news is talking about them.
//
// Every 15 minutes we already collect the newest stories from the top outlets of 24 countries.
// For each country below we count the stories from the last 48 hours that mention it
// (its name, people, capital) in the headline or summary. Stories from the country's own
// outlets don't count toward its score, so the score measures how much the rest of the
// world is talking about it. The most-mentioned countries get a row on the Global page,
// filled with those stories, plus the latest from the country's own outlets if we follow any.

// [code, name, words that mean the story is about it]. Words are matched as whole words,
// ignoring case, except the short all-capital ones (US, UK, UAE) which must be capitals.
export const COUNTRIES = [
  ['US', 'United States', ['United States', 'U.S.', 'US', 'USA', 'America', 'American', 'Americans', 'Estados Unidos', 'États-Unis', 'Etats-Unis', 'Stati Uniti', 'Vereinigte Staaten', 'EEUU', 'EE.UU.', 'Pentagon', 'White House']],
  ['CN', 'China', ['China', 'Chinese', 'Beijing', 'Chine', 'Cina', 'chinesische', 'chinois', 'chino', 'china\'s']],
  ['RU', 'Russia', ['Russia', 'Russian', 'Russians', 'Moscow', 'Kremlin', 'Rusia', 'Russie', 'Russland', 'russe', 'ruso', 'russische', 'Putin', 'Poutine']],
  ['UA', 'Ukraine', ['Ukraine', 'Ukrainian', 'Ukrainians', 'Kyiv', 'Kiev', 'Ucrania', 'Ucraina', 'Ukraina', 'ukrainien', 'ucraniano', 'ukrainische', 'Zelensky', 'Zelenskyy', 'Selenskyj', 'Zelenski']],
  ['IL', 'Israel', ['Israel', 'Israeli', 'Israelis', 'Israël', 'israélien', 'israelí', 'israelische', 'Tel Aviv', 'Netanyahu', 'IDF']],
  ['PS', 'Palestine', ['Gaza', 'Palestine', 'Palestinian', 'Palestinians', 'West Bank', 'Hamas', 'Palestina', 'palestinien', 'palestino', 'Cisjordania', 'Cisjordanie']],
  ['IR', 'Iran', ['Iran', 'Iranian', 'Iranians', 'Tehran', 'Irán', 'iranien', 'iraní', 'iranische', 'Teheran', 'Téhéran', 'Khamenei']],
  ['LB', 'Lebanon', ['Lebanon', 'Lebanese', 'Beirut', 'Hezbollah', 'Líbano', 'Liban', 'Libanon']],
  ['SY', 'Syria', ['Syria', 'Syrian', 'Damascus', 'Siria', 'Syrie', 'Syrien']],
  ['YE', 'Yemen', ['Yemen', 'Yemeni', 'Houthi', 'Houthis', 'Jemen']],
  ['IQ', 'Iraq', ['Iraq', 'Iraqi', 'Baghdad', 'Irak']],
  ['GB', 'United Kingdom', ['United Kingdom', 'UK', 'Britain', 'British', 'England', 'London', 'Reino Unido', 'Royaume-Uni', 'Großbritannien', 'britannique', 'británico']],
  ['FR', 'France', ['France', 'French', 'Paris', 'Francia', 'Frankreich', 'français', 'francés']],
  ['DE', 'Germany', ['Germany', 'German', 'Berlin', 'Alemania', 'Allemagne', 'Deutschland', 'Germania', 'allemand', 'alemán']],
  ['IN', 'India', ['India', 'Indian', 'New Delhi', 'Delhi', 'Inde', 'Indien']],
  ['PK', 'Pakistan', ['Pakistan', 'Pakistani', 'Islamabad']],
  ['AF', 'Afghanistan', ['Afghanistan', 'Afghan', 'Kabul', 'Taliban']],
  ['JP', 'Japan', ['Japan', 'Japanese', 'Tokyo', 'Japón', 'Japon', 'Giappone']],
  ['KR', 'South Korea', ['South Korea', 'South Korean', 'Seoul', 'Corea del Sur', 'Corée du Sud', 'Südkorea']],
  ['KP', 'North Korea', ['North Korea', 'North Korean', 'Pyongyang', 'Kim Jong Un', 'Corea del Norte', 'Corée du Nord', 'Nordkorea']],
  ['TW', 'Taiwan', ['Taiwan', 'Taiwanese', 'Taipei', 'Taiwán']],
  ['VE', 'Venezuela', ['Venezuela', 'Venezuelan', 'Caracas', 'Maduro']],
  ['MX', 'Mexico', ['Mexico', 'Mexican', 'México', 'Mexique', 'Mexiko']],
  ['CA', 'Canada', ['Canada', 'Canadian', 'Ottawa', 'Canadá', 'Kanada']],
  ['BR', 'Brazil', ['Brazil', 'Brazilian', 'Brasil', 'Brésil', 'Brasilien', 'Brasília']],
  ['TR', 'Turkey', ['Turkey', 'Turkish', 'Türkiye', 'Ankara', 'Istanbul', 'Turquía', 'Turquie', 'Türkei', 'Erdogan', 'Erdoğan']],
  ['SA', 'Saudi Arabia', ['Saudi Arabia', 'Saudi', 'Riyadh', 'Arabia Saudita', 'Arabie saoudite']],
  ['AE', 'United Arab Emirates', ['UAE', 'Emirates', 'Dubai', 'Abu Dhabi']],
  ['QA', 'Qatar', ['Qatar', 'Qatari', 'Doha', 'Katar']],
  ['EG', 'Egypt', ['Egypt', 'Egyptian', 'Cairo', 'Egipto', 'Égypte', 'Ägypten']],
  ['IT', 'Italy', ['Italy', 'Italian', 'Rome', 'Italia', 'Italie', 'Italien']],
  ['ES', 'Spain', ['Spain', 'Spanish', 'Madrid', 'España', 'Espagne', 'Spanien']],
  ['PL', 'Poland', ['Poland', 'Polish', 'Warsaw', 'Polonia', 'Pologne', 'Polen']],
  ['AU', 'Australia', ['Australia', 'Australian', 'Canberra', 'Australie', 'Australien']],
  ['ID', 'Indonesia', ['Indonesia', 'Indonesian', 'Jakarta', 'Indonésie', 'Indonesien']],
  ['PH', 'Philippines', ['Philippines', 'Philippine', 'Filipino', 'Manila', 'Filipinas']],
  ['ZA', 'South Africa', ['South Africa', 'South African', 'Pretoria', 'Johannesburg', 'Sudáfrica', 'Afrique du Sud', 'Südafrika']],
  ['NG', 'Nigeria', ['Nigeria', 'Nigerian', 'Abuja', 'Lagos']],
  ['SD', 'Sudan', ['Sudan', 'Sudanese', 'Khartoum', 'Darfur']],
  ['CU', 'Cuba', ['Cuba', 'Cuban', 'Havana', 'La Habana']],
  ['CO', 'Colombia', ['Colombia', 'Colombian', 'Bogotá', 'Bogota', 'Colombie', 'Kolumbien']],
  ['AR', 'Argentina', ['Argentina', 'Argentine', 'Argentinian', 'Buenos Aires', 'Argentinien']],
  ['GL', 'Greenland', ['Greenland', 'Groenlandia', 'Groenland', 'Grönland']],
  ['NL', 'Netherlands', ['Netherlands', 'Dutch', 'Amsterdam', 'The Hague', 'Países Bajos', 'Pays-Bas', 'Niederlande']],
  ['CH', 'Switzerland', ['Switzerland', 'Swiss', 'Geneva', 'Bern', 'Suiza', 'Suisse', 'Schweiz']],
  ['IE', 'Ireland', ['Ireland', 'Irish', 'Dublin', 'Irlanda', 'Irlande', 'Irland']]
];

const esc = w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const MATCHERS = COUNTRIES.map(([code, name, words]) => {
  const caps = words.filter(w => /^[A-Z.]{2,5}$/.test(w));      // US, U.S., UK, UAE, IDF: exact capitals
  const rest = words.filter(w => !caps.includes(w));
  const b = '(?<![\\p{L}\\p{N}])', e = '(?![\\p{L}\\p{N}])';
  const re1 = rest.length ? new RegExp(b + '(' + rest.map(esc).join('|') + ')' + e, 'iu') : null;
  const re2 = caps.length ? new RegExp(b + '(' + caps.map(esc).join('|') + ')' + e, 'u') : null;
  return { code, name, test: t => (re1 && re1.test(t)) || (re2 && re2.test(t)) };
});

/**
 * national: { [countryCode]: outlets[] } as saved in data/national (each outlet has name, stories, maybe topical)
 * countries: cfg.countries, so rows know which countries have their own outlets
 * Returns the Global rows, most talked-about first.
 */
export function talkedAbout(national, countries, { rows = 20, hours = 48, perRow = 600, now = Date.now() } = {}) {
  const since = now - hours * 3600e3;
  // every recent story from every outlet we follow, once each
  const pool = [], seen = new Set();
  for (const [home, outs] of Object.entries(national)) {
    outs.forEach((o, rank) => {
      if (o.viral) return;   // trending searches aren't news coverage
      for (const s of o.stories || []) {
        if (!s.id || seen.has(s.id) || s.ad || s.ai) continue;
        const t = Date.parse(s.published) || 0;
        seen.add(s.id);
        pool.push({ s: { ...s, outlet: o.name }, home, rank: o.topical ? 99 : rank, t, text: `${s.title} ${s.desc || ''}` });
      }
    });
  }
  const scored = MATCHERS.map(m => {
    // the score counts the last 48 hours; the row shows every story about it we have
    const about = pool.filter(p => p.home !== m.code && m.test(p.text));
    return { ...m, score: about.filter(p => p.t >= since).length, about };
  }).filter(m => m.score >= 3).sort((a, b) => b.score - a.score).slice(0, rows);

  return scored.map((m, i) => {
    // stories about it from around the world, newest first, videos before written stories
    // named in the headline first, then named only in the summary; newest first; videos before written stories
    const inTitle = p => m.test(p.s.title) ? 0 : 1;
    const about = m.about.sort((a, b) => (a.s.src === 'article') - (b.s.src === 'article') || inTitle(a) - inTitle(b) || b.t - a.t).map(p => p.s);
    // and the newest from its own outlets (round-robin through them in traffic order)
    const own = (national[m.code] || []).filter(o => !o.topical);
    const home = [];
    for (let r = 0; home.length < perRow; r++) {
      let added = false;
      for (const o of own) { const s = o.stories?.[r]; if (s) { home.push({ ...s, outlet: o.name }); added = true; } }
      if (!added) break;
    }
    // alternate: two from around the world, one from home
    const stories = [], ids = new Set();
    const push = s => { if (s && !ids.has(s.id) && stories.length < perRow) { ids.add(s.id); stories.push(s); } };
    for (let a = 0, h = 0; stories.length < perRow && (a < about.length || h < home.length);) {
      push(about[a++]); push(about[a++]); push(home[h++]);
    }
    // topic-channel videos stay on their topic tabs, as before
    const topical = (national[m.code] || []).filter(o => o.topical).flatMap(o => (o.stories || [])
      .filter(s => s.src !== 'article').slice(0, 30).map(s => ({ ...s, outlet: o.name, topics: o.topical })));
    return {
      id: 'country-' + m.code, code: m.code, name: countries[m.code]?.name || m.name, order: i,
      mentions: m.score, hours, hasOutlets: !!countries[m.code],
      outlets: [...new Set(stories.map(s => s.outlet))],
      stories: [...stories, ...topical]
    };
  });
}
