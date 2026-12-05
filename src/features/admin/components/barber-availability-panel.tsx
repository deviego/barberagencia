"use client";

import { useId, useState, useTransition } from "react";
import { Switch } from "@/components/ui/switch";
import { countBarberFutureAppointments, setBarberAvailability } from "@/features/admin/barber-availability-actions";
import { BARBER_AVAILABILITY_MESSAGES } from "@/features/admin/barber-availability-types";

export interface BarberAvailabilityRow {
  id: string;
  name: string;
  acceptsBooking: boolean;
  acceptsQueue: boolean;
}

function bookedNotice(n: number) {
  return n === 1
    ? "Ele tem 1 horário marcado. Ele continua na agenda."
    : `Ele tem ${n} horários marcados. Eles continuam na agenda.`;
}

function Row({
  label,
  help,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  help: string;
  checked: boolean;
  disabled: boolean;
  onChange: (v: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex min-h-11 items-center justify-between gap-3">
      <div className="min-w-0">
        <div id={`${id}-label`} className="text-body font-semibold text-text">
          {label}
        </div>
        <div id={`${id}-help`} className="text-caption text-text-muted">
          {help}
        </div>
      </div>
      <Switch
        checked={checked}
        disabled={disabled}
        onChange={onChange}
        aria-labelledby={`${id}-label`}
        aria-describedby={`${id}-help`}
      />
    </div>
  );
}

function BarberCard({ barber, showQueue }: { barber: BarberAvailabilityRow; showQueue: boolean }) {
  const [flags, setFlags] = useState({ acceptsBooking: barber.acceptsBooking, acceptsQueue: barber.acceptsQueue });
  const [booked, setBooked] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function save(next: typeof flags) {
    const previous = flags;
    const turnedBookingOff = previous.acceptsBooking && !next.acceptsBooking;
    setFlags(next);
    setError(null);
    if (next.acceptsBooking) setBooked(0);
    startTransition(async () => {
      try {
        const res = await setBarberAvailability({ barberId: barber.id, ...next });
        if (!res.ok) {
          setFlags(previous);
          setError(res.error);
          return;
        }
        setFlags({ acceptsBooking: res.acceptsBooking, acceptsQueue: res.acceptsQueue });
      } catch {
        setFlags(previous);
        setError(BARBER_AVAILABILITY_MESSAGES.FAILED);
        return;
      }
      if (!turnedBookingOff) return;
      // Só o aviso: se a contagem falhar, a chave já foi salva.
      const count = await countBarberFutureAppointments(barber.id).catch(() => null);
      if (count?.ok) setBooked(count.count);
    });
  }

  // Sem fila no plano, só o agendamento decide se o cliente vê o barbeiro.
  const hidden = !flags.acceptsBooking && (!showQueue || !flags.acceptsQueue);

  return (
    <li className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
      <h3 className="break-words text-body font-bold text-text">{barber.name}</h3>
      <Row
        label="Atende agendamento"
        help="Aparece no link para o cliente marcar horário."
        checked={flags.acceptsBooking}
        disabled={pending}
        onChange={(v) => save({ ...flags, acceptsBooking: v })}
      />
      {showQueue && (
        <Row
          label="Atende fila"
          help="Pode ser escolhido e chamado na fila."
          checked={flags.acceptsQueue}
          disabled={pending}
          onChange={(v) => save({ ...flags, acceptsQueue: v })}
        />
      )}
      <div aria-live="polite" className="flex flex-col gap-1 empty:hidden">
        {hidden && <p className="text-caption text-warning-strong">Este barbeiro não vai aparecer para os clientes.</p>}
        {booked > 0 && <p className="text-caption text-warning-strong">{bookedNotice(booked)}</p>}
        {error && <p className="text-caption text-danger-strong">{error}</p>}
      </div>
    </li>
  );
}

/** Admin › Barbeiros: o que cada barbeiro ativo atende (#263). `barbers` null = falha ao carregar. */
export function BarberAvailabilityPanel({
  barbers,
  showQueue,
}: {
  barbers: BarberAvailabilityRow[] | null;
  showQueue: boolean;
}) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-h3 font-bold text-text">O que ele atende</h2>
      {barbers === null ? (
        <p role="alert" className="text-body text-danger-strong">
          Não foi possível carregar. Atualize a página.
        </p>
      ) : barbers.length === 0 ? (
        <p className="text-body text-text-muted">Nenhum barbeiro ativo.</p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {barbers.map((b) => (
            <BarberCard key={b.id} barber={b} showQueue={showQueue} />
          ))}
        </ul>
      )}
    </section>
  );
}
