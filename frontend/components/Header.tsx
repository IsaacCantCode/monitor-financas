"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logout } from "@/lib/api";
import { clearUser, getUser } from "@/lib/auth";

interface HeaderProps {
  onMenuClick: () => void;
}

export default function Header({ onMenuClick }: HeaderProps) {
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
      <header className="sticky top-0 z-50 bg-white border-b border-slate-200 dark:bg-gray-800 dark:border-gray-700">
        <div className="flex items-center justify-between px-4 h-14 mx-auto max-w-5xl">
          {/* Logo / Title */}
          <Link
            href="/"
            className="font-semibold text-slate-900 dark:text-white truncate hover:underline"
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
                className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                  pathname === link.href
                    ? "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300"
                    : "text-slate-700 hover:bg-slate-100 dark:text-gray-300 dark:hover:bg-gray-700"
                }`}
              >
                {link.label}
              </Link>
            ))}
            {mounted && user && (
              <div className="flex items-center gap-3 ml-2">
                <span className="text-sm text-slate-600 dark:text-gray-400 truncate max-w-[150px]" title={user.email}>
                  {user.email}
                </span>
                <button
                  onClick={handleLogout}
                  className="px-3 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-gray-300 dark:hover:bg-gray-700 transition-colors"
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
            className="md:hidden p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-gray-700 text-slate-700 dark:text-gray-300 transition-colors"
            aria-label="Abrir menu"
            aria-expanded={false}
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