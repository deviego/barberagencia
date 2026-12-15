import { FAQS, PLANS, type Plan } from "@/features/landing/content";
import { SEO_FAQS } from "@/features/seo/faq";

/** Título e descrição da home. Sem lembrete de 1 hora: isso só entra com a flag abaixo. */
export const HOME_TITLE = "Fila com senha na TV e agenda com a sua marca | Barber Agência";
export const HOME_DESCRIPTION =
  "Fila por QR, totem e painel na TV, junto com a agenda online, com a marca da sua barbearia. O cliente não baixa aplicativo e os avisos saem do WhatsApp da barbearia. Sem adesão e sem custo de setup.";

/**
 * URL da demonstração (arquivo mp4/webm ou link do YouTube).
 * Vazio = a home não mostra o player. Cole a URL aqui ou em NEXT_PUBLIC_DEMO_VIDEO_URL.
 */
export const DEMO_VIDEO_URL = (process.env.NEXT_PUBLIC_DEMO_VIDEO_URL ?? "").trim();

/**
 * Lembrete de cerca de 1 hora antes do horário, pelo WhatsApp da barbearia.
 * Deixe false até confirmar que o envio está no ar em produção.
 */
export const SHOW_APPOINTMENT_REMINDER_1H = false;

const REMINDER_1H_SENTENCE =
  "Quem tem horário marcado também recebe um lembrete no WhatsApp da barbearia, cerca de 1 hora antes.";

export const HOME_STEPS: { icon: string; num: string; title: string; desc: string }[] = [
  {
    icon: "qr-code",
    num: "01",
    title: "Entra pelo QR, totem ou link",
    desc: "Na chegada, o cliente escaneia o QR da parede ou pega a senha no totem. Se preferir, abre o link da barbearia e agenda o horário. Sem baixar aplicativo.",
  },
  {
    icon: "tv",
    num: "02",
    title: "Senha na TV, horário na agenda",
    desc: "A fila sobe no painel da TV, com som a cada chamada. Quem marcou horário entra na agenda do barbeiro.",
  },
  {
    icon: "message-circle",
    num: "03",
    title: "Aviso no WhatsApp da casa",
    desc: "Os avisos saem do número da própria barbearia: pedido recebido, confirmação, início e fim do atendimento.",
  },
];

export const HOME_POINTS: { icon: string; title: string; desc: string }[] = [
  {
    icon: "smartphone",
    title: "Marca própria, sem baixar app",
    desc: "O cliente abre o link da sua barbearia e vê o seu logo e as suas cores. Não baixa nada e não vê a marca da plataforma.",
  },
  {
    icon: "message-circle",
    title: "Avisos no WhatsApp da barbearia",
    desc: "Pedido recebido, confirmação, início e fim do atendimento saem do número da própria barbearia.",
  },
];

/** Uma linha no lugar das seções longas (mensalidade, comanda, caixa, financeiro). */
export const HOME_ALSO =
  "E mais, no sistema: mensalidade com saldo de cortes, comanda, caixa e financeiro por barbeiro. A base antiga entra sem custo de migração.";

export type SocialProofItem = {
  quote: string;
  name: string;
  shop: string;
};

/**
 * Depoimentos reais. Array vazio de propósito: sem dado, a seção não aparece.
 * Não colocar frase, nome, barbearia, número de clientes ou logo inventados.
 */
export const SOCIAL_PROOF: SocialProofItem[] = [];

const PLAN_FOCUS = ["profissionais", "agendamentos/mês", "Fila de atendimento", "Endereço próprio"];

/** Recorte curto do card, só com linhas que já existem no plano. */
export function homePlanFeatures(plan: Plan) {
  return plan.features.filter((f) => PLAN_FOCUS.some((key) => f.text.includes(key)));
}

export function whatsAppAlertsCopy() {
  const base = HOME_POINTS[1]?.desc ?? "";
  return SHOW_APPOINTMENT_REMINDER_1H ? `${base} ${REMINDER_1H_SENTENCE}` : base;
}

const HOME_FAQ_QUESTIONS = [
  "Como funciona a fila por QR code na barbearia?",
  "Meu cliente precisa baixar aplicativo para agendar?",
  "A plataforma leva a marca da minha barbearia?",
  "A barbearia manda mensagens automáticas pelo WhatsApp?",
  "Quanto custa um sistema para barbearia na Barber Agência?",
  "Tem fidelidade, multa ou taxa de adesão?",
] as const;

function faqByQuestion(question: string) {
  const item = [...SEO_FAQS, ...FAQS].find((f) => f.q === question);
  if (!item) throw new Error(`Pergunta ausente no FAQ da home: ${question}`);
  return item;
}

const HOME_FAQ_SOURCE = HOME_FAQ_QUESTIONS.map((q) => faqByQuestion(q));

/** FAQ curto da home. O lembrete de 1 hora só entra na resposta de WhatsApp com a flag ligada. */
export function homeFaqs() {
  if (!SHOW_APPOINTMENT_REMINDER_1H) return HOME_FAQ_SOURCE;
  return HOME_FAQ_SOURCE.map((f) =>
    f.q.startsWith("A barbearia manda mensagens") ? { ...f, a: `${f.a} ${REMINDER_1H_SENTENCE}` } : f,
  );
}

/** Garante que o recorte de preço não esvazie um plano se o texto das features mudar. */
export const HOME_PLANS = PLANS.map((plan) => {
  const features = homePlanFeatures(plan);
  if (features.length === 0) throw new Error(`Plano ${plan.name} ficou sem linhas no card da home.`);
  return plan;
});
