/** Company registrations (SET-03, ONB-01): interface, http + mock adapters; hooks in `./hooks`, logic in `./logic`. */
import { byMode } from "@/lib/api/setup/adapter";
import { registrationsHttp } from "./http";
import { registrationsMock } from "./mock";

export type * from "./api";
export * from "./logic";
export { REGISTRATION_TYPES } from "./fixtures";
export { registrationsHttp, registrationsMock };
export const registrationsApi = byMode({ mock: registrationsMock, http: registrationsHttp });
