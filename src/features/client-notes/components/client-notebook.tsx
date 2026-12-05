"use client";

import { useCallback, useEffect, useId, useState, useTransition } from "react";
import { AlertTriangle, Loader2, Lock, NotebookPen, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/input";
import { ConfirmModal } from "@/components/ui/modal";
import { createClientNote, deleteClientNote, listClientNotes, updateClientNote } from "../actions";
import {
  CLIENT_NOTE_MAX,
  CLIENT_NOTE_MESSAGES as MSG,
  CLIENT_NOTE_TAGS,
  clientNoteBodyError,
  type ClientNote,
  type ClientNoteTag,
} from "../types";

const fieldCls =
  "w-full rounded-md border border-border bg-inset px-3 text-body text-text focus-visible:border-focus focus-visible:outline-none";

const tagLabel = (t: ClientNoteTag | null) => CLIENT_NOTE_TAGS.find((x) => x.value === t)?.label ?? null;

/** "2026-12-08" → "08/12/2026" (data escolhida, sem fuso). */
const fmtDate = (ymd: string) => ymd.split("-").reverse().join("/");

/** ISO → "02/12/2026 14:30" no fuso da barbearia. */
const fmtCreated = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  });

type Draft = { body: string; noteDate: string; tag: ClientNoteTag | "" };
const EMPTY: Draft = { body: "", noteDate: "", tag: "" };

