// The same English-headline check the site uses (copied from index.html)
const EN_WORDS = new Set('the a an of to in and is are was for on with as at by from after over says say how why what who new will has have its it this that than into about not more amid you your we our they their he she his her be been can could would should up out first video watch live news'.split(' '));
const NOT_EN = new Set('de la el los las und der die das den dem des le les et il di che het een van och na je se para por con del une sur pour est ist nicht mit zu da do dos das em um uma não du au aux im auf que mais nos ao os com entre sobre como pelo pela foi mas muy más sin son ya al lo su sus una uno ein eine vom zur wird hat sind aus bei nach für über ne pas plus qui dans par ce cette sont nel della dei gli per sono degli alla anche più è à zijn dit dat voor met niet op naar bij ook worden wordt er yang dan ke dari untuk dengan ini itu akan pada dalam tidak sudah oleh'.split(' '));
export function isEnglish(text) {
  const t = (text || '').trim(); if (!t) return false;
  const letters = t.match(/\p{L}/gu) || [];
  const ascii = letters.filter(ch => /[A-Za-z]/.test(ch)).length;
  if (!letters.length || ascii / letters.length < 0.97) return false;   // other alphabets or many accents
  const words = t.toLowerCase().match(/[a-z']+/g) || [];
  let en = 0, other = 0;
  for (const w of words) { if (w !== 'a' && EN_WORDS.has(w)) en++; if (NOT_EN.has(w)) other++; }
  if (ascii < letters.length) return en >= 3 && en > other * 3;   // has accented letters: needs to be clearly English
  return en >= 1 && en > other;
}
