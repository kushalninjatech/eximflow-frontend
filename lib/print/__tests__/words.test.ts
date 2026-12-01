import { describe, expect, it } from "vitest";
import {
  amountInWords,
  arabicForm,
  numberToWordsAr,
  numberToWordsDe,
  numberToWordsEn,
  numberToWordsEs,
  numberToWordsFr,
  numberToWordsPt,
  numberToWordsZh,
} from "../words";

describe("English", () => {
  it("spells numbers", () => {
    expect(numberToWordsEn(BigInt(0))).toBe("zero");
    expect(numberToWordsEn(BigInt(15))).toBe("fifteen");
    expect(numberToWordsEn(BigInt(42))).toBe("forty-two");
    expect(numberToWordsEn(BigInt(100))).toBe("one hundred");
    expect(numberToWordsEn(BigInt(12450))).toBe("twelve thousand four hundred fifty");
    expect(numberToWordsEn(BigInt(1_000_001))).toBe("one million one");
    expect(numberToWordsEn(BigInt(2_500_000_000))).toBe("two billion five hundred million");
  });

  it("uses lakh and crore in the Indian system", () => {
    expect(numberToWordsEn(BigInt(1_037_420), "indian")).toBe("ten lakh thirty-seven thousand four hundred twenty");
    expect(numberToWordsEn(BigInt(125_000_000), "indian")).toBe("twelve crore fifty lakh");
  });

  it("writes amounts in the trade style", () => {
    expect(amountInWords("12450.50", "USD", "en")).toBe("US Dollars Twelve Thousand Four Hundred Fifty and Cents Fifty Only");
    expect(amountInWords("1.01", "USD", "en")).toBe("US Dollar One and Cent One Only");
    expect(amountInWords("1037420", "INR", "en", { system: "indian" })).toBe("Indian Rupees Ten Lakh Thirty-Seven Thousand Four Hundred Twenty Only");
    expect(amountInWords("174060", "JPY", "en")).toBe("Japanese Yen One Hundred Seventy-Four Thousand Sixty Only");
    expect(amountInWords("1234.567", "KWD", "en")).toBe("Kuwaiti Dinars One Thousand Two Hundred Thirty-Four and Fils Five Hundred Sixty-Seven Only");
  });

  it("falls back to the ISO code and a fraction for unknown currencies", () => {
    expect(amountInWords("10.25", "XYZ", "en")).toBe("XYZ Ten and 25/100 Only");
  });

  it("marks negative amounts", () => {
    expect(amountInWords("-5", "EUR", "en")).toBe("Minus Euros Five Only");
  });
});

describe("Spanish", () => {
  it("applies apocope and agreement", () => {
    expect(numberToWordsEs(BigInt(1))).toBe("un");
    expect(numberToWordsEs(BigInt(21))).toBe("veintiún");
    expect(numberToWordsEs(BigInt(21_000))).toBe("veintiún mil");
    expect(numberToWordsEs(BigInt(100))).toBe("cien");
    expect(numberToWordsEs(BigInt(101))).toBe("ciento un");
    expect(numberToWordsEs(BigInt(500))).toBe("quinientos");
    expect(numberToWordsEs(BigInt(1_000_000))).toBe("un millón");
    expect(numberToWordsEs(BigInt(2_300_000))).toBe("dos millones trescientos mil");
    expect(numberToWordsEs(BigInt(200), "f")).toBe("doscientas");
    expect(numberToWordsEs(BigInt(31), "f")).toBe("treinta y una");
  });

  it("writes amounts", () => {
    expect(amountInWords("12450.50", "USD", "es")).toBe("Doce mil cuatrocientos cincuenta dólares estadounidenses con cincuenta centavos");
    expect(amountInWords("1000000", "EUR", "es")).toBe("Un millón de euros");
    expect(amountInWords("1", "EUR", "es")).toBe("Un euro");
  });
});

describe("French", () => {
  it("follows the vingt / cent plural rules", () => {
    expect(numberToWordsFr(BigInt(21))).toBe("vingt et un");
    expect(numberToWordsFr(BigInt(71))).toBe("soixante et onze");
    expect(numberToWordsFr(BigInt(80))).toBe("quatre-vingts");
    expect(numberToWordsFr(BigInt(81))).toBe("quatre-vingt-un");
    expect(numberToWordsFr(BigInt(99))).toBe("quatre-vingt-dix-neuf");
    expect(numberToWordsFr(BigInt(200))).toBe("deux cents");
    expect(numberToWordsFr(BigInt(201))).toBe("deux cent un");
    expect(numberToWordsFr(BigInt(80_000))).toBe("quatre-vingt mille");
    expect(numberToWordsFr(BigInt(1000))).toBe("mille");
    expect(numberToWordsFr(BigInt(200_000_000))).toBe("deux cents millions");
  });

  it("writes amounts", () => {
    expect(amountInWords("12450.50", "USD", "fr")).toBe("Douze mille quatre cent cinquante dollars américains et cinquante cents");
    expect(amountInWords("2000000", "EUR", "fr")).toBe("Deux millions d'euros");
  });
});

