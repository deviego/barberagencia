"use client";

import { useEffect, useState } from "react";

type Parts = { days: number; hours: number; minutes: number; seconds: number };

function split(ms: number): Parts {
  const total = Math.max(0, Math.floor(ms / 1000));
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}

/** Data real do fim, no fuso de Brasília. Null se `endsAt` não for uma data. */
export function formatPromoEndDate(endsAt: string): string | null {
  const date = new Date(endsAt);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

/**
 * Contagem regressiva. O texto sempre diz a data de `endsAt` (não inventa prazo).
 * Respeita prefers-reduced-motion (sem pulso; só atualiza o número).
 */
export function PromoCountdown({
  endsAt,
  label = "Promoção acaba em",
}: {
  /** ISO com fuso, ex.: 2026-12-31T23:59:59-03:00 */
  endsAt: string;
  label?: string;
}) {
  const end = new Date(endsAt).getTime();
  const endDateLabel = formatPromoEndDate(endsAt);
  const [parts, setParts] = useState<Parts | null>(null);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener("change", onChange);

    const tick = () => setParts(split(end - Date.now()));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => {
      window.clearInterval(id);
      mq.removeEventListener("change", onChange);
    };
  }, [end]);

  const dateLine = endDateLabel ? (
    <time dateTime={endsAt} className="text-[13px] font-semibold text-text">
      {endDateLabel}
    </time>
  ) : null;

  if (!parts) {
    return (
      <div className="flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-md border border-border bg-elevated px-3 py-2.5 text-center text-[12px] text-text-muted">
        <span>{label}</span>
        {dateLine}
      </div>
    );
  }

  const done = parts.days + parts.hours + parts.minutes + parts.seconds === 0;
  const cells: { key: string; value: string; unit: string }[] = [
    { key: "d", value: pad(parts.days), unit: "dias" },
    { key: "h", value: pad(parts.hours), unit: "hrs" },
    { key: "m", value: pad(parts.minutes), unit: "min" },
    { key: "s", value: pad(parts.seconds), unit: "seg" },
  ];

  return (
    <div
      className="flex flex-col items-center gap-2 rounded-md border border-accent/40 bg-accent-wash px-3 py-2.5"
      role="timer"
      aria-live="polite"
      aria-atomic="true"
    >
      <span className="text-center text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">
        {done ? "Promoção encerrada" : label}
      </span>
      {dateLine}
      {!done && (
        <div className="flex items-stretch gap-1.5 sm:gap-2">
          {cells.map((c, i) => (
            <div key={c.key} className="flex items-center gap-1.5 sm:gap-2">
              {i > 0 && (
                <span
                  className={`font-display text-[18px] font-black text-accent ${reduced ? "" : "animate-pulse"}`}
                  aria-hidden
                >
                  :
                </span>
              )}
              <div className="flex min-w-[52px] flex-col items-center rounded-[10px] border border-border bg-bg px-2 py-1.5 shadow-sm">
                <span
                  key={`${c.key}-${c.value}`}
                  className={`font-display text-[22px] font-black leading-none tabular-nums text-text ${
                    reduced ? "" : "lv2-tick"
                  }`}
                >
                  {c.value}
                </span>
                <span className="mt-0.5 text-[9px] font-semibold uppercase tracking-[0.08em] text-text-muted">
                  {c.unit}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
