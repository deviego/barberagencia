"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { saveAppointmentReminder } from "./actions";
import { REMINDER_LEAD_MINUTES, reminderLeadLabel, type ReminderLeadMin } from "./rules";

export function ReminderSettingsForm({
  available,
  enabled,
  leadMin,
  allowed,
}: {
  available: boolean;
  enabled: boolean;
  leadMin: ReminderLeadMin;
  allowed: boolean;
}) {
  const router = useRouter();
  const [on, setOn] = useState(enabled);
  const [lead, setLead] = useState<ReminderLeadMin>(leadMin);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  function save() {
    setError(null);
    startTransition(async () => {
      const res = await saveAppointmentReminder({ enabled: on, leadMin: lead });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setOk(true);
      router.refresh();
      setTimeout(() => setOk(false), 2000);
    });
  }

  if (!available) {
    return (
      <p className="text-caption text-text-muted">
        O lembrete de horário ainda não está neste banco. Aplique supabase/schema-72-sem-teste-avisos.sql.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3 border-t border-border-subtle pt-4">
      <div className="text-overline uppercase text-text-muted">Lembrete de horário</div>
      <p className="text-caption text-text-2">
        Avisa o cliente no WhatsApp da barbearia antes do horário confirmado. Começa ligado, 1 hora antes. Não usa o descadastro de campanha.
        {allowed ? "" : " No plano Personal este aviso não entra."}
      </p>
      <div className="flex items-center justify-between gap-3">
        <Label>Enviar lembrete</Label>
        <Switch checked={on} disabled={!allowed} onChange={setOn} />
      </div>
      <div className="flex flex-wrap gap-2">
        {REMINDER_LEAD_MINUTES.map((minutes) => (
          <button
            key={minutes}
            type="button"
            disabled={!allowed}
            onClick={() => setLead(minutes)}
            className={`rounded-pill border px-3 py-1.5 text-caption ${
              lead === minutes ? "border-2 border-accent bg-accent-wash text-accent" : "border-border text-text-2"
            }`}
          >
            {reminderLeadLabel(minutes)}
          </button>
        ))}
      </div>
      {error && <p className="text-caption text-danger">{error}</p>}
      <div className="flex justify-end">
        <Button type="button" variant="outline" loading={pending} disabled={!allowed} onClick={save}>
          {ok ? (
            <>
              <Check size={16} /> Salvo
            </>
          ) : (
            "Salvar lembrete"
          )}
        </Button>
      </div>
    </div>
  );
}