describe("German", () => {
  it("compounds below a million", () => {
    expect(numberToWordsDe(BigInt(1))).toBe("ein");
    expect(numberToWordsDe(BigInt(16))).toBe("sechzehn");
    expect(numberToWordsDe(BigInt(17))).toBe("siebzehn");
    expect(numberToWordsDe(BigInt(21))).toBe("einundzwanzig");
    expect(numberToWordsDe(BigInt(101))).toBe("einhunderteins");
    expect(numberToWordsDe(BigInt(12450))).toBe("zwölftausendvierhundertfünfzig");
    expect(numberToWordsDe(BigInt(1_000_000))).toBe("eine Million");
    expect(numberToWordsDe(BigInt(2_001_000))).toBe("zwei Millionen eintausend");
  });

  it("writes amounts", () => {
    expect(amountInWords("12450.50", "EUR", "de")).toBe("Zwölftausendvierhundertfünfzig Euro und fünfzig Cent");
  });
});

describe("Portuguese", () => {
  it("joins with e", () => {
    expect(numberToWordsPt(BigInt(100))).toBe("cem");
    expect(numberToWordsPt(BigInt(105))).toBe("cento e cinco");
    expect(numberToWordsPt(BigInt(1100))).toBe("mil e cem");
    expect(numberToWordsPt(BigInt(2005))).toBe("dois mil e cinco");
    expect(numberToWordsPt(BigInt(12450))).toBe("doze mil quatrocentos e cinquenta");
    expect(numberToWordsPt(BigInt(1_000_500))).toBe("um milhão e quinhentos");
    expect(numberToWordsPt(BigInt(2), "f")).toBe("duas");
  });

  it("writes amounts", () => {
    expect(amountInWords("12450.50", "BRL", "pt")).toBe("Doze mil quatrocentos e cinquenta reais e cinquenta centavos");
    expect(amountInWords("1", "BRL", "pt")).toBe("Um real");
  });
});

describe("Arabic", () => {
  it("spells numbers with counted forms", () => {
    expect(numberToWordsAr(BigInt(12))).toBe("اثنا عشر");
    expect(numberToWordsAr(BigInt(21))).toBe("واحد وعشرون");
    expect(numberToWordsAr(BigInt(1000))).toBe("ألف");
    expect(numberToWordsAr(BigInt(2000))).toBe("ألفان");
    expect(numberToWordsAr(BigInt(3000))).toBe("ثلاثة آلاف");
    expect(numberToWordsAr(BigInt(12450))).toBe("اثنا عشر ألفًا وأربعمائة وخمسون");
  });

  it("chooses the counted-noun form from the last two digits", () => {
    expect(arabicForm(BigInt(2))).toBe("dual");
    expect(arabicForm(BigInt(7))).toBe("plural");
    expect(arabicForm(BigInt(50))).toBe("acc");
    expect(arabicForm(BigInt(100))).toBe("sing");
    expect(arabicForm(BigInt(12000))).toBe("sing");
  });

  it("writes amounts between فقط and لا غير", () => {
    expect(amountInWords("12450.50", "USD", "ar")).toBe("فقط اثنا عشر ألفًا وأربعمائة وخمسون دولارًا أمريكيًا وخمسون سنتًا لا غير");
    expect(amountInWords("2", "AED", "ar")).toBe("فقط درهمان إماراتيان لا غير");
    expect(amountInWords("5", "AED", "ar")).toBe("فقط خمسة دراهم إماراتية لا غير");
  });
});

describe("Chinese financial numerals", () => {
  it("inserts 零 for gaps", () => {
    expect(numberToWordsZh(BigInt(12450))).toBe("壹万贰仟肆佰伍拾");
    expect(numberToWordsZh(BigInt(10005))).toBe("壹万零伍");
    expect(numberToWordsZh(BigInt(1010))).toBe("壹仟零壹拾");
    expect(numberToWordsZh(BigInt(100_000_000))).toBe("壹亿");
    expect(numberToWordsZh(BigInt(100_010_000))).toBe("壹亿零壹万");
  });

  it("writes amounts with 元角分 and 整", () => {
    expect(amountInWords("12450.50", "USD", "zh")).toBe("美元壹万贰仟肆佰伍拾元伍角整");
    expect(amountInWords("12450.05", "USD", "zh")).toBe("美元壹万贰仟肆佰伍拾元零伍分");
    expect(amountInWords("12450", "CNY", "zh")).toBe("人民币壹万贰仟肆佰伍拾元整");
    expect(amountInWords("174060", "JPY", "zh")).toBe("日元壹拾柒万肆仟零陆拾元整");
  });
});
