/** Letters of credit (LC-01…LC-06): the interface both adapters implement. Screens use the hooks, not this. */
import type {
  LCAmendment,
  LCAmendmentCreate,
  LCCreateInput,
  LCLink,
  LCLinkCreate,
  LCListQuery,
  LCPage,
  LCTransitionIn,
  LCUpdate,
  LetterOfCredit,
  Scrutiny,
  ScrutinyUpdate,
  Utilisation,
  WriteOptions,
} from "./types";

export interface LettersOfCreditApi {
  /** LC-01 register: `GET /letters-of-credit` (`list_letters_of_credit`). */
  list(query?: LCListQuery): Promise<LCPage>;
  /** LC-03 record with clauses and the moves it can make: `GET /letters-of-credit/{id}`. */
  get(id: string): Promise<LetterOfCredit>;
  /** LC-02: pasted MT700 (`mt700`) or terms by hand, never both: `POST /letters-of-credit`. */
  create(body: LCCreateInput, opts?: WriteOptions): Promise<LetterOfCredit>;
  /** LC-03a edit terms (only the fields sent): `PATCH /letters-of-credit/{id}` with If-Match. */
  update(id: string, body: LCUpdate, version: number): Promise<LetterOfCredit>;
  /** Review moves, close, cancel (reason), expire: `POST …/transitions` with If-Match. */
  transition(id: string, body: LCTransitionIn, version: number): Promise<LetterOfCredit>;
  /** LC-03d: `GET …/amendments`. */
  amendments(id: string): Promise<LCAmendment[]>;
  /** LC-05 record an amendment from MT707 text: `POST …/amendments`. */
  addAmendment(id: string, body: LCAmendmentCreate, opts?: WriteOptions): Promise<LCAmendment>;
  acceptAmendment(id: string, amendmentId: string, note?: string | null): Promise<LCAmendment>;
  rejectAmendment(id: string, amendmentId: string, note?: string | null): Promise<LCAmendment>;
  /** LC-03c: `GET …/scrutiny`. */
  scrutiny(id: string): Promise<Scrutiny>;
  /** LC-03c/LC-04: replaces every decision; `version` is the scrutiny's own (0 the first time). */
  saveScrutiny(id: string, body: ScrutinyUpdate, version: number): Promise<Scrutiny>;
  /** LC-06: `POST …/links`. */
  link(id: string, body: LCLinkCreate, opts?: WriteOptions): Promise<LCLink>;
  /** LC-06: `DELETE …/links/{link_id}` (409 has_dependents while a live bill covers the shipment). */
  unlink(id: string, linkId: string): Promise<void>;
  /** LC-03e: `GET …/utilisation`. */
  utilisation(id: string): Promise<Utilisation>;
}
