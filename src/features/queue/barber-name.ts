/** Telas públicas (TV, "Minha senha") mostram só o primeiro nome do barbeiro (#208). Puro. */
export function barberFirstName(name: unknown): string | null {
  const first = typeof name === "string" ? name.trim().split(/\s+/)[0] : "";
  return first || null;
}
