import type { Metadata } from "next";
import { HowItWorks } from "@/components/how-it-works";

export const metadata: Metadata = { title: "How it works | RAGSMITH" };

export default function HowItWorksPage() {
  return <HowItWorks />;
}
