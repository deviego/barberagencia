import { CrudTable, type CrudColumn } from "@/features/admin/components/crud-table";
import { WorkingHoursPanel } from "@/features/admin/components/working-hours-panel";
import { BarberAvailabilityPanel } from "@/features/admin/components/barber-availability-panel";
import { getBarberAvailability, getBarbers, getWorkingHours } from "@/features/admin/data";
import { hasEntitlement } from "@/lib/entitlements";
import { getEffectivePlan } from "@/lib/plan/effective";

const columns: CrudColumn[] = [
  { key: "name", label: "Nome" },
  { key: "active", label: "Status", format: "activeBadge" },
];

export default async function BarbeirosPage() {
  const [rows, workingHours, availability, eff] = await Promise.all([
    getBarbers(),
    getWorkingHours(),
    getBarberAvailability(),
    getEffectivePlan(),
  ]);
  // Mesmo critério da tela Fila: sem o recurso no plano, a chave da fila não aparece.
  const showQueue = !eff.gated || hasEntitlement(eff.plan, "queue");
  return (
    <div className="flex flex-col gap-10">
      <CrudTable
        table="barbers"
        title="Barbeiros"
        newLabel="Novo barbeiro"
        rows={rows}
        searchKeys={["name"]}
        columns={columns}
        fields={[{ name: "name", label: "Nome completo" }]}
      />

      <BarberAvailabilityPanel barbers={availability} showQueue={showQueue} />

      <WorkingHoursPanel
        barbers={rows as { id: string; name: string; active: boolean }[]}
        workingHours={workingHours as { barber_id: string; weekday: number; start_min: number; end_min: number }[]}
      />
    </div>
  );
}
