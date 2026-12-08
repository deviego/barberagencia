"use client";

import { useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addSaoPauloDays, formatInSaoPaulo, formatSaoPauloDay, saoPauloDayKey } from "@/lib/datetime";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Drawer } from "@/components/ui/drawer";
import { showErrorToast, userFacingError } from "@/components/ui/error-toast";
import { adminCancelAppointment, markDone, markNoShow, startService } from "@/features/admin/actions";
import { applyAgendaOp, type AgendaOp } from "@/features/admin/optimistic";
import { cn, formatBRL } from "@/lib/utils";

function reduceAgenda(list: Appt[], op: AgendaOp) {
  return applyAgendaOp(list, op);
}

function one<T>(rel: T | T[] | null | undefined): T | null {
  if (!rel) return null;
  return Array.isArray(rel) ? (rel[0] ?? null) : rel;
}

interface ComandaItem {
  kind: string;
  name: string;
  price_brl: number;
  qty: number;
  covered_by_plan: boolean;
}
interface Appt {
  id: string;
  start_at: string;
  status: string;
  no_show: boolean;
  barber_id: string | null;
  clients: unknown;
  services: unknown;
  combo_plans: unknown;
  children?: unknown;
  observations?: string | null;
  appointment_items?: ComandaItem[] | null;
}
interface Barber { id: string; name: string }

const STATUS: Record<string, { label: string; cls: string }> = {
  REQUESTED: { label: "Aguardando", cls: "border-warning bg-warning-bg text-warning-strong" },
  CONFIRMED: { label: "Confirmado", cls: "border-accent bg-accent-wash text-accent" },
  ALT_OFFERED: { label: "Outro horário", cls: "border-info bg-info-bg text-info" },
  DONE: { label: "Atendido", cls: "border-success bg-success-bg text-success-strong" },
  CANCELLED: { label: "Cancelado", cls: "border-border bg-inset text-text-muted" },
  EXPIRED: { label: "Expirado", cls: "border-border bg-inset text-text-muted" },
};

function nameOf(a: Appt) {
  return one(a.clients as { name: string }[] | { name: string })?.name ?? "Cliente";
}
function serviceOf(a: Appt) {
  return (
    one(a.services as { name: string }[] | { name: string })?.name ??
    one(a.combo_plans as { name: string }[] | { name: string })?.name ??
    "Serviço"
  );
}

export function AgendaBoard({
  barbers,
  appointments,
  view = "day",
  weekStart,
}: {
  barbers: Barber[];
  appointments: Appt[];
  view?: "day" | "week";
  weekStart?: string; // yyyy-MM-dd (1º dia da semana)
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<Appt | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [optimistic, apply] = useOptimistic(appointments, reduceAgenda);

  function open(a: Appt) {
    setConfirming(false);
    setSelected(a);
  }
  function close() {
    setConfirming(false);
    setSelected(null);
  }

  function act(
    op: AgendaOp,
    fn: (id: string) => Promise<{ ok: boolean; error?: string }>,
    fallback: string
  ) {
    if (!selected || pending) return;
    const current = selected;
    setBusy(op.type);
    close();
    startTransition(async () => {
      apply(op);
      const res = await fn(current.id);
      setBusy(null);
      if (!res.ok) {
        setSelected(current);
        showErrorToast(userFacingError(res.error, fallback));
      }
    });
  }

  // Inicia o atendimento e leva para a comanda (Pedidos) já aberta naquele cliente.
  // Sem refazer a agenda: o WhatsApp sai depois, e a página de pedidos lê o horário já iniciado.
  function iniciarAtendimento() {
    if (!selected || pending) return;
    const id = selected.id;
    setBusy("start");
    startTransition(async () => {
      const res = await startService(id, { revalidate: false });
      setBusy(null);
      if (!res.ok) {
        showErrorToast(userFacingError(res.error, "Não foi possível iniciar o atendimento. Tente de novo."));
        return;
      }
      close();
      router.push(`/admin/pedidos?open=${id}`);
    });
  }

  function renderChip(a: Appt, withDay = false) {
    const st = STATUS[a.status] ?? STATUS.REQUESTED;
    return (
      <button
        key={a.id}
        onClick={() => open(a)}
        className={cn("w-full rounded-md border px-3 py-2 text-left transition-transform hover:scale-[1.01]", st.cls)}
      >
        <div className="flex items-center justify-between">
          <span className="text-caption font-bold tabular">
            {formatInSaoPaulo(a.start_at, withDay ? "dd/MM HH:mm" : "HH:mm")}
          </span>
          <span className="text-[10px] uppercase opacity-80">{st.label}</span>
        </div>
        <div className="text-caption font-semibold">{nameOf(a)}</div>
        <div className="text-[11px] opacity-80">{serviceOf(a)}</div>
      </button>
    );
  }

  // ----- Visão SEMANA: 7 colunas por dia -----
  if (view === "week" && weekStart) {
    const days = Array.from({ length: 7 }, (_, i) => addSaoPauloDays(weekStart, i));
    return (
      <>
        <div className="grid gap-3 md:grid-cols-7">
          {days.map((key) => {
            const list = optimistic.filter((a) => saoPauloDayKey(a.start_at) === key);
            return (
              <div key={key} className="rounded-lg border border-border bg-surface p-3">
                <div className="mb-2 text-center">
                  <div className="text-caption font-semibold capitalize text-text">
                    {formatSaoPauloDay(key, "EEE")}
                  </div>
                  <div className="text-h5 font-bold tabular text-text">{formatSaoPauloDay(key, "dd")}</div>
                </div>
                <div className="flex flex-col gap-2">
                  {list.length === 0 && (
                    <p className="py-2 text-center text-[11px] text-text-muted">—</p>
                  )}
                  {list.map((a) => renderChip(a, true))}
                </div>
              </div>
            );
          })}
        </div>
        {detailDrawer()}
      </>
    );
  }

  // ----- Visão DIA: colunas por barbeiro -----
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {barbers.map((b) => {
        const list = optimistic.filter((a) => a.barber_id === b.id);
        return (
          <div key={b.id} className="rounded-lg border border-border bg-surface p-4">
            <div className="mb-3 flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent-wash text-caption font-bold text-accent">
                {b.name.charAt(0)}
              </span>
              <div>
                <div className="text-body font-semibold text-text">{b.name}</div>
                <div className="text-caption text-text-muted">{list.length} agendamento(s)</div>
              </div>
            </div>
            <div className="flex flex-col gap-2">
              {list.length === 0 && (
                <p className="rounded-md border border-dashed border-border-subtle py-4 text-center text-caption text-text-muted">
                  Sem agendamentos.
                </p>
              )}
              {list.map((a) => renderChip(a))}
            </div>
          </div>
        );
      })}

      {detailDrawer()}
    </div>
  );

  function detailDrawer() {
    return (
      <Drawer
        open={selected !== null}
        onClose={close}
        title="Detalhe do agendamento"
        footer={
          selected && (selected.status === "REQUESTED" || selected.status === "CONFIRMED") ? (
            confirming ? (
              <div className="flex flex-col gap-2">
                <p className="text-caption text-text-muted">O cliente chegou. O que deseja fazer?</p>
                <Button className="w-full" loading={pending && busy === "start"} disabled={pending} onClick={iniciarAtendimento}>
                  Iniciar atendimento
                </Button>
                <Button
                  variant="secondary"
                  className="w-full"
                  loading={pending && busy === "done"}
                  disabled={pending}
                  onClick={() => act({ type: "done", id: selected.id }, markDone, "Não foi possível confirmar a presença. Tente de novo.")}
                >
                  Somente confirmar presença
                </Button>
                <Button variant="ghost" className="w-full" disabled={pending} onClick={() => setConfirming(false)}>
                  Voltar
                </Button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <Button className="w-full" disabled={pending} onClick={() => setConfirming(true)}>
                  Confirmar presença
                </Button>
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    className="flex-1"
                    loading={pending && busy === "noshow"}
                    disabled={pending}
                    onClick={() => act({ type: "noshow", id: selected.id }, markNoShow, "Não foi possível marcar a falta. Tente de novo.")}
                  >
                    Não compareceu
                  </Button>
                  <Button
                    variant="ghost"
                    className="flex-1"
                    loading={pending && busy === "cancel"}
                    disabled={pending}
                    onClick={() => act({ type: "cancel", id: selected.id }, adminCancelAppointment, "Não foi possível cancelar. Tente de novo.")}
                  >
                    Cancelar
                  </Button>
                </div>
              </div>
            )
          ) : undefined
        }
      >
        {selected && (
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-accent text-body font-bold text-text-inverse">
                {nameOf(selected).charAt(0)}
              </span>
              <div>
                <div className="text-body font-semibold text-text">{nameOf(selected)}</div>
                <Badge variant="neutral">{(STATUS[selected.status] ?? STATUS.REQUESTED).label}</Badge>
              </div>
            </div>
            <dl className="flex flex-col gap-2 rounded-md border border-border-subtle p-3 text-body">
              <Row label="Serviço" value={serviceOf(selected)} />
              {(() => {
                const child = one(selected.children as { name: string; age?: number | null }[] | { name: string; age?: number | null } | null);
                return child ? (
                  <Row label="Criança" value={`${child.name}${child.age != null ? ` (${child.age} anos)` : ""}`} />
                ) : null;
              })()}
              <Row
                label="Horário"
                value={formatInSaoPaulo(selected.start_at, "EEE, dd MMM · HH:mm")}
              />
              <Row label="Falta" value={selected.no_show ? "Sim" : "Não"} />
              {selected.observations && <Row label="Observações" value={selected.observations} />}
            </dl>
            {(selected.appointment_items?.length ?? 0) > 0 && (
              <div className="flex flex-col gap-1.5 rounded-md border border-border-subtle p-3 text-body">
                <div className="text-overline uppercase text-text-muted">Pedido</div>
                {selected.appointment_items!.map((it, i) => (
                  <div key={i} className="flex items-center justify-between text-caption">
                    <span className="text-text-2">
                      {it.qty > 1 ? `${it.qty}x ` : ""}
                      {it.name}
                    </span>
                    {it.covered_by_plan ? (
                      <span className="font-semibold text-accent">Plano</span>
                    ) : (
                      <span className="tabular text-text">{formatBRL(it.price_brl * it.qty)}</span>
                    )}
                  </div>
                ))}
                <div className="mt-1 flex items-center justify-between border-t border-border-subtle pt-1.5 text-caption">
                  <span className="font-semibold text-text">A receber no local</span>
                  <span className="tabular font-bold text-accent">
                    {formatBRL(
                      selected.appointment_items!.reduce(
                        (s, it) => (it.covered_by_plan ? s : s + it.price_brl * it.qty),
                        0
                      )
                    )}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}
      </Drawer>
    );
  }
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <dt className="text-caption text-text-muted">{label}</dt>
      <dd className="text-text">{value}</dd>
    </div>
  );
}
