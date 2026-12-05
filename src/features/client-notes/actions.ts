"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  CLIENT_NOTE_MESSAGES as MSG,
  clientNoteBodyError,
  type ClientNote,
  type ClientNoteDeleteResult,
  type ClientNoteInput,
  type ClientNoteMutationResult,
  type ClientNotesResult,
  type ClientNoteTag,
} from "./types";

/*
 * Caderno do cliente (#216). Sempre com a sessão do painel (sem service role): quem pode ler,
 * criar, editar e excluir é decidido pela RLS de client_notes (schema-68). Autor e nome do
 * autor são gravados pelo banco. O texto das notas nunca vai para log.
 */

const Id = z.string().uuid();
const Tag = z.enum(["preferencia", "estilo", "alerta", "data", "conversa"]);
const DateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const COLS = "id, body, note_date, tag, author_id, author_name, created_at, updated_at";

type Row = {
  id: string;
  body: string;
  note_date: string | null;
  tag: ClientNoteTag | null;
  author_id: string | null;
  author_name: string | null;
  created_at: string;
  updated_at: string;
};

function toNote(r: Row, me: string | null): ClientNote {
  return {
    id: r.id,
    body: r.body,
    noteDate: r.note_date,
    tag: r.tag,
    authorName: r.author_name ?? "Equipe",
    createdAt: r.created_at,
    // Editada: atualizada mais de 1 s depois de criada.
    edited: new Date(r.updated_at).getTime() - new Date(r.created_at).getTime() > 1000,
    mine: !!me && r.author_id === me,
  };
}

/** Valida texto, data e etiqueta; devolve o erro da story ou os campos limpos. */
function parseInput(input: ClientNoteInput): { error: string } | { body: string; note_date: string | null; tag: ClientNoteTag | null } {
  const bodyErr = clientNoteBodyError(input?.body);
  if (bodyErr) return { error: bodyErr };
  const tag = input.tag ?? null;
  if (tag !== null && !Tag.safeParse(tag).success) return { error: MSG.invalidTag };
  const date = input.noteDate ?? null;
  if (date !== null && (!DateStr.safeParse(date).success || Number.isNaN(Date.parse(`${date}T12:00:00Z`))))
    return { error: MSG.invalidDate };
  return { body: input.body, note_date: date, tag };
}

async function me(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>) {
  const { data } = await supabase.auth.getUser();
  return data.user?.id ?? null;
}

/** Notas do cliente, da mais nova para a mais antiga, e o alerta mais recente. */
export async function listClientNotes(clientId: string): Promise<ClientNotesResult> {
  if (!Id.safeParse(clientId).success) return { ok: false, error: MSG.failed };
  const supabase = await createSupabaseServerClient();
  const [uid, { data, error }] = await Promise.all([
    me(supabase),
    supabase.from("client_notes").select(COLS).eq("client_id", clientId).order("created_at", { ascending: false }),
  ]);
  if (error) {
    console.error(`[caderno] leitura indisponível (${error.code ?? "sem código"})`);
    return { ok: false, error: MSG.failed };
  }
  const notes = ((data ?? []) as Row[]).map((r) => toNote(r, uid));
  return { ok: true, notes, alert: notes.find((n) => n.tag === "alerta") ?? null };
}

/** Nova anotação. A barbearia vem do próprio cliente (a RLS confere que é a da equipe). */
export async function createClientNote(clientId: string, input: ClientNoteInput): Promise<ClientNoteMutationResult> {
  if (!Id.safeParse(clientId).success) return { ok: false, error: MSG.failed };
  const parsed = parseInput(input);
  if ("error" in parsed) return { ok: false, error: parsed.error };
  const supabase = await createSupabaseServerClient();
  const { data: c } = await supabase.from("clients").select("tenant_id").eq("id", clientId).maybeSingle();
  if (!c?.tenant_id) return { ok: false, error: MSG.notAllowed };
  const { data, error } = await supabase
    .from("client_notes")
    .insert({ tenant_id: c.tenant_id, client_id: clientId, ...parsed })
    .select(COLS)
    .single();
  if (error || !data) {
    if (error) console.error(`[caderno] criação recusada (${error.code ?? "sem código"})`);
    return { ok: false, error: error?.code === "42501" ? MSG.notAllowed : MSG.failed };
  }
  revalidatePath("/admin/clientes");
  return { ok: true, note: toNote(data as Row, await me(supabase)) };
}

/** Editar: só o autor (a RLS recusa os outros; aqui a resposta fica neutra). */
export async function updateClientNote(noteId: string, input: ClientNoteInput): Promise<ClientNoteMutationResult> {
  if (!Id.safeParse(noteId).success) return { ok: false, error: MSG.failed };
  const parsed = parseInput(input);
  if ("error" in parsed) return { ok: false, error: parsed.error };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("client_notes").update(parsed).eq("id", noteId).select(COLS).maybeSingle();
  if (error) {
    console.error(`[caderno] edição recusada (${error.code ?? "sem código"})`);
    return { ok: false, error: MSG.failed };
  }
  if (!data) return { ok: false, error: MSG.notAllowed };
  revalidatePath("/admin/clientes");
  return { ok: true, note: toNote(data as Row, await me(supabase)) };
}

/** Excluir: só o autor. */
export async function deleteClientNote(noteId: string): Promise<ClientNoteDeleteResult> {
  if (!Id.safeParse(noteId).success) return { ok: false, error: MSG.failed };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("client_notes").delete().eq("id", noteId).select("id");
  if (error) {
    console.error(`[caderno] exclusão recusada (${error.code ?? "sem código"})`);
    return { ok: false, error: MSG.failed };
  }
  if (!data?.length) return { ok: false, error: MSG.notAllowed };
  revalidatePath("/admin/clientes");
  return { ok: true };
}
