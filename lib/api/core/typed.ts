/**
 * Typed client generated from the backend contract (`lib/api/schema.d.ts`, `pnpm api:types`).
 *
 *   const party = await api.get("/parties/{party_id}", { path: { party_id: id } });
 *   const page  = await api.get("/parties", { query: { q: "noor", limit: 50 } });
 *   await api.patch("/parties/{party_id}", { path: { party_id: id }, body: { notes }, ifMatch: etagOf(party) });
 *
 * Paths, path params, query, body and response types all come from openapi.json, so a contract change shows up
 * as a type error. Paths are written without the `/api/v1` prefix (it lives in the base URL).
 */
import type { components, paths } from "@/lib/api/schema";
import { send, type ApiResponse, type RequestOptions } from "./http";
import type { Query } from "./config";

type Prefix = "/api/v1";
type FullPath = keyof paths;
export type ApiPath = FullPath extends infer K ? (K extends `${Prefix}${infer R}` ? R : never) : never;
type Item<P extends ApiPath> = paths[`${Prefix}${P}`];

type Verb = "get" | "post" | "put" | "patch" | "delete";
type OpOf<P extends ApiPath, V extends Verb> = NonNullable<Item<P>[V]>;
/** Paths that support a verb. */
export type PathsFor<V extends Verb> = { [P in ApiPath]: Item<P>[V] extends { responses: unknown } ? P : never }[ApiPath];

export type PathParams<O> = O extends { parameters: { path: infer A } } ? A : undefined;
export type QueryParams<O> = O extends { parameters: { query?: infer Q } } ? ([NonNullable<Q>] extends [never] ? undefined : NonNullable<Q>) : undefined;
type BodyOf<O> = O extends { requestBody?: infer X } ? NonNullable<X> : never;
export type JsonBody<O> = [BodyOf<O>] extends [never] ? undefined : BodyOf<O> extends { content: { "application/json": infer B } } ? B : undefined;
type HasForm<O> = [BodyOf<O>] extends [never] ? false : BodyOf<O> extends { content: { "multipart/form-data": unknown } } ? true : false;

type Content<R> = R extends { content: { "application/json": infer J } } ? J : undefined;
export type ResponseOf<O> = O extends { responses: infer R }
  ? 200 extends keyof R
    ? Content<R[200]>
    : 201 extends keyof R
      ? Content<R[201]>
      : 202 extends keyof R
        ? Content<R[202]>
        : undefined
  : never;

export type Extra = Pick<RequestOptions, "signal" | "idempotencyKey" | "ifMatch">;
export type Init<O> = Extra &
  (PathParams<O> extends undefined ? { path?: undefined } : { path: PathParams<O> }) &
  (QueryParams<O> extends undefined ? { query?: undefined } : { query?: QueryParams<O> }) &
  (HasForm<O> extends true ? { form: FormData; body?: undefined } : JsonBody<O> extends undefined ? { body?: undefined } : { body: JsonBody<O> });

export type Args<O> = PathParams<O> extends undefined ? (HasForm<O> extends true ? [init: Init<O>] : JsonBody<O> extends undefined ? [init?: Init<O>] : [init: Init<O>]) : [init: Init<O>];

/** `/parties/{party_id}` + {party_id: "x"} → `/parties/x` (each value URL-encoded). */
export function fillPath(template: string, params?: Record<string, unknown>): string {
  return template.replace(/\{([^}]+)\}/g, (_, name: string) => {
    const v = params?.[name];
    if (v === undefined || v === null) throw new Error(`Missing path parameter "${name}" for ${template}`);
    return encodeURIComponent(String(v));
  });
}

function call<T>(method: Uppercase<Verb>, path: string, init?: { path?: unknown; query?: unknown; body?: unknown; form?: FormData } & Extra): Promise<ApiResponse<T>> {
  return send<T>(fillPath(path, init?.path as Record<string, unknown> | undefined), {
    method,
    query: init?.query as Query | undefined,
    body: init?.body,
    form: init?.form,
    signal: init?.signal,
    idempotencyKey: init?.idempotencyKey,
    ifMatch: init?.ifMatch,
  });
}

async function data<T>(p: Promise<ApiResponse<T>>): Promise<T> {
  return (await p).data;
}

export const api = {
  get: <P extends PathsFor<"get">>(path: P, ...[init]: Args<OpOf<P, "get">>) => data(call<ResponseOf<OpOf<P, "get">>>("GET", path, init)),
  post: <P extends PathsFor<"post">>(path: P, ...[init]: Args<OpOf<P, "post">>) => data(call<ResponseOf<OpOf<P, "post">>>("POST", path, init)),
  put: <P extends PathsFor<"put">>(path: P, ...[init]: Args<OpOf<P, "put">>) => data(call<ResponseOf<OpOf<P, "put">>>("PUT", path, init)),
  patch: <P extends PathsFor<"patch">>(path: P, ...[init]: Args<OpOf<P, "patch">>) => data(call<ResponseOf<OpOf<P, "patch">>>("PATCH", path, init)),
  delete: <P extends PathsFor<"delete">>(path: P, ...[init]: Args<OpOf<P, "delete">>) => data(call<ResponseOf<OpOf<P, "delete">>>("DELETE", path, init)),
  /** GET with the response envelope (status, ETag header) when you need more than the body. */
  getWithMeta: <P extends PathsFor<"get">>(path: P, ...[init]: Args<OpOf<P, "get">>) => call<ResponseOf<OpOf<P, "get">>>("GET", path, init),
};

/** A schema from the contract: `Schema<"PartyRead">`. Prefer these over hand-written types. */
export type Schema<K extends keyof components["schemas"]> = components["schemas"][K];
/** Query parameters of an endpoint: `QueryOf<"/parties", "get">`. */
export type QueryOf<P extends ApiPath, V extends Verb = "get"> = NonNullable<QueryParams<OpOf<P, V>>>;
/** Response body of an endpoint: `ResponseBody<"/parties/{party_id}">`. */
export type ResponseBody<P extends ApiPath, V extends Verb = "get"> = ResponseOf<OpOf<P, V>>;
/** JSON request body of an endpoint: `RequestBody<"/parties", "post">`. */
export type RequestBody<P extends ApiPath, V extends Verb> = NonNullable<JsonBody<OpOf<P, V>>>;
