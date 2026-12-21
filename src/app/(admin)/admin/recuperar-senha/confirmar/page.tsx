import { AuthScreen } from "@/components/auth-screen";
import { ConfirmResetForm } from "@/features/auth/components/confirm-reset-form";

export const metadata = { title: "Recuperar senha da barbearia" };

/** Link do WhatsApp: o código só é usado quando a pessoa toca no botão (a prévia não gasta o código). */
export default async function AdminConfirmarRecuperacaoPage({
  searchParams,
}: {
  searchParams: Promise<{ token_hash?: string | string[] }>;
}) {
  const raw = (await searchParams).token_hash;
  const tokenHash = typeof raw === "string" ? raw : "";
  return (
    <AuthScreen>
      <div className="mx-auto flex w-[400px] max-w-full flex-col gap-5">
        <div className="text-center">
          <h1 className="font-display text-h2 uppercase leading-none text-text">Recuperar senha</h1>
          <p className="mt-2 text-body text-text-2">Toque no botão para criar uma nova senha.</p>
        </div>
        <ConfirmResetForm tokenHash={tokenHash} area="admin" />
      </div>
    </AuthScreen>
  );
}
