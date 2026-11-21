"use client";

import { ReactNode } from "react";

type Props = {
  children: ReactNode;
  onClick?: () => void;
  className?: string;
  disabled?: boolean;
  type?: "button" | "submit" | "reset";
};

export function GlassButton({ children, onClick, className = "", disabled, type = "button" }: Props) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      type={type}
      className={`
        inline-flex items-center justify-center
        px-6 py-3 rounded-2xl
        text-sm font-medium tracking-tight text-white
        bg-gradient-to-b from-white/15 to-white/5
        backdrop-blur-md
        border border-white/20 border-t-white/30
        shadow-[inset_0_1px_1px_rgba(255,255,255,0.3),0_10px_20px_-10px_rgba(0,0,0,0.5)]
        transition-all duration-300 ease-out
        hover:scale-[1.02] hover:from-white/20 hover:to-white/10 hover:shadow-[inset_0_1px_1px_rgba(255,255,255,0.4),0_15px_25px_-10px_rgba(0,0,0,0.6)]
        disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none
        ${className}
      `}
    >
      {children}
    </button>
  );
}