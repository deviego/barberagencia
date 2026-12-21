import Link from "next/link";
import { AuthScreen } from "@/components/auth-screen";
import { AdminForgotForm } from "@/features/auth/components/admin-forgot-form";

export const metadata = { title: "Recuperar senha da barbearia" };

export default function AdminRecuperarSenhaPage() {
  return (
    <AuthScreen>
      <div className="mx-auto flex w-[400px] max-w-full flex-col gap-5">
        <div className="text-center">
          <h1 className="font-display text-h2 uppercase leading-none text-text">Recuperar senha</h1>
          <p className="mt-2 text-body text-text-2">
            Digite o e-mail de acesso da barbearia. O link para criar uma nova senha vai para o WhatsApp
            conectado da barbearia; se ele não estiver conectado, vai para o e-mail.
          </p>
        </div>
        <AdminForgotForm />
        <Link href="/admin/login" className="text-center text-caption text-text-muted hover:text-accent">
          ← Voltar para entrar
        </Link>
      </div>
    </AuthScreen>
  );
}
