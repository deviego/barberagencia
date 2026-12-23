"use client";

import { useEffect, useState, useTransition } from "react";
import { Package, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { showErrorToast, userFacingError } from "@/components/ui/error-toast";
import { formatBRL } from "@/lib/utils";
import { addComandaItem, removeComandaItem } from "@/features/admin/actions";
import { openQueueComanda, type QueueComandaItem } from "../actions";

type Product = { id: string; name: string; price_brl: number };

function totalOf(items: QueueComandaItem[]) {
  return items.reduce((s, i) => (i.covered_by_plan ? s : s + Number(i.price_brl) * i.qty), 0);
}

/** Lança produto na comanda da senha que ainda espera, sem iniciar o atendimento. */
export function QueueProductDrawer({
  open,
  entryId,
  clientName,
  ticket,
  products,
  onClose,
}: {
  open: boolean;
  entryId: string | null;
  clientName: string;
  ticket: number;
  products: Product[];
  onClose: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [appointmentId, setAppointmentId] = useState<string | null>(null);
  const [items, setItems] = useState<QueueComandaItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !entryId) return;
    let cancelled = false;
    setError(null);
    setItems([]);
    setAppointmentId(null);
    startTransition(async () => {
      const res = await openQueueComanda(entryId);
      if (cancelled) return;
      if (!res.ok) {
        const msg = userFacingError(res.error, "Não foi possível abrir a comanda. Tente de novo.");
        setError(msg);
        showErrorToast(msg);
        return;
      }
      setAppointmentId(res.appointmentId);
      setItems(res.items);
    });
    return () => {
      cancelled = true;
    };
  }, [open, entryId]);

  function add(product: Product) {
    if (!appointmentId || !entryId || pending) return;
    setError(null);
    startTransition(async () => {
      const res = await addComandaItem(appointmentId, {
        kind: "product",
        refId: product.id,
        name: product.name,
        priceBRL: product.price_brl,
        qty: 1,
      });
      if (!res.ok) {
        const msg = userFacingError(res.error, "Não foi possível adicionar o item. Tente de novo.");
        setError(msg);
        showErrorToast(msg);
        return;
      }
      const refreshed = await openQueueComanda(entryId);
      if (refreshed.ok) setItems(refreshed.items);
    });
  }

  function remove(itemId: string) {
    if (pending) return;
    setError(null);
    startTransition(async () => {
      const res = await removeComandaItem(itemId);
      if (!res.ok) {
        const msg = userFacingError(res.error, "Não foi possível remover o item. Tente de novo.");
        setError(msg);
        showErrorToast(msg);
        return;
      }
      setItems((cur) => cur.filter((it) => it.id !== itemId));
    });
  }

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={`Produtos · #${ticket} ${clientName}`}
      footer={
        <Button className="w-full" variant="outline" onClick={onClose} disabled={pending}>
          Fechar
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-caption text-text-muted">
          O cliente continua aguardando na fila. O atendimento só começa quando você chamar.
        </p>

        <div className="flex flex-col gap-2">
          <div className="text-overline uppercase text-text-muted">Itens</div>
          {items.length === 0 && (
            <p className="rounded-md border border-dashed border-border-subtle px-3 py-4 text-center text-caption text-text-muted">
              Nenhum produto nesta comanda ainda.
            </p>
          )}
          {items.map((it) => (
            <div key={it.id} className="flex items-center justify-between rounded-md border border-border-subtle px-3 py-2">
              <span className="flex items-center gap-2 text-body text-text">
                <Package size={14} className="text-accent" />
                {it.qty > 1 ? `${it.qty}x ` : ""}
                {it.name}
              </span>
              <div className="flex items-center gap-2">
                <span className="text-body tabular text-text">{formatBRL(Number(it.price_brl) * it.qty)}</span>
                {!it.covered_by_plan && (
                  <button
                    disabled={pending}
                    onClick={() => remove(it.id)}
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
            <span className="text-h5 font-bold text-accent tabular">{formatBRL(totalOf(items))}</span>
          </div>
        </div>

        {products.length > 0 ? (
          <div>
            <div className="mb-1.5 text-overline uppercase text-text-muted">Adicionar produto</div>
            <div className="flex flex-wrap gap-2">
              {products.map((p) => (
                <button
                  key={p.id}
                  disabled={pending || !appointmentId}
                  onClick={() => add(p)}
                  className="flex items-center gap-1 rounded-pill border border-border px-3 py-1.5 text-caption text-text-2 transition-colors hover:border-accent hover:text-accent"
                >
                  <Plus size={13} /> {p.name} · {formatBRL(p.price_brl)}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <p className="text-caption text-text-muted">Cadastre produtos para lançar na comanda.</p>
        )}

        {error && <p className="text-caption text-danger">{error}</p>}
      </div>
    </Drawer>
  );
}
