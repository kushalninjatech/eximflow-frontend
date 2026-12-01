/**
 * Amounts in words, in the document's language: "US Dollars Twelve Thousand Four Hundred Fifty and Cents Fifty
 * Only", "doce mil cuatrocientos cincuenta dólares estadounidenses con cincuenta centavos", "美元壹万贰仟肆佰伍拾元伍角整".
 *
 * Exact: the amount is a decimal string, split by the currency's ISO minor units (`splitMoney`), never a float.
 * Grammar per language (agreement, apocope, French plural rules, German compounds, Arabic counted-noun forms,
 * Chinese financial numerals) lives here, not in the message catalogue, because it is logic rather than wording.
 */
import { splitMoney } from "./decimal";

export type DocLang = "en" | "es" | "fr" | "de" | "ar" | "pt" | "zh";

export interface WordsOptions {
  /** English only: Indian grouping (lakh, crore), used on documents issued from India in INR. */
  system?: "international" | "indian";
}

type Gender = "m" | "f";

// ---------------------------------------------------------------- currency names

interface CurrencyNames {
  /** Major unit: singular / plural (plural also used for "millions of"). */
  one: string;
  many: string;
  /** Minor unit singular / plural; absent = print the fraction as "50/100". */
  minorOne?: string;
  minorMany?: string;
  /** Grammatical gender of the major noun (Romance languages). */
  gender?: Gender;
  minorGender?: Gender;
}

/** Arabic counted-noun forms: singular (genitive, after 100/1000), dual, plural (3–10), accusative (11–99). */
interface ArabicNames {
  sing: string;
  dual: string;
  plural: string;
  acc: string;
  minor?: { sing: string; dual: string; plural: string; acc: string };
}

const EN: Record<string, CurrencyNames> = {
  USD: { one: "US Dollar", many: "US Dollars", minorOne: "Cent", minorMany: "Cents" },
  EUR: { one: "Euro", many: "Euros", minorOne: "Cent", minorMany: "Cents" },
  GBP: { one: "Pound Sterling", many: "Pounds Sterling", minorOne: "Penny", minorMany: "Pence" },
  INR: { one: "Indian Rupee", many: "Indian Rupees", minorOne: "Paisa", minorMany: "Paise" },
  AED: { one: "UAE Dirham", many: "UAE Dirhams", minorOne: "Fil", minorMany: "Fils" },
  SAR: { one: "Saudi Riyal", many: "Saudi Riyals", minorOne: "Halala", minorMany: "Halalas" },
  CNY: { one: "Chinese Yuan", many: "Chinese Yuan", minorOne: "Fen", minorMany: "Fen" },
  JPY: { one: "Japanese Yen", many: "Japanese Yen" },
  BRL: { one: "Brazilian Real", many: "Brazilian Reais", minorOne: "Centavo", minorMany: "Centavos" },
  KES: { one: "Kenyan Shilling", many: "Kenyan Shillings", minorOne: "Cent", minorMany: "Cents" },
  VND: { one: "Vietnamese Dong", many: "Vietnamese Dong" },
  KWD: { one: "Kuwaiti Dinar", many: "Kuwaiti Dinars", minorOne: "Fil", minorMany: "Fils" },
  MXN: { one: "Mexican Peso", many: "Mexican Pesos", minorOne: "Centavo", minorMany: "Centavos" },
  CAD: { one: "Canadian Dollar", many: "Canadian Dollars", minorOne: "Cent", minorMany: "Cents" },
  AUD: { one: "Australian Dollar", many: "Australian Dollars", minorOne: "Cent", minorMany: "Cents" },
  CHF: { one: "Swiss Franc", many: "Swiss Francs", minorOne: "Centime", minorMany: "Centimes" },
  SGD: { one: "Singapore Dollar", many: "Singapore Dollars", minorOne: "Cent", minorMany: "Cents" },
  ZAR: { one: "South African Rand", many: "South African Rand", minorOne: "Cent", minorMany: "Cents" },
};

