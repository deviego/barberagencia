import Link from "next/link";
import { Lock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { PLAN_SCREEN_HREF } from "@/features/plan/links";
import { MarketingForm } from "@/features/admin/components/marketing-form";
import { getCampaigns } from "@/features/admin/data";
import { hasEntitlement } from "@/lib/entitlements";
import { getEffectivePlan } from "@/lib/plan/effective";

const STATUS: Record<string, { label: string; variant: React.ComponentProps<typeof Badge>["variant"] }> = {
  DRAFT: { label: "Rascunho", variant: "neutral" },
  SCHEDULED: { label: "Agendada", variant: "info" },
  ACTIVE: { label: "Ativa", variant: "success" },
  ENDED: { label: "Encerrada", variant: "neutral" },
};

/** Seção de Marketing (campanhas) — usada dentro da aba Marketing Place. */
export async function MarketingSection() {
  const eff = await getEffectivePlan();
  if (eff.gated && !hasEntitlement(eff.plan, "marketing.basic")) {
    return (
      <div className="mx-auto mt-10 flex max-w-md flex-col items-center gap-3 rounded-lg border border-border bg-surface p-8 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-accent-wash">
          <Lock size={24} className="text-accent" />
        </div>
        <h2 className="text-h4 font-semibold text-text">Campanhas a partir do plano Essencial</h2>
        <p className="text-body text-text-2">
          Campanhas saem pelo WhatsApp da barbearia ou por e-mail, com confirmação antes do envio. Disponível a partir do Essencial.
        </p>
        <Link href={PLAN_SCREEN_HREF} className={buttonVariants()}>
          Ver planos
        </Link>
      </div>
    );
  }

  const campaigns = (await getCampaigns()) as { id: string; name: string; segment: string; status: string; reach: number }[];

  return (
    <div className="flex flex-col gap-6">
      <p className="text-body text-text-2">
        A mensagem só sai depois da confirmação. Descadastrados ficam de fora. Avulsos e aniversariantes pedem o plano Advance. O WhatsApp precisa estar conectado; sem telefone, o envio tenta o e-mail.
      </p>
      <MarketingForm canSegmented={!eff.gated || hasEntitlement(eff.plan, "marketing.segmented")} />

      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-body">
          <thead>
            <tr className="border-b border-border bg-surface text-left text-caption uppercase text-text-muted">
              <th className="px-4 py-3 font-semibold">Campanha</th>
              <th className="px-4 py-3 font-semibold">Segmento</th>
              <th className="px-4 py-3 font-semibold">Alcance</th>
              <th className="px-4 py-3 font-semibold">Status</th>
            </tr>
          </thead>
          <tbody>
            {campaigns.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-10 text-center text-text-muted">
                  Nenhuma campanha criada.
                </td>
              </tr>
            )}
            {campaigns.map((c) => (
              <tr key={c.id} className="border-b border-border-subtle">
                <td className="px-4 py-3 text-text">{c.name}</td>
                <td className="px-4 py-3 text-text-2">{c.segment}</td>
                <td className="px-4 py-3 text-text tabular">{c.reach}</td>
                <td className="px-4 py-3">
                  <Badge variant={(STATUS[c.status] ?? STATUS.ACTIVE).variant}>
                    {(STATUS[c.status] ?? STATUS.ACTIVE).label}
                  </Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
