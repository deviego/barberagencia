"use client";

import { useState, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { resolveDisparosAddon } from "@/features/disparos/master-actions";
import type { MasterAddonState } from "@/features/disparos/types";
import { DISPAROS_PRICE_BRL } from "@/features/disparos/rules";
import { formatInSaoPaulo } from "@/lib/datetime";
import { formatBRL } from "@/lib/utils";

const LABEL = {
  requested: "Solicitado",
  active: "Ativo",
  canceled: "Cancelado",
} as const;

/** Na ficha da barbearia: Diego confirma o pagamento ou desliga o pacote. */
export function MasterAddonPanel({ tenantId, state }: { tenantId: string; state: MasterAddonState }) {
  const [status, setStatus] = useState(state.status);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: "activate" | "cancel") {
    setMsg(null);
    startTransition(async () => {
      const res = await resolveDisparosAddon(tenantId, action);
      if (!res.ok) {
        setMsg(res.error);
        return;
      }
      setStatus(action === "activate" ? "active" : "canceled");
      setMsg(action === "activate" ? "Pagamento confirmado. Pacote ativo." : "Pacote cancelado. A barbearia perde o acesso na hora.");
    });
  }

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-h5 font-bold text-text">Pacote Disparos</h2>
        <Badge variant="accent">Recurso exclusivo · {formatBRL(DISPAROS_PRICE_BRL)}</Badge>
        {status ? (
          <Badge variant={status === "active" ? "success" : status === "requested" ? "warning" : "neutral"}>{LABEL[status]}</Badge>
        ) : (
          <Badge variant="neutral">Sem pedido</Badge>
        )}
      </div>
      {!state.schemaReady ? (
        <p className="text-caption text-text-muted">Aplique supabase/schema-76-disparos-whatsapp.sql para gravar solicitações. Nada foi ativado.</p>
      ) : (
        <>
          <p className="text-body text-text-2">
            O dono pede no Marketplace do painel. Ative só depois de confirmar o pagamento. Sem pedido aberto, o botão de ativar não liga o pacote.
          </p>
          {state.requestedAt && status === "requested" ? (
            <p className="text-caption text-text-muted">Pedido em {formatInSaoPaulo(state.requestedAt, "dd/MM/yyyy HH:mm")}.</p>
          ) : null}
          {status === "active" && state.activatedAt ? (
            <p className="text-caption text-text-muted">Ativo desde {formatInSaoPaulo(state.activatedAt, "dd/MM/yyyy HH:mm")}.</p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button type="button" loading={pending} disabled={status !== "requested"} onClick={() => run("activate")}>
              Confirmar pagamento e ativar
            </Button>
            <Button type="button" variant="outline" loading={pending} disabled={status !== "requested" && status !== "active"} onClick={() => run("cancel")}>
              {status === "active" ? "Cancelar acesso" : "Recusar solicitação"}
            </Button>
          </div>
        </>
      )}
      {msg && <p className="text-caption text-text">{msg}</p>}
    </section>
  );
}
