"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Toaster } from "sonner";
import dynamic from "next/dynamic";
import { useState, useEffect, Suspense, useRef } from "react";
import Header from "@/components/Header";
import Sidebar from "@/components/Sidebar";
import { ReactNode } from "react";

// Dynamic import for ChatAssistant (lazy-loaded, no SSR)
const ChatAssistant = dynamic(() => import("@/components/ChatAssistant"), { ssr: false });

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
    if (prevPathRef.current !== pathname) {
      setSidebarOpen(false);
      prevPathRef.current = pathname;
    }
  }, [pathname]);

  const handleOpen = () => setSidebarOpen(true);
  const handleClose = () => setSidebarOpen(false);
  const handleToggle = () => setSidebarOpen((prev) => !prev);

  return (
    <>
      {!isPublic && <Header onMenuClick={handleToggle} sidebarOpen={sidebarOpen} />}
      {!isPublic && <Sidebar open={sidebarOpen} onClose={handleClose} />}
      <main id="main-content" className="mx-auto max-w-5xl space-y-6 px-4 py-6 pb-24">{children}</main>
      {!isPublic && <ChatAssistant />}
      {!isPublic && <Toaster richColors position="top-right" />}
    </>
  );
}

export default function Providers({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--color-base)]" />}>
      <ProvidersInner children={children} />
    </Suspense>
  );
}