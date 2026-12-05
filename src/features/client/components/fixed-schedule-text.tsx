import { fixedScheduleLabel } from "@/features/admin/fixed-plan-types";

/** "2026-12-08T13:00:00Z" → "08/12" no fuso da barbearia. */
function ddmm(iso: string): string {
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });
}

/**
 * #209: "Seu horário fixo: a cada 2 semanas, terça às 10:00 · Próximo: 08/12"
 * ("toda terça" quando semanal). Usado em "Meu plano" e "Agendar".
 */
export function FixedScheduleText({
  weekday,
  startMin,
  everyWeeks,
  nextAt,
  barberName,
}: {
  weekday: number | null;
  startMin: number | null;
  everyWeeks?: number | null;
  nextAt?: string | null;
  barberName?: string | null;
}) {
  if (weekday == null || startMin == null) return null;
  // "a cada 2 semanas, terça às 10:00" → negrito no dia e na hora, como hoje.
  const label = fixedScheduleLabel({ weekday, startMin, everyWeeks });
  const cut = label.lastIndexOf(" às ");
  const when = label.slice(0, cut);
  const time = label.slice(cut + 4);
  return (
    <>
      Seu horário fixo: <strong>{when}</strong> às <strong>{time}</strong>
      {barberName ? (
        <>
          {" "}
          com <strong>{barberName}</strong>
        </>
      ) : null}
      {nextAt ? (
        <>
          {" "}· Próximo: <strong>{ddmm(nextAt)}</strong>
        </>
      ) : null}
    </>
  );
}
