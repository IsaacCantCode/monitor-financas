"use client";

import { useEffect, useState } from "react";
import { ActiveAlert, obterAlertasAtivos } from "@/lib/api";

interface AlertBannerProps {
  alerts?: ActiveAlert[];
  onDismiss?: () => void;
}

export default function AlertBanner({ alerts: alertsProp, onDismiss }: AlertBannerProps) {
  const [alerts, setAlerts] = useState<ActiveAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [dismissed, setDismissed] = useState(false);

  // Se alerts vierem como prop, usar; senão buscar
  useEffect(() => {
    if (alertsProp) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setAlerts(alertsProp);
      setLoading(false);
      return;
    }

    // Carregar alertas ativos
    let cancelled = false;
    setLoading(true);
    obterAlertasAtivos()
      .then((data) => {
        if (!cancelled) {
          setAlerts(data);
          setDismissed(false);
        }
      })
      .catch(() => {
        if (!cancelled) setAlerts([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [alertsProp]);

  // Verificar se já foi dispensado nesta sessão
  useEffect(() => {
    if (typeof window !== "undefined") {
      const dismissedKey = "alerts_dismissed_session";
      const dismissed = sessionStorage.getItem(dismissedKey);
      if (dismissed) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setDismissed(true);
      }
    }
  }, []);

  if (loading || alerts.length === 0 || dismissed) {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    if (typeof window !== "undefined") {
      sessionStorage.setItem("alerts_dismissed_session", "true");
    }
    onDismiss?.();
  };

  // Separar por severity
  const exceededAlerts = alerts.filter((a) => a.pct_used >= 100);
  const warningAlerts = alerts.filter((a) => a.pct_used >= 80 && a.pct_used < 100);

  return (
    <div className="fixed top-0 left-0 right-0 z-50 px-4 py-3 pointer-events-none" role="alert" aria-live="polite">
      <div className="max-w-4xl mx-auto pointer-events-auto">
        {exceededAlerts.map((alert) => (
          <div
            key={`${alert.budget_id}-exceeded`}
            className="mb-2 glass-card border-l-4 border-[var(--color-negative)] p-4 flex items-start justify-between gap-4 animate-slide-down"
          >
            <div className="flex-1">
              <div className="flex items-center gap-2 text-sm font-medium text-[var(--color-negative)] mb-1">
                <span>✗</span>
                <span>Orçamento excedido</span>
              </div>
              <p className="text-white/90 text-sm">{alert.message}</p>
            </div>
            <button
              onClick={handleDismiss}
              className="text-white/50 hover:text-white text-xl leading-none px-2"
              aria-label="Fechar alerta"
            >
              ×
            </button>
          </div>
        ))}
        {warningAlerts.map((alert) => (
          <div
            key={`${alert.budget_id}-warning`}
            className="mb-2 glass-card border-l-4 border-[var(--color-warning)] p-4 flex items-start justify-between gap-4 animate-slide-down"
          >
            <div className="flex-1">
              <div className="flex items-center gap-2 text-sm font-medium text-[var(--color-warning)] mb-1">
                <span>⚠</span>
                <span>Atenção: orçamento próximo do limite</span>
              </div>
              <p className="text-white/90 text-sm">{alert.message}</p>
            </div>
            <button
              onClick={handleDismiss}
              className="text-white/50 hover:text-white text-xl leading-none px-2"
              aria-label="Fechar alerta"
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}