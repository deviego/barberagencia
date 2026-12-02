"use client";

import { Label } from "@/components/ui/input";
import {
  FIXED_EVERY_WEEKS_OPTIONS,
  FIXED_ANCHOR_MAX_WEEKS,
  FIXED_PLAN_MESSAGES,
  fixedAnchorTooFar,
  parseEveryWeeks,
  saoPauloToday,
  type FixedEveryWeeks,
  type FixedSlotInput,
} from "@/features/admin/fixed-plan-types";

export interface FixedSlot {
  weekday: number; // 0=domingo … 6=sábado
  time: string; // "HH:MM"
  barberId: string;
  /** #209: de quanto em quanto tempo repete (1 = toda semana). */
  everyWeeks: FixedEveryWeeks;
  /** #209: "YYYY-MM-DD" do primeiro horário; "" = próxima ocorrência do dia/hora. */
  anchorDate: string;
}

export const EMPTY_FIXED_SLOT: FixedSlot = { weekday: 1, time: "09:00", barberId: "", everyWeeks: 1, anchorDate: "" };

/** Slot da tela → entrada das actions (#214). Semanal não manda data: o servidor calcula. */
export function toFixedSlotInput(v: FixedSlot): FixedSlotInput {
  return {
    weekday: v.weekday,
    startMin: timeToMin(v.time),
    barberId: v.barberId,
    everyWeeks: v.everyWeeks,
    anchorDate: v.everyWeeks > 1 && v.anchorDate ? v.anchorDate : null,
  };
}

const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Último dia aceito para o primeiro horário: hoje (São Paulo) + 12 semanas, como o servidor. */
function maxAnchorYmd(today: string): string {
  const d = new Date(`${today}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + FIXED_ANCHOR_MAX_WEEKS * 7);
  return d.toISOString().slice(0, 10);
}

/** Erro da data digitada (o seletor já limita; aqui cobre data digitada à mão). */
function anchorError(anchor: string, today: string): string | null {
  if (!anchor) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(anchor) || Number.isNaN(Date.parse(`${anchor}T00:00:00Z`))) {
    return FIXED_PLAN_MESSAGES.invalidDate;
  }
  if (anchor < today) return FIXED_PLAN_MESSAGES.anchorPast;
  if (fixedAnchorTooFar(anchor, today)) return FIXED_PLAN_MESSAGES.anchorTooFar;
  return null;
}

/** Próxima ocorrência do dia/hora a partir de agora (o que o servidor usa sem data), "YYYY-MM-DD". */
export function nextOccurrenceYmd(weekday: number, time: string, now = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let add = (weekday - d.getDay() + 7) % 7;
  if (add === 0 && timeToMin(time) <= now.getHours() * 60 + now.getMinutes()) add = 7;
  d.setDate(d.getDate() + add);
  return ymd(d);
}

/** "2026-12-08" → "08/12". */
export function ddmm(ymdOrIso: string): string {
  const [, m, d] = ymdOrIso.slice(0, 10).split("-");
  return `${d}/${m}`;
}

/** ISO do próximo horário (nextAt / next_fixed_at) → "08/12" no fuso da barbearia. */
export function ddmmFromIso(iso: string): string {
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });
}

export const WEEKDAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

export function timeToMin(t: string): number {
  const [h, m] = t.split(":").map((n) => parseInt(n, 10));
  return (h || 0) * 60 + (m || 0);
}

const selectCls =
  "h-10 rounded-md border border-border bg-inset px-3 text-body text-text focus-visible:border-focus focus-visible:outline-none";

interface Opt {
  id: string;
  name: string;
}

/** Campos do horário fixo (dia/horário/barbeiro + frequência e primeiro horário, #209) — usado ao
 *  ativar, aprovar e trocar o plano fixo. O serviço vem do próprio plano, então não é pedido aqui. */
export function FixedSlotFields({
  barbers,
  value,
  onChange,
}: {
  barbers: Opt[];
  value: FixedSlot;
  onChange: (v: FixedSlot) => void;
}) {
  const today = saoPauloToday();
  const anchorErr = value.everyWeeks > 1 ? anchorError(value.anchorDate, today) : null;
  return (
    <div className="flex flex-col gap-4 rounded-md border border-warning bg-warning-bg/40 p-3">
      <p className="text-caption text-text-2">
        Plano de <strong>horário fixo</strong>: defina o dia, horário e barbeiro. O sistema já reserva os cortes
        na frequência escolhida (o serviço é o definido no plano).
      </p>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <Label>Dia da semana</Label>
          <select value={value.weekday} onChange={(e) => onChange({ ...value, weekday: Number(e.target.value) })} className={selectCls}>
            {WEEKDAYS.map((w, i) => (
              <option key={i} value={i}>
                {w}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Horário</Label>
          <input type="time" value={value.time} onChange={(e) => onChange({ ...value, time: e.target.value })} className={selectCls} />
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="fixed-every-weeks">{FIXED_PLAN_MESSAGES.frequency}</Label>
        <select
          id="fixed-every-weeks"
          value={value.everyWeeks}
          onChange={(e) => onChange({ ...value, everyWeeks: parseEveryWeeks(Number(e.target.value)) ?? 1 })}
          className={selectCls}
        >
          {FIXED_EVERY_WEEKS_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
      {value.everyWeeks > 1 && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="fixed-anchor-date">{FIXED_PLAN_MESSAGES.firstSlot}</Label>
          <input
            id="fixed-anchor-date"
            type="date"
            min={today}
            max={maxAnchorYmd(today)}
            aria-invalid={!!anchorErr}
            value={value.anchorDate}
            onChange={(e) => onChange({ ...value, anchorDate: e.target.value })}
            className={selectCls}
          />
          {anchorErr && (
            <p role="alert" className="text-caption text-danger-strong">
              {anchorErr}
            </p>
          )}
          {!value.anchorDate && (
            <p className="text-caption text-text-muted">Se não escolher, começa em {ddmm(nextOccurrenceYmd(value.weekday, value.time))}.</p>
          )}
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        <Label>Barbeiro</Label>
        <select value={value.barberId} onChange={(e) => onChange({ ...value, barberId: e.target.value })} className={selectCls}>
          <option value="">Selecione…</option>
          {barbers.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
