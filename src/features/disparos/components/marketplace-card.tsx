"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Lock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { requestDisparosAddon } from "@/features/disparos/actions";
import { DISPAROS_PRICE_BRL, type AddonStatus } from "@/features/disparos/rules";
import { formatBRL } from "@/lib/utils";

export function MarketplaceCard({
  schemaReady,
  status,
}: {
  schemaReady: boolean;
  status: AddonStatus | null;
}) {
  const [armed, setArmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(status === "requested");
  const [pending, startTransition] = useTransition();
  const active = status === "active";

  function confirm() {
    setError(null);
    startTransition(async () => {
      const res = await requestDisparosAddon();
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setSent(true);
      setArmed(false);
    });
  }

  return (
    <article className="flex max-w-xl flex-col gap-4 rounded-lg border border-border bg-surface p-6">
      <div className="flex items-center gap-2">
        <Badge variant="accent">Recurso exclusivo</Badge>
        {active ? <Badge variant="success">Ativo</Badge> : sent ? <Badge variant="warning">Aguardando pagamento</Badge> : null}
      </div>
      <div className="flex items-start gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-accent-wash">
          <Lock size={20} className="text-accent" />
        </div>
        <div>
          <h2 className="text-h4 font-semibold text-text">Disparos no WhatsApp</h2>
          <p className="text-h3 font-bold text-accent">{formatBRL(DISPAROS_PRICE_BRL)}</p>
        </div>
      </div>
      <p className="text-body text-text-2">
        Lembrete sob demanda e disparo em massa pelo WhatsApp da barbearia. O lembrete automático de 1 hora não muda. O pacote só liga depois que a Barber Agência confirma o pagamento.
      </p>
      <ul className="flex flex-col gap-2 text-body text-text-2">
        <li>
          <strong className="text-text">Disparo de Lembrete.</strong> Você escolhe o cliente ou o horário e manda quando quiser.
        </li>
        <li>
          <strong className="text-text">Disparo em Massa.</strong> Uma mensagem, uma lista, confirmação e limite de envio para o número não ser bloqueado.
        </li>
      </ul>

      {active ? (
        <Link href="/admin/marketing-place?tab=disparos" className={buttonVariants()}>
          Usar no Marketing Place
        </Link>
      ) : sent ? (
        <p className="text-body text-text">Solicitação enviada. Avisamos a Barber Agência. O acesso entra quando o pagamento for confirmado.</p>
      ) : (
        <div className="flex flex-col gap-3">
          {!schemaReady ? (
            <p className="text-caption text-text-muted">A solicitação ainda não está disponível neste ambiente. Avise a Barber Agência.</p>
          ) : armed ? (
            <div className="flex flex-col gap-3 rounded-md border border-accent/40 bg-accent-wash p-3">
              <p className="text-caption text-text-2">
                Isso avisa a Barber Agência e registra o pedido de {formatBRL(DISPAROS_PRICE_BRL)}. Não cobra aqui e não ativa o pacote.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" loading={pending} onClick={confirm}>
                  Confirmar solicitação
                </Button>
                <Button type="button" variant="ghost" disabled={pending} onClick={() => setArmed(false)}>
                  Voltar
                </Button>
              </div>
            </div>
          ) : (
            <Button type="button" disabled={!schemaReady} onClick={() => setArmed(true)}>
              Solicitar ativação
            </Button>
          )}
          {status === "canceled" ? (
            <p className="text-caption text-text-muted">A ativação anterior foi cancelada. Uma nova solicitação começa do zero.</p>
          ) : null}
        </div>
      )}
      {error && (
        <p className="text-caption text-danger" role="alert">
          {error}
        </p>
      )}
    </article>
  );
}
