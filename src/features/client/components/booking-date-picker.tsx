"use client";

import { useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { addSaoPauloMonths, formatSaoPauloDay, saoPauloWeekday } from "@/lib/datetime";
import {
  WEEKDAY_SHORT,
  canAdvanceWeek,
  canGoNextMonth,
  canGoPrevMonth,
  isBookableDay,
  monthGrid,
  pageForDay,
  weekPageDays,
} from "@/lib/schedule/booking-window";

function capitalize(s: string) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

function dayLabel(dayKey: string) {
  return capitalize(formatSaoPauloDay(dayKey, "EEEE, d 'de' MMMM"));
}

/**
 * Faixa de 7 dias com semana anterior/próxima e um calendário mensal.
 * Dias passados ficam bloqueados. Sem prazo da barbearia, qualquer data futura abre.
 */
export function BookingDatePicker({
  value,
  todayKey,
  onChange,
  horizonDays = null,
  label = "Data",
}: {
  value: string;
  todayKey: string;
  onChange: (dayKey: string) => void;
  /** Dias depois de hoje. null = sem limite. */
  horizonDays?: number | null;
  label?: string;
}) {
  const [page, setPage] = useState(() => pageForDay(todayKey, value));
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [monthKey, setMonthKey] = useState(() => value.slice(0, 7));
  const days = weekPageDays(todayKey, page);
  const canPrev = page > 0;
  const canNext = canAdvanceWeek(todayKey, page, horizonDays);

  function pick(dayKey: string) {
    if (!isBookableDay(dayKey, todayKey, horizonDays)) return;
    setPage(pageForDay(todayKey, dayKey));
    onChange(dayKey);
  }

  function shiftWeek(delta: number) {
    const next = page + delta;
    if (next < 0 || (delta > 0 && !canNext)) return;
    const first = weekPageDays(todayKey, next).find((d) => isBookableDay(d, todayKey, horizonDays));
    setPage(next);
    if (first) onChange(first);
  }

  function openCalendar() {
    setMonthKey(value.slice(0, 7));
    setCalendarOpen((open) => !open);
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <div className="text-overline uppercase text-text-muted">{label}</div>
        <button
          type="button"
          aria-expanded={calendarOpen}
          aria-label={calendarOpen ? "Fechar calendário" : "Abrir calendário"}
          onClick={openCalendar}
          className={cn(
            "flex items-center gap-1 rounded-md border px-2.5 py-1 text-caption transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
            calendarOpen
              ? "border-accent bg-accent-wash text-accent"
              : "border-border text-text-2 hover:border-accent hover:text-accent"
          )}
        >
          <CalendarDays size={14} />
          {calendarOpen ? "Fechar" : "Calendário"}
        </button>
      </div>

      <p className="text-caption text-text-2">{dayLabel(value)}</p>

      <div className="flex items-stretch gap-1">
        <StepButton label="Semana anterior" disabled={!canPrev} onClick={() => shiftWeek(-1)}>
          <ChevronLeft size={18} />
        </StepButton>
        <div className="grid min-w-0 flex-1 grid-cols-7 gap-1">
          {days.map((dayKey) => {
            const bookable = isBookableDay(dayKey, todayKey, horizonDays);
            const selected = dayKey === value;
            return (
              <button
                key={dayKey}
                type="button"
                disabled={!bookable}
                aria-pressed={selected}
                aria-label={dayLabel(dayKey)}
                onClick={() => pick(dayKey)}
                className={cn(
                  "flex min-w-0 flex-col items-center rounded-md border px-0.5 py-2 tabular transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                  selected
                    ? "border-2 border-accent bg-accent-wash text-accent"
                    : "border-border text-text-2 hover:border-accent",
                  !bookable && "cursor-not-allowed opacity-35 hover:border-border"
                )}
              >
                <span className="text-[11px] leading-none">{WEEKDAY_SHORT[saoPauloWeekday(dayKey)]}</span>
                <span className="text-body font-bold leading-tight">{Number(dayKey.slice(8))}</span>
              </button>
            );
          })}
        </div>
        <StepButton label="Próxima semana" disabled={!canNext} onClick={() => shiftWeek(1)}>
          <ChevronRight size={18} />
        </StepButton>
      </div>

      {calendarOpen && (
        <div className="rounded-lg border border-border bg-surface p-3" role="group" aria-label="Calendário">
          <div className="flex items-center justify-between gap-2">
            <StepButton
              label="Mês anterior"
              disabled={!canGoPrevMonth(monthKey, todayKey)}
              onClick={() => setMonthKey(addSaoPauloMonths(monthKey, -1))}
            >
              <ChevronLeft size={18} />
            </StepButton>
            <span className="text-body font-semibold text-text">
              {capitalize(formatSaoPauloDay(`${monthKey}-01`, "MMMM 'de' yyyy"))}
            </span>
            <StepButton
              label="Próximo mês"
              disabled={!canGoNextMonth(monthKey, todayKey, horizonDays)}
              onClick={() => setMonthKey(addSaoPauloMonths(monthKey, 1))}
            >
              <ChevronRight size={18} />
            </StepButton>
          </div>
          <div className="mt-3 grid grid-cols-7 gap-1 text-center text-[11px] text-text-muted">
            {WEEKDAY_SHORT.map((w) => (
              <span key={w}>{w}</span>
            ))}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {monthGrid(monthKey).map((cell) => {
              if (!cell.inMonth) return <span key={cell.dayKey} aria-hidden className="h-10" />;
              const bookable = isBookableDay(cell.dayKey, todayKey, horizonDays);
              const selected = cell.dayKey === value;
              return (
                <button
                  key={cell.dayKey}
                  type="button"
                  disabled={!bookable}
                  aria-pressed={selected}
                  aria-label={dayLabel(cell.dayKey)}
                  title={bookable ? undefined : cell.dayKey < todayKey ? "Data passada" : "Fora do prazo de agendamento"}
                  onClick={() => {
                    pick(cell.dayKey);
                    setCalendarOpen(false);
                  }}
                  className={cn(
                    "flex h-10 items-center justify-center rounded-md border text-body tabular transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                    selected
                      ? "border-2 border-accent bg-accent-wash font-bold text-accent"
                      : "border-transparent text-text hover:border-accent",
                    !bookable && "cursor-not-allowed text-text-muted opacity-35 hover:border-transparent"
                  )}
                >
                  {Number(cell.dayKey.slice(8))}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function StepButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex h-11 w-8 shrink-0 items-center justify-center rounded-md border border-border text-text-2 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
        disabled ? "cursor-not-allowed opacity-30" : "hover:border-accent hover:text-accent"
      )}
    >
      {children}
    </button>
  );
}
