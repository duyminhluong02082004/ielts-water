import type { Metadata } from "next";
import { Suspense } from "react";
import { Be_Vietnam_Pro, Geist_Mono } from "next/font/google";
import "./globals.css";
import { AccountProvider } from "../components/auth/AccountProvider";
import { HideWhileGated, PlacementGate } from "../components/placement/PlacementGate";
import { AiTutorWidget } from "../components/tutor/AiTutorWidget";
import { PagePreloader } from "../components/layout/PagePreloader";
import { VocabularySync } from "../components/vocabulary/VocabularySync";

const beVietnamPro = Be_Vietnam_Pro({
  variable: "--font-be-vietnam-pro",
  subsets: ["latin", "latin-ext", "vietnamese"],
  weight: ["300", "400", "500", "600", "700", "800", "900"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "IELTS Water — Teacher-powered IELTS Reading",
  description:
    "Practice IELTS Reading with teacher-verified explanations, evidence, and vocabulary support.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="vi"
      className={`${beVietnamPro.variable} ${geistMono.variable} h-full antialiased`}
    >
      {/* ACC-01: the signed-in account is read once here and shared, so
          the header and every page agree about who is signed in and only
          one /auth/me request is made per page load. */}
      <body className="min-h-full flex flex-col">
        {/* The water preloader: on first load and on every page change. */}
        <PagePreloader />
        <AccountProvider>
          {/* PLAN-01b: learners owe the entry test once; everything but account pages waits for it. */}
          <PlacementGate>{children}</PlacementGate>
          {/* VOC-04: saved words follow the account across devices. */}
          <VocabularySync />
          {/* AI-04: the IELTS AI Tutor mascot, on every page except timed work. */}
          {/* RD-TUT-01: the widget reads the query (Practice vs Exam), so it needs its own Suspense boundary. */}
          <Suspense fallback={null}>
            <HideWhileGated>
              <AiTutorWidget />
            </HideWhileGated>
          </Suspense>
        </AccountProvider>
      </body>
    </html>
  );
}
