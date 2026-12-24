import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const sans = IBM_Plex_Sans({ variable: "--font-plex-sans", subsets: ["latin"], weight: ["400", "500", "600"] });
const mono = IBM_Plex_Mono({ variable: "--font-plex-mono", subsets: ["latin"], weight: ["400"] });

export const metadata: Metadata = {
  title: "RAGSMITH",
  description: "RAG testing, diagnostics and optimization",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable} h-full antialiased`}>
      <body className="flex h-full flex-col font-sans">
        <header className="flex items-center justify-between bg-ink px-5 py-3">
          <Link href="/" className="text-base font-semibold tracking-tight text-white">
            Ragsmith
          </Link>
          <Link href="/how-it-works" className="text-white/70 hover:text-white">
            How it works
          </Link>
        </header>
        <main className="min-h-0 flex-1 overflow-auto">{children}</main>
      </body>
    </html>
  );
}
