"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { confirmPasswordReset } from "../reset-confirm";

/** Passo intermediário da recuperação por WhatsApp: usa o código só ao tocar no botão. */
export function ConfirmResetForm({ tokenHash, area }: { tokenHash: string; area: "client" | "admin" }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(tokenHash ? null : "Link inválido.");
  const againHref = area === "admin" ? "/admin/recuperar-senha" : "/client/recuperar-senha";

  function onConfirm() {
    setError(null);
    startTransition(async () => {
      const res = await confirmPasswordReset(tokenHash, area);
      if (res && !res.ok) setError(res.error);
    });
  }

  return (
    <div className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-7 text-center shadow-lg">
      {error ? (
        <>
          <p className="text-body text-text-2">{error}</p>
          <Link href={againHref}>
            <Button className="w-full">Pedir novo link</Button>
          </Link>
        </>
      ) : (
        <Button size="lg" loading={pending} onClick={onConfirm}>
          Criar nova senha
        </Button>
      )}
    </div>
  );
}
