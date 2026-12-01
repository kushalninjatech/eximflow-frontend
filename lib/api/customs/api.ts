/** Customs and government (CUS-01…CUS-07): the interface both adapters implement. Screens use the hooks. */
import type {
  Checklist,
  ChecklistDecisionIn,
  ChecklistUpload,
  CustomsJob,
  CustomsJobUpdate,
  Declaration,
  DeclarationCreate,
  DeclarationEventIn,
  DeclarationPage,
  DeclarationQuery,
  DeclarationTransitionIn,
  DeclarationType,
  DeclarationTypeQuery,
  DeclarationUpdate,
  WriteOptions,
} from "./types";

export interface CustomsApi {
  /** CUS-04/05/06: the pack's declaration types (fields, number/office shapes, events). Default: the workspace's country. */
  declarationTypes(query?: DeclarationTypeQuery): Promise<DeclarationType[]>;
  /** CUS-01 register: `GET /customs-declarations` (`type`, `status`, `shipment_id`, `country`). */
  list(query?: DeclarationQuery): Promise<DeclarationPage>;
  get(id: string): Promise<Declaration>;
  /** CUS-04/06/07: validated by the pack (422 `declaration_invalid` lists every issue); with a number and date it is filed. */
  create(body: DeclarationCreate, opts?: WriteOptions): Promise<Declaration>;
  /** Only the fields sent change; `data` merges (null removes a key); `lines` replace all lines. */
  update(id: string, body: DeclarationUpdate, version: number): Promise<Declaration>;
  /** CUS-05: LEO / EGM / out of charge / amendment, by the pack's event kinds. */
  addEvent(id: string, body: DeclarationEventIn, opts?: WriteOptions): Promise<Declaration>;
  /** Cancel before clearance, with a reason. */
  cancel(id: string, reason: string, version: number): Promise<Declaration>;
  /** CUS-02 the shipment's broker job (`version` 0 and `exists: false` before the first save). */
  job(shipmentId: string): Promise<CustomsJob>;
  /** CUS-02 replace the job (send what the panel shows; If-Match `W/"0"` the first time). */
  saveJob(shipmentId: string, body: CustomsJobUpdate, version: number): Promise<CustomsJob>;
  /** CUS-03 a new checklist version: an uploaded file or a document we hold (a pending earlier one is superseded). */
  addChecklist(shipmentId: string, upload: ChecklistUpload, opts?: WriteOptions): Promise<Checklist>;
  /** CUS-03 approve, or return with corrections (only the latest version, once). */
  decideChecklist(shipmentId: string, versionNo: number, body: ChecklistDecisionIn, opts?: WriteOptions): Promise<Checklist>;
}

export type { DeclarationTransitionIn };
