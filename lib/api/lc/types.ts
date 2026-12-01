/** Letters of credit (LC-01…LC-06): contract types from openapi.json, plus the view types the screens use. */
import type { OpInit } from "@/lib/api/core/ops";
import type { Schema } from "@/lib/api/core/typed";

export type LetterOfCredit = Schema<"LCRead">;
export type LCCreate = Schema<"LCCreate">;
/** `LCCreate` with its server default optional (`status` defaults to "received"). */
export type LCCreateInput = Omit<LCCreate, "status"> & { status?: LCCreate["status"] };
export type LCUpdate = Schema<"LCUpdate">;
export type LCStatus = Schema<"LCStatus">;
export type LCTransitionIn = Schema<"LCTransitionIn">;
export type LCPage = Schema<"Page_LCRead_">;
export type LCAmendment = Schema<"LCAmendmentRead">;
export type LCAmendmentCreate = Schema<"LCAmendmentCreate">;
export type LCAmendmentStatus = Schema<"LCAmendmentStatus">;
export type LCLink = Schema<"LCLinkRead">;
export type LCLinkCreate = Schema<"LCLinkCreate">;
export type LCLinkType = Schema<"LCLinkType">;
export type LCCondition = Schema<"LCConditionRead">;
export type LCConditionKind = Schema<"LCConditionKind">;
export type LCRequiredDocument = Schema<"LCRequiredDocumentRead">;
export type ShipmentTerm = Schema<"ShipmentTerm">;
export type Scrutiny = Schema<"ScrutinyRead">;
export type ScrutinyItem = Schema<"ScrutinyItemRead">;
export type ScrutinyItemIn = Schema<"ScrutinyItemIn">;
export type ScrutinyUpdate = Schema<"ScrutinyUpdate">;
export type ScrutinyDecision = Schema<"ScrutinyDecision">;
export type ScrutinySummary = Schema<"ScrutinySummary">;
export type Utilisation = Schema<"UtilisationRead">;
export type Drawing = Schema<"DrawingRead">;

export type LCListQuery = NonNullable<OpInit<"list_letters_of_credit">["query"]>;

export interface WriteOptions {
  idempotencyKey?: string;
}

/** Statuses after which an LC can't change (backend LC_ENDED_STATUSES). */
export const LC_ENDED_STATUSES: readonly LCStatus[] = ["expired", "closed", "cancelled"];
/** Every status in the backend's order (LCStatus enum). */
export const LC_STATUSES: readonly LCStatus[] = ["draft_received", "received", "under_review", "amendment_requested", "accepted", "utilized", "expired", "closed", "cancelled"];
