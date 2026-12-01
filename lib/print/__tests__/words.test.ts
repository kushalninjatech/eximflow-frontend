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
    expect(numberToWordsEn(0n)).toBe("zero");
    expect(numberToWordsEn(15n)).toBe("fifteen");
    expect(numberToWordsEn(42n)).toBe("forty-two");
    expect(numberToWordsEn(100n)).toBe("one hundred");
    expect(numberToWordsEn(12450n)).toBe("twelve thousand four hundred fifty");
    expect(numberToWordsEn(1_000_001n)).toBe("one million one");
    expect(numberToWordsEn(2_500_000_000n)).toBe("two billion five hundred million");
  });

  it("uses lakh and crore in the Indian system", () => {
    expect(numberToWordsEn(1_037_420n, "indian")).toBe("ten lakh thirty-seven thousand four hundred twenty");
    expect(numberToWordsEn(125_000_000n, "indian")).toBe("twelve crore fifty lakh");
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
    expect(numberToWordsEs(1n)).toBe("un");
    expect(numberToWordsEs(21n)).toBe("veintiún");
    expect(numberToWordsEs(21_000n)).toBe("veintiún mil");
    expect(numberToWordsEs(100n)).toBe("cien");
    expect(numberToWordsEs(101n)).toBe("ciento un");
    expect(numberToWordsEs(500n)).toBe("quinientos");
    expect(numberToWordsEs(1_000_000n)).toBe("un millón");
    expect(numberToWordsEs(2_300_000n)).toBe("dos millones trescientos mil");
    expect(numberToWordsEs(200n, "f")).toBe("doscientas");
    expect(numberToWordsEs(31n, "f")).toBe("treinta y una");
  });

  it("writes amounts", () => {
    expect(amountInWords("12450.50", "USD", "es")).toBe("Doce mil cuatrocientos cincuenta dólares estadounidenses con cincuenta centavos");
    expect(amountInWords("1000000", "EUR", "es")).toBe("Un millón de euros");
    expect(amountInWords("1", "EUR", "es")).toBe("Un euro");
  });
});

describe("French", () => {
  it("follows the vingt / cent plural rules", () => {
    expect(numberToWordsFr(21n)).toBe("vingt et un");
    expect(numberToWordsFr(71n)).toBe("soixante et onze");
    expect(numberToWordsFr(80n)).toBe("quatre-vingts");
    expect(numberToWordsFr(81n)).toBe("quatre-vingt-un");
    expect(numberToWordsFr(99n)).toBe("quatre-vingt-dix-neuf");
    expect(numberToWordsFr(200n)).toBe("deux cents");
    expect(numberToWordsFr(201n)).toBe("deux cent un");
    expect(numberToWordsFr(80_000n)).toBe("quatre-vingt mille");
    expect(numberToWordsFr(1000n)).toBe("mille");
    expect(numberToWordsFr(200_000_000n)).toBe("deux cents millions");
  });

  it("writes amounts", () => {
    expect(amountInWords("12450.50", "USD", "fr")).toBe("Douze mille quatre cent cinquante dollars américains et cinquante cents");
    expect(amountInWords("2000000", "EUR", "fr")).toBe("Deux millions d'euros");
  });
});

describe("German", () => {
  it("compounds below a million", () => {
    expect(numberToWordsDe(1n)).toBe("ein");
    expect(numberToWordsDe(16n)).toBe("sechzehn");
    expect(numberToWordsDe(17n)).toBe("siebzehn");
    expect(numberToWordsDe(21n)).toBe("einundzwanzig");
    expect(numberToWordsDe(101n)).toBe("einhunderteins");
    expect(numberToWordsDe(12450n)).toBe("zwölftausendvierhundertfünfzig");
    expect(numberToWordsDe(1_000_000n)).toBe("eine Million");
    expect(numberToWordsDe(2_001_000n)).toBe("zwei Millionen eintausend");
  });

  it("writes amounts", () => {
    expect(amountInWords("12450.50", "EUR", "de")).toBe("Zwölftausendvierhundertfünfzig Euro und fünfzig Cent");
  });
});

describe("Portuguese", () => {
  it("joins with e", () => {
    expect(numberToWordsPt(100n)).toBe("cem");
    expect(numberToWordsPt(105n)).toBe("cento e cinco");
    expect(numberToWordsPt(1100n)).toBe("mil e cem");
    expect(numberToWordsPt(2005n)).toBe("dois mil e cinco");
    expect(numberToWordsPt(12450n)).toBe("doze mil quatrocentos e cinquenta");
    expect(numberToWordsPt(1_000_500n)).toBe("um milhão e quinhentos");
    expect(numberToWordsPt(2n, "f")).toBe("duas");
  });

  it("writes amounts", () => {
    expect(amountInWords("12450.50", "BRL", "pt")).toBe("Doze mil quatrocentos e cinquenta reais e cinquenta centavos");
    expect(amountInWords("1", "BRL", "pt")).toBe("Um real");
  });
});

describe("Arabic", () => {
  it("spells numbers with counted forms", () => {
    expect(numberToWordsAr(12n)).toBe("اثنا عشر");
    expect(numberToWordsAr(21n)).toBe("واحد وعشرون");
    expect(numberToWordsAr(1000n)).toBe("ألف");
    expect(numberToWordsAr(2000n)).toBe("ألفان");
    expect(numberToWordsAr(3000n)).toBe("ثلاثة آلاف");
    expect(numberToWordsAr(12450n)).toBe("اثنا عشر ألفًا وأربعمائة وخمسون");
  });

  it("chooses the counted-noun form from the last two digits", () => {
    expect(arabicForm(2n)).toBe("dual");
    expect(arabicForm(7n)).toBe("plural");
    expect(arabicForm(50n)).toBe("acc");
    expect(arabicForm(100n)).toBe("sing");
    expect(arabicForm(12000n)).toBe("sing");
  });

  it("writes amounts between فقط and لا غير", () => {
    expect(amountInWords("12450.50", "USD", "ar")).toBe("فقط اثنا عشر ألفًا وأربعمائة وخمسون دولارًا أمريكيًا وخمسون سنتًا لا غير");
    expect(amountInWords("2", "AED", "ar")).toBe("فقط درهمان إماراتيان لا غير");
    expect(amountInWords("5", "AED", "ar")).toBe("فقط خمسة دراهم إماراتية لا غير");
  });
});

describe("Chinese financial numerals", () => {
  it("inserts 零 for gaps", () => {
    expect(numberToWordsZh(12450n)).toBe("壹万贰仟肆佰伍拾");
    expect(numberToWordsZh(10005n)).toBe("壹万零伍");
    expect(numberToWordsZh(1010n)).toBe("壹仟零壹拾");
    expect(numberToWordsZh(100_000_000n)).toBe("壹亿");
    expect(numberToWordsZh(100_010_000n)).toBe("壹亿零壹万");
  });

  it("writes amounts with 元角分 and 整", () => {
    expect(amountInWords("12450.50", "USD", "zh")).toBe("美元壹万贰仟肆佰伍拾元伍角整");
    expect(amountInWords("12450.05", "USD", "zh")).toBe("美元壹万贰仟肆佰伍拾元零伍分");
    expect(amountInWords("12450", "CNY", "zh")).toBe("人民币壹万贰仟肆佰伍拾元整");
    expect(amountInWords("174060", "JPY", "zh")).toBe("日元壹拾柒万肆仟零陆拾元整");
  });
});
