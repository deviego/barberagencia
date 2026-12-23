"use client";

import { useState } from "react";
import { MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { requestAdminPasswordReset } from "../admin-password-reset";

export function AdminForgotForm() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSend(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await requestAdminPasswordReset(email);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setSent(true);
    } catch {
      setError("Não deu certo agora. Tente de novo.");
    } finally {
      setLoading(false);
    }
  }

  if (sent) {
    return (
      <div className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-7 shadow-lg">
        <div className="flex items-start gap-2.5 rounded-md border border-accent bg-accent-wash px-3.5 py-3">
          <MessageCircle size={18} className="mt-0.5 shrink-0 text-accent" />
          <div className="text-caption text-text-2">
            <p className="font-semibold text-text">Pedido recebido</p>
            <p className="mt-0.5">
              Se esse e-mail for de um acesso da barbearia, o link chega em alguns minutos no WhatsApp
              conectado da barbearia ou, se ele não estiver conectado, no próprio e-mail (confira o spam).
            </p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={() => setSent(false)}>
          Tentar outro e-mail
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={onSend} className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-7 shadow-lg">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="admin-recuperar-email">E-mail de acesso</Label>
        <Input
          id="admin-recuperar-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="voce@email.com"
          autoComplete="username"
          required
        />
      </div>
      {error && (
        <p role="alert" className="text-caption text-danger">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" loading={loading}>
        Enviar link
      </Button>
    </form>
  );
}
