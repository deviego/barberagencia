"use client";

import { useState } from "react";
import { BulkForm } from "@/features/disparos/components/bulk-form";
import { ReminderForm } from "@/features/disparos/components/reminder-form";
import type { DisparoAppointmentOption, DisparoClientOption } from "@/features/disparos/types";

/** As duas ferramentas, só com o pacote ativo. */
export function DisparosTools({
  appointments,
  clients,
  clientsTruncated,
}: {
  appointments: DisparoAppointmentOption[];
  clients: DisparoClientOption[];
  clientsTruncated: boolean;
}) {
  const [tab, setTab] = useState<"lembrete" | "massa">("lembrete");
  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-1 rounded-lg border border-border bg-surface p-1" role="tablist" aria-label="Tipo de disparo">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "lembrete"}
          onClick={() => setTab("lembrete")}
          className={`flex-1 rounded-md px-3 py-2 text-body ${tab === "lembrete" ? "bg-accent-wash font-bold text-accent" : "text-text-2"}`}
        >
          Disparo de Lembrete
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "massa"}
          onClick={() => setTab("massa")}
          className={`flex-1 rounded-md px-3 py-2 text-body ${tab === "massa" ? "bg-accent-wash font-bold text-accent" : "text-text-2"}`}
        >
          Disparo em Massa
        </button>
      </div>
      {tab === "lembrete" ? (
        <ReminderForm appointments={appointments} clients={clients} clientsTruncated={clientsTruncated} />
      ) : (
        <BulkForm clients={clients} clientsTruncated={clientsTruncated} />
      )}
    </div>
  );
}
