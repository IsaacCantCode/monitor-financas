"use client";

import { useEffect, useState } from "react";
import CategoryChart from "@/components/CategoryChart";
import Suggestions from "@/components/Suggestions";
import { obterResumo, Summary } from "@/lib/api";

export default function DashboardPage() {
  const [resumo, setResumo] = useState<Summary | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    obterResumo()
      .then(setResumo)
      .catch((err) => setErro(err instanceof Error ? err.message : "Erro ao carregar o resumo."));
  }, []);

  if (erro) return <p className="text-sm text-red-600">{erro}</p>;
  if (!resumo) return <p className="text-sm text-slate-500">A carregar...</p>;

  return (
    <>
      <h1 className="text-xl font-semibold">Últimos 30 dias</h1>
      <CategoryChart totais={resumo.totais_por_categoria} />
      <Suggestions sugestoes={resumo.sugestoes} />
    </>
  );
}
