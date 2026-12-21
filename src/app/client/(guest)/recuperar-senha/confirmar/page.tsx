import { KeyRound } from "lucide-react";
import { ConfirmResetForm } from "@/features/auth/components/confirm-reset-form";

export const metadata = { title: "Recuperar senha" };

/**
 * O link de recuperação mandado pelo WhatsApp cai aqui. O código NÃO é usado no GET: a prévia
 * do link (WhatsApp, antivírus) gastaria o código de uso único. Só o botão usa o código.
 */
export default async function ConfirmarRecuperacaoPage({
  searchParams,
}: {
  searchParams: Promise<{ token_hash?: string | string[] }>;
}) {
  const raw = (await searchParams).token_hash;
  const tokenHash = typeof raw === "string" ? raw : "";
  return (
    <div className="mx-auto flex w-[400px] max-w-full flex-col gap-5">
      <div className="text-center">
        <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-accent-wash">
          <KeyRound size={28} className="text-accent" />
        </div>
        <h1 className="font-display text-h2 uppercase leading-none text-text">Recuperar senha</h1>
        <p className="mt-2 text-body text-text-2">Toque no botão para criar uma nova senha.</p>
      </div>
      <ConfirmResetForm tokenHash={tokenHash} area="client" />
    </div>
  );
}