const ES: Record<string, CurrencyNames> = {
  USD: { one: "dólar estadounidense", many: "dólares estadounidenses", minorOne: "centavo", minorMany: "centavos" },
  EUR: { one: "euro", many: "euros", minorOne: "céntimo", minorMany: "céntimos" },
  GBP: { one: "libra esterlina", many: "libras esterlinas", minorOne: "penique", minorMany: "peniques", gender: "f" },
  INR: { one: "rupia india", many: "rupias indias", minorOne: "paisa", minorMany: "paisas", gender: "f", minorGender: "f" },
  AED: { one: "dírham de los EAU", many: "dírhams de los EAU", minorOne: "fils", minorMany: "fils" },
  SAR: { one: "riyal saudí", many: "riyales saudíes", minorOne: "halala", minorMany: "halalas", minorGender: "f" },
  CNY: { one: "yuan chino", many: "yuanes chinos", minorOne: "fen", minorMany: "fen" },
  JPY: { one: "yen japonés", many: "yenes japoneses" },
  BRL: { one: "real brasileño", many: "reales brasileños", minorOne: "centavo", minorMany: "centavos" },
  KES: { one: "chelín keniano", many: "chelines kenianos", minorOne: "centavo", minorMany: "centavos" },
  VND: { one: "dong vietnamita", many: "dongs vietnamitas" },
  MXN: { one: "peso mexicano", many: "pesos mexicanos", minorOne: "centavo", minorMany: "centavos" },
  CAD: { one: "dólar canadiense", many: "dólares canadienses", minorOne: "centavo", minorMany: "centavos" },
  CHF: { one: "franco suizo", many: "francos suizos", minorOne: "céntimo", minorMany: "céntimos" },
};

const FR: Record<string, CurrencyNames> = {
  USD: { one: "dollar américain", many: "dollars américains", minorOne: "cent", minorMany: "cents" },
  EUR: { one: "euro", many: "euros", minorOne: "centime", minorMany: "centimes" },
  GBP: { one: "livre sterling", many: "livres sterling", minorOne: "penny", minorMany: "pence", gender: "f" },
  INR: { one: "roupie indienne", many: "roupies indiennes", minorOne: "paisa", minorMany: "paisas", gender: "f" },
  AED: { one: "dirham des EAU", many: "dirhams des EAU", minorOne: "fils", minorMany: "fils" },
  SAR: { one: "riyal saoudien", many: "riyals saoudiens", minorOne: "halala", minorMany: "halalas" },
  CNY: { one: "yuan", many: "yuans", minorOne: "fen", minorMany: "fens" },
  JPY: { one: "yen", many: "yens" },
  BRL: { one: "réal brésilien", many: "réais brésiliens", minorOne: "centavo", minorMany: "centavos" },
  KES: { one: "shilling kényan", many: "shillings kényans", minorOne: "cent", minorMany: "cents" },
  VND: { one: "dong", many: "dongs" },
  CAD: { one: "dollar canadien", many: "dollars canadiens", minorOne: "cent", minorMany: "cents" },
  CHF: { one: "franc suisse", many: "francs suisses", minorOne: "centime", minorMany: "centimes" },
};

const DE: Record<string, CurrencyNames> = {
  USD: { one: "US-Dollar", many: "US-Dollar", minorOne: "Cent", minorMany: "Cent" },
  EUR: { one: "Euro", many: "Euro", minorOne: "Cent", minorMany: "Cent" },
  GBP: { one: "Pfund Sterling", many: "Pfund Sterling", minorOne: "Penny", minorMany: "Pence" },
  INR: { one: "Indische Rupie", many: "Indische Rupien", minorOne: "Paisa", minorMany: "Paise" },
  AED: { one: "VAE-Dirham", many: "VAE-Dirham", minorOne: "Fils", minorMany: "Fils" },
  SAR: { one: "Saudi-Riyal", many: "Saudi-Riyal", minorOne: "Halala", minorMany: "Halala" },
  CNY: { one: "Renminbi Yuan", many: "Renminbi Yuan", minorOne: "Fen", minorMany: "Fen" },
  JPY: { one: "Yen", many: "Yen" },
  BRL: { one: "Brasilianischer Real", many: "Brasilianische Reais", minorOne: "Centavo", minorMany: "Centavos" },
  KES: { one: "Kenia-Schilling", many: "Kenia-Schilling", minorOne: "Cent", minorMany: "Cent" },
  VND: { one: "Dong", many: "Dong" },
  CHF: { one: "Schweizer Franken", many: "Schweizer Franken", minorOne: "Rappen", minorMany: "Rappen" },
};

const PT: Record<string, CurrencyNames> = {
  USD: { one: "dólar americano", many: "dólares americanos", minorOne: "centavo", minorMany: "centavos" },
  EUR: { one: "euro", many: "euros", minorOne: "cêntimo", minorMany: "cêntimos" },
  GBP: { one: "libra esterlina", many: "libras esterlinas", minorOne: "pêni", minorMany: "pence", gender: "f" },
  INR: { one: "rupia indiana", many: "rupias indianas", minorOne: "paisa", minorMany: "paisas", gender: "f", minorGender: "f" },
  AED: { one: "dirham dos EAU", many: "dirhams dos EAU", minorOne: "fils", minorMany: "fils" },
  SAR: { one: "rial saudita", many: "riais sauditas", minorOne: "halala", minorMany: "halalas", minorGender: "f" },
  CNY: { one: "yuan chinês", many: "yuans chineses", minorOne: "fen", minorMany: "fen" },
  JPY: { one: "iene", many: "ienes" },
  BRL: { one: "real", many: "reais", minorOne: "centavo", minorMany: "centavos" },
  KES: { one: "xelim queniano", many: "xelins quenianos", minorOne: "centavo", minorMany: "centavos" },
  VND: { one: "dong vietnamita", many: "dongs vietnamitas" },
  CHF: { one: "franco suíço", many: "francos suíços", minorOne: "cêntimo", minorMany: "cêntimos" },
};

const ZH: Record<string, string> = {
  USD: "美元", EUR: "欧元", GBP: "英镑", INR: "印度卢比", AED: "阿联酋迪拉姆", SAR: "沙特里亚尔", CNY: "人民币",
  JPY: "日元", BRL: "巴西雷亚尔", KES: "肯尼亚先令", VND: "越南盾", KWD: "科威特第纳尔", MXN: "墨西哥比索",
  CAD: "加拿大元", AUD: "澳大利亚元", CHF: "瑞士法郎", SGD: "新加坡元", ZAR: "南非兰特", HKD: "港币",
};

const AR: Record<string, ArabicNames> = {
  USD: {
    sing: "دولار أمريكي", dual: "دولاران أمريكيان", plural: "دولارات أمريكية", acc: "دولارًا أمريكيًا",
    minor: { sing: "سنت", dual: "سنتان", plural: "سنتات", acc: "سنتًا" },
  },
  EUR: {
    sing: "يورو", dual: "يورو", plural: "يورو", acc: "يورو",
    minor: { sing: "سنت", dual: "سنتان", plural: "سنتات", acc: "سنتًا" },
  },
  AED: {
    sing: "درهم إماراتي", dual: "درهمان إماراتيان", plural: "دراهم إماراتية", acc: "درهمًا إماراتيًا",
    minor: { sing: "فلس", dual: "فلسان", plural: "فلوس", acc: "فلسًا" },
  },
  SAR: {
    sing: "ريال سعودي", dual: "ريالان سعوديان", plural: "ريالات سعودية", acc: "ريالًا سعوديًا",
    minor: { sing: "هللة", dual: "هللتان", plural: "هللات", acc: "هللة" },
  },
  KWD: {
    sing: "دينار كويتي", dual: "ديناران كويتيان", plural: "دنانير كويتية", acc: "دينارًا كويتيًا",
    minor: { sing: "فلس", dual: "فلسان", plural: "فلوس", acc: "فلسًا" },
  },
  GBP: {
    sing: "جنيه إسترليني", dual: "جنيهان إسترلينيان", plural: "جنيهات إسترلينية", acc: "جنيهًا إسترلينيًا",
    minor: { sing: "بنس", dual: "بنسان", plural: "بنسات", acc: "بنسًا" },
  },
  INR: {
    sing: "روبية هندية", dual: "روبيتان هنديتان", plural: "روبيات هندية", acc: "روبية هندية",
    minor: { sing: "بيسة", dual: "بيستان", plural: "بيسات", acc: "بيسة" },
  },
  CNY: { sing: "يوان صيني", dual: "يوانان صينيان", plural: "يوانات صينية", acc: "يوانًا صينيًا" },
  EGP: {
    sing: "جنيه مصري", dual: "جنيهان مصريان", plural: "جنيهات مصرية", acc: "جنيهًا مصريًا",
    minor: { sing: "قرش", dual: "قرشان", plural: "قروش", acc: "قرشًا" },
  },
};

