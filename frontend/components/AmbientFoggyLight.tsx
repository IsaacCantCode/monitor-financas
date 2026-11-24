"use client";

import { useEffect, useRef, useState } from "react";

export default function AmbientFoggyLight() {
  const [mousePos, setMousePos] = useState<{ x: number; y: number } | null>(null);
  const rafRef = useRef<number | null>(null);
  const throttleRef = useRef<number>(0);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      const now = performance.now();
      // Throttle to ~30fps (33ms) to avoid excessive updates
      if (now - throttleRef.current < 33) return;
      throttleRef.current = now;

      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        setMousePos({ x: e.clientX, y: e.clientY });
      });
    };

    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  // Set CSS custom properties on documentElement (single element) instead of all .glass-card elements
  useEffect(() => {
    if (!mousePos) return;
    const root = document.documentElement;
    root.style.setProperty("--mouse-x", `${mousePos.x}px`);
    root.style.setProperty("--mouse-y", `${mousePos.y}px`);
  }, [mousePos]);

  return (
    <div
      className="fixed inset-0 -z-10 pointer-events-none"
      aria-hidden="true"
    >
      <div
        className="absolute w-[650px] h-[650px] rounded-full blur-[120px] opacity-30 transition-opacity duration-700 pointer-events-none"
        style={{
          left: mousePos ? `${mousePos.x - 325}px` : "50%",
          top: mousePos ? `${mousePos.y - 325}px` : "50%",
          background: "radial-gradient(circle at center, oklch(0.65 0.18 155) 0%, oklch(0.55 0.15 255) 40%, oklch(0.5 0.12 200) 70%, transparent 100%)",
        }}
      />
      <div
        className="absolute w-[650px] h-[650px] rounded-full blur-[120px] opacity-20 transition-opacity duration-700 pointer-events-none"
        style={{
          left: mousePos ? `${mousePos.x - 325}px` : "50%",
          top: mousePos ? `${mousePos.y - 325}px` : "50%",
          background: "radial-gradient(circle at center, oklch(0.7 0.2 180) 0%, oklch(0.5 0.1 280) 50%, transparent 100%)",
        }}
      />
    </div>
  );
}