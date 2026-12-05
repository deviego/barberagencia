"use client";

import { useState, useTransition } from "react";
import { Switch } from "@/components/ui/switch";
import { ConfirmModal } from "@/components/ui/modal";
import { setAutoAcceptAppointments } from "@/features/admin/actions";

/** Liga/desliga o aceite automático das solicitações de agendamento. */
export function AutoAcceptToggle({ enabled }: { enabled: boolean }) {
  const [on, setOn] = useState(enabled);
  const [askOn, setAskOn] = useState(false);
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);

  function requestToggle(next: boolean) {
    setMsg(null);
    if (next) {
      setAskOn(true);
      return;
    }
    apply(false);
  }

  function apply(next: boolean) {
    startTransition(async () => {
      const res = await setAutoAcceptAppointments(next);
      if (!res.ok) {
        setMsg(res.error ?? "Não foi possível salvar.");
        return;
      }
      setOn(next);
      setMsg(next ? "Aceite automático ligado." : "Aceite automático desligado.");
    });
  }

  return (
    <>
      <div className="flex items-center justify-between gap-4 rounded-lg border border-border bg-surface p-4">
        <div className="min-w-0">
          <div className="text-body font-semibold text-text">Aceite automático de agendamentos</div>
          <p className="m-0 text-caption text-text-muted">
            {msg ??
              (on
                ? "Ligada: novas solicitações entram já confirmadas, sem o timer de 10 minutos."
                : "Desligada: você confirma cada solicitação em até 10 minutos.")}
          </p>
        </div>
        <Switch checked={on} onChange={requestToggle} disabled={pending} />
      </div>

      <ConfirmModal
        open={askOn}
        onClose={() => setAskOn(false)}
        title="Ativar aceite automático?"
        message="A partir de agora, todas as solicitações e agendamentos que chegarem serão aceitos automaticamente, sem você precisar confirmar. O timer de 10 minutos deixa de valer enquanto esta opção estiver ligada. Você pode desligar a qualquer momento."
        confirmLabel="Ativar aceite automático"
        cancelLabel="Cancelar"
        onConfirm={() => apply(true)}
      />
    </>
  );
}
