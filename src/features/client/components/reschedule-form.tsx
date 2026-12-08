"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { saoPauloDateTime, saoPauloDayKey, saoPauloDayRange, saoPauloNowMinutes, saoPauloWeekday } from "@/lib/datetime";
import { buildDaySlots, blocksToWindows, type SlotWindow } from "@/lib/schedule/slots";
import { rescheduleAppointment } from "@/features/client/actions";
import { BookingDatePicker } from "@/features/client/components/booking-date-picker";

interface WorkingHour { barber_id: string; weekday: number; start_min: number; end_min: number }

export function RescheduleForm({
  appointmentId,
  barberId,
  barberName,
  serviceName,
  currentStartAt,
  workingHours,
  stepMin = 30,
  durationMin = 30,
}: {
  appointmentId: string;
  barberId: string | null;
  barberName: string;
  serviceName: string;
  currentStartAt: string;
  workingHours: WorkingHour[];
  stepMin?: number;
  /** Duração do serviço atual (min) — libera só horários que cabem. */
  durationMin?: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const todayKey = saoPauloDayKey();
  const [dayKey, setDayKey] = useState(todayKey);
  const [time, setTime] = useState<string | null>(null);
  const [blocked, setBlocked] = useState<SlotWindow[]>([]);

  const slots = useMemo(() => {
    if (!barberId) return [];
    const wd = saoPauloWeekday(dayKey);
    const now = new Date();
    const isToday = dayKey === saoPauloDayKey(now);
    const windows = workingHours
      .filter((x) => x.barber_id === barberId && x.weekday === wd)
      .map((w) => ({ startMin: w.start_min, endMin: w.end_min }));
    return buildDaySlots({
      windows,
      stepMin,
      needMin: durationMin,
      isToday,
      nowMin: saoPauloNowMinutes(now),
      blocked,
    });
  }, [dayKey, barberId, workingHours, stepMin, durationMin, blocked]);

  // Folgas + agendamentos (com duração), exceto o próprio horário que está sendo remarcado.
  useEffect(() => {
    if (!barberId) {
      setBlocked([]);
      return;
    }
    const { start: from, end: to } = saoPauloDayRange(dayKey);
    const supabase = createSupabaseBrowserClient();
    let alive = true;
    Promise.all([
      supabase.rpc("blocked_ranges", { p_barber_id: barberId, p_from: from.toISOString(), p_to: to.toISOString() }),
      supabase.rpc("booked_ranges", {
        p_barber_id: barberId,
        p_from: from.toISOString(),
        p_to: to.toISOString(),
        p_exclude_appointment_id: appointmentId,
      }),
    ])
      .then(([blocks, booked]) => {
        if (!alive) return;
        const rows = [
          ...(((blocks.data as { starts_at: string; ends_at: string }[]) ?? [])),
          ...(((booked.data as { starts_at: string; ends_at: string }[]) ?? [])),
        ];
        setBlocked(blocksToWindows(rows, from));
      })
      .catch(() => {
        /* falha de rede: mantém os horários já carregados */
      });
    return () => {
      alive = false;
    };
  }, [dayKey, barberId, appointmentId]);

  function submit() {
    setError(null);
    if (!time) return;
    const start = saoPauloDateTime(dayKey, time);
    if (Number.isNaN(start.getTime())) return setError("Escolha um horário.");
    startTransition(async () => {
      const res = await rescheduleAppointment(appointmentId, start.toISOString());
      if (res.ok) router.push("/client/agendamentos");
      else setError(res.error);
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-2 rounded-lg border border-border bg-surface p-4">
        <span className="flex h-9 w-9 items-center justify-center rounded-md bg-inset text-accent">
          <CalendarClock size={16} />
        </span>
        <div className="text-body font-semibold text-text">
          {serviceName} · {barberName}
        </div>
      </div>

      <section className="flex flex-col gap-2">
        <BookingDatePicker
          label="Nova data"
          value={dayKey}
          todayKey={todayKey}
          onChange={(next) => {
            setDayKey(next);
            setTime(null);
          }}
        />
      </section>

      {/* Horário */}
      <section className="flex flex-col gap-2">
        <div className="text-overline uppercase text-text-muted">Novo horário</div>
        {slots.length === 0 ? (
          <p className="text-caption text-text-muted">
            Sem horários para este barbeiro neste dia. Escolha outro dia.
          </p>
        ) : (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {slots.map((t) => (
              <button
                key={t}
                onClick={() => setTime(t)}
                className={cn(
                  "rounded-md border py-2 text-body tabular transition-colors",
                  time === t
                    ? "border-2 border-accent bg-accent-wash text-accent"
                    : "border-border text-text hover:border-accent"
                )}
              >
                {t}
              </button>
            ))}
          </div>
        )}
      </section>

      {error && <p className="text-caption text-danger">{error}</p>}

      <div>
        <Button size="lg" className="w-full" loading={pending} disabled={!time} onClick={submit}>
          Confirmar reagendamento
        </Button>
        <p className="mt-2 text-center text-caption text-text-muted">
          O reagendamento volta para confirmação da barbearia.
        </p>
      </div>
    </div>
  );
}
