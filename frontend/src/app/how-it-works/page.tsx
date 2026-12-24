import type { Metadata } from "next";
import { HowItWorks } from "@/components/how-it-works";
import { Logo } from "@/components/logo";

export const metadata: Metadata = { title: "How it works | RAGSMITH" };

export default function HowItWorksPage() {
  return (
    <>
      <header className="border-b border-line px-8 py-4">
        <Logo />
      </header>
      <HowItWorks />
    </>
  );
}
