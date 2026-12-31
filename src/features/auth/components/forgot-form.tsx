"use client";

import { useState } from "react";
import { MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { customerResetPhoneDigits } from "@/lib/auth/phone-identity";
import { requestPasswordReset } from "../password-reset";
import { CONTACT_SCREEN_COPY as COPY } from "../contact-screen-copy";

/** Passo 1 da recuperação: informar o telefone com DDD e receber o link no WhatsApp. */
export function ForgotForm() {
  const [phone, setPhone] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSend(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!customerResetPhoneDigits(phone)) {
      setError(COPY.resetPhoneInvalid);
      return;
    }
    setLoading(true);
    try {
      const res = await requestPasswordReset(phone);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setSent(true);
    } catch {
      setError(COPY.failed);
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
            <p className="mt-0.5">{COPY.resetSent}</p>
            <p className="mt-2">{COPY.resetNoArrival}</p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={() => setSent(false)}>
          {COPY.resetAgain}
        </Button>
      </div>
    );
  }

  return (
    <form
      onSubmit={onSend}
      noValidate
      className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-7 shadow-lg"
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="recuperar-id">{COPY.resetLabel}</Label>
        <Input
          id="recuperar-id"
          name="phone"
          type="tel"
          inputMode="tel"
          value={phone}
          onChange={(e) => {
            setPhone(e.target.value);
            if (error) setError(null);
          }}
          placeholder="(11) 91234-5678"
          autoComplete="tel"
          aria-invalid={!!error}
          error={!!error}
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
