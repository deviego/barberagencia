/** Conteúdo da página de campanha /fila. Só o que existe hoje: fila nos planos Essencial e Advance, QR com login. */

export const FILA_VERSOES = ["v1", "v2", "v3"] as const;

/** Mensagem do WhatsApp. O utm_content só entra se for um valor da lista fixa (nada da URL é repassado cru). */
export function filaWaMessage(utmContent: string | string[] | undefined): string {
  const base = "Olá! Vi a página da fila por senha e quero saber como colocar na minha barbearia.";
  const versao = FILA_VERSOES.find((v) => v === utmContent);
  return versao ? `${base} (utm_content=${versao})` : base;
}

/**
 * Oferta anual "Só Fila" (Epic #233). Fica null, e a seção NÃO é renderizada, até o Diego fechar
 * preço e condição e o plano existir no sistema.
 */
export type FilaAnnualOffer = { title: string; price: string; condition: string };
export const FILA_ANNUAL_OFFER: FilaAnnualOffer | null = null;

export const FILA_PAGE_STEPS: { icon: string; title: string; desc: string }[] = [
  { icon: "qr-code", title: "QR na parede, com login", desc: "O cliente escaneia, faz o login e entra na fila pelo próprio celular." },
  { icon: "ticket", title: "Ou senha no totem", desc: "No totem do balcão ele se identifica pelo telefone, com cadastro rápido se for a primeira vez, e recebe a senha." },
  { icon: "smartphone", title: "Posição no celular", desc: "Ele vê o último chamado, quem está em atendimento e o próximo, sem perguntar no balcão." },
  { icon: "tv", title: "TV com som", desc: "O painel de chamada mostra as próximas senhas na TV e toca um som a cada chamada." },
];
