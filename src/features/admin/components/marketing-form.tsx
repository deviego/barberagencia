"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { previewCampaign, sendCampaign } from "@/features/marketing/actions";
import { SEGMENTS } from "@/features/marketing/rules";

type Preview = {
  segmentLabel: string;
  whatsapp: number;
  email: number;
  optOut: number;
  noContact: number;
  names: string[];
  batch: number;
};

export function MarketingForm({ canSegmented }: { canSegmented: boolean }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [segment, setSegment] = useState<string>(SEGMENTS[0].id);
  const [message, setMessage] = useState("Olá, {nome}! Sentimos sua falta. Que tal agendar seu próximo corte?");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [campaignId, setCampaignId] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);

  function review() {
    setError(null);
    setResult(null);
    startTransition(async () => {
      const res = await previewCampaign({ name, segment, message });
      if (!res.ok) {
        setPreview(null);
        setError(res.error);
        return;
      }
      setPreview({
        segmentLabel: res.segmentLabel,
        whatsapp: res.whatsapp,
        email: res.email,
        optOut: res.optOut,
        noContact: res.noContact,
        names: res.names,
        batch: res.batch,
      });
    });
  }

  function confirmSend() {
    setError(null);
    startTransition(async () => {
      const res = await sendCampaign({
        name,
        segment,
        message,
        confirm: true,
        campaignId: campaignId ?? undefined,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setCampaignId(res.campaignId);
      const parts = [
        `Enviadas: ${res.sent}.`,
        res.skipped ? `Puladas (WhatsApp desconectado ou e-mail sem remetente): ${res.skipped}.` : "",
        res.failed ? `Falhas: ${res.failed}.` : "",
        res.optOut ? `Descadastrados fora deste lote: ${res.optOut}.` : "",
        res.noContact ? `Sem contato: ${res.noContact}.` : "",
        res.remaining > 0
          ? `Ainda faltam ${res.remaining}. Confirme de novo para o próximo lote.`
          : "Segmento encerrado.",
      ].filter(Boolean);
      setResult(parts.join(" "));
      if (res.remaining === 0) setPreview(null);
      router.refresh();
    });
  }

  const ready = (preview?.whatsapp ?? 0) + (preview?.email ?? 0) > 0;

  return (
    <div className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5">
      <div className="text-overline uppercase text-text-muted">Nova campanha</div>
      <div className="flex flex-col gap-1.5">
        <Label>Nome da campanha</Label>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Sentimos sua falta" />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label>Segmento</Label>
        <div className="flex flex-wrap gap-2">
          {SEGMENTS.map((s) => {
            const locked = s.segmented && !canSegmented;
            return (
              <button
                key={s.id}
                type="button"
                disabled={locked}
                onClick={() => {
                  setSegment(s.id);
                  setPreview(null);
                  setCampaignId(null);
                }}
                className={`flex items-center gap-1.5 rounded-pill border px-3 py-1.5 text-caption transition-colors ${
                  segment === s.id
                    ? "border-2 border-accent bg-accent-wash text-accent"
                    : locked
                      ? "border-border-subtle text-text-muted"
                      : "border-border text-text-2 hover:border-accent"
                }`}
              >
                {locked && <Lock size={12} />}
                {s.label}
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label>Mensagem</Label>
        <textarea
          rows={4}
          value={message}
          onChange={(e) => {
            setMessage(e.target.value);
            setPreview(null);
          }}
          className="rounded-md border border-border bg-inset p-3 text-body text-text focus-visible:border-focus focus-visible:outline-none"
        />
        <p className="text-caption text-text-muted">
          Use {"{nome}"} para o primeiro nome. WhatsApp sai pelo número da barbearia; quem não tem telefone válido recebe e-mail, se houver. Quem está descadastrado não entra.
        </p>
      </div>

      {preview && (
        <div className="flex flex-col gap-2 rounded-md border border-accent/40 bg-accent-wash px-4 py-3 text-caption text-text-2">
          <p>
            <strong className="text-text">{preview.segmentLabel}.</strong> {preview.whatsapp} por WhatsApp, {preview.email} por e-mail.
            {preview.optOut > 0 ? ` ${preview.optOut} descadastrados ficam de fora.` : ""}
            {preview.noContact > 0 ? ` ${preview.noContact} sem contato.` : ""}
          </p>
          {preview.names.length > 0 && <p>Primeiros nomes: {preview.names.join(", ")}.</p>}
          <p>Cada confirmação envia no máximo {preview.batch} mensagens, com teto por hora. A linha de descadastro entra no final.</p>
        </div>
      )}

      {error && <p className="text-caption text-danger">{error}</p>}
      {result && <p className="text-caption text-text">{result}</p>}

      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button type="button" variant="outline" loading={pending} onClick={review}>
          Revisar envio
        </Button>
        <Button type="button" loading={pending} disabled={!ready} onClick={confirmSend}>
          {result && campaignId ? (
            <>
              <Check size={16} /> Confirmar próximo lote
            </>
          ) : (
            "Confirmar e enviar"
          )}
        </Button>
      </div>
    </div>
  );
}
