import Link from "next/link";
import { KpiCard } from "@/components/kpi-card";
import { Badge } from "@/components/ui/badge";
import { formatBRL } from "@/lib/utils";
import { formatInSaoPaulo } from "@/lib/datetime";
import { BILLING } from "@/features/platform/mock-data";
import { listPendingDisparos } from "@/features/disparos/data";

const STATUS: Record<string, { label: string; variant: React.ComponentProps<typeof Badge>["variant"] }> = {
  PAID: { label: "Pago", variant: "success" },
  PENDING: { label: "Pendente", variant: "warning" },
  TRIAL: { label: "Trial", variant: "info" },
  OVERDUE: { label: "Vencido", variant: "danger" },
};

export default async function BillingPage() {
  const disparos = await listPendingDisparos();

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-h3 font-bold text-text">Billing da plataforma</h1>

      <section className="flex flex-col gap-3">
        <h2 className="text-h5 font-bold text-text">Pacote Disparos — solicitações</h2>
        {!disparos.schemaReady ? (
          <p className="text-body text-text-2">
            Aplique supabase/schema-75-disparos-whatsapp.sql para ver os pedidos. Nada é ativado por esta tela sozinha.
          </p>
        ) : disparos.rows.length === 0 ? (
          <p className="text-body text-text-2">Nenhuma barbearia aguardando confirmação de pagamento.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-body">
              <thead>
                <tr className="border-b border-border bg-surface text-left text-caption uppercase text-text-muted">
                  <th className="px-4 py-3 font-semibold">Barbearia</th>
                  <th className="px-4 py-3 font-semibold">Pedido</th>
                  <th className="px-4 py-3 font-semibold">Valor</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {disparos.rows.map((row) => (
                  <tr key={row.id} className="border-b border-border-subtle">
                    <td className="px-4 py-3 text-text">
                      <Link href={`/master/barbearias/${row.tenantId}`} className="font-semibold text-accent hover:underline">
                        {row.tenantName}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-text-2 tabular">{formatInSaoPaulo(row.requestedAt, "dd/MM/yyyy HH:mm")}</td>
                    <td className="px-4 py-3 text-text tabular">{formatBRL(row.priceBrl)}</td>
                    <td className="px-4 py-3">
                      <Badge variant="warning">Aguardando pagamento</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="MRR" value={formatBRL(BILLING.mrr)} accent />
        <KpiCard label="Tenants ativos" value={String(BILLING.tenants)} />
        <KpiCard label="Inadimplência" value={String(BILLING.overdue)} tone="danger" />
        <KpiCard label="Churn (90d)" value={`${BILLING.churnPct}%`} />
      </div>

      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-body">
          <thead>
            <tr className="border-b border-border bg-surface text-left text-caption uppercase text-text-muted">
              <th className="px-4 py-3 font-semibold">Barbearia</th>
              <th className="px-4 py-3 font-semibold">Plano</th>
              <th className="px-4 py-3 font-semibold">Fatura jul/26</th>
              <th className="px-4 py-3 font-semibold">Vencimento</th>
              <th className="px-4 py-3 font-semibold">Status</th>
            </tr>
          </thead>
          <tbody>
            {BILLING.invoices.map((inv) => (
              <tr key={inv.id} className="border-b border-border-subtle">
                <td className="px-4 py-3 text-text">{inv.tenant}</td>
                <td className="px-4 py-3 text-text-2">{inv.plan}</td>
                <td className="px-4 py-3 text-text tabular">{formatBRL(inv.amountBRL)}</td>
                <td className="px-4 py-3 text-text-2 tabular">{inv.due}</td>
                <td className="px-4 py-3">
                  <Badge variant={STATUS[inv.status].variant}>{STATUS[inv.status].label}</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