// ---------------------------------------------------------------- helpers

function capitalize(s: string): string {
  return s ? s[0].toLocaleUpperCase() + s.slice(1) : s;
}

function titleCase(s: string): string {
  return s.replace(/(^|[\s-])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase());
}

function groupsOf(n: bigint, size = BigInt(1000)): number[] {
  const out: number[] = [];
  if (n === BigInt(0)) return [0];
  while (n > BigInt(0)) {
    out.push(Number(n % size));
    n /= size;
  }
  return out; // least significant first
}

// ---------------------------------------------------------------- English

const EN_ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const EN_TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const EN_SCALES = ["", "thousand", "million", "billion", "trillion", "quadrillion"];

function en99(n: number): string {
  if (n < 20) return EN_ONES[n];
  const t = Math.floor(n / 10);
  const u = n % 10;
  return u ? `${EN_TENS[t]}-${EN_ONES[u]}` : EN_TENS[t];
}

function en999(n: number): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const parts: string[] = [];
  if (h) parts.push(`${EN_ONES[h]} hundred`);
  if (r) parts.push(en99(r));
  return parts.join(" ");
}

export function numberToWordsEn(n: bigint, system: "international" | "indian" = "international"): string {
  if (n === BigInt(0)) return "zero";
  if (system === "indian") {
    const crore = n / BigInt(10_000_000);
    const lakh = Number((n / BigInt(100_000)) % BigInt(100));
    const thousand = Number((n / BigInt(1000)) % BigInt(100));
    const rest = Number(n % BigInt(1000));
    const parts: string[] = [];
    if (crore) parts.push(`${numberToWordsEn(crore, "indian")} crore`);
    if (lakh) parts.push(`${en99(lakh)} lakh`);
    if (thousand) parts.push(`${en99(thousand)} thousand`);
    if (rest) parts.push(en999(rest));
    return parts.join(" ");
  }
  const g = groupsOf(n);
  const parts: string[] = [];
  for (let i = g.length - 1; i >= 0; i--) {
    if (!g[i]) continue;
    parts.push(EN_SCALES[i] ? `${en999(g[i])} ${EN_SCALES[i]}` : en999(g[i]));
  }
  return parts.join(" ");
}

// ---------------------------------------------------------------- Spanish

const ES_ONES = ["cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce", "trece", "catorce", "quince", "dieciséis", "diecisiete", "dieciocho", "diecinueve", "veinte", "veintiuno", "veintidós", "veintitrés", "veinticuatro", "veinticinco", "veintiséis", "veintisiete", "veintiocho", "veintinueve"];
const ES_TENS = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];
const ES_HUNDREDS = ["", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos", "setecientos", "ochocientos", "novecientos"];

/** `apocope`: the number stands before a noun (uno → un / una). */
function es999(n: number, gender: Gender, apocope: boolean): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const parts: string[] = [];
  if (h) {
    let w = n === 100 ? "cien" : ES_HUNDREDS[h];
    if (gender === "f" && h > 1) w = w.replace(/os$/, "as");
    parts.push(w);
  }
  if (r) {
    let w: string;
    if (r < 30) w = ES_ONES[r];
    else {
      const u = r % 10;
      w = u ? `${ES_TENS[Math.floor(r / 10)]} y ${ES_ONES[u]}` : ES_TENS[Math.floor(r / 10)];
    }
    if (r % 10 === 1 && r !== 11) {
      if (gender === "f") w = w.replace(/uno$/, "una");
      else if (apocope) w = w.replace(/veintiuno$/, "veintiún").replace(/uno$/, "un");
    }
    parts.push(w);
  }
  return parts.join(" ");
}

