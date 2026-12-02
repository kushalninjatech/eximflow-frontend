import { api } from "@/lib/api/core/typed";
import type { MembersApi } from "./api";

export const membersHttp: MembersApi = {
  list: () => api.get("/workspace/members"),
  update: (id, body) => api.patch("/workspace/members/{member_id}", { path: { member_id: id }, body }),
  remove: async (id) => {
    await api.delete("/workspace/members/{member_id}", { path: { member_id: id } });
  },
  invitations: (query) => api.get("/workspace/invitations", { query }),
  invite: (body, opts) => api.post("/workspace/invitations", { body, idempotencyKey: opts?.idempotencyKey }),
  revoke: (id) => api.delete("/workspace/invitations/{invitation_id}", { path: { invitation_id: id } }),
};
