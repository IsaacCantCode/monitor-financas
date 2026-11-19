"use client";

import { usePathname } from "next/navigation";
import { Toaster } from "sonner";
import ChatAssistant from "@/components/ChatAssistant";
import Header from "@/components/Header";
import Sidebar from "@/components/Sidebar";
import { ReactNode } from "react";

const PUBLIC_PATHS = ["/login", "/register"];

export default function Providers({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isPublic = PUBLIC_PATHS.some((p) => pathname.startsWith(p));

  return (
    <>
      {!isPublic && <Header />}
      {!isPublic && <Sidebar />}
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 pb-24">{children}</main>
      {!isPublic && <ChatAssistant />}
      {!isPublic && <Toaster richColors position="top-right" />}
    </>
  );
}