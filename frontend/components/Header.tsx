"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { logout } from "@/lib/api";
import { clearUser, getUser } from "@/lib/auth";
import { GlassPill } from "@/components/ui/GlassPill";

export default function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const [user] = useState<ReturnType<typeof getUser>>(() => getUser());
  const [mounted, setMounted] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const prevPathnameRef = useRef(pathname);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    setMounted(true);
  }, []);

  // Close mobile menu on route change (using ref to avoid effect)
  useEffect(() => {
    if (prevPathnameRef.current !== pathname) {
      setIsOpen(false);
      prevPathnameRef.current = pathname;
    }
  }, [pathname]);

  // Progressive scroll blur detection
  useEffect(() => {
    const handleScroll = () => {
      const scrolled = window.scrollY > 12 || isOpen;
      setIsScrolled(scrolled);
    };

    // Initial check
    handleScroll();

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [isOpen]);

  // Re-check scroll when menu opens/closes
  const handleToggleMenu = useCallback(() => {
    setIsOpen((prev) => !prev);
  }, []);

  const handleLogout = async () => {
    await logout();
    clearUser();
    router.push("/login");
  };

  const handleNavClick = () => {
    setIsOpen(false);
  };

  const navLinks = [
    { href: "/", label: "Registar" },
    { href: "/dashboard", label: "Dashboard" },
    { href: "/rendimentos", label: "Rendimentos" },
    { href: "/contas", label: "Contas" },
    { href: "/despesas-fixas", label: "Despesas Fixas" },
    { href: "/orcamentos", label: "Orçamentos" },
  ];

  return (
    <>
      {/* Header - 100% transparent, no box, no blur, no border — pills float directly on page canvas */}
      <header className="sticky top-0 z-[var(--z-header)]">
        {/* Progressive scroll blur + translucent vignette layer */}
        <div
          className={`
            pointer-events-none absolute inset-x-0 top-0 -z-10
            transition-all duration-300 ease-out
            max-md:h-20 max-md:-bottom-0
            md:h-auto md:-bottom-6
            ${isScrolled ? "opacity-100" : "opacity-0"}
            ${isOpen ? "max-md:h-full max-md:-bottom-6" : ""}
          `}
          style={{
            background: "linear-gradient(to bottom, rgba(6, 8, 10, 0.25) 0%, rgba(6, 8, 10, 0.1) 60%, transparent 100%)",
            backdropFilter: "blur(16px) saturate(180%) brightness(0.92)",
            WebkitBackdropFilter: "blur(16px) saturate(180%) brightness(0.92)",
            maskImage: isOpen
              ? "linear-gradient(to bottom, black 0%, black 60%, transparent 100%)"
              : "linear-gradient(to bottom, black 0%, black 45%, transparent 100%)",
            WebkitMaskImage: isOpen
              ? "linear-gradient(to bottom, black 0%, black 60%, transparent 100%)"
              : "linear-gradient(to bottom, black 0%, black 45%, transparent 100%)",
          }}
          aria-hidden="true"
        />

        <div className="flex flex-wrap items-center justify-between gap-4 max-w-[1380px] mx-auto px-4 sm:px-8 pt-4 pb-4 md:pt-6 md:pb-8">
          {/* Logo / Title - Left */}
          <div className="flex items-center">
            <Link
              href="/"
              className="font-semibold text-white truncate hover:underline"
              aria-label="Monitor de Finanças - Início"
              style={{ textShadow: "0 1px 10px rgba(0, 0, 0, 0.85)" }}
            >
              Monitor de Finanças
            </Link>
          </div>

          {/* Mobile Hamburger Button - visible on mobile, toggles accordion */}
          <button
            onClick={(e) => {
              e.stopPropagation();
              handleToggleMenu();
            }}
            className="md:hidden p-3 rounded-full glass-pill min-w-[44px] min-h-[44px] flex items-center justify-center"
            aria-label={isOpen ? "Fechar menu" : "Abrir menu"}
            aria-expanded={isOpen}
            aria-controls="mobile-nav"
          >
            {isOpen ? (
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            ) : (
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            )}
          </button>

          {/* Collapsible Navigation Area - Mobile accordion (grid-rows), always visible on desktop */}
          <div
            id="mobile-nav"
            className={`
              w-full order-3 sm:order-none sm:w-auto
              grid transition-[grid-template-rows,opacity] duration-300 ease-out
              max-md:grid-rows-[0fr] max-md:opacity-0 max-md:overflow-hidden
              md:grid-rows-[1fr] md:opacity-100 md:overflow-visible md:block
              ${isOpen ? "max-md:grid-rows-[1fr] max-md:opacity-100" : ""}
            `}
            aria-hidden={!isOpen}
          >
            <div className="min-h-0 max-md:overflow-hidden md:overflow-visible flex flex-col sm:flex-row flex-wrap items-center justify-center gap-4 md:gap-4 py-2 md:py-0">
              {/* Navigation Links - Centered */}
              <nav className="flex flex-wrap items-center justify-center gap-4 w-full order-2 sm:order-none sm:w-auto" aria-label="Navegação principal">
                {navLinks.map((link) => (
                  <GlassPill
                    key={link.href}
                    href={link.href}
                    active={pathname === link.href}
                    className="text-sm font-medium !px-4 !py-2"
                    onClick={handleNavClick}
                  >
                    {link.label}
                  </GlassPill>
                ))}
              </nav>

              {/* User & Logout - Right */}
              {mounted && user && (
                <div className="flex items-center gap-4 w-full justify-center order-3 sm:order-none sm:w-auto">
                  <span
                    className="text-sm text-white/50 truncate max-w-[150px]"
                    title={user.email}
                    style={{ textShadow: "0 1px 10px rgba(0, 0, 0, 0.85)" }}
                  >
                    {user.email}
                  </span>
                  <GlassPill href="/perfil" className="text-sm font-medium !px-4 !py-2">
                    Perfil
                  </GlassPill>
                  <GlassPill onClick={handleLogout} className="text-sm font-medium !px-4 !py-2">
                    Sair
                  </GlassPill>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>
    </>
  );
}