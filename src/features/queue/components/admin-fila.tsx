"use client";

import { useEffect, useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Play, Check, X, Bell, Scissors, Package } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/input";
import { showErrorToast, userFacingError } from "@/components/ui/error-toast";
import { formatBRL } from "@/lib/utils";
import { callQueue, startQueue, finishQueue, removeQueue, setQueueEntryBarber } from "../actions";
import type { AdminQueueItem } from "../data";
import { applyFilaOp, type FilaOp } from "../optimistic";
import { QueueProductDrawer } from "./queue-product-drawer";

function reduceFila(list: AdminQueueItem[], op: FilaOp) {
  return applyFilaOp(list, op);
}

type BarberOpt = { id: string; name: string };
type ProductOpt = { id: string; name: string; price_brl: number };
/** "call": escolher o barbeiro e iniciar o atendimento. "barber": só salvar o barbeiro. */
type Panel = { id: string; mode: "call" | "barber"; barberId: string };
type ActionResult = { ok: boolean; error?: string } | undefined;

const selectCls =
  "h-11 w-full rounded-md border border-border bg-inset px-3 text-body text-text focus-visible:border-focus focus-visible:outline-none";

/**
 * Painel da fila no admin: ordem de chegada + ações. #208: "Chamar" abre a escolha do barbeiro
 * (já com a preferência do cliente) e inicia o atendimento; "Barbeiro" só salva quem atende;
 * "Avisar na TV" mostra o banner de chamada no painel, sem iniciar.
 */
export function AdminFila({
  items,
  barbers,
  products,
}: {
  items: AdminQueueItem[];
  barbers: BarberOpt[];
  products: ProductOpt[];
}) {
  const router = useRouter();
  const [pending, startT] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [productFor, setProductFor] = useState<AdminQueueItem | null>(null);
  const [error, setError] = useState<{ id: string; msg: string } | null>(null);
  const [optimistic, apply] = useOptimistic(items, reduceFila);

  // Atualiza a fila periodicamente (novas senhas entram sozinhas). Pausa com a escolha aberta
  // para o select não perder o valor no meio da escolha.
  useEffect(() => {
    if (panel || productFor) return;
    const t = setInterval(() => router.refresh(), 12000);
    return () => clearInterval(t);
  }, [router, panel, productFor]);

  function run(id: string, fn: () => Promise<ActionResult>, op?: FilaOp, opts?: { closePanel?: boolean }) {
    if (pending) return;
    setError(null);
    setBusyId(id);
    const panelWas = panel;
    if (opts?.closePanel) setPanel(null);
    startT(async () => {
      if (op) apply(op);
      const res = await fn();
      setBusyId(null);
      if (res && res.ok === false) {
        if (opts?.closePanel) setPanel(panelWas);
        const msg = userFacingError(res.error, "Não deu certo. Tente de novo.");
        setError({ id, msg });
        showErrorToast(msg);
      }
    });
  }

  function open(it: AdminQueueItem, mode: Panel["mode"]) {
    setError(null);
    // Preferência do cliente (ou barbeiro já salvo) vem marcada, se ainda estiver na lista.
    const pre = it.barberId && barbers.some((b) => b.id === it.barberId) ? it.barberId : "";
    setPanel({ id: it.id, mode, barberId: pre });
  }

  if (optimistic.length === 0) {
    return (
      <p className="rounded-lg border border-border-subtle px-4 py-10 text-center text-caption text-text-muted">
        Ninguém na fila agora.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <QueueProductDrawer
        open={productFor !== null}
        entryId={productFor?.id ?? null}
        clientName={productFor?.clientName ?? "Cliente"}
        ticket={productFor?.ticket ?? 0}
        products={products}
        onClose={() => {
          setProductFor(null);
          router.refresh();
        }}
      />

      {optimistic.map((it) => {
        const isOpen = panel?.id === it.id && it.status === "WAITING";
        const rowError = error?.id === it.id ? error.msg : null;
        return (
          <div key={it.id} className="flex flex-col gap-3 rounded-lg border border-border bg-surface px-4 py-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-display text-h4 font-black text-accent tabular">#{it.ticket}</span>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="truncate text-body font-semibold text-text">{it.clientName}</span>
                  {it.hasPlan && (
                    <span className="shrink-0 rounded-pill bg-accent-wash px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-accent">
                      Plano
                    </span>
                  )}
                </div>
                <div className="truncate text-caption text-text-muted">
                  {it.service ?? "Serviço a definir"}
                  {it.barber ? ` · ${it.barber}` : ""}
                </div>
                {it.productCount > 0 && (
                  <div className="text-caption text-accent tabular">
                    {it.productCount} produto(s) · {formatBRL(it.productTotal)}
                  </div>
                )}
              </div>
              <Badge variant={it.status === "IN_SERVICE" ? "success" : "warning"} className="ml-auto">
                {it.status === "IN_SERVICE" ? "Em atendimento" : "Aguardando"}
              </Badge>

              {it.status === "WAITING" ? (
                <div className="flex w-full flex-wrap gap-2 sm:w-auto">
                  <Button className="h-11" size="sm" onClick={() => open(it, "call")} disabled={pending}>
                    <Play size={14} /> Chamar
                  </Button>
                  <Button className="h-11" size="sm" variant="outline" onClick={() => open(it, "barber")} disabled={pending}>
                    <Scissors size={14} /> Barbeiro
                  </Button>
                  <Button
                    className="h-11"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setError(null);
                      setProductFor(it);
                    }}
                    disabled={pending}
                  >
                    <Package size={14} /> Adicionar produto
                  </Button>
                  <Button
                    className="h-11"
                    size="sm"
                    variant="outline"
                    onClick={() => run(it.id, () => callQueue(it.id))}
                    loading={pending && busyId === it.id}
                    disabled={pending}
                  >
                    <Bell size={14} /> Avisar na TV
                  </Button>
                  <Button
                    className="h-11 w-11 px-0"
                    size="sm"
                    variant="outline"
                    aria-label={`Remover a senha #${it.ticket} da fila`}
                    onClick={() => run(it.id, () => removeQueue(it.id), { type: "remove", id: it.id })}
                    loading={pending && busyId === it.id}
                    disabled={pending}
                  >
                    <X size={14} />
                  </Button>
                </div>
              ) : (
                <Button
                  className="h-11"
                  size="sm"
                  onClick={() => run(it.id, () => finishQueue(it.id), { type: "finish", id: it.id })}
                  loading={pending && busyId === it.id}
                  disabled={pending}
                >
                  <Check size={14} /> Concluir
                </Button>
              )}
            </div>

            {isOpen && panel && (
              <div className="flex flex-col gap-3 rounded-md border border-border-subtle p-3">
                {barbers.length > 0 ? (
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor={`fila-barbeiro-${it.id}`}>Barbeiro</Label>
                    <select
                      id={`fila-barbeiro-${it.id}`}
                      value={panel.barberId}
                      disabled={pending}
                      onChange={(e) => {
                        setPanel({ ...panel, barberId: e.target.value });
                        setError(null);
                      }}
                      className={selectCls}
                    >
                      <option value="">Qualquer barbeiro</option>
                      {barbers.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <p className="text-caption text-text-muted">Cadastre um barbeiro para escolher quem atende.</p>
                )}

                <div className="flex flex-wrap gap-2">
                  {panel.mode === "call" ? (
                    <Button
                      className="h-11"
                      loading={pending}
                      onClick={() => {
                        const barberId = panel.barberId || null;
                        run(
                          it.id,
                          () => startQueue(it.id, { barberId }),
                          {
                            type: "start",
                            id: it.id,
                            barberId,
                            barberName: barberId ? (barbers.find((b) => b.id === barberId)?.name ?? null) : null,
                          },
                          { closePanel: true }
                        );
                      }}
                    >
                      <Play size={14} /> Chamar
                    </Button>
                  ) : (
                    barbers.length > 0 && (
                      <Button
                        className="h-11"
                        loading={pending}
                        onClick={() => {
                          const barberId = panel.barberId || null;
                          run(
                            it.id,
                            () => setQueueEntryBarber(it.id, barberId),
                            {
                              type: "barber",
                              id: it.id,
                              barberId,
                              barberName: barberId ? (barbers.find((b) => b.id === barberId)?.name ?? null) : null,
                            },
                            { closePanel: true }
                          );
                        }}
                      >
                        <Check size={14} /> Salvar barbeiro
                      </Button>
                    )
                  )}
                  <Button className="h-11" variant="ghost" disabled={pending} onClick={() => setPanel(null)}>
                    Cancelar
                  </Button>
                </div>
              </div>
            )}

            {rowError && (
              <p role="alert" className="text-caption text-danger-strong">
                {rowError}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
