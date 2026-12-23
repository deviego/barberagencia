"use client";

import { useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { previewManualReminder, sendManualReminder } from "@/features/disparos/actions";
import type { DisparoAppointmentOption, DisparoClientOption } from "@/features/disparos/types";

type Preview = { name: string; phone: string; message: string; cooldown: boolean };

export function ReminderForm({
  appointments,
  clients,
  clientsTruncated,
}: {
  appointments: DisparoAppointmentOption[];
  clients: DisparoClientOption[];
  clientsTruncated: boolean;
}) {
  const [kind, setKind] = useState<"appointment" | "client">("appointment");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const needle = query.trim().toLowerCase();
  const appointmentRows = useMemo(
    () =>
      appointments.filter((row) =>
        !needle ? true : `${row.clientName} ${row.service} ${row.whenLabel}`.toLowerCase().includes(needle)
      ),
    [appointments, needle]
  );
  const clientRows = useMemo(
    () => clients.filter((row) => (!needle ? true : row.name.toLowerCase().includes(needle))),
    [clients, needle]
  );

  function pick(nextKind: "appointment" | "client", id: string) {
    setKind(nextKind);
    setSelected(id);
    setPreview(null);
    setDone(null);
    setError(null);
  }

  function review() {
    if (!selected) {
      setError(kind === "appointment" ? "Escolha um horário." : "Escolha um cliente.");
      return;
    }
    setError(null);
    setDone(null);
    startTransition(async () => {
      const res = await previewManualReminder({ kind, id: selected });
      if (!res.ok) {
        setPreview(null);
        setError(res.error);
        return;
      }
      setPreview({ name: res.name, phone: res.phone, message: res.message, cooldown: res.cooldown });
    });
  }

  function confirmSend() {
    if (!selected || !preview || preview.cooldown) return;
    setError(null);
    startTransition(async () => {
      const res = await sendManualReminder({ kind, id: selected, confirm: true });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setDone(`Lembrete enviado para ${res.name}. O lembrete automático de 1 hora continua valendo.`);
      setPreview(null);
    });
  }

  return (
    <div className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5">
      <div className="text-overline uppercase text-text-muted">Disparo de lembrete</div>
      <p className="text-body text-text-2">
        Manda na hora, pelo WhatsApp da barbearia. Não substitui o lembrete automático de 1 hora. O mesmo destino só recebe de novo depois de um minuto.
      </p>
      <div className="flex gap-2" role="tablist" aria-label="Quem recebe o lembrete">
        <button
          type="button"
          role="tab"
          aria-selected={kind === "appointment"}
          onClick={() => {
            setKind("appointment");
            setSelected(null);
            setPreview(null);
          }}
          className={`rounded-pill border px-3 py-1.5 text-caption ${kind === "appointment" ? "border-2 border-accent bg-accent-wash text-accent" : "border-border text-text-2"}`}
        >
          Por horário
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={kind === "client"}
          onClick={() => {
            setKind("client");
            setSelected(null);
            setPreview(null);
          }}
          className={`rounded-pill border px-3 py-1.5 text-caption ${kind === "client" ? "border-2 border-accent bg-accent-wash text-accent" : "border-border text-text-2"}`}
        >
          Por cliente
        </button>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="lembrete-busca">Buscar</Label>
        <Input id="lembrete-busca" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Nome do cliente" />
      </div>
      <div className="flex max-h-64 flex-col gap-1 overflow-y-auto rounded-md border border-border p-2" role="listbox" aria-label="Destinatários">
        {kind === "appointment" && appointmentRows.length === 0 && (
          <p className="px-2 py-6 text-center text-caption text-text-muted">Nenhum horário confirmado neste período.</p>
        )}
        {kind === "appointment" &&
          appointmentRows.map((row) => (
            <button
              key={row.id}
              type="button"
              role="option"
              aria-selected={selected === row.id}
              disabled={!row.phone}
              onClick={() => pick("appointment", row.id)}
              className={`rounded-md px-3 py-2 text-left text-caption disabled:opacity-50 ${selected === row.id ? "bg-accent-wash text-accent" : "text-text hover:bg-inset"}`}
            >
              <span className="block text-body">{row.clientName}</span>
              {row.whenLabel} · {row.service}
              {!row.phone ? " · sem WhatsApp" : ""}
            </button>
          ))}
        {kind === "client" && clientRows.length === 0 && (
          <p className="px-2 py-6 text-center text-caption text-text-muted">Nenhum cliente encontrado.</p>
        )}
        {kind === "client" &&
          clientRows.map((row) => (
            <button
              key={row.id}
              type="button"
              role="option"
              aria-selected={selected === row.id}
              disabled={!row.phone}
              onClick={() => pick("client", row.id)}
              className={`rounded-md px-3 py-2 text-left text-caption disabled:opacity-50 ${selected === row.id ? "bg-accent-wash text-accent" : "text-text hover:bg-inset"}`}
            >
              <span className="block text-body">{row.name}</span>
              {row.phone ? "WhatsApp cadastrado" : "sem WhatsApp"}
            </button>
          ))}
      </div>
      {kind === "client" && clientsTruncated ? (
        <p className="text-caption text-text-muted">Mostrando os primeiros 200 clientes. Use a busca.</p>
      ) : null}
      {preview && (
        <div className="flex flex-col gap-2 rounded-md border border-accent/40 bg-accent-wash px-4 py-3 text-caption text-text-2">
          <p>
            <strong className="text-text">{preview.name}.</strong> A mensagem abaixo é a que sai.
          </p>
          <p className="whitespace-pre-wrap text-text">{preview.message}</p>
          {preview.cooldown ? <p>Esse lembrete acabou de sair. Espere um minuto para mandar de novo.</p> : null}
        </div>
      )}
      {error && (
        <p className="text-caption text-danger" role="alert">
          {error}
        </p>
      )}
      {done && <p className="text-caption text-text">{done}</p>}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button type="button" variant="outline" loading={pending} onClick={review}>
          Ver mensagem
        </Button>
        <Button type="button" loading={pending} disabled={!preview || preview.cooldown} onClick={confirmSend}>
          Confirmar e enviar
        </Button>
      </div>
    </div>
  );
}
