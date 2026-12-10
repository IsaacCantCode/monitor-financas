"use client";

import { usePathname } from "next/navigation";
import { Toaster } from "sonner";
import dynamic from "next/dynamic";
import { Suspense } from "react";
import Header from "@/components/Header";
import { ReactNode } from "react";
import { ThemeProvider } from "next-themes";

// Dynamic import for ChatAssistant (lazy-loaded, no SSR)
const ChatAssistant = dynamic(() => import("@/components/ChatAssistant"), { ssr: false });

const PUBLIC_PATHS = ["/login", "/register"];

function ProvidersInner({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isPublic = PUBLIC_PATHS.some((p) => pathname.startsWith(p));

  return (
    <>
      {!isPublic && <Header />}
      <main id="main-content" className="mx-auto max-w-5xl space-y-6 px-4 py-6 pb-24">
        {children}
      </main>
      {!isPublic && <ChatAssistant />}
      {!isPublic && <Toaster richColors position="top-right" />}
    </>
  );
}

export default function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false}>
      <Suspense fallback={<div className="min-h-screen bg-[var(--color-base)]" />}>
        <ProvidersInner>{children}</ProvidersInner>
      </Suspense>
    </ThemeProvider>
  );
}