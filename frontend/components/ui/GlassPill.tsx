"use client";

import Link from "next/link";
import { ReactNode } from "react";

type Props = {
  children: ReactNode;
  active?: boolean;
  onClick?: () => void;
  className?: string;
  href?: string;
};

export function GlassPill({ children, active = false, onClick, className = "", href }: Props) {
  const baseClass = `glass-pill inline-flex items-center justify-center px-5 py-2.5 rounded-full text-sm font-medium tracking-tight ${className}`;

  if (href) {
    return (
      <Link
        href={href}
        className={baseClass}
        data-active={active ? "true" : undefined}
      >
        {children}
      </Link>
    );
  }
  return (
    <button
      onClick={onClick}
      className={baseClass}
      data-active={active ? "true" : undefined}
    >
      {children}
    </button>
  );
}