"use client";

import { useState, useTransition } from "react";
import { Check, Copy, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/modal";
import { resetTenantAdminPassword } from "../admin-access-actions";
import { ADMIN_ACCESS_MESSAGES, type TenantAdminAccessResult } from "../admin-access-types";

type Generated = { tenantName: string; adminEmail: string; password: string; adminLoginUrl: string };

function readyMessage(g: Generated) {
  return (
    `Olá! Aqui está o seu novo acesso ao painel da "${g.tenantName}" na Barber Agência.\n\n` +
    `🔐 Painel: ${g.adminLoginUrl}\n` +
    `E-mail: ${g.adminEmail}\n` +
    `Senha temporária: ${g.password}\n` +
    `(troque a senha após o primeiro acesso)`
  );
}

/**
 * Master: nova senha temporária do admin da barbearia (#211).
 * A senha vive só no estado deste componente: nunca em URL, armazenamento do navegador ou console.
 */
export function AdminAccessPanel({ tenantId, access }: { tenantId: string; access: TenantAdminAccessResult }) {
  const admins = access.ok ? access.admins : [];
  const [ref, setRef] = useState(admins.length === 1 ? admins[0].ref : "");
  const [confirming, setConfirming] = useState(false);
  const [generated, setGenerated] = useState<Generated | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<"pass" | "msg" | null>(null);
  const [pending, startTransition] = useTransition();

  const selected = admins.find((a) => a.ref === ref);
  const noneEligible = admins.length > 0 && admins.every((a) => !a.eligible);
  const blocked = !access.ok
    ? access.error
    : admins.length === 0
      ? ADMIN_ACCESS_MESSAGES.NO_ADMIN
      : noneEligible
        ? ADMIN_ACCESS_MESSAGES.MULTI_ACCOUNT
        : null;

  function clear() {
    setGenerated(null);
    setError(null);
    setCopied(null);
  }

  function generate() {
    clear();
    startTransition(async () => {
      try {
        const res = await resetTenantAdminPassword({ tenantId, adminRef: ref || undefined });
        if (res.ok) setGenerated(res);
        else setError(res.error);
      } catch {
        setError(ADMIN_ACCESS_MESSAGES.FAILED);
      }
    });
  }

  async function copy(text: string, what: "pass" | "msg") {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
    } catch {
      setError("Não foi possível copiar. Selecione o texto e copie à mão.");
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4">
      <h2 className="text-body font-semibold text-text">Acesso do admin</h2>

      {admins.length === 1 && (
        <div className="text-body text-text-2">
          E-mail: <span className="break-all text-text">{admins[0].email}</span>
        </div>
      )}

      {admins.length > 1 && (
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0" disabled={pending}>
          <legend className="mb-2 p-0 text-caption text-text-muted">{ADMIN_ACCESS_MESSAGES.CHOOSE_ADMIN}</legend>
          {admins.map((a) => (
            <label
              key={a.ref}
              className="flex min-h-11 items-start gap-3 rounded-md border border-border px-3 py-2.5 text-body text-text has-[:disabled]:opacity-60"
            >
              <input
                type="radio"
                name="admin-ref"
                className="mt-1 accent-[var(--bb-accent)]"
                checked={ref === a.ref}
                disabled={!a.eligible}
                onChange={() => {
                  setRef(a.ref);
                  clear();
                }}
              />
              <span className="min-w-0">
                {a.name && <span className="block">{a.name}</span>}
                <span className="block break-all text-caption text-text-2">{a.email}</span>
                {!a.eligible && (
                  <span className="block text-caption text-text-muted">{ADMIN_ACCESS_MESSAGES.MULTI_ACCOUNT}</span>
                )}
              </span>
            </label>
          ))}
        </fieldset>
      )}

      <div className="flex flex-col items-start gap-2">
        <Button
          variant="outline"
          className="h-auto min-h-11 whitespace-normal py-2"
          loading={pending}
          disabled={pending || !!blocked || !selected?.eligible}
          onClick={() => setConfirming(true)}
        >
          <KeyRound size={15} /> Gerar nova senha temporária do admin
        </Button>
        {blocked && <p className="m-0 text-caption text-text-muted">{blocked}</p>}
        {error && (
          <p role="alert" className="m-0 text-caption text-danger">
            {error}
          </p>
        )}
      </div>

      {generated && (
        <div className="flex flex-col gap-3 rounded-md border border-accent bg-accent-wash p-4">
          <p role="status" className="m-0 text-body text-text">
            Nova senha gerada. Ela só aparece agora: copie e envie para o dono.
          </p>
          <div className="text-body text-text-2">
            E-mail: <span className="break-all text-text">{generated.adminEmail}</span>
          </div>
          <div className="text-body text-text-2">
            Senha temporária: <code className="select-all break-all font-mono text-text">{generated.password}</code>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" className="min-h-11" onClick={() => copy(generated.password, "pass")}>
              {copied === "pass" ? <Check size={14} /> : <Copy size={14} />} {copied === "pass" ? "Copiado" : "Copiar"}
            </Button>
            <Button variant="secondary" className="min-h-11" onClick={() => copy(readyMessage(generated), "msg")}>
              {copied === "msg" ? <Check size={14} /> : <Copy size={14} />}{" "}
              {copied === "msg" ? "Copiado" : "Copiar mensagem"}
            </Button>
            <Button variant="outline" className="min-h-11" onClick={clear}>
              Fechar
            </Button>
          </div>
          <textarea
            readOnly
            aria-label="Mensagem pronta"
            value={readyMessage(generated)}
            rows={8}
            className="w-full resize-none rounded-md border border-border bg-inset px-3 py-2 text-caption text-text-2"
          />
        </div>
      )}

      <ConfirmModal
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Gerar nova senha?"
        message="A senha atual do admin deixa de funcionar. Aparelhos já conectados continuam conectados até sair."
        confirmLabel="Gerar senha"
        cancelLabel="Cancelar"
        onConfirm={generate}
      />
    </section>
  );
}
