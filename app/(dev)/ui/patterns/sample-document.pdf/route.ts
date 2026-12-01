import { buildSamplePdf } from "@/components/patterns/documents/sample";

/** Synthetic received document for the pattern demos and mock mode (dev only). */
export function GET() {
  if (process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_DEV_CATALOGUE !== "1") return new Response(null, { status: 404 });
  return new Response(buildSamplePdf() as BodyInit, { headers: { "Content-Type": "application/pdf", "Cache-Control": "public, max-age=3600" } });
}