export function numberToWordsEs(n: bigint, gender: Gender = "m", beforeNoun = true): string {
  if (n === BigInt(0)) return "cero";
  const millions = n / BigInt(1_000_000);
  const below = Number(n % BigInt(1_000_000));
  const parts: string[] = [];
  if (millions) {
    parts.push(millions === BigInt(1) ? "un millón" : `${numberToWordsEs(millions, "m", true)} millones`);
  }
  const th = Math.floor(below / 1000);
  const rest = below % 1000;
  if (th) parts.push(th === 1 ? "mil" : `${es999(th, gender, true)} mil`);
  if (rest) parts.push(es999(rest, gender, beforeNoun));
  return parts.join(" ");
}

// ---------------------------------------------------------------- French

const FR_ONES = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize"];
const FR_TENS = ["", "dix", "vingt", "trente", "quarante", "cinquante", "soixante"];

function fr99(n: number, final: boolean, gender: Gender): string {
  if (n === 1 && gender === "f") return "une";
  if (n <= 16) return FR_ONES[n];
  if (n < 20) return `dix-${FR_ONES[n - 10]}`;
  const t = Math.floor(n / 10);
  const u = n % 10;
  const unit = (x: number) => (x === 1 && gender === "f" ? "une" : FR_ONES[x]);
  if (t < 7) {
    if (!u) return FR_TENS[t];
    return u === 1 ? `${FR_TENS[t]} et ${unit(1)}` : `${FR_TENS[t]}-${FR_ONES[u]}`;
  }
  if (t === 7) return n === 71 ? "soixante et onze" : `soixante-${fr99(n - 60, false, gender)}`;
  // 80–99
  if (n === 80) return final ? "quatre-vingts" : "quatre-vingt";
  return `quatre-vingt-${fr99(n - 80, false, gender)}`;
}

/** `final`: nothing numeric follows (plural "-s" on vingts/cents is kept before a noun, dropped before "mille"). */
function fr999(n: number, final: boolean, gender: Gender): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const parts: string[] = [];
  if (h) {
    if (h === 1) parts.push("cent");
    else parts.push(`${FR_ONES[h]} ${r === 0 && final ? "cents" : "cent"}`);
  }
  if (r) parts.push(fr99(r, final, gender));
  return parts.join(" ");
}

export function numberToWordsFr(n: bigint, gender: Gender = "m"): string {
  if (n === BigInt(0)) return "zéro";
  const g = groupsOf(n);
  const parts: string[] = [];
  for (let i = g.length - 1; i >= 0; i--) {
    const v = g[i];
    if (!v) continue;
    if (i === 0) parts.push(fr999(v, true, gender));
    else if (i === 1) parts.push(v === 1 ? "mille" : `${fr999(v, false, "m")} mille`);
    else {
      const noun = i === 2 ? "million" : i === 3 ? "milliard" : "billion";
      parts.push(v === 1 ? `un ${noun}` : `${fr999(v, true, "m")} ${noun}s`);
    }
  }
  return parts.join(" ");
}

// ---------------------------------------------------------------- German

const DE_ONES = ["null", "eins", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn", "elf", "zwölf", "dreizehn", "vierzehn", "fünfzehn", "sechzehn", "siebzehn", "achtzehn", "neunzehn"];
const DE_TENS = ["", "", "zwanzig", "dreißig", "vierzig", "fünfzig", "sechzig", "siebzig", "achtzig", "neunzig"];

function de99(n: number, unitForm: "eins" | "ein"): string {
  if (n === 1) return unitForm;
  if (n < 20) return DE_ONES[n];
  const u = n % 10;
  const t = DE_TENS[Math.floor(n / 10)];
  return u ? `${u === 1 ? "ein" : DE_ONES[u]}und${t}` : t;
}

function de999(n: number, unitForm: "eins" | "ein"): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  return (h ? `${h === 1 ? "ein" : DE_ONES[h]}hundert` : "") + (r ? de99(r, unitForm) : "");
}

