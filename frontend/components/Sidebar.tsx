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

export default function Sidebar() {
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [user, setUser] = useState<ReturnType<typeof getUser>>(null);

  useEffect(() => {
    setMounted(true);
    setUser(getUser());
  }, []);

  const handleLogout = async () => {
    await logout();
    clearUser();
    setIsOpen(false);
    window.location.href = "/login";
  };

  const onClose = () => setIsOpen(false);

  useEffect(() => {
    // Prevent body scroll when sidebar is open
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  // Close sidebar on escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!mounted) return null;

  return (
    <>
      {/* Overlay */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 md:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Drawer */}
      <aside
        className={`
          fixed top-0 left-0 z-50 h-full w-64 bg-white dark:bg-gray-800 shadow-xl
          transform transition-transform duration-200 ease-out md:hidden
          ${isOpen ? "translate-x-0" : "-translate-x-full"}
        `}
        aria-label="Menu de navegação"
      >
        <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-gray-700">
          <span className="font-semibold text-slate-900 dark:text-white">Menu</span>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-gray-700 text-slate-500 dark:text-gray-400 transition-colors"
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
              className={`px-3 py-3 rounded-lg font-medium transition-colors ${
                pathname === item.href
                  ? "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300"
                  : "text-slate-700 hover:bg-slate-100 dark:text-gray-300 dark:hover:bg-gray-700"
              }`}
              onClick={onClose}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        {user && (
          <div className="border-t border-slate-200 dark:border-gray-700 p-4 mt-auto">
            <div className="mb-3">
              <p className="text-xs text-slate-500 dark:text-gray-400">Iniciado como</p>
              <p className="text-sm text-slate-900 dark:text-white truncate" title={user.email}>
                {user.email}
              </p>
            </div>
            <button
              onClick={handleLogout}
              className="w-full px-3 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-gray-300 dark:hover:bg-gray-700 transition-colors"
            >
              Sair
            </button>
          </div>
        )}
      </aside>
    </>
  );
}