/**
 * Optimistic concurrency (backend app/core/http.py): every mutable record carries `version`, its ETag is
 * `W/"<version>"`, writes send it back as `If-Match`. 412 = someone else saved first (show ConflictDialog);
 * 428 = the write forgot the header (a bug: always pass `ifMatch`).
 */
export function etagFor(version: number): string {
  return `W/"${version}"`;
}

/** The If-Match value for a record you read: `api.patch(path, { ifMatch: etagOf(party), body })`. */
export function etagOf(record: { version: number }): string {
  return etagFor(record.version);
}

/** The version number in an ETag, or null if it isn't one of ours. */
export function versionOf(etag: string | null | undefined): number | null {
  const m = /^(?:W\/)?"(\d+)"$/.exec(etag ?? "");
  return m ? Number(m[1]) : null;
}