export function numberToWordsDe(n: bigint): string {
  if (n === BigInt(0)) return "null";
  const g = groupsOf(n);
  const parts: string[] = [];
  let compound = "";
  for (let i = g.length - 1; i >= 0; i--) {
    const v = g[i];
    if (!v) continue;
    if (i >= 2) {
      const noun = i === 2 ? ["Million", "Millionen"] : i === 3 ? ["Milliarde", "Milliarden"] : ["Billion", "Billionen"];
      parts.push(v === 1 ? `eine ${noun[0]}` : `${de999(v, "ein")} ${noun[1]}`);
    } else if (i === 1) compound += `${de999(v, "ein")}tausend`;
    else compound += de999(v, n === BigInt(1) ? "ein" : "eins");
  }
  if (compound) parts.push(compound);
  return parts.join(" ");
}

// ---------------------------------------------------------------- Portuguese (Brazil)

const PT_ONES = ["zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
const PT_TENS = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const PT_HUNDREDS = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];

function ptUnit(n: number, gender: Gender): string {
  if (gender === "f" && n === 1) return "uma";
  if (gender === "f" && n === 2) return "duas";
  return PT_ONES[n];
}

function pt999(n: number, gender: Gender): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const parts: string[] = [];
  if (h) {
    let w = n === 100 ? "cem" : PT_HUNDREDS[h];
    if (gender === "f" && h > 1) w = w.replace(/os$/, "as");
    parts.push(w);
  }
  if (r) {
    if (r < 20) parts.push(ptUnit(r, gender));
    else {
      const u = r % 10;
      parts.push(u ? `${PT_TENS[Math.floor(r / 10)]} e ${ptUnit(u, gender)}` : PT_TENS[Math.floor(r / 10)]);
    }
  }
  return parts.join(" e ");
}

export function numberToWordsPt(n: bigint, gender: Gender = "m"): string {
  if (n === BigInt(0)) return "zero";
  const g = groupsOf(n);
  const chunks: { text: string; value: number }[] = [];
  for (let i = g.length - 1; i >= 0; i--) {
    const v = g[i];
    if (!v) continue;
    let text: string;
    if (i === 0) text = pt999(v, gender);
    else if (i === 1) text = v === 1 ? "mil" : `${pt999(v, gender)} mil`;
    else {
      const noun = i === 2 ? ["milhão", "milhões"] : i === 3 ? ["bilhão", "bilhões"] : ["trilhão", "trilhões"];
      text = v === 1 ? `um ${noun[0]}` : `${pt999(v, "m")} ${noun[1]}`;
    }
    chunks.push({ text, value: v });
  }
  // "e" joins the last group when it is below 100 or a round hundred ("mil e cem", "dois mil e cinco").
  let out = chunks[0].text;
  for (let k = 1; k < chunks.length; k++) {
    const c = chunks[k];
    const last = k === chunks.length - 1;
    out += last && (c.value < 100 || c.value % 100 === 0) ? ` e ${c.text}` : ` ${c.text}`;
  }
  return out;
}

// ---------------------------------------------------------------- Arabic

const AR_ONES = ["صفر", "واحد", "اثنان", "ثلاثة", "أربعة", "خمسة", "ستة", "سبعة", "ثمانية", "تسعة", "عشرة"];
const AR_TEENS = ["", "أحد عشر", "اثنا عشر", "ثلاثة عشر", "أربعة عشر", "خمسة عشر", "ستة عشر", "سبعة عشر", "ثمانية عشر", "تسعة عشر"];
const AR_TENS = ["", "عشرة", "عشرون", "ثلاثون", "أربعون", "خمسون", "ستون", "سبعون", "ثمانون", "تسعون"];
const AR_HUNDREDS = ["", "مائة", "مائتان", "ثلاثمائة", "أربعمائة", "خمسمائة", "ستمائة", "سبعمائة", "ثمانمائة", "تسعمائة"];

function ar99(n: number): string {
  if (n <= 10) return AR_ONES[n];
  if (n < 20) return AR_TEENS[n - 10];
  const u = n % 10;
  const t = AR_TENS[Math.floor(n / 10)];
  return u ? `${AR_ONES[u]} و${t}` : t;
}

