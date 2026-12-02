import { request } from "@/lib/api/core/http";
import type { SyncLogEntry, TallyApi, TallyMappings, TallyStatus } from "./api";

export const tallyHttp: TallyApi = {
  // MOCK: GET /integrations/tally not in openapi.json (TLY-01 is C7, API_PLAN §14)
  status: () => request<TallyStatus>("/integrations/tally"),
  // MOCK: GET /integrations/tally/mappings not in openapi.json
  mappings: () => request<TallyMappings>("/integrations/tally/mappings"),
  // MOCK: PUT /integrations/tally/mappings not in openapi.json
  saveMappings: (body, ifMatch) => request<TallyMappings>("/integrations/tally/mappings", { method: "PUT", body, ifMatch }),
  // MOCK: GET /integrations/tally/sync-log not in openapi.json
  syncLog: (query) => request<{ items: SyncLogEntry[]; next_cursor: string | null }>("/integrations/tally/sync-log", { query }),
  // MOCK: POST /integrations/tally/sync-log/{id}/retry not in openapi.json
  retry: (id) => request<SyncLogEntry>(`/integrations/tally/sync-log/${encodeURIComponent(id)}/retry`, { method: "POST" }),
  // MOCK: POST /integrations/tally/sync not in openapi.json (API_PLAN lists none; "Sync now" needs one)
  syncNow: () => request<TallyStatus>("/integrations/tally/sync", { method: "POST" }),
  // MOCK: POST /integrations/tally/bridge-keys not in openapi.json (pairs the bridge that calls /bridge/tally/register)
  createBridgeKey: () => request<{ key: string; expires_at: string }>("/integrations/tally/bridge-keys", { method: "POST" }),
};
