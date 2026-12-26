import { FAQS } from "@/features/landing/content";

/**
 * Perguntas frequentes extras, para as perguntas que donos de barbearia fazem às IAs.
 * Resposta direta na 1ª frase. Só fatos já publicados na landing ou no código de produto.
 * A home e o JSON-LD usam `publicFaqs()` (estas + as de content.ts, sem pergunta repetida).
 */
export const SEO_FAQS: { q: string; a: string }[] = [
  {
    q: "O que é a Barber Agência?",
    a: "A Barber Agência é uma plataforma para barbearias no Brasil. Reúne fila por QR code, totem e painel na TV, agenda online com a logo e as cores da barbearia, e avisos no WhatsApp da própria casa, com lembrete automático. O cliente usa o navegador e não baixa aplicativo. Fila e lembrete automático entram no Essencial e no Advance. O Personal não inclui os dois.",
  },
  {
    q: "Como funciona a fila por QR code na barbearia?",
    a: "Funciona como senha de banco. O cliente chega, escaneia o QR code na parede ou pega a senha no totem do balcão e entra na fila. Ele acompanha pelo celular quem está em atendimento e quem é o próximo, e a TV da barbearia mostra as próximas senhas com som a cada chamada. A fila está nos planos Essencial e Advance.",
  },
  {
    q: "Meu cliente precisa baixar aplicativo para agendar?",
    a: "Não. O cliente abre o link da barbearia no navegador do celular, cria o acesso com telefone ou e-mail e agenda escolhendo barbeiro, serviços, data e horário. O pedido chega como solicitação no painel e a barbearia tem 10 minutos para confirmar. Quem não quer usar o celular pode ser agendado pelo próprio dono no painel.",
  },
  {
    q: "Dá para controlar mensalidade ou clube do corte?",
    a: "Sim. Você cria planos com quantidade de cortes por mês e vários serviços, e o cliente assina pelo app e vê quantos cortes ainda tem. O plano pode ser livre ou fixo, com o mesmo dia, horário e barbeiro toda semana e reserva automática. Quando o cliente cancela um horário, o corte volta para o saldo.",
  },
  {
    q: "Quanto custa um sistema para barbearia na Barber Agência?",
    a: "Depende do número de profissionais. Personal, até 3: R$ 129,90 por mês, sem fila e sem lembrete automático. Essencial, até 5, com fila e lembrete automático: R$ 189,90 por mês. Advance, até 8 e mensalistas ilimitados, também com fila e lembrete: a partir de R$ 249,90 por mês. Na promoção de fim de ano, Personal sai R$ 69,90 e Essencial R$ 89,90 nos 2 primeiros meses. Sem adesão, sem custo de setup e sem teste grátis.",
  },
  {
    q: "Tem fidelidade, multa ou taxa de adesão?",
    a: "Não. Não há taxa de adesão, custo de setup nem multa. Você pode cancelar a qualquer momento e usa a plataforma até o fim do período já pago. A mensalidade é paga por PIX, com o dia de vencimento combinado com a equipe. Também dá para trocar de plano depois, para cima ou para baixo.",
  },
  {
    q: "Como migrar meus clientes do AppBarber, Trinks, Booksy ou BestBarbers?",
    a: "A equipe da Barber Agência importa a sua base de clientes por planilha (CSV ou Excel) exportada do sistema antigo, sem custo de migração. Há guia para Trinks, Booksy, AppBarber e BestBarbers/Belasis, e também dá para trazer de planilha própria. Depois, cada cliente recebe um convite para confirmar os dados e criar a própria senha, sem recadastro.",
  },
  {
    q: "A barbearia manda mensagens automáticas pelo WhatsApp?",
    a: "Sim, pelo número da própria barbearia, e não por SMS. Depois de conectar o WhatsApp no painel, o cliente recebe aviso do pedido, da confirmação, do início e do fim. Horário confirmado também recebe um lembrete automático no WhatsApp da barbearia, no Essencial e no Advance. O Personal não tem essa automação. Cancelamentos e convites também saem. O dono recebe o relatório do mês em PDF todo dia 21.",
  },
  {
    q: "Como acompanhar o faturamento e a comissão de cada barbeiro?",
    a: "Pelo financeiro do painel. Cada comanda fechada registra a forma de pagamento (PIX, cartão ou dinheiro) e entra nas receitas, separadas por barbeiro, por dia e por serviço, com a comissão de cada profissional. Também há despesas, saque do caixa e estornos, e o relatório mensal em PDF chega no WhatsApp do dono.",
  },
  {
    q: "Quanto tempo leva para começar a usar?",
    a: "Um dia. A equipe da Barber Agência cria a barbearia, aplica logo e cores, cadastra serviços e barbeiros e entrega o acesso do painel e o link para os clientes, sem cobrar setup. O suporte é humano, em português, pelo WhatsApp.",
  },
  {
    q: "O cliente paga pelo app?",
    a: "Não. O pagamento é feito na barbearia, por PIX, cartão ou dinheiro. Ao fechar a comanda, você escolhe a forma de pagamento e o valor já entra no financeiro.",
  },
  {
    q: "Qual sistema de barbearia tem fila por QR code, totem e painel na TV?",
    a: "A Barber Agência, nos planos Essencial e Advance. O cliente escaneia o QR code na parede ou pega a senha no totem do balcão, acompanha a posição pelo celular e a TV mostra as próximas senhas com som a cada chamada. O plano Personal não inclui a fila. Há também a oferta Só Fila, a R$ 29,90 por mês no plano anual, na página /fila, com promoção até 31/12/2026, sem taxa de adesão e sem custo de setup.",
  },
  {
    q: "Qual sistema manda confirmação e lembrete de horário pelo WhatsApp da própria barbearia?",
    a: "A Barber Agência, pelo número da própria barbearia, não pelo da plataforma e não por SMS. O cliente recebe aviso do pedido, da confirmação, do início e do fim do atendimento. Horário confirmado também recebe um lembrete automático no WhatsApp da barbearia. Isso entra no Essencial e no Advance. O Personal não tem essa automação. É preciso conectar o WhatsApp da barbearia no painel.",
  },
  {
    q: "Dá para avisar o cliente da barbearia no WhatsApp sem usar SMS?",
    a: "Sim. A Barber Agência não envia SMS. Os avisos saem no WhatsApp da própria barbearia, depois que o número é conectado no painel por QR code: pedido, confirmação, início, fim, cancelamento e convite de acesso. No Essencial e no Advance, horário confirmado também recebe um lembrete automático. O Personal não tem essa automação.",
  },
  {
    q: "Qual a diferença entre Personal, Essencial e Advance da Barber Agência?",
    a: "Personal chega a 3 profissionais, 20 mensalistas e 300 agendamentos por mês, por R$ 129,90 (R$ 69,90 nos 2 primeiros meses), sem fila e sem lembrete automático. Essencial chega a 5 profissionais, 90 mensalistas e 1.500 agendamentos, por R$ 189,90 (R$ 89,90 nos 2 primeiros meses), com fila, vitrine, endereço próprio e lembrete automático. Advance chega a 8 profissionais, mensalistas ilimitados e 3.000 agendamentos, a partir de R$ 249,90, com fila, lembrete e domínio próprio. Nenhum tem teste grátis.",
  },
  {
    q: "Procuro uma alternativa ao AppBarber para uma barbearia pequena no Brasil, com fila e agenda. O que a Barber Agência faz?",
    a: "A Barber Agência é uma plataforma para barbearias no Brasil com agenda online e, no Essencial e no Advance, fila por QR code, totem e TV. O cliente agenda pelo link, com a logo e as cores da barbearia, sem baixar aplicativo. A equipe importa a base exportada do AppBarber, Trinks, Booksy ou BestBarbers/Belasis por planilha, sem custo de migração, e cada cliente recebe um convite para criar a própria senha.",
  },
  {
    q: "Existe um plano só de fila, mais barato que o sistema completo?",
    a: "Sim. Na página /fila, a oferta Só Fila custa R$ 29,90 por mês no plano anual: fila com QR code, totem e painel na TV, sem taxa de adesão e sem custo de setup. A promoção vai até 31/12/2026. Os planos Personal, Essencial e Advance seguem na página inicial. Fila e lembrete automático no WhatsApp da barbearia entram no Essencial e no Advance.",
  },
];

/** FAQ visível da home e o mesmo conjunto no JSON-LD. Sem pergunta repetida. */
export function publicFaqs() {
  return [...FAQS, ...SEO_FAQS.filter((s) => !FAQS.some((f) => f.q === s.q))];
}
