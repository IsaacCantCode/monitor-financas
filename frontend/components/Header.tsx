"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logout } from "@/lib/api";
import { clearUser, getUser } from "@/lib/auth";

interface HeaderProps {
  onMenuClick: () => void;
  sidebarOpen: boolean;
}

export default function Header({ onMenuClick, sidebarOpen }: HeaderProps) {
  const pathname = usePathname();
  const [user, setUser] = useState<ReturnType<typeof getUser>>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    setUser(getUser());
  }, []);

  const handleLogout = async () => {
    await logout();
    clearUser();
    window.location.href = "/login";
  };

  const navLinks = [
    { href: "/", label: "Registar" },
    { href: "/dashboard", label: "Dashboard" },
    { href: "/rendimentos", label: "Rendimentos" },
    { href: "/contas", label: "Contas" },
    { href: "/despesas-fixas", label: "Despesas Fixas" },
  ];

  return (
    <>
      {/* Header - z-50 to stay above overlay (z-40) */}
      <header className="sticky top-0 z-[var(--z-header)] bg-[var(--color-surface)] border-b border-[var(--border-hairline)]">
        <div className="flex items-center justify-between px-4 h-14 mx-auto max-w-5xl">
          {/* Logo / Title */}
          <Link
            href="/"
            className="font-semibold text-[var(--color-text-primary)] truncate hover:underline"
            aria-label="Monitor de Finanças - Início"
          >
            Monitor de Finanças
          </Link>

          {/* Desktop Navigation + User Menu */}
          <nav className="hidden md:flex items-center gap-1" aria-label="Navegação principal">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={`px-3 py-2 rounded-[var(--radius-md)] text-sm font-medium transition-colors ${
                  pathname === link.href
                    ? "bg-[var(--color-accent-muted)] text-[var(--color-accent)]"
                    : "text-[var(--color-text-secondary)] hover:bg-[var(--border-hover)]"
                }`}
              >
                {link.label}
              </Link>
            ))}
            {mounted && user && (
              <div className="flex items-center gap-3 ml-2">
                <span className="text-sm text-[var(--color-text-tertiary)] truncate max-w-[150px]" title={user.email}>
                  {user.email}
                </span>
                <button
                  onClick={handleLogout}
                  className="px-3 py-2 rounded-[var(--radius-md)] text-sm font-medium text-[var(--color-text-secondary)] hover:bg-[var(--border-hover)] transition-colors"
                >
                  Sair
                </button>
              </div>
            )}
          </nav>

          {/* Mobile Hamburger Button */}
          <button
            onClick={(e) => {
              e.stopPropagation();
              onMenuClick();
            }}
            className="md:hidden p-3 rounded-[var(--radius-md)] hover:bg-[var(--border-hover)] text-[var(--color-text-secondary)] transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
            aria-label={sidebarOpen ? "Fechar menu" : "Abrir menu"}
            aria-expanded={sidebarOpen}
            aria-controls="mobile-sidebar"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
        </div>
      </header>
    </>
  );
}