import { notFound } from "next/navigation";
import { RescheduleForm } from "@/features/client/components/reschedule-form";
import { getAppointmentForReschedule, getWorkingHours, getSlotStep } from "@/features/client/data";

function one<T>(rel: T | T[] | null | undefined): T | null {
  if (!rel) return null;
  return Array.isArray(rel) ? (rel[0] ?? null) : rel;
}

export default async function ReagendarPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [appt, workingHours, slotStep] = await Promise.all([
    getAppointmentForReschedule(id),
    getWorkingHours(),
    getSlotStep(),
  ]);
  if (!appt) notFound();

  const barber = one(appt.barbers as { name: string }[] | { name: string });
  const serviceName =
    one(appt.services as { name: string }[] | { name: string })?.name ??
    one(appt.combo_plans as { name: string }[] | { name: string })?.name ??
    "Corte";
  const items = (appt.appointment_items as { kind: string; duration_min: number; qty: number }[] | null) ?? [];
  const durationFromItems = items
    .filter((i) => i.kind === "service")
    .reduce((s, i) => s + (i.duration_min ?? 0) * (i.qty ?? 1), 0);
  const svcDur = one(appt.services as { duration_min?: number }[] | { duration_min?: number })?.duration_min;
  const durationMin = durationFromItems > 0 ? durationFromItems : Number(svcDur ?? 30);

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-h3 font-bold text-text">Reagendar</h1>
      <RescheduleForm
        appointmentId={appt.id as string}
        barberId={(appt.barber_id as string | null) ?? null}
        barberName={barber?.name ?? "Barbeiro"}
        serviceName={serviceName}
        currentStartAt={appt.start_at as string}
        workingHours={workingHours}
        stepMin={slotStep}
        durationMin={durationMin}
      />
    </div>
  );
}
