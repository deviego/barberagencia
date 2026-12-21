"use client";

import { useOptimistic, useState, useTransition } from "react";
import { formatInSaoPaulo } from "@/lib/datetime";
import { Baby, NotebookPen, Play, Plus, Trash2, Scissors, Package } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Drawer } from "@/components/ui/drawer";
import { ServiceTimer } from "@/components/service-timer";
import { showErrorToast, userFacingError } from "@/components/ui/error-toast";
import { formatBRL, cn } from "@/lib/utils";
import { startService, addComandaItem, removeComandaItem, finalizeComanda } from "@/features/admin/actions";
import { FalarComCliente } from "@/features/admin/components/falar-com-cliente";
import { applyComandaOp, type ComandaOp } from "@/features/admin/optimistic";

function reduceComandas(list: Comanda[], op: ComandaOp) {
  return applyComandaOp(list, op);
}

function one<T>(rel: T | T[] | null | undefined): T | null {
  if (!rel) return null;
  return Array.isArray(rel) ? (rel[0] ?? null) : rel;
}

interface Item {
  id: string;
  kind: string;
  name: string;
  price_brl: number;
  qty: number;
  covered_by_plan: boolean;
  duration_min: number;
}
interface Comanda {
  id: string;
  start_at: string;
  status: string;
  service_started_at: string | null;
  service_ended_at: string | null;
  payment_method: string | null;
  observations: string | null;
  clients: unknown;
  barbers: unknown;
  children: unknown;
  appointment_items: Item[] | null;
  queue_waiting?: boolean;
}
interface Service { id: string; name: string; price_brl: number; duration_min: number }
interface Product { id: string; name: string; price_brl: number }

const METHODS = [
  { value: "PIX", label: "PIX" },
  { value: "CARD_CREDIT", label: "Crédito" },
  { value: "CARD_DEBIT", label: "Débito" },
  { value: "CASH", label: "Dinheiro" },
];

interface ClientRef {
  name: string;
  phone?: string | null;
}

function clientOf(c: Comanda): ClientRef | null {
  return one(c.clients as ClientRef[] | ClientRef | null);
}

function nameOf(c: Comanda) {
  return clientOf(c)?.name ?? "Cliente";
}

function phoneOf(c: Comanda) {
  return clientOf(c)?.phone ?? null;
}

function itemsOf(c: Comanda) {
  return c.appointment_items ?? [];
}
function totalOf(c: Comanda) {
  return itemsOf(c).reduce((s, i) => (i.covered_by_plan ? s : s + Number(i.price_brl) * i.qty), 0);
}

export function ComandaPanel({
  comandas,
  services,
  products,
  initialOpenId = null,
}: {
  comandas: Comanda[];
  services: Service[];
  products: Product[];
  initialOpenId?: string | null;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(
    initialOpenId && comandas.some((c) => c.id === initialOpenId) ? initialOpenId : null
  );
  const [method, setMethod] = useState("PIX");
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [optimistic, apply] = useOptimistic(comandas, reduceComandas);

  const selected = optimistic.find((c) => c.id === selectedId) ?? null;

  function run(op: ComandaOp, fn: () => Promise<{ ok: boolean; error?: string }>, fallback: string) {
    if (pending) return;
    setError(null);
    setBusy(op.type);
    startTransition(async () => {
      apply(op);
      const res = await fn();
      setBusy(null);
      if (!res.ok) {
        const msg = userFacingError(res.error, fallback);
        setError(msg);
        showErrorToast(msg);
      }
    });
  }

  const active = optimistic.filter((c) => c.status !== "DONE");
  const done = optimistic.filter((c) => c.status === "DONE");

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-h3 font-bold text-text">Pedidos de hoje</h1>

      {optimistic.length === 0 && (
        <p className="rounded-lg border border-dashed border-border bg-surface p-10 text-center text-text-muted">
          Nenhum atendimento confirmado para hoje.
        </p>
      )}

      {active.length > 0 && (
        <div className="grid gap-3 md:grid-cols-2">
          {active.map((c) => {
            const inService = !!c.service_started_at;
            return (
              <button
                key={c.id}
                onClick={() => {
                  setSelectedId(c.id);
                  if (c.payment_method) setMethod(c.payment_method);
                }}
                className={cn(
                  "flex flex-col gap-2 rounded-lg border bg-surface p-4 text-left transition-colors hover:border-accent",
                  inService ? "border-2 border-accent" : "border-border"
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="text-body font-semibold text-text">{nameOf(c)}</span>
                  {inService ? (
                    <Badge variant="accent">Em atendimento</Badge>
                  ) : c.queue_waiting ? (
                    <Badge variant="warning">Na fila</Badge>
                  ) : (
                    <Badge variant="warning">Aguardando</Badge>
                  )}
                </div>
                <div className="text-caption text-text-muted tabular">
                  {formatInSaoPaulo(c.start_at, "HH:mm")} · {itemsOf(c).length} item(ns)
                </div>
                <div className="text-body font-bold text-accent tabular">{formatBRL(totalOf(c))}</div>
              </button>
            );
          })}
        </div>
      )}

      {done.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="text-overline uppercase text-text-muted">Finalizados hoje</div>
          {done.map((c) => (
            <button
              key={c.id}
              onClick={() => setSelectedId(c.id)}
              className="flex items-center justify-between rounded-lg border border-border-subtle bg-surface px-4 py-3 text-left transition-colors hover:border-accent"
            >
              <span className="text-body text-text">{nameOf(c)}</span>
              <div className="flex items-center gap-3">
                <span className="text-caption text-text-muted tabular">{formatBRL(totalOf(c))}</span>
                <Badge variant="success">Atendido</Badge>
              </div>
            </button>
          ))}
        </div>
      )}

      <Drawer
        open={selected !== null}
        onClose={() => setSelectedId(null)}
        title={selected ? `Pedido · ${nameOf(selected)}` : "Pedido"}
        footer={
          selected && selected.status !== "DONE" ? (
            selected.service_started_at ? (
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {METHODS.map((m) => (
                    <button
                      key={m.value}
                      onClick={() => setMethod(m.value)}
                      className={cn(
                        "rounded-pill border px-3 py-1.5 text-caption transition-colors",
                        method === m.value ? "border-2 border-accent bg-accent-wash text-accent" : "border-border text-text-2"
                      )}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <Button
                  className="w-full"
                  loading={pending && busy === "finish"}
                  disabled={pending}
                  onClick={() =>
                    run(
                      { type: "finish", id: selected.id, at: new Date().toISOString(), method },
                      () => finalizeComanda(selected.id, method),
                      "Não foi possível finalizar a comanda. Tente de novo."
                    )
                  }
                >
                  Finalizar e lançar {formatBRL(totalOf(selected))}
                </Button>
              </div>
            ) : selected.queue_waiting ? (
              <p className="text-center text-caption text-text-muted">
                Cliente na fila. Chame pela Fila para iniciar o atendimento.
              </p>
            ) : (
              <Button
                className="w-full"
                loading={pending && busy === "start"}
                disabled={pending}
                onClick={() =>
                  run(
                    { type: "start", id: selected.id, at: new Date().toISOString() },
                    () => startService(selected.id),
                    "Não foi possível iniciar o atendimento. Tente de novo."
                  )
                }
              >
                <Play size={16} /> Iniciar atendimento
              </Button>
            )
          ) : undefined
        }
      >
        {selected && (
          <div className="flex flex-col gap-4">
            <FalarComCliente phone={phoneOf(selected)} />
            {(() => {
              const child = one(selected.children as { name: string; age?: number | null }[] | { name: string; age?: number | null } | null);
              return child ? (
                <div className="flex items-center gap-2 rounded-md border border-accent bg-accent-wash px-3 py-2 text-caption text-accent">
                  <Baby size={15} />
                  <span>
                    Corte infantil para <strong>{child.name}</strong>
                    {child.age != null ? ` (${child.age} anos)` : ""}
                  </span>
                </div>
              ) : null;
            })()}

            {selected.observations && (
              <div className="flex items-start gap-2 rounded-md border border-border-subtle bg-inset px-3 py-2 text-caption text-text-2">
                <NotebookPen size={15} className="mt-0.5 flex-shrink-0 text-text-muted" />
                <span>
                  <span className="font-semibold text-text">Observações: </span>
                  {selected.observations}
                </span>
              </div>
            )}

            {selected.service_started_at && selected.status !== "DONE" && (
              <div className="rounded-md border border-accent bg-accent-wash p-3">
                <ServiceTimer
                  startedAt={selected.service_started_at}
                  estimateMin={itemsOf(selected).reduce((s, i) => s + (i.kind === "service" ? i.duration_min * i.qty : 0), 0)}
                />
              </div>
            )}

            {/* Itens */}
            <div className="flex flex-col gap-2">
              <div className="text-overline uppercase text-text-muted">Itens</div>
              {itemsOf(selected).map((it) => (
                <div key={it.id} className="flex items-center justify-between rounded-md border border-border-subtle px-3 py-2">
                  <span className="flex items-center gap-2 text-body text-text">
                    {it.kind === "service" ? <Scissors size={14} className="text-accent" /> : <Package size={14} className="text-accent" />}
                    {it.qty > 1 ? `${it.qty}x ` : ""}
                    {it.name}
                  </span>
                  <div className="flex items-center gap-2">
                    {it.covered_by_plan ? (
                      <span className="text-caption font-semibold text-accent">Plano</span>
                    ) : (
                      <span className="text-body tabular text-text">{formatBRL(Number(it.price_brl) * it.qty)}</span>
                    )}
                    {selected.status !== "DONE" && !it.covered_by_plan && (
                      <button
                        disabled={pending}
                        onClick={() =>
                          run(
                            { type: "remove", itemId: it.id },
                            () => removeComandaItem(it.id),
                            "Não foi possível remover o item. Tente de novo."
                          )
                        }
                        aria-label="Remover"
                        className="text-text-muted transition-colors hover:text-danger"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
              <div className="flex items-center justify-between border-t border-border-subtle pt-2">
                <span className="text-body font-semibold text-text">Total no local</span>
                <span className="text-h5 font-bold text-accent tabular">{formatBRL(totalOf(selected))}</span>
              </div>
            </div>

            {/* Adicionar: produto vale também com o cliente ainda na fila. */}
            {selected.status !== "DONE" && (
              <div className="flex flex-col gap-3">
                {!selected.queue_waiting && (
                  <div>
                    <div className="mb-1.5 text-overline uppercase text-text-muted">Adicionar serviço</div>
                    <div className="flex flex-wrap gap-2">
                      {services.map((s) => (
                        <button
                          key={s.id}
                          disabled={pending}
                          onClick={() =>
                            run(
                              {
                                type: "add",
                                appointmentId: selected.id,
                                item: {
                                  id: `opt-${s.id}-${Date.now()}`,
                                  kind: "service",
                                  name: s.name,
                                  price_brl: s.price_brl,
                                  qty: 1,
                                  covered_by_plan: false,
                                  duration_min: s.duration_min,
                                },
                              },
                              () =>
                                addComandaItem(selected.id, {
                                  kind: "service",
                                  refId: s.id,
                                  name: s.name,
                                  priceBRL: s.price_brl,
                                  qty: 1,
                                  durationMin: s.duration_min,
                                }),
                              "Não foi possível adicionar o item. Tente de novo."
                            )
                          }
                          className="flex items-center gap-1 rounded-pill border border-border px-3 py-1.5 text-caption text-text-2 transition-colors hover:border-accent hover:text-accent"
                        >
                          <Plus size={13} /> {s.name} · {formatBRL(s.price_brl)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {products.length > 0 && (
                  <div>
                    <div className="mb-1.5 text-overline uppercase text-text-muted">Adicionar produto</div>
                    <div className="flex flex-wrap gap-2">
                      {products.map((p) => (
                        <button
                          key={p.id}
                          disabled={pending}
                          onClick={() =>
                            run(
                              {
                                type: "add",
                                appointmentId: selected.id,
                                item: {
                                  id: `opt-${p.id}-${Date.now()}`,
                                  kind: "product",
                                  name: p.name,
                                  price_brl: p.price_brl,
                                  qty: 1,
                                  covered_by_plan: false,
                                  duration_min: 0,
                                },
                              },
                              () =>
                                addComandaItem(selected.id, {
                                  kind: "product",
                                  refId: p.id,
                                  name: p.name,
                                  priceBRL: p.price_brl,
                                  qty: 1,
                                }),
                              "Não foi possível adicionar o item. Tente de novo."
                            )
                          }
                          className="flex items-center gap-1 rounded-pill border border-border px-3 py-1.5 text-caption text-text-2 transition-colors hover:border-accent hover:text-accent"
                        >
                          <Plus size={13} /> {p.name} · {formatBRL(p.price_brl)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {error && <p className="text-caption text-danger">{error}</p>}
          </div>
        )}
      </Drawer>
    </div>
  );
}
