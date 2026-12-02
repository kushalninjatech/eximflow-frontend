/**
 * The letters-of-credit adapter the hooks use: the mock in mock mode (the default), the typed http client
 * otherwise. Registering the mock operations here also makes `callOp("get_letter_of_credit")` work in mock mode
 * for other modules (shipment and sales-order pages that show linked LCs).
 */
import { registerStreamInvalidation } from "@/lib/api/stream/registry";
import { switchable } from "@/lib/api/customs/mock-support";
import type { LettersOfCreditApi } from "./api";
import { lcHttp } from "./http";
import { lcMock, registerLcMockOps } from "./mock";

registerLcMockOps();

// LC events change what bills may draw; bill events change LC utilisation and transitions.
registerStreamInvalidation("letter_of_credit.", () => [["bank-submissions"]]);
registerStreamInvalidation("letter_of_credit.linked", () => [["shipments"], ["sales-orders"]]);
registerStreamInvalidation("letter_of_credit.unlinked", () => [["shipments"], ["sales-orders"]]);

export const lettersOfCreditApi: LettersOfCreditApi = switchable({ mock: lcMock, http: lcHttp });
