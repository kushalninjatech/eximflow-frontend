/**
 * The adapter screens' hooks call: http or mock, chosen per call from `getApiMode()` (so tests and the dev catalogue
 * can switch with `setApiMode`). Importing it registers the mock behind the generic typed operations and the
 * documents rules with the live-update registry.
 */
import { getApiMode } from "@/lib/api/core/config";
import type { DocumentsApi } from "./api";
import { httpDocumentsApi } from "./http";
import { registerDocumentsStream } from "./keys";
import { mockDocumentsApi } from "./mock/adapter";
import { registerDocumentsMockOps } from "./mock/register";

registerDocumentsMockOps();
registerDocumentsStream();

function current(): DocumentsApi {
  return getApiMode() === "http" ? httpDocumentsApi : mockDocumentsApi;
}

type AnyMethod = (...args: unknown[]) => unknown;

/** Every method delegates to the adapter for the mode at call time. */
export const documentsApi = Object.fromEntries(
  Object.keys(mockDocumentsApi).map((name) => [name, (...args: unknown[]) => (current()[name as keyof DocumentsApi] as AnyMethod)(...args)]),
) as unknown as DocumentsApi;
