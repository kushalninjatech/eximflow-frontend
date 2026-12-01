import type { Metadata } from "next";
import { RulePacksScreen } from "@/components/rule-packs/rule-packs-screen";

export const metadata: Metadata = { title: "Rule packs" };

export default function Page() {
  return <RulePacksScreen />;
}