function ar999(n: number): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const parts: string[] = [];
  if (h) parts.push(AR_HUNDREDS[h]);
  if (r) parts.push(ar99(r));
  return parts.join(" و");
}

/** Which counted-noun form follows a number: by its last two digits (Arabic tamyeez rules). */
export function arabicForm(n: bigint): "sing" | "dual" | "plural" | "acc" {
  const last2 = Number(n % BigInt(100));
  if (n === BigInt(2)) return "dual";
  if (last2 >= 3 && last2 <= 10) return "plural";
  if (last2 >= 11 && last2 <= 99) return "acc";
  return "sing";
}

function arScale(v: number, forms: [string, string, string, string]): string {
  // forms: singular, dual, plural (3–10), accusative (11–99)
  const [sing, dual, plural, acc] = forms;
  if (v === 1) return sing;
  if (v === 2) return dual;
  const f = arabicForm(BigInt(v));
  const head = ar999(v);
  if (f === "plural") return `${head} ${plural}`;
  if (f === "acc") return `${head} ${acc}`;
  return `${head} ${sing}`;
}

export function numberToWordsAr(n: bigint): string {
  if (n === BigInt(0)) return "صفر";
  const g = groupsOf(n);
  const scales: [string, string, string, string][] = [
    ["", "", "", ""],
    ["ألف", "ألفان", "آلاف", "ألفًا"],
    ["مليون", "مليونان", "ملايين", "مليونًا"],
    ["مليار", "ملياران", "مليارات", "مليارًا"],
    ["تريليون", "تريليونان", "تريليونات", "تريليونًا"],
  ];
  const parts: string[] = [];
  for (let i = g.length - 1; i >= 0; i--) {
    const v = g[i];
    if (!v) continue;
    parts.push(i === 0 ? ar999(v) : arScale(v, scales[i]));
  }
  return parts.join(" و");
}

// ---------------------------------------------------------------- Chinese financial numerals

const ZH_DIGITS = ["零", "壹", "贰", "叁", "肆", "伍", "陆", "柒", "捌", "玖"];
const ZH_UNITS = ["", "拾", "佰", "仟"];
const ZH_BIG = ["", "万", "亿", "万亿"];

function zh4(n: number): string {
  let out = "";
  let zero = false;
  for (let pos = 3; pos >= 0; pos--) {
    const d = Math.floor(n / 10 ** pos) % 10;
    if (d === 0) {
      if (out) zero = true;
      continue;
    }
    if (zero) out += "零";
    zero = false;
    out += ZH_DIGITS[d] + ZH_UNITS[pos];
  }
  return out;
}

/** Financial (大写) numerals: 12450 → 壹万贰仟肆佰伍拾, 10005 → 壹万零伍. */
export function numberToWordsZh(n: bigint): string {
  if (n === BigInt(0)) return "零";
  const g = groupsOf(n, BigInt(10000));
  let out = "";
  let pendingZero = false;
  for (let i = g.length - 1; i >= 0; i--) {
    const v = g[i];
    if (v === 0) {
      if (out) pendingZero = true;
      continue;
    }
    if (out && (pendingZero || v < 1000)) out += "零";
    pendingZero = false;
    out += zh4(v) + ZH_BIG[i];
  }
  return out;
}

// ---------------------------------------------------------------- amounts

function fallbackMinor(minor: bigint, digits: number): string {
  return `${minor.toString().padStart(digits, "0")}/${10 ** digits}`;
}

/**
 * The amount in words for a printed document ("totals in words"), in `lang`.
 * Unknown currencies fall back to the ISO code and the fraction as "50/100".
 */
export function amountInWords(amount: string, currency: string, lang: DocLang, opts: WordsOptions = {}): string {
  const cur = currency.toUpperCase();
  const { negative, major, minor, digits } = splitMoney(amount, cur);
  const text = amountBody(major, minor, digits, cur, lang, opts);
  if (!negative) return text;
  const minus: Record<DocLang, string> = { en: "Minus", es: "Menos", fr: "Moins", de: "Minus", ar: "سالب", pt: "Menos", zh: "负" };
  return lang === "zh" ? `${minus.zh}${text}` : `${minus[lang]} ${lang === "en" || lang === "ar" ? text : text[0].toLocaleLowerCase() + text.slice(1)}`;
}

