import type { Metadata } from "next";
import { BARBERAGENCIA_EMAIL, BARBERAGENCIA_WHATSAPP } from "@/lib/contact";

/**
 * Fatos públicos da Barber Agência usados por metadados, JSON-LD, FAQ e /llms.txt.
 * Fonte única: skills barber-agencia-base (produto.md, planos-e-precos.md, condicoes-aprovadas.md, provas.md).
 * Não prometa aqui SMS, pagamento online, NF-e, API, bot IA, rede/franquia, teste grátis,
 * campanha em massa nem números de resultado. O lembrete automático entra no texto público
 * sem dizer a antecedência (1 h, 2 h ou 24 h) enquanto SHOW_APPOINTMENT_REMINDER_1H for false.
 *
 * TODO(Diego): quando a promoção de fim de ano acabar, atualizar PROMO_* e as respostas do FAQ que a citam
 * (e public/llms.txt).
 */

export const SITE_URL = "https://www.barberagencia.com";
export const SITE_NAME = "Barber Agência";
export const LOGO_URL = `${SITE_URL}/barber-agencia-logo.jpeg`;
export const OG_IMAGE_URL = `${SITE_URL}/screens/dashboard-desktop.png`;
export const CONTENT_UPDATED = "2026-12-15";

export const CONTACT = {
  whatsapp: `+${BARBERAGENCIA_WHATSAPP}`,
  whatsappUrl: `https://wa.me/${BARBERAGENCIA_WHATSAPP}`,
  email: BARBERAGENCIA_EMAIL,
};

/** Frase-resumo (answer-first) reaproveitada em JSON-LD e llms.txt. */
export const SUMMARY =
  "A Barber Agência é uma plataforma para barbearias no Brasil. O cliente entra na fila pelo QR code ou totem, acompanha a senha na TV, agenda pelo link com a logo e as cores da barbearia, sem baixar aplicativo, e recebe aviso e lembrete automático no WhatsApp da própria barbearia. Fila e lembrete automático estão nos planos Essencial e Advance.";

export const META_DESCRIPTION =
  "Fila por QR, totem e TV, agenda online com a marca da barbearia e lembrete automático no WhatsApp da casa. Sem baixar aplicativo. Sem adesão e sem custo de setup.";

export const HOME_TITLE = "Fila, agenda e WhatsApp com a sua marca | Barber Agência";

export type PlanFact = {
  name: string;
  professionals: number;
  monthlyMembers: string;
  bookingsPerMonth: number;
  regularPrice: number;
  /** "a partir de" (Advance). */
  priceFrom?: boolean;
  promoPrice?: number;
  queue: boolean;
  /** Lembrete automático no WhatsApp da barbearia. Mesmos planos que têm fila. */
  reminder: boolean;
};

export const PLAN_FACTS: PlanFact[] = [
  { name: "Personal", professionals: 3, monthlyMembers: "20", bookingsPerMonth: 300, regularPrice: 129.9, promoPrice: 69.9, queue: false, reminder: false },
  { name: "Essencial", professionals: 5, monthlyMembers: "90", bookingsPerMonth: 1500, regularPrice: 189.9, promoPrice: 89.9, queue: true, reminder: true },
  { name: "Advance", professionals: 8, monthlyMembers: "ilimitados", bookingsPerMonth: 3000, regularPrice: 249.9, priceFrom: true, queue: true, reminder: true },
];

export const FEATURES = [
  "Fila por ordem de chegada com QR code, totem e painel de chamada na TV (Essencial e Advance)",
  "Agenda por barbeiro com solicitação e confirmação em até 10 minutos",
  "App do cliente com a marca da barbearia, pelo navegador, sem baixar nada",
  "Mensalidade e combos com saldo de cortes e horário fixo semanal",
  "Comanda ao vivo e venda de balcão",
  "Financeiro por barbeiro, por dia e por serviço, com comissão",
  "Relatório mensal em PDF no WhatsApp do dono",
  "Avisos automáticos pelo WhatsApp da própria barbearia: pedido, confirmação, início e fim",
  "Lembrete automático de horário confirmado no WhatsApp da barbearia (Essencial e Advance)",
  "Produtos com estoque e reserva para retirar no balcão",
  "Importação da base de clientes de Trinks, Booksy, AppBarber e BestBarbers/Belasis",
];

/** Metadados extras da landing (canonical, Open Graph, Twitter). Espalhados no `metadata` de src/app/page.tsx. */
export const LANDING_SEO_METADATA: Metadata = {
  title: HOME_TITLE,
  description: META_DESCRIPTION,
  alternates: { canonical: `${SITE_URL}/` },
  openGraph: {
    type: "website",
    locale: "pt_BR",
    url: `${SITE_URL}/`,
    siteName: SITE_NAME,
    title: HOME_TITLE,
    description: META_DESCRIPTION,
    images: [{ url: OG_IMAGE_URL, alt: "Painel da Barber Agência: agenda, financeiro e clientes da barbearia" }],
  },
  twitter: {
    card: "summary_large_image",
    title: HOME_TITLE,
    description: META_DESCRIPTION,
    images: [OG_IMAGE_URL],
  },
};

/** /distribuidoras: sem preço e sem "transportadora" (decisões D1/D2 do Diego em aberto). */
export const DISTRIBUTOR_TITLE = "Sistema para distribuidoras de produtos para barbearia | Barber Agência";
export const DISTRIBUTOR_META_DESCRIPTION =
  "Sistema para distribuidoras e revendedores de produtos para barbearia: carteira de clientes, catálogo com estoque, pedidos com status e extrato.";

export const DISTRIBUTOR_SEO_METADATA: Metadata = {
  title: DISTRIBUTOR_TITLE,
  description: DISTRIBUTOR_META_DESCRIPTION,
  alternates: { canonical: `${SITE_URL}/distribuidoras` },
  openGraph: {
    type: "website",
    locale: "pt_BR",
    url: `${SITE_URL}/distribuidoras`,
    siteName: SITE_NAME,
    title: "Barber Agência para distribuidoras — clientes, catálogo e pedidos num lugar só",
    description: DISTRIBUTOR_META_DESCRIPTION,
    images: [{ url: OG_IMAGE_URL, alt: "Painel da Barber Agência" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Barber Agência para distribuidoras",
    description: DISTRIBUTOR_META_DESCRIPTION,
    images: [OG_IMAGE_URL],
  },
};

export function brl(v: number) {
  return `R$ ${v.toFixed(2).replace(".", ",")}`;
}
