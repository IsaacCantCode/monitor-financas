"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Toaster } from "sonner";
import { useState, useEffect, Suspense, useRef } from "react";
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

  // Track previous pathname to only close on actual navigation
  const prevPathRef = useRef(pathname);

  // Close sidebar on navigation (route change) - only when pathname actually changes
  useEffect(() => {
    console.log('[SIDEBAR] route change effect', { pathname, prevPath: prevPathRef.current, sidebarOpen });
    if (prevPathRef.current !== pathname) {
      console.log('[SIDEBAR] pathname changed, closing drawer');
      setSidebarOpen(false);
      prevPathRef.current = pathname;
    }
  }, [pathname, sidebarOpen]);

  const handleOpen = () => {
    console.log('[SIDEBAR] OPEN');
    setSidebarOpen(true);
  };

  const handleClose = () => {
    console.log('[SIDEBAR] CLOSE');
    setSidebarOpen(false);
  };

  console.log('[SIDEBAR] Providers render', { sidebarOpen, pathname });

  return (
    <>
      {!isPublic && <Header onMenuClick={handleOpen} />}
      {!isPublic && <Sidebar open={sidebarOpen} onClose={handleClose} />}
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