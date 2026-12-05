/** Caderno do cliente (#216, story #210). Contrato entre o back e a tela; puro. */

export type ClientNoteTag = "preferencia" | "estilo" | "alerta" | "data" | "conversa";

export const CLIENT_NOTE_TAGS: readonly { value: ClientNoteTag; label: string }[] = [
  { value: "preferencia", label: "⭐ Preferência" },
  { value: "estilo", label: "✂️ Estilo" },
  { value: "alerta", label: "⚠️ Alerta" },
  { value: "data", label: "🎂 Data" },
  { value: "conversa", label: "💬 Conversa" },
];

export const CLIENT_NOTE_MAX = 1000;

export type ClientNote = {
  id: string;
  body: string;
  /** "YYYY-MM-DD" ou null. */
  noteDate: string | null;
  tag: ClientNoteTag | null;
  authorName: string;
  createdAt: string;
  /** Editada depois de criada: mostrar "editada". */
  edited: boolean;
  /** A nota é de quem está logado: mostrar "Editar" e "Excluir". */
  mine: boolean;
};

/** Notas da mais nova para a mais antiga; `alert` é o alerta mais recente (destaque no topo). */
export type ClientNotesResult =
  | { ok: true; notes: ClientNote[]; alert: ClientNote | null }
  | { ok: false; error: string };

export type ClientNoteInput = { body: string; noteDate?: string | null; tag?: ClientNoteTag | null };

export type ClientNoteMutationResult = { ok: true; note: ClientNote } | { ok: false; error: string };
export type ClientNoteDeleteResult = { ok: true } | { ok: false; error: string };

export const CLIENT_NOTE_MESSAGES = {
  section: "Caderno",
  empty: "Nenhuma anotação ainda.",
  newNote: "Nova anotação",
  privacy: "Só a equipe da barbearia vê estas anotações.",
  confirmDelete: "Excluir esta anotação?",
  edited: "editada",
  emptyBody: "Escreva a anotação.",
  tooLong: "Máximo de 1.000 caracteres.",
  invalidTag: "Escolha uma etiqueta da lista.",
  invalidDate: "Data inválida.",
  notAllowed: "Você não pode alterar esta anotação.",
  failed: "Não deu certo. Tente de novo.",
} as const;

/** Valida o texto como o banco: 1 a 1.000 caracteres, não só espaços. */
export function clientNoteBodyError(body: unknown): string | null {
  if (typeof body !== "string" || body.trim() === "") return CLIENT_NOTE_MESSAGES.emptyBody;
  if (body.length > CLIENT_NOTE_MAX) return CLIENT_NOTE_MESSAGES.tooLong;
  return null;
}
