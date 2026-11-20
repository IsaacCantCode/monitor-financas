"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Toaster } from "sonner";
import { useState, useEffect, Suspense } from "react";
import ChatAssistant from "@/components/ChatAssistant";
import Header from "@/components/Header";
import Sidebar from "@/components/Sidebar";
import { ReactNode } from "react";

const PUBLIC_PATHS = ["/login", "/register"];

function ProvidersInner({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isPublic = PUBLIC_PATHS.some((p) => pathname.startsWith(p));

  // Shared sidebar state
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Close sidebar on navigation (route change)
  useEffect(() => {
    if (sidebarOpen) setSidebarOpen(false);
  }, [pathname, searchParams, sidebarOpen]);

  return (
    <>
      {!isPublic && <Header onMenuClick={() => setSidebarOpen(true)} />}
      {!isPublic && <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />}
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 pb-24">{children}</main>
      {!isPublic && <ChatAssistant />}
      {!isPublic && <Toaster richColors position="top-right" />}
    </>
  );
}

export default function Providers({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50" />}>
      <ProvidersInner children={children} />
    </Suspense>
  );
}