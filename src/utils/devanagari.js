/**
 * devanagari.js — word-level Devanagari → romanized Hinglish map, so that hi-IN recognition output
 * (Devanagari) flows through the same romanized intent lexicon. Customer and item NAMES are not
 * transliterated here; they carry their own Devanagari aliases in the seed data.
 */
import {
  DEVANAGARI_NUMBER_TO_ROMAN,
  DEVANAGARI_MULTIPLIERS,
  DEVANAGARI_FRACTIONS,
  DEVANAGARI_UNITS,
} from './numberWords.js';

export const DEVANAGARI_DIGITS = '०१२३४५६७८९';

const KEYWORDS = {
  // intents
  उधार: 'udhaar',
  उधारी: 'udhaar',
  जमा: 'jama',
  लिख: 'likh',
  लिखो: 'likho',
  लिखा: 'likha',
  लिखना: 'likhna',
  दो: 'do',
  दे: 'de',
  दिए: 'diye',
  दिये: 'diye',
  दिया: 'diya',
  दी: 'di',
  देना: 'dena',
  कर: 'kar',
  करो: 'karo',
  करें: 'karo',
  किए: 'kiye',
  किये: 'kiye',
  किया: 'kiya',
  कम: 'kam',
  हो: 'ho',
  गया: 'gaya',
  गई: 'gayi',
  गयी: 'gayi',
  गए: 'gaye',
  गये: 'gaye',
  बिक: 'bik',
  बिका: 'bika',
  बिकी: 'biki',
  बेचा: 'becha',
  बेच: 'bech',
  निकला: 'nikla',
  निकली: 'nikli',
  खत्म: 'khatam',
  ख़त्म: 'khatam',
  खतम: 'khatam',
  हुआ: 'hua',
  हुई: 'hui',
  आया: 'aaya',
  आई: 'aayi',
  आए: 'aaye',
  आ: 'aa',
  जोड़: 'jod',
  जोड़ो: 'jodo',
  जोड: 'jod',
  स्टॉक: 'stock',
  स्टाक: 'stock',
  स्टोक: 'stock',
  में: 'mein',
  मे: 'mein',
  ऐड: 'add',
  एड: 'add',
  मंगवाना: 'mangwana',
  मँगवाना: 'mangwana',
  मंगाना: 'mangwana',
  मंगवाया: 'mangwaya',
  मंगवा: 'mangwa',
  मँगवा: 'mangwa',
  लिया: 'liya',
  ली: 'li',
  आज: 'aaj',
  का: 'ka',
  की: 'ki',
  के: 'ke',
  कल: 'kal',
  क्या: 'kya',
  है: 'hai',
  हैं: 'hain',
  बताओ: 'batao',
  बताइए: 'batao',
  बोलो: 'bolo',
  टोटल: 'total',
  कुल: 'kul',
  हिसाब: 'hisaab',
  सारांश: 'summary',
  पिछली: 'pichli',
  पिछला: 'pichli',
  एंट्री: 'entry',
  कैंसल: 'cancel',
  कैंसिल: 'cancel',
  रद्द: 'cancel',
  वापस: 'wapas',
  अनडू: 'undo',
  नहीं: 'nahi',
  नही: 'nahi',
  था: 'tha',
  थी: 'thi',
  थे: 'the',
  और: 'aur',
  फिर: 'phir',
  ने: 'ne',
  नाम: 'naam',
  पे: 'pe',
  पर: 'par',
  को: 'ko',
  से: 'se',
  चुका: 'chuka',
  चुकाए: 'chukaye',
  बाकी: 'baki',
  बाक़ी: 'baki',
  खाता: 'khata',
  खाते: 'khate',
  चढ़ा: 'chadha',
  चढ़ाओ: 'chadhao',
  भैया: 'bhaiya',
  भाई: 'bhai',
  // tier-1: prices, questions, new customer/item
  रेट: 'rate',
  दाम: 'daam',
  भाव: 'bhav',
  कीमत: 'keemat',
  क़ीमत: 'keemat',
  कितना: 'kitna',
  कितनी: 'kitni',
  कितने: 'kitne',
  बचा: 'bacha',
  बची: 'bachi',
  बचे: 'bache',
  नया: 'naya',
  नई: 'nayi',
  नए: 'naye',
  ग्राहक: 'grahak',
  कस्टमर: 'customer',
  आइटम: 'item',
  सामान: 'saman',
  बनाओ: 'banao',
  पुराने: 'purane',
  पुराना: 'purana',
  सबसे: 'sabse',
  ज्यादा: 'zyada',
  ज़्यादा: 'zyada',
  किसका: 'kiska',
  किसके: 'kiske',
  जी: 'ji',
};

/** Devanagari word → romanized token (NFC keys). */
export const DEVANAGARI_WORDS = (() => {
  const map = {};
  const add = (obj) => {
    for (const [k, v] of Object.entries(obj)) map[k.normalize('NFC')] = v;
  };
  add(DEVANAGARI_NUMBER_TO_ROMAN);
  add(DEVANAGARI_MULTIPLIERS);
  add(DEVANAGARI_FRACTIONS);
  add(DEVANAGARI_UNITS);
  add(KEYWORDS); // keywords last: "दो" stays the verb/number word "do"
  return map;
})();

/** Replace Devanagari digits with ASCII digits. */
export function devanagariDigitsToAscii(s) {
  return s.replace(/[०-९]/g, (d) => String(DEVANAGARI_DIGITS.indexOf(d)));
}

/** True if the string contains any Devanagari letters. */
export const hasDevanagari = (s) => /[ऀ-ॿ]/.test(s);
