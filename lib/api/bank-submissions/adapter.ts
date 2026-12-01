/**
 * The bank-submissions adapter the hooks use: the mock in mock mode (the default), the typed http client
 * otherwise. Registering the mock operations also makes `callOp("list_bank_submissions")` work in mock mode.
 */
import { registerStreamInvalidation } from "@/lib/api/stream/registry";
import { switchable } from "@/lib/api/customs/mock-support";
import type { BankSubmissionsApi } from "./api";
import { bankSubmissionsHttp } from "./http";
import { bankSubmissionsMock, registerBankSubmissionMockOps } from "./mock";

registerBankSubmissionMockOps();

// A bill moving changes its LC's utilisation and transitions, and (once lodged) the shipment's documents track.
registerStreamInvalidation("bank_submission.", () => [["letters-of-credit"], ["shipments"]]);
registerStreamInvalidation("bank_facility.", () => [["bank-facilities"]]);

export const bankSubmissionsApi: BankSubmissionsApi = switchable({ mock: bankSubmissionsMock, http: bankSubmissionsHttp });
