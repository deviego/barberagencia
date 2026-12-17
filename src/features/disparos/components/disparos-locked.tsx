import Link from "next/link";
import { Lock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { formatBRL } from "@/lib/utils";
import { DISPAROS_PRICE_BRL, type AddonStatus } from "@/features/disparos/rules";

/** Aba Disparos antes da ativação. O pedido em si fica no Marketplace. */
export function DisparosLocked({
  status,
  schemaReady,
}: {
  status: AddonStatus | null;
  schemaReady: boolean;
}) {
  const pending = status === "requested";
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-4 rounded-lg border border-border bg-surface p-8 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-accent-wash">
        <Lock size={24} className="text-accent" />
      </div>
      <Badge variant="accent">Recurso exclusivo</Badge>
      <h2 className="text-h4 font-semibold text-text">Disparos no WhatsApp</h2>
      <p className="text-h3 font-bold text-accent">{formatBRL(DISPAROS_PRICE_BRL)}</p>
      <p className="text-body text-text-2">
        Pacote à parte do plano. O lembrete automático de 1 hora continua como está. Aqui entram dois envios manuais pelo WhatsApp da barbearia. Ninguém recebe o pacote automaticamente: a Barber Agência libera só depois de confirmar o pagamento.
      </p>
      <ul className="flex w-full flex-col gap-2 text-left text-body text-text-2">
        <li>
          <strong className="text-text">Disparo de Lembrete.</strong> Escolha um cliente ou um horário e envie o lembrete na hora que quiser.
        </li>
        <li>
          <strong className="text-text">Disparo em Massa.</strong> Uma mensagem para vários clientes, com a contagem de destinatários, confirmação e limite de envio.
        </li>
      </ul>
      {pending ? (
        <p className="text-body text-text">Solicitação enviada. O pacote entra quando o pagamento for confirmado.</p>
      ) : status === "canceled" ? (
        <p className="text-body text-text-2">A ativação anterior foi cancelada. Você pode solicitar de novo no Marketplace.</p>
      ) : null}
      <Link href="/admin/marketplace" className={buttonVariants()}>
        {pending ? "Ver no Marketplace" : "Solicitar ativação"}
      </Link>
      {!schemaReady ? (
        <p className="text-caption text-text-muted">A solicitação ainda não está disponível neste ambiente. Avise a Barber Agência.</p>
      ) : null}
    </div>
  );
}
