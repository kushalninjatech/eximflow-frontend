/**
 * Document ids other modules' demo fixtures still use (`/documents/doc-bl-0409`) from before the contract ids. In
 * mock mode the routes redirect them to the matching document in the documents demo; http ids are UUIDs and pass
 * through untouched.
 */
import { documentId } from "./mock/ids";

const ALIASES: Record<string, string> = {
  "doc-bl-0409": "0409-bl-draft",
  "doc-bk-0418": "0418-bkg",
  "doc-pl-0415": "0415-coo",
  "doc-coo-0402": "0402-coo",
  "doc-coa-0415": "0409-coa",
};

export function resolveLegacyDocumentId(id: string): string | null {
  const key = ALIASES[id];
  return key ? documentId(key) : null;
}
