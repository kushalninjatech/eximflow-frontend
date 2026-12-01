/**
 * LC-02 / LC-05 AI twin (`document_reading`): read an LC (MT700) or amendment (MT707) from a PDF or scan into the
 * SWIFT text the person reviews before saving. Nothing is saved here.
 */
import { getApiMode } from "@/lib/api/core/config";
import { mockResponse } from "@/lib/api/core/mock";
import { request } from "@/lib/api/core";
import { mt700Text, swiftDay } from "./fixtures";

export interface SwiftReading {
  text: string;
  confidence: number;
  /** Lines the reader wasn't sure about (shown as "Check this"). */
  unsure: string[];
}

const SAMPLE: Parameters<typeof mt700Text>[0] = {
  number: "HHB/DC/26/11872",
  issueDays: -1,
  expiryDays: 75,
  expiryPlace: "HAMBURG",
  issuingBank: "HANSA HANDELSBANK AG\nHAMBURG",
  applicant: "NORDSEE GEWUERZ GMBH\nSPEICHERSTADT 4\n20457 HAMBURG",
  amount: "86400,00",
  currency: "EUR",
  tolerance: "05/05",
  availableWith: "ANY BANK BY NEGOTIATION",
  drafts: "AT SIGHT",
  partial: "NOT ALLOWED",
  tranship: "ALLOWED",
  pol: "ANY PORT IN INDIA",
  pod: "HAMBURG, GERMANY",
  latestDays: 55,
  goods: "STEAM STERILISED BLACK PEPPER, 18 MT, CIF HAMBURG",
  docs: [
    "SIGNED COMMERCIAL INVOICE IN TRIPLICATE",
    "FULL SET OF CLEAN ON BOARD OCEAN BILLS OF LADING MADE OUT TO ORDER OF HANSA HANDELSBANK AG MARKED FREIGHT PREPAID NOTIFY APPLICANT",
    "INSURANCE CERTIFICATE FOR 110 PCT OF CIF VALUE COVERING INSTITUTE CARGO CLAUSES (A)",
    "CERTIFICATE OF ORIGIN ISSUED BY CHAMBER OF COMMERCE",
    "PHYTOSANITARY CERTIFICATE",
  ],
  conditions: ["ALL DOCUMENTS MUST SHOW THIS CREDIT NUMBER", "A DISCREPANCY FEE OF EUR 75.00 WILL BE DEDUCTED FROM PROCEEDS FOR EACH DISCREPANT PRESENTATION"],
  charges: "ALL BANKING CHARGES OUTSIDE GERMANY ARE FOR BENEFICIARY'S ACCOUNT",
  confirmation: "WITHOUT",
};

/** MOCK: POST /ai/read-swift not in openapi.json (the reading would come from the extraction endpoints). */
export async function readSwiftDocument(file: File, kind: "mt700" | "mt707"): Promise<SwiftReading> {
  if (getApiMode() !== "http") {
    await mockResponse(null);
    if (kind === "mt707") {
      return { text: `:20:HHB/DC/26/11872\n:26E:01\n:30:${swiftDay(0)}\n:31E:${swiftDay(90)}\n:44C:${swiftDay(70)}`, confidence: 0.91, unsure: [] };
    }
    return { text: mt700Text(SAMPLE), confidence: 0.93, unsure: [":39A:"] };
  }
  const form = new FormData();
  form.append("file", file, file.name);
  form.append("kind", kind);
  return request<SwiftReading>("/ai/read-swift", { method: "POST", body: form });
}
