import { Button, buttonVariants } from "@/components/ui/button";
import { WhatsAppIcon } from "@/components/icons/whatsapp";
import { whatsappChatUrl } from "@/lib/phone";
import { cn } from "@/lib/utils";

const HINT = "Cliente sem telefone cadastrado";

/** Abre o WhatsApp do cliente. Sem telefone válido, fica desabilitado com a dica. */
export function FalarComCliente({
  phone,
  className,
}: {
  phone: string | null | undefined;
  className?: string;
}) {
  const href = whatsappChatUrl(phone);
  if (!href) {
    return (
      <span title={HINT} className={cn("inline-flex self-start", className)}>
        <Button type="button" size="sm" variant="outline" disabled>
          <WhatsAppIcon size={14} />
          Falar com cliente
        </Button>
      </span>
    );
  }
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(buttonVariants({ variant: "outline", size: "sm" }), "self-start", className)}
    >
      <WhatsAppIcon size={14} />
      Falar com cliente
    </a>
  );
}
