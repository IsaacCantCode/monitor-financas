"use client";

import { useState, FormEvent } from "react";
import { GlassButton } from "@/components/ui";
import { updatePassword } from "@/lib/api";

export default function PerfilPage() {
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!oldPassword) {
      setError("A password atual é obrigatória.");
      return;
    }
    if (!newPassword) {
      setError("A nova password é obrigatória.");
      return;
    }
    if (newPassword.length < 8) {
      setError("A nova password deve ter pelo menos 8 caracteres.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("As passwords não coincidem.");
      return;
    }

    setLoading(true);
    try {
      await updatePassword({ old_password: oldPassword, new_password: newPassword });
      setSuccess("Password alterada com sucesso!");
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao alterar password.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="max-w-xl mx-auto px-4 py-8 sm:py-12">
      <h1 className="text-3xl font-semibold text-white mb-8 tracking-tight">Perfil</h1>

      <section className="glass-card glass-neutral p-6 sm:p-8 space-y-6">
        <h2 className="text-xl font-medium text-white">Alterar Password</h2>

        {error && (
          <div className="p-4 rounded-[var(--radius-md)] bg-red-500/10 border border-red-500/30 text-red-300 text-sm" role="alert">
            {error}
          </div>
        )}

        {success && (
          <div className="p-4 rounded-[var(--radius-md)] bg-green-500/10 border border-green-500/30 text-green-300 text-sm" role="status">
            {success}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label htmlFor="old_password" className="block text-sm font-medium text-white/60 mb-1.5">
              Password atual *
            </label>
            <input
              id="old_password"
              type="password"
              value={oldPassword}
              onChange={(e) => setOldPassword(e.target.value)}
              required
              autoComplete="current-password"
              className="glass-input w-full px-4 py-3"
              disabled={loading}
            />
          </div>

          <div>
            <label htmlFor="new_password" className="block text-sm font-medium text-white/60 mb-1.5">
              Nova password *
            </label>
            <input
              id="new_password"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              minLength={8}
              autoComplete="new-password"
              className="glass-input w-full px-4 py-3"
              disabled={loading}
            />
            <p className="mt-1 text-xs text-white/40">Mínimo 8 caracteres</p>
          </div>

          <div>
            <label htmlFor="confirm_password" className="block text-sm font-medium text-white/60 mb-1.5">
              Confirmar nova password *
            </label>
            <input
              id="confirm_password"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              autoComplete="new-password"
              className="glass-input w-full px-4 py-3"
              disabled={loading}
            />
          </div>

          <GlassButton type="submit" disabled={loading} className="liquid-control w-full mt-2">
            {loading ? "A alterar..." : "Alterar password"}
          </GlassButton>
        </form>
      </section>
    </main>
  );
}