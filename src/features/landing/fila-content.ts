/** Conteúdo da página de campanha /fila (ads + WhatsApp). */

export const FILA_VERSOES = ["v1", "v2", "v3"] as const;

/** Mensagem do WhatsApp. O utm_content só entra se for um valor da lista fixa (nada da URL é repassado cru). */
export function filaWaMessage(utmContent: string | string[] | undefined): string {
  const base =
    "Olá! Vi a promoção Só Fila por R$ 29,90/mês (anual) e quero colocar a fila com senha na minha barbearia.";
  const versao = FILA_VERSOES.find((v) => v === utmContent);
  return versao ? `${base} (utm_content=${versao})` : base;
}

/**
 * Oferta "Só Fila" para a campanha de ads (/fila).
 * Preço fechado pelo Diego: R$ 29,90/mês no plano anual.
 */
export type FilaAnnualOffer = { title: string; price: string; condition: string };
export const FILA_ANNUAL_OFFER: FilaAnnualOffer = {
  title: "Só Fila — promoção de lançamento",
  price: "R$ 29,90/mês",
  condition: "No plano anual. Fila com QR, totem e painel na TV. Sem adesão e sem custo de setup.",
};

/** Fim da promoção Só Fila (BRT). Usado no timer da seção #planos e na /fila. */
export const FILA_PROMO_ENDS_AT = "2026-12-31T23:59:59-03:00";

export const FILA_PAGE_STEPS: { icon: string; title: string; desc: string }[] = [
  {
    icon: "qr-code",
    title: "QR na parede, com login",
    desc: "O cliente escaneia, faz o login e entra na fila pelo próprio celular.",
  },
  {
    icon: "ticket",
    title: "Ou senha no totem",
    desc: "No totem do balcão ele se identifica pelo telefone, com cadastro rápido se for a primeira vez, e recebe a senha.",
  },
  {
    icon: "smartphone",
    title: "Posição no celular",
    desc: "Ele vê o último chamado, quem está em atendimento e o próximo, sem perguntar no balcão.",
  },
  {
    icon: "tv",
    title: "TV com som",
    desc: "O painel de chamada mostra as próximas senhas na TV e toca um som a cada chamada.",
  },
];