/** Formulário de nova anotação ou edição. Valida como o servidor antes de enviar. */
function NoteForm({
  initial,
  pending,
  serverError,
  onSave,
  onCancel,
}: {
  initial: Draft;
  pending: boolean;
  serverError: string | null;
  onSave: (d: Draft) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const [d, setD] = useState<Draft>(initial);
  const [err, setErr] = useState<string | null>(null);
  const shown = err ?? serverError;

  function submit() {
    const e = clientNoteBodyError(d.body);
    setErr(e);
    if (!e) onSave(d);
  }

  return (
    <div className="flex flex-col gap-3 rounded-md border border-border bg-surface p-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-body`}>Anotação</Label>
        <textarea
          id={`${id}-body`}
          rows={3}
          maxLength={CLIENT_NOTE_MAX}
          value={d.body}
          placeholder="Ex.: gosta de degradê baixo, não usa pomada"
          aria-invalid={!!shown}
          aria-describedby={`${id}-count`}
          onChange={(e) => {
            setD({ ...d, body: e.target.value });
            setErr(null);
          }}
          className={`${fieldCls} py-2`}
        />
        <span id={`${id}-count`} className="self-end text-caption text-text-muted tabular">
          {d.body.length}/{CLIENT_NOTE_MAX}
        </span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-date`}>Data (opcional)</Label>
          <input
            id={`${id}-date`}
            type="date"
            value={d.noteDate}
            onChange={(e) => setD({ ...d, noteDate: e.target.value })}
            className={`${fieldCls} h-11`}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-tag`}>Etiqueta (opcional)</Label>
          <select
            id={`${id}-tag`}
            value={d.tag}
            onChange={(e) => setD({ ...d, tag: e.target.value as ClientNoteTag | "" })}
            className={`${fieldCls} h-11`}
          >
            <option value="">Nenhuma</option>
            {CLIENT_NOTE_TAGS.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      {shown && (
        <p role="alert" className="text-caption text-danger-strong">
          {shown}
        </p>
      )}
      <div className="flex gap-2">
        <Button className="h-11" loading={pending} onClick={submit}>
          Salvar
        </Button>
        <Button className="h-11" variant="ghost" disabled={pending} onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}

function NoteMeta({ note }: { note: ClientNote }) {
  return (
    <div className="text-caption text-text-muted">
      {note.authorName} · {fmtCreated(note.createdAt)}
      {note.edited ? ` · ${MSG.edited}` : ""}
    </div>
  );
}

/**
 * Seção "Caderno" da ficha do cliente (#217, story #210): só a equipe da barbearia vê.
 * Lista da mais nova para a mais antiga, último ⚠️ Alerta em destaque, Editar/Excluir só nas
 * notas do próprio autor (`mine`; o servidor e a RLS também conferem).
 */
export function ClientNotebook({ clientId }: { clientId: string }) {
  const [pending, startT] = useTransition();
  const [state, setState] = useState<
    { status: "loading" } | { status: "error"; error: string } | { status: "ok"; notes: ClientNote[]; alert: ClientNote | null }
  >({ status: "loading" });
  /** "new" = formulário de nova anotação; id = editando essa nota. */
  const [editing, setEditing] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [rowError, setRowError] = useState<{ id: string; msg: string } | null>(null);
  const [toDelete, setToDelete] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await listClientNotes(clientId).catch(() => null);
    if (!res) setState({ status: "error", error: MSG.failed });
    else if (res.ok) setState({ status: "ok", notes: res.notes, alert: res.alert });
    else setState({ status: "error", error: res.error });
  }, [clientId]);

  useEffect(() => {
    setState({ status: "loading" });
    setEditing(null);
    void load();
  }, [load]);

  function input(d: Draft) {
    return { body: d.body, noteDate: d.noteDate || null, tag: d.tag || null };
  }

  function save(d: Draft) {
    setFormError(null);
    startT(async () => {
      const res =
        editing === "new" ? await createClientNote(clientId, input(d)) : await updateClientNote(editing!, input(d));
      if (!res.ok) {
        setFormError(res.error);
        return;
      }
      setEditing(null);
      await load();
    });
  }

  function confirmDelete() {
    const id = toDelete;
    setToDelete(null);
    if (!id) return;
    setRowError(null);
    startT(async () => {
      const res = await deleteClientNote(id);
      if (!res.ok) setRowError({ id, msg: res.error });
      await load();
    });
  }

  function openForm(id: string) {
    setFormError(null);
    setRowError(null);
    setEditing(id);
  }

  return (
    <div className="flex flex-col gap-3 rounded-md border border-border-subtle px-4 py-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-overline uppercase text-text-muted">
          <NotebookPen size={13} /> {MSG.section}
        </div>
        {state.status === "ok" && editing === null && (
          <button
            onClick={() => openForm("new")}
            className="flex min-h-[44px] items-center gap-1 text-caption font-semibold text-accent hover:underline"
          >
            <Plus size={13} /> {MSG.newNote}
          </button>
        )}
      </div>
      <p className="flex items-center gap-1.5 text-caption text-text-muted">
        <Lock size={12} aria-hidden="true" /> {MSG.privacy}
      </p>

      {state.status === "loading" && (
        <div className="flex justify-center py-4 text-text-muted" aria-label="Carregando anotações">
          <Loader2 className="animate-spin" size={18} />
        </div>
      )}

      {state.status === "error" && (
        <div className="flex flex-col items-start gap-2">
          <p role="alert" className="text-caption text-danger-strong">
            {state.error}
          </p>
          <Button size="sm" variant="outline" className="h-11" onClick={() => void load()}>
            Tentar de novo
          </Button>
        </div>
      )}

      {state.status === "ok" && (
        <>
          {state.alert && editing !== state.alert.id && (
            <div className="flex gap-2 rounded-md border border-warning bg-warning-bg px-3 py-2" role="note">
              <AlertTriangle size={16} className="mt-0.5 shrink-0 text-warning-strong" aria-hidden="true" />
              <div className="min-w-0">
                <p className="whitespace-pre-wrap break-words text-body font-semibold text-warning-strong">{state.alert.body}</p>
                <NoteMeta note={state.alert} />
              </div>
            </div>
          )}

          {editing === "new" && (
            <NoteForm initial={EMPTY} pending={pending} serverError={formError} onSave={save} onCancel={() => setEditing(null)} />
          )}

          {state.notes.length === 0 && editing !== "new" && <p className="text-caption text-text-muted">{MSG.empty}</p>}

          <ul className="flex flex-col gap-2">
            {state.notes.map((n) =>
              editing === n.id ? (
                <li key={n.id}>
                  <NoteForm
                    initial={{ body: n.body, noteDate: n.noteDate ?? "", tag: n.tag ?? "" }}
                    pending={pending}
                    serverError={formError}
                    onSave={save}
                    onCancel={() => setEditing(null)}
                  />
                </li>
              ) : (
                <li key={n.id} className="flex flex-col gap-1 rounded-md border border-border-subtle px-3 py-2">
                  {(n.tag || n.noteDate) && (
                    <div className="flex flex-wrap items-center gap-2 text-caption">
                      {n.tag && (
                        <span className="rounded-pill bg-accent-wash px-2 py-0.5 font-semibold text-accent">{tagLabel(n.tag)}</span>
                      )}
                      {n.noteDate && <span className="text-text-2 tabular">{fmtDate(n.noteDate)}</span>}
                    </div>
                  )}
                  <p className="whitespace-pre-wrap break-words text-body text-text">{n.body}</p>
                  <NoteMeta note={n} />
                  {n.mine && editing === null && (
                    <div className="flex gap-4">
                      <button
                        onClick={() => openForm(n.id)}
                        disabled={pending}
                        className="min-h-[44px] text-caption font-medium text-accent hover:underline disabled:opacity-50"
                      >
                        Editar
                      </button>
                      <button
                        onClick={() => setToDelete(n.id)}
                        disabled={pending}
                        className="min-h-[44px] text-caption font-medium text-danger-strong hover:underline disabled:opacity-50"
                      >
                        Excluir
                      </button>
                    </div>
                  )}
                  {rowError?.id === n.id && (
                    <p role="alert" className="text-caption text-danger-strong">
                      {rowError.msg}
                    </p>
                  )}
                </li>
              )
            )}
          </ul>
        </>
      )}

      <ConfirmModal
        open={toDelete !== null}
        onClose={() => setToDelete(null)}
        title={MSG.confirmDelete}
        message="A anotação sai do caderno para toda a equipe."
        confirmLabel="Excluir"
        danger
        onConfirm={confirmDelete}
      />
    </div>
  );
}
