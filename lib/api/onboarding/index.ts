import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, apiBaseUrl, mockLatencyMs, mockResponse, pickAdapter, request, type Problem } from "@/lib/api/core";
import { getAccessToken, getTenantId } from "@/lib/auth/session";
import { CANNED_HEADERS, countDuplicates, parseCsv, proposeMapping, targetsFor } from "./mapping";
import type { ChannelConnection, ChannelProvider, ImportKind, ImportProposal, ImportResult, LaneSuggestion } from "./types";

export type * from "./types";
export { validateMapping, mappingSummary } from "./mapping";

export interface OnboardingApi {
  connections(): Promise<ChannelConnection[]>;
  connect(provider: ChannelProvider): Promise<ChannelConnection>;
  uploadImport(file: File, kind: ImportKind): Promise<ImportProposal>;
  confirmMapping(id: string, mapping: Record<string, string | null>): Promise<ImportResult>;
  laneSuggestions(): Promise<LaneSuggestion[]>;
}

/** Multipart upload; `request()` only speaks JSON, so this one call builds its own fetch. */
async function uploadMultipart<T>(path: string, form: FormData): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json", "Idempotency-Key": crypto.randomUUID() };
  const token = await getAccessToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const tenant = getTenantId();
  if (tenant) headers["X-Tenant-Id"] = tenant;
  const res = await fetch(apiBaseUrl.replace(/\/$/, "") + path, { method: "POST", headers, body: form, credentials: "include" });
  if (!res.ok) {
    let problem: Problem = { title: res.statusText || "Upload failed", status: res.status };
    try {
      problem = { ...problem, ...((await res.json()) as Partial<Problem>) };
    } catch {
      // non-JSON error body
    }
    throw new ApiError(problem);
  }
  return (await res.json()) as T;
}

const http: OnboardingApi = {
  connections: async () => (await request<{ items: ChannelConnection[] }>("/integrations")).items,
  connect: (provider) => request(`/integrations/${provider}/connect`, { method: "POST" }),
  uploadImport: (file, kind) => {
    const form = new FormData();
    form.set("file", file);
    form.set("kind", kind);
    return uploadMultipart("/imports", form);
  },
  confirmMapping: (id, mapping) => request(`/imports/${encodeURIComponent(id)}/confirm-mapping`, { method: "POST", body: { mapping } }),
  laneSuggestions: async () => (await request<{ items: LaneSuggestion[] }>("/rule-packs", { query: { suggested: true } })).items,
};

/* ---------- mock ---------- */

const ACCOUNTS: Record<ChannelProvider, string> = {
  gmail: "ops@meridian.example",
  outlook: "ops@meridian.example",
  whatsapp: "+91 98200 00000",
  tally: "Tally Prime · Meridian FY 26-27",
};

/** Existing synthetic parties used for duplicate detection in mock mode. */
const EXISTING_PARTIES = ["Rhein Chemie Handel GmbH", "Busan Textile Co.", "Al Safa Foodstuff", "Savannah Auto Parts LLC", "Antwerp Polymers NV"];

const LANES: LaneSuggestion[] = [
  { id: "dg-eu", name: "DG chemicals → EU", documents: "DGD, SDS, IMDG checks", reason: "From 7 past shipments" },
  { id: "pharma-eu", name: "Pharma API → EU", documents: "COA, CoO, GDP declarations", reason: "From 4 past shipments" },
  { id: "textiles-kr", name: "Textiles → Korea", documents: "Preferential CoO (CEPA)", reason: "From 3 past shipments" },
  { id: "spices-gcc", name: "Spices → GCC", documents: "Phytosanitary, health cert", reason: "Suggested by destination" },
  { id: "engineering-us", name: "Engineering → USA", documents: "ISF data, packing declaration", reason: "Suggested by destination" },
  { id: "ceramics-sa", name: "Ceramics → Saudi", documents: "SABER certificate", reason: "Suggested by destination" },
];

let connected: Record<ChannelProvider, boolean> = { gmail: true, outlook: false, whatsapp: false, tally: false };
let proposals: Record<string, ImportProposal> = {};
let seq = 0;

export function resetOnboardingMock() {
  connected = { gmail: true, outlook: false, whatsapp: false, tally: false };
  proposals = {};
  seq = 0;
}

function connection(p: ChannelProvider): ChannelConnection {
  return { provider: p, status: connected[p] ? "connected" : "not_connected", account: connected[p] ? ACCOUNTS[p] : null };
}

async function readText(file: File): Promise<string> {
  if (typeof file.text === "function") return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

const mock: OnboardingApi = {
  connections: () => mockResponse((Object.keys(connected) as ChannelProvider[]).map(connection)),
  connect: (provider) => {
    connected = { ...connected, [provider]: true };
    return mockResponse(connection(provider), mockLatencyMs && 700);
  },
  uploadImport: async (file, kind) => {
    const isCsv = /\.csv$/i.test(file.name) || file.type === "text/csv";
    let headers: string[];
    let sample: string[];
    let rows: number;
    let duplicates: number;
    if (isCsv) {
      const parsed = parseCsv(await readText(file));
      if (parsed.headers.length === 0) {
        await mockResponse(null);
        throw new ApiError({ title: "Empty file", status: 422, detail: `${file.name} has no header row` });
      }
      headers = parsed.headers;
      sample = parsed.sample;
      rows = parsed.rows.length;
      duplicates = countDuplicates(parsed.rows, kind === "parties" ? EXISTING_PARTIES : []);
    } else {
      ({ headers, sample, rows, duplicates } = CANNED_HEADERS[kind]);
    }
    const id = `imp_${++seq}`;
    const proposal: ImportProposal = {
      id,
      kind,
      file_name: file.name,
      row_count: rows,
      duplicates,
      columns: proposeMapping(headers, kind, sample),
      targets: targetsFor(kind),
    };
    proposals[id] = proposal;
    return mockResponse(proposal, mockLatencyMs && 900);
  },
  confirmMapping: (id) => {
    const p = proposals[id];
    if (!p) throw new ApiError({ title: "Not found", status: 404, detail: "This import expired. Upload the file again." });
    return mockResponse({ id, kind: p.kind, imported: Math.max(0, p.row_count - p.duplicates), skipped_duplicates: p.duplicates });
  },
  laneSuggestions: () => mockResponse(LANES),
};

export const onboardingApi = pickAdapter({ mock, http });

export const onboardingKeys = {
  all: ["onboarding"] as const,
  connections: () => [...onboardingKeys.all, "connections"] as const,
  lanes: () => [...onboardingKeys.all, "lanes"] as const,
};

export function useConnections() {
  return useQuery({ queryKey: onboardingKeys.connections(), queryFn: onboardingApi.connections });
}

export function useConnect() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: onboardingApi.connect,
    onSuccess: () => qc.invalidateQueries({ queryKey: onboardingKeys.connections() }),
  });
}

export function useUploadImport() {
  return useMutation({ mutationFn: ({ file, kind }: { file: File; kind: ImportKind }) => onboardingApi.uploadImport(file, kind) });
}

export function useConfirmMapping() {
  return useMutation({
    mutationFn: ({ id, mapping }: { id: string; mapping: Record<string, string | null> }) => onboardingApi.confirmMapping(id, mapping),
  });
}

export function useLaneSuggestions() {
  return useQuery({ queryKey: onboardingKeys.lanes(), queryFn: onboardingApi.laneSuggestions, staleTime: Infinity });
}
