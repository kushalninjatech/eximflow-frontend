import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { ListPageSkeleton } from "@/components/patterns";
import { VoiceNotesScreen } from "@/components/ai-assist/voice-notes/voice-notes-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("purser");
  return { title: t("voice.title") };
}

export default function Page() {
  return (
    <Suspense fallback={<ListPageSkeleton />}>
      <VoiceNotesScreen />
    </Suspense>
  );
}
