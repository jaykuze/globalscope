// Language guard: every country's rows show only videos in that country's own language(s).
// (The site's Translate button is there for anyone who wants another language.)
// Used by quality-check.mjs on the data files, and copied into index.html for search results.

// each country's languages ('indic' = Hindi and the other Indian scripts)
export const COUNTRY_LANGS = {
  US: ['en'], GB: ['en'], IE: ['en'], AU: ['en'], CA: ['en', 'fr'], ZA: ['en'], NG: ['en'], PH: ['en', 'tl'],
  IN: ['en', 'indic'], CN: ['zh'], DE: ['de'], JP: ['ja'], FR: ['fr'], RU: ['ru'], IT: ['it'], BR: ['pt'],
  KR: ['ko'], MX: ['es'], ES: ['es'], TR: ['tr'], ID: ['id'], NL: ['nl'], SA: ['ar'], CH: ['de', 'fr', 'it'],
  UA: ['uk'], IL: ['he'], IR: ['fa'], VE: ['es'], CO: ['es'],
};
export let ENGLISH_OK = true;   // false = non-English countries get only their own language
const LATIN_LANGS = new Set(['en', 'es', 'pt', 'fr', 'de', 'it', 'nl', 'tr', 'id', 'tl', 'vi']);

const W = s => new Set(s.split(' '));
const STOP = {   // words that mark a language (words shared with another language are left out)
  en: W("the and of to is you your with for this that how what why are were my it on we they be from will can not have has at by me our when who just get got don't i'm it's you're can't won't they're here there about after before into over make made more most only out new best first day night love life world his her she he them their been would could should"),
  es: W("el los las unos unas y cómo qué más pero muy su este esto nueva hoy ya nos sin cuando donde porque también hasta desde yo ellos ella eso así ahora aquí señor tiene hacer cosas"),
  pt: W("não você vocês uma com os ao à são mais muito já então também isso esse essa eu meu minha seu sua quando onde até pelo pela nova hoje o um ela ele agora aqui"),
  fr: W("le les des une est et du dans pour avec sur pas ce cette ces qui au aux je nous vous ils elle c'est j'ai ou mais plus tout tous très comment pourquoi quand nouveau nouvelle aujourd'hui"),
  de: W("der das und ist nicht mit ein eine einen ich auf für von dem zu wie sie wir auch es im nach aus wird werden sind haben noch nur oder aber heute neue neuer sich muss kann wenn schon mehr über diese dieser jetzt immer warum"),
  it: W("il gli della delle dello degli che non per sono questo questa nel nella alla alle anche più tutto tutti oggi nuovo io noi voi lui lei perché di dei dal dalla ho hai mio mia sul sulla tra fra cosa ecco ci si mi"),
  nl: W("het een van niet voor met zijn dat wat hoe ook naar bij ik je jij wij zij dit deze er nog maar dan wordt worden heeft hebben nieuwe vandaag"),
  tr: W("ve bir bu için ile çok ne nasıl gibi daha ama mı mi mu mü olan oldu var yok ben sen biz siz onlar şimdi yeni bugün"),
  id: W("dan yang di ini itu dengan untuk tidak ada dari kita saya apa cara bisa akan sudah juga atau ke pada karena jadi baru hari"),
  tl: W("ang ng mga sa si na ko ako ito ano hindi lang kay niya siya tayo kami nila po naman talaga"),
};
const VI = /[ạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹđơư]/i;

// what language a title is in: a language code, 'latin' (Latin letters, language unclear) or '' (no letters)
export function titleLang(text) {
  const t = String(text || '');
  const count = re => (t.match(re) || []).length;
  const kana = count(/[\u3040-\u30ff]/g), hangul = count(/[\uac00-\ud7af\u1100-\u11ff]/g), han = count(/\p{Script=Han}/gu);
  const cyr = count(/\p{Script=Cyrillic}/gu), arab = count(/\p{Script=Arabic}/gu), heb = count(/\p{Script=Hebrew}/gu);
  const indic = count(/[\u0900-\u0dff]/g), thai = count(/\p{Script=Thai}/gu), greek = count(/\p{Script=Greek}/gu);
  const latin = count(/\p{Script=Latin}/gu);
  const other = kana + hangul + han + cyr + arab + heb + indic + thai + greek;
  if (other >= 2 && other >= latin * 0.15) {   // a real share of another alphabet (not one stray symbol)
    if (kana >= 2) return 'ja';
    if (hangul >= 2) return 'ko';
    if (han >= 2) return 'zh';
    if (cyr >= 2) return /[іїєґ]/i.test(t) ? 'uk' : /[ыэъё]/i.test(t) ? 'ru' : 'cyr';
    if (arab >= 2) return /[پچژگیک]/.test(t) ? 'fa' : 'ar';
    if (heb >= 2) return 'he';
    if (indic >= 2) return 'indic';
    if (thai >= 2) return 'th';
    if (greek >= 2) return 'el';
  }
  if (!latin) return other ? 'other' : '';
  if (VI.test(t)) return 'vi';
  const words = [...new Set(t.toLowerCase().replace(/[’]/g, "'").match(/[\p{L}']+/gu) || [])];   // each word once ("Na Na Na")
  const score = {};
  for (const [lang, set] of Object.entries(STOP)) score[lang] = words.filter(w => set.has(w)).length;
  if (/[ñ¿¡]/i.test(t)) score.es += 2;
  if (/[ãõ]|ção|ções/i.test(t)) score.pt += 2;
  if (/ß/.test(t)) score.de += 2;
  if (/[ığş]/.test(t)) score.tr += 2;
  if (/[èêàù]|\b[ldj]'/i.test(t)) score.fr += 1;
  if (/[äöü]/i.test(t) && !/[ığş]/.test(t)) score.de += 1;
  if (/[êôâ]/i.test(t)) score.pt += 1;
  const ranked = Object.entries(score).sort((a, b) => b[1] - a[1]);
  if (ranked[0][1] >= 2 && ranked[0][1] > ranked[1][1]) return ranked[0][0];   // clear signs only; unsure = Latin letters, kept
  return 'latin';
}

// does this title belong on this country's rows? (countries not listed, and the World page, take everything)
export function fitsCountry(code, text) {
  const langs = COUNTRY_LANGS[code];
  if (!langs) return true;
  const l = titleLang(text);
  if (!l) return true;
  if (l === 'latin') return langs.some(x => LATIN_LANGS.has(x)) || ENGLISH_OK;   // Latin letters, language unclear (could be English)
  if (l === 'cyr') return langs.includes('ru') || langs.includes('uk');   // Cyrillic that could be either
  // English-speaking countries: English only. Elsewhere English is allowed too: many of those countries'
  // own outlets (CGTN, The Times of Israel, swissinfo...) post in English on purpose.
  return langs.includes(l) || (l === 'en' && !langs.includes('en') && ENGLISH_OK);
}
