import { FAQS, PLANS, type Plan } from "@/features/landing/content";
import { SEO_FAQS } from "@/features/seo/faq";

/** Título e descrição da home. O lembrete entra sem horário: a antecedência de 1 h só com a flag abaixo. */
export const HOME_TITLE = "Fila, agenda e WhatsApp com a sua marca | Barber Agência";
export const HOME_DESCRIPTION =
  "Fila por QR, totem e TV, agenda online com a marca da barbearia, e avisos automáticos no WhatsApp da casa, com lembrete automático. Sem baixar aplicativo. Sem adesão e sem custo de setup.";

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

/** Sem horário. A frase de 1 hora só entra com SHOW_APPOINTMENT_REMINDER_1H. */
const REMINDER_SENTENCE = "Horário confirmado também recebe um lembrete automático no WhatsApp da barbearia.";
const REMINDER_1H_SENTENCE = "Esse lembrete sai cerca de 1 hora antes.";

export const HOME_PILLARS: { icon: string; title: string; desc: string }[] = [
  {
    icon: "qr-code",
    title: "Fila",
    desc: "QR na parede, totem no balcão e painel na TV, com som a cada chamada. No Essencial e no Advance.",
  },
  {
    icon: "calendar",
    title: "Agenda online",
    desc: "O cliente abre o link da barbearia, vê o seu logo e as suas cores, e marca o horário. Sem baixar aplicativo.",
  },
  {
    icon: "message-circle",
    title: "Disparador no WhatsApp",
    desc: "Pedido, confirmação, início e fim saem do número da barbearia. Lembrete automático no Essencial e no Advance.",
  },
];

export const HOME_STEPS: { icon: string; num: string; title: string; desc: string }[] = [
  {
    icon: "qr-code",
    num: "01",
    title: "Entra na fila",
    desc: "Na chegada, o cliente escaneia o QR da parede ou pega a senha no totem. A TV chama a vez, com som.",
  },
  {
    icon: "calendar",
    num: "02",
    title: "Agenda pelo link",
    desc: "Ele abre o link da barbearia, com o seu logo e as suas cores, e escolhe barbeiro e horário. Você confirma em até 10 minutos.",
  },
  {
    icon: "message-circle",
    num: "03",
    title: "Recebe no WhatsApp",
    desc: "Pedido, confirmação, início e fim saem do número da própria barbearia. No Essencial e no Advance, quem confirmou recebe lembrete automático.",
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

/** Os três pilares, com o mesmo peso. A antecedência de 1 h só entra com a flag. */
export function homePillars() {
  if (!SHOW_APPOINTMENT_REMINDER_1H) return HOME_PILLARS;
  return HOME_PILLARS.map((pillar) =>
    pillar.title.startsWith("Disparador") ? { ...pillar, desc: `${pillar.desc} ${REMINDER_1H_SENTENCE}` } : pillar,
  );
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

/** FAQ curto da home. O lembrete entra sem horário; a antecedência de 1 h só com a flag. */
export function homeFaqs() {
  return HOME_FAQ_SOURCE.map((f) => {
    if (!f.q.startsWith("A barbearia manda mensagens")) return f;
    const extra = SHOW_APPOINTMENT_REMINDER_1H ? `${REMINDER_SENTENCE} ${REMINDER_1H_SENTENCE}` : REMINDER_SENTENCE;
    return { ...f, a: `${f.a} ${extra}` };
  });
}

/** Garante que o recorte de preço não esvazie um plano se o texto das features mudar. */
export const HOME_PLANS = PLANS.map((plan) => {
  const features = homePlanFeatures(plan);
  if (features.length === 0) throw new Error(`Plano ${plan.name} ficou sem linhas no card da home.`);
  return plan;
});
