import { AuthScreen } from "@/components/auth-screen";
import { ResetPasswordForm } from "@/features/auth/components/reset-password-form";

export const metadata = { title: "Definir senha" };

/** Primeiro acesso do admin da barbearia. A sessão veio de /admin/auth/confirm. */
export default function AdminRedefinirSenhaPage() {
  return (
    <AuthScreen>
      <div className="mx-auto flex w-[400px] max-w-full flex-col gap-5">
        <div className="text-center">
          <h1 className="font-display text-h2 uppercase leading-none text-text">Definir senha</h1>
          <p className="mt-2 text-body text-text-2">Crie a senha do painel da barbearia.</p>
        </div>
        <ResetPasswordForm doneHref="/admin" invalidHref="/admin/login" />
      </div>
    </AuthScreen>
  );
}
