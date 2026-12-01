import { api } from "@/lib/api/core/typed";
import type { PaymentTermsApi } from "./api";

export const paymentTermsHttp: PaymentTermsApi = {
  list: (query) => api.get("/payment-terms", { query }),
  get: (id) => api.get("/payment-terms/{payment_term_id}", { path: { payment_term_id: id } }),
  create: (body, opts) => api.post("/payment-terms", { body, idempotencyKey: opts?.idempotencyKey }),
  update: (id, body, ifMatch) => api.patch("/payment-terms/{payment_term_id}", { path: { payment_term_id: id }, body, ifMatch }),
  archive: async (id, ifMatch) => {
    await api.delete("/payment-terms/{payment_term_id}", { path: { payment_term_id: id }, ifMatch });
  },
};
