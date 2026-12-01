import Link from "next/link";
import { LogoMark, Wordmark } from "@/components/shell/logo";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-canvas px-6 text-center">
      <Link href="/" aria-label="EximFlow home" className="flex items-center gap-2">
        <LogoMark id="nf" />
        <Wordmark />
      </Link>
      <h1 className="m-0 text-[22px] font-semibold tracking-[-0.02em]">This page doesn’t exist</h1>
      <p className="m-0 max-w-sm text-[14px] text-ink-3">The link may be old, or the record may have been removed.</p>
      <Link href="/" className="press inline-flex h-9 items-center rounded-[9px] bg-ink px-4 text-[13.5px] font-medium text-white hover:text-white">
        Back to Operations
      </Link>
    </main>
  );
}
