/** Payment terms (SET-10): interface, http + mock adapters; hooks in `./hooks`, term maths in `./logic`. */
import { byMode } from "@/lib/api/setup/adapter";
import { paymentTermsHttp } from "./http";
import { paymentTermsMock } from "./mock";

export type * from "./api";
export * from "./logic";
export { paymentTermsHttp, paymentTermsMock };
export const paymentTermsApi = byMode({ mock: paymentTermsMock, http: paymentTermsHttp });