function amountBody(major: bigint, minor: bigint, digits: number, cur: string, lang: DocLang, opts: WordsOptions): string {
  switch (lang) {
    case "en": {
      const names = EN[cur];
      const system = opts.system ?? "international";
      const majorName = names ? (major === BigInt(1) ? names.one : names.many) : cur;
      let s = `${majorName} ${titleCase(numberToWordsEn(major, system))}`;
      if (minor > BigInt(0)) {
        s += names?.minorMany
          ? ` and ${minor === BigInt(1) ? names.minorOne : names.minorMany} ${titleCase(numberToWordsEn(minor))}`
          : ` and ${fallbackMinor(minor, digits)}`;
      }
      return `${s} Only`;
    }
    case "es":
    case "pt":
    case "fr": {
      const table = lang === "es" ? ES : lang === "pt" ? PT : FR;
      const names = table[cur];
      const g = names?.gender ?? "m";
      const words = lang === "es" ? numberToWordsEs(major, g) : lang === "pt" ? numberToWordsPt(major, g) : numberToWordsFr(major, g);
      // "un millón de dólares", "deux millions d'euros": exact millions take "de".
      const exactMillions = major >= BigInt(1_000_000) && major % BigInt(1_000_000) === BigInt(0);
      const noun = names ? (major === BigInt(1) ? names.one : names.many) : cur;
      const de = exactMillions && names ? (lang === "fr" && /^[aeiouéh]/i.test(noun) ? " d'" : " de ") : " ";
      let s = `${words}${de}${noun}`.replace("d' ", "d'");
      if (minor > BigInt(0)) {
        const join = lang === "es" ? "con" : "e";
        const joinFr = "et";
        const mg = names?.minorGender ?? "m";
        const mw = lang === "es" ? numberToWordsEs(minor, mg) : lang === "pt" ? numberToWordsPt(minor, mg) : numberToWordsFr(minor, mg);
        s += names?.minorMany
          ? ` ${lang === "fr" ? joinFr : join} ${mw} ${minor === BigInt(1) ? names.minorOne : names.minorMany}`
          : ` ${lang === "fr" ? joinFr : join} ${fallbackMinor(minor, digits)}`;
      }
      return capitalize(s);
    }
    case "de": {
      const names = DE[cur];
      let s = `${numberToWordsDe(major)} ${names ? (major === BigInt(1) ? names.one : names.many) : cur}`;
      if (minor > BigInt(0)) s += names?.minorMany ? ` und ${numberToWordsDe(minor)} ${minor === BigInt(1) ? names.minorOne : names.minorMany}` : ` und ${fallbackMinor(minor, digits)}`;
      return capitalize(s);
    }
    case "ar": {
      const names = AR[cur];
      const noun = (n: bigint, f: { sing: string; dual: string; plural: string; acc: string }) => {
        if (n === BigInt(1)) return `${f.sing} واحد`;
        if (n === BigInt(2)) return f.dual;
        return `${numberToWordsAr(n)} ${f[arabicForm(n)]}`;
      };
      let s = names ? noun(major, names) : `${numberToWordsAr(major)} ${cur}`;
      if (minor > BigInt(0)) s += names?.minor ? ` و${noun(minor, names.minor)}` : ` و${fallbackMinor(minor, digits)}`;
      return `فقط ${s} لا غير`;
    }
    case "zh": {
      const name = ZH[cur] ?? cur;
      let s = `${name}${numberToWordsZh(major)}元`;
      if (digits === 0 || minor === BigInt(0)) return `${s}整`;
      const scaled = digits === 2 ? Number(minor) : Math.round(Number(minor) / 10 ** (digits - 2));
      const jiao = Math.floor(scaled / 10);
      const fen = scaled % 10;
      if (jiao) s += `${ZH_DIGITS[jiao]}角`;
      else if (major > BigInt(0)) s += "零";
      if (fen) s += `${ZH_DIGITS[fen]}分`;
      else s += "整";
      return s;
    }
  }
}
