"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logout } from "@/lib/api";
import { clearUser, getUser } from "@/lib/auth";

const navItems = [
  { href: "/", label: "Registar" },
  { href: "/dashboard", label: "Dashboard" },
  { href: "/rendimentos", label: "Rendimentos" },
  { href: "/contas", label: "Contas" },
  { href: "/despesas-fixas", label: "Despesas Fixas" },
] as const;

interface SidebarProps {
  open: boolean;
  onClose: () => void;
}

export default function Sidebar({ open, onClose }: SidebarProps) {
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  const [user, setUser] = useState<ReturnType<typeof getUser>>(null);

  useEffect(() => {
    setMounted(true);
    setUser(getUser());
  }, []);

  // Prevent body scroll when sidebar is open
  useEffect(() => {
    if (open) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  // Close sidebar on escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) {
        onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!mounted) return null;

  // Always render overlay + drawer; animate with translate-x
  // Overlay: opacity-0 pointer-events-none when closed
  // Drawer: translate-x-0 when open, -translate-x-full when closed

  return (
    <>
      {/* Overlay - always rendered, opacity controlled */}
      <div
        className={`fixed inset-0 z-[var(--z-overlay)] bg-black/40 md:hidden transition-opacity duration-[var(--duration-normal)] ease-[var(--ease-out)] ${
          open ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        }`}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer - always rendered, transform controlled */}
      <aside
        className={`
          fixed top-0 left-0 z-[var(--z-drawer)] h-full w-64 bg-[var(--color-surface)] shadow-[var(--shadow-xl)]
          transform transition-transform duration-[var(--duration-normal)] ease-[var(--ease-out)] md:hidden
          ${open ? "translate-x-0" : "-translate-x-full"}
        `}
        aria-label="Menu de navegação"
        role="dialog"
        aria-modal={open}
      >
        <div className="flex items-center justify-between p-4 border-b border-[var(--border-hairline)]">
          <span className="font-semibold text-[var(--color-text-primary)]">Menu</span>
          <button
            onClick={onClose}
            className="p-3 rounded-[var(--radius-md)] hover:bg-[var(--border-hover)] text-[var(--color-text-tertiary)] transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
            aria-label="Fechar menu"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <nav className="flex flex-col p-2">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`px-3 py-3 rounded-[var(--radius-md)] font-medium transition-colors ${
                pathname === item.href
                  ? "bg-[var(--color-accent-muted)] text-[var(--color-accent)]"
                  : "text-[var(--color-text-secondary)] hover:bg-[var(--border-hover)]"
              }`}
              onClick={onClose}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        {user && (
          <div className="border-t border-[var(--border-hairline)] p-4 mt-auto">
            <div className="mb-3">
              <p className="text-xs text-[var(--color-text-tertiary)]">Iniciado como</p>
              <p className="text-sm text-[var(--color-text-primary)] truncate" title={user.email}>
                {user.email}
              </p>
            </div>
            <button
              onClick={async () => {
                await logout();
                clearUser();
                onClose();
                window.location.href = "/login";
              }}
              className="w-full px-3 py-2 rounded-[var(--radius-md)] text-sm font-medium text-[var(--color-text-secondary)] hover:bg-[var(--border-hover)] transition-colors"
            >
              Sair
            </button>
          </div>
        )}
      </aside>
    </>
  );
}