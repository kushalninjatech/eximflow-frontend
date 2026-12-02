/**
 * Enquiries (requirements, RFQs): ENQ-01…ENQ-06. The interface both adapters implement; screens use
 * the hooks in ./hooks, never an adapter directly.
 */
import type { CursorPage } from "@/lib/api/core/pagination";
import type {
  BoardQuery,
  Interaction,
  InteractionCreate,
  PageQuery,
  Quotation,
  QuotationDraftRequest,
  Requirement,
  RequirementAnalysis,
  RequirementBoard,
  RequirementCreate,
  RequirementPage,
  RequirementQuery,
  RequirementTransition,
  RequirementUpdate,
} from "@/lib/api/sales/types";

export type EnquiryListQuery = PageQuery<RequirementQuery>;
export type EnquiryBoardQuery = BoardQuery<RequirementQuery>;

export interface WriteOptions {
  /** Same key when retrying the same create (useIdempotencyKey). */
  idempotencyKey?: string;
}

export interface EnquiriesApi {
  /** ENQ-01 list (cursor pages). `operationId: list_requirements`. */
  list(query: EnquiryListQuery): Promise<RequirementPage>;
  /** ENQ-01 board (`group_by=stage|customer`). */
  board(query: EnquiryBoardQuery): Promise<RequirementBoard>;
  /** ENQ-03 record. `get_requirement`. */
  get(id: string): Promise<Requirement>;
  /** ENQ-02 new enquiry. `create_requirement`. */
  create(body: RequirementCreate, opts?: WriteOptions): Promise<Requirement>;
  /** Edit lines and terms (If-Match). `update_requirement`. */
  update(id: string, body: RequirementUpdate, version: number): Promise<Requirement>;
  /** Archive a new/analysing enquiry (409 with dependents). `delete_requirement`. */
  archive(id: string, version: number): Promise<void>;
  /** `restore_requirement`. */
  restore(id: string): Promise<Requirement>;
  /** ENQ-04 mark lost, cancel, reopen. `transition_requirement`. */
  transition(id: string, body: RequirementTransition, version?: number): Promise<Requirement>;
  /** ENQ-06 the latest AI analysis. `requirement_analysis`. */
  analysis(id: string): Promise<RequirementAnalysis>;
  /** ENQ-06 run the AI analysis again. `analyse_requirement`. */
  analyse(id: string): Promise<RequirementAnalysis>;
  /** ENQ-06 / ENQ-03 "Quote": a draft quotation pre-filled from the enquiry and price history. `draft_quotation`. */
  draftQuotation(id: string, body?: QuotationDraftRequest, opts?: WriteOptions): Promise<Quotation>;
  /** ENQ-05 the follow-up log of an enquiry. `list_interactions`. */
  followUps(id: string, query?: { cursor?: string | null; limit?: number | null }): Promise<CursorPage<Interaction>>;
  /** ENQ-05 log a call, email or meeting with the next date. `log_interaction`. */
  logFollowUp(body: InteractionCreate, opts?: WriteOptions): Promise<Interaction>;
}
