import Link from "next/link";
import { getShellT } from "@/components/shell/i18n-server";
import { LogoMark, Wordmark } from "@/components/shell/logo";

/** ST-01 outside the shell (sign-in pages, share links): branded, with a way back. */
export default async function NotFound() {
  const t = await getShellT();
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-canvas px-6 text-center">
      <Link href="/" aria-label={t("brand.home")} className="flex items-center gap-2">
        <LogoMark id="nf" />
        <Wordmark />
      </Link>
      <div className="flex flex-col items-center gap-2">
        <p className="m-0 text-[12px] font-medium uppercase tracking-[0.06em] text-ink-4">{t("states.notFound.eyebrow")}</p>
        <h1 className="m-0 text-[22px] font-semibold tracking-[-0.015em]">{t("states.notFound.title")}</h1>
        <p className="m-0 max-w-sm text-[14px] text-ink-3">{t("states.notFound.body")}</p>
      </div>
      <Link href="/" className="press inline-flex h-10 items-center rounded-[9px] bg-ink px-4 text-[13.5px] font-medium text-white hover:bg-navy hover:text-white">
        {t("states.backHome")}
      </Link>
    </main>
  );
}
