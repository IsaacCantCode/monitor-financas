import type { Metadata } from "next";
import "./globals.css";
import Providers from "./Providers";
import AmbientFoggyLight from "@/components/AmbientFoggyLight";

export const metadata: Metadata = {
  title: "Monitor de Finanças",
  description: "Regista despesas por foto ou texto e acompanha os teus gastos.",
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-PT" suppressHydrationWarning>
      <body className="min-h-screen bg-[var(--color-base)] text-[var(--color-text-primary)]">
        <a href="#main-content" className="skip-link">
          Saltar para conteúdo principal
        </a>
        <AmbientFoggyLight />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}