"use client";

import { useMemo, useState, useTransition } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/input";
import { previewBroadcast, sendBroadcast } from "@/features/disparos/actions";
import {
  BROADCAST_FILTERS,
  DISPARO_BATCH,
  DISPARO_DAILY_LIMIT,
  DISPARO_HOURLY_LIMIT,
  DISPARO_MIN_GAP_MS,
  type BroadcastFilterId,
} from "@/features/disparos/rules";
import type { DisparoClientOption } from "@/features/disparos/types";

type Preview = {
  filterLabel: string;
  count: number;
  optOut: number;
  noPhone: number;
  names: string[];
  batch: number;
};

export function BulkForm({ clients, clientsTruncated }: { clients: DisparoClientOption[]; clientsTruncated: boolean }) {
  const [filter, setFilter] = useState<BroadcastFilterId>("todos");
  const [message, setMessage] = useState("Oi, {nome}! Temos um horário te esperando esta semana.");
  const [picked, setPicked] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [expectedCount, setExpectedCount] = useState<number | null>(null);
  const [broadcastId, setBroadcastId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const withPhone = clients.filter((row) => row.phone);
  const needle = query.trim().toLowerCase();
  const visible = useMemo(
    () => withPhone.filter((row) => (!needle ? true : row.name.toLowerCase().includes(needle))).slice(0, 80),
    [withPhone, needle]
  );

  function resetPreview() {
    setPreview(null);
    setExpectedCount(null);
    setBroadcastId(null);
    setResult(null);
  }

  function toggle(id: string) {
    setPicked((curr) => (curr.includes(id) ? curr.filter((item) => item !== id) : [...curr, id]));
    resetPreview();
  }

  function review() {
    setError(null);
    setResult(null);
    startTransition(async () => {
      const res = await previewBroadcast({ filter, message, clientIds: picked });
      if (!res.ok) {
        setPreview(null);
        setExpectedCount(null);
        setError(res.error);
        return;
      }
      setPreview(res);
      setExpectedCount(res.count);
      setBroadcastId(null);
    });
  }

  function confirmSend() {
    if (!preview || expectedCount == null || expectedCount < 1) return;
    setError(null);
    startTransition(async () => {
      const res = await sendBroadcast({
        filter,
        message,
        clientIds: picked,
        confirm: true,
        expectedCount,
        broadcastId: broadcastId ?? undefined,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setBroadcastId(res.broadcastId);
      setExpectedCount(res.remaining);
      const parts = [
        `Enviadas: ${res.sent}.`,
        res.failed ? `Falhas: ${res.failed}.` : "",
        res.remaining > 0 ? `Ainda faltam ${res.remaining}. Confirme de novo para o próximo lote.` : "Lista encerrada.",
        res.notice ?? "",
      ].filter(Boolean);
      setResult(parts.join(" "));
      if (res.remaining === 0) setPreview(null);
    });
  }

  const gapSeconds = Math.round(DISPARO_MIN_GAP_MS / 1000);

  return (
    <div className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5">
      <div className="text-overline uppercase text-text-muted">Disparo em massa</div>
      <p className="text-body text-text-2">
        Uma mensagem para vários clientes. Quem pediu para sair das campanhas fica de fora. Cada confirmação envia no máximo {DISPARO_BATCH} mensagens, com {gapSeconds} segundos entre uma e outra, até {DISPARO_HOURLY_LIMIT} por hora e {DISPARO_DAILY_LIMIT} por dia.
      </p>
      <div className="flex flex-col gap-1.5">
        <Label>Quem recebe</Label>
        <div className="flex flex-wrap gap-2">
          {BROADCAST_FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setFilter(item.id);
                resetPreview();
              }}
              className={`rounded-pill border px-3 py-1.5 text-caption ${filter === item.id ? "border-2 border-accent bg-accent-wash text-accent" : "border-border text-text-2"}`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
      {filter === "escolhidos" && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="massa-busca">Buscar na lista</Label>
          <input
            id="massa-busca"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Nome do cliente"
            className="h-10 rounded-md border border-border bg-inset px-3 text-body text-text"
          />
          <div className="flex max-h-52 flex-col gap-1 overflow-y-auto rounded-md border border-border p-2">
            {visible.length === 0 && <p className="px-2 py-4 text-center text-caption text-text-muted">Nenhum cliente com WhatsApp.</p>}
            {visible.map((row) => {
              const on = picked.includes(row.id);
              return (
                <label key={row.id} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-body text-text hover:bg-inset">
                  <input type="checkbox" checked={on} onChange={() => toggle(row.id)} />
                  {row.name}
                </label>
              );
            })}
          </div>
          <p className="text-caption text-text-muted">
            {picked.length} selecionado{picked.length === 1 ? "" : "s"}.
            {clientsTruncated ? " A busca usa os primeiros 200 clientes." : ""}
          </p>
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="massa-mensagem">Mensagem</Label>
        <textarea
          id="massa-mensagem"
          rows={4}
          value={message}
          onChange={(e) => {
            setMessage(e.target.value);
            resetPreview();
          }}
          className="rounded-md border border-border bg-inset p-3 text-body text-text focus-visible:border-focus focus-visible:outline-none"
        />
        <p className="text-caption text-text-muted">Use {"{nome}"} para o primeiro nome. A linha de descadastro entra no final.</p>
      </div>
      {preview && expectedCount === 0 && (
        <p className="text-caption text-text-2">Ninguém desta lista pode receber a mensagem (descadastro ou sem WhatsApp).</p>
      )}
      {preview && expectedCount != null && expectedCount > 0 && (
        <div className="flex flex-col gap-2 rounded-md border border-accent/40 bg-accent-wash px-4 py-3 text-caption text-text-2">
          <p>
            <strong className="text-text">{preview.filterLabel}.</strong> {expectedCount}{" "}
            {expectedCount === 1 ? "pessoa recebe" : "pessoas recebem"} esta confirmação
            {broadcastId ? " (restante do lote)" : ""}.
          </p>
          {preview.optOut > 0 ? <p>{preview.optOut} descadastrados ficam de fora.</p> : null}
          {preview.noPhone > 0 ? <p>{preview.noPhone} sem WhatsApp válido ficam de fora.</p> : null}
          {preview.names.length > 0 && !broadcastId ? <p>Primeiros nomes: {preview.names.join(", ")}.</p> : null}
          <p>Confirme para enviar. Sem esta confirmação, nada sai.</p>
        </div>
      )}
      {error && (
        <p className="text-caption text-danger" role="alert">
          {error}
        </p>
      )}
      {result && <p className="text-caption text-text">{result}</p>}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {!broadcastId && (
          <Button type="button" variant="outline" loading={pending} onClick={review}>
            Ver destinatários
          </Button>
        )}
        <Button type="button" loading={pending} disabled={!preview || !expectedCount} onClick={confirmSend}>
          {broadcastId ? (
            <>
              <Check size={16} /> Confirmar próximo lote
            </>
          ) : (
            "Confirmar disparo"
          )}
        </Button>
      </div>
    </div>
  );
}
