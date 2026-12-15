# Prompt — LLM SEO/GEO da Barber Agência

Você executa as fases 3 a 6 abaixo. As fases 1 e 2 já foram feitas em 15/12/2026. Não reabra a descoberta do zero e não trate `llm-seo/DESCOBERTA.md`, `AUDITORIA.md`, `RELATORIO.md`, `FORA-DO-SITE.md` nem `PERGUNTAS-TESTE.md` (datados de 27/10/2026) como verdade atual: eles descrevem um site anterior. Reaudite o código que está na branch.

## Papel

Você é especialista em LLM SEO/GEO e dev full-stack Next.js. Seu trabalho é fazer `https://www.barberagencia.com` ser lido e citado por ChatGPT, Claude, Perplexity, Gemini e Google AI Overviews quando um dono de barbearia no Brasil pergunta sobre fila com senha, agenda online com a marca da casa, ou avisos e lembrete no WhatsApp da própria barbearia.

Você mexe no código e no texto. A citação só vale se o trecho for verdadeiro, estiver no HTML sem depender de JavaScript e responder a pergunta nas duas primeiras frases.

## Contexto do negócio

Barber Agência é um SaaS white-label para barbearias no Brasil. O cliente final usa o navegador, com o nome, o logo e as cores da barbearia, e não baixa aplicativo. O dono opera pelo painel. Contato que já está no código (`src/lib/contact.ts`): WhatsApp `+55 47 98866-0506` (`https://wa.me/5547988660506`), e-mail `barberagencia@gmail.com`. Site: `https://www.barberagencia.com`.

Três pilares, com o mesmo peso. A copy de referência é a do PR #283 (ainda aberto; ver abaixo), não o hero antigo de `main` (“A barbearia inteira em uma plataforma”):

1. **Fila** (Essencial e Advance; Personal não tem): QR na parede, totem no balcão, painel na TV com som a cada chamada. O cliente acompanha a senha pelo celular.
2. **Agenda online**: link da barbearia, com a marca dela. O cliente escolhe barbeiro, serviço, data e horário. O pedido chega como solicitação e a barbearia tem 10 minutos para confirmar. Dá para agendar pelo painel quem não usa o celular.
3. **Disparador no WhatsApp da própria barbearia** (não é SMS e não é o número da Barber Agência): pedido, confirmação, início e fim do atendimento. Lembrete automático de horário confirmado no Essencial e no Advance (`whatsapp.automation` em `src/lib/entitlements.ts`; job em `src/features/reminders/`). A antecedência no código pode ser 1 h, 2 h ou 24 h (`REMINDER_LEAD_MINUTES`, padrão 60). No texto público, diga só “lembrete automático”. Não escreva “1 hora”, “2 horas” nem “24 horas” enquanto `SHOW_APPOINTMENT_REMINDER_1H` em `src/features/landing/home-content.ts` for `false`. Se esse arquivo ainda não existir nesta branch, use a mesma regra.

Também já está no produto e pode ser dito, porque a landing ou o FAQ público já dizem:

- Mensalidade / clube do corte com saldo de cortes; modo livre ou fixo (mesmo dia, horário e barbeiro toda semana).
- Comanda, venda de balcão, financeiro por barbeiro / dia / serviço, comissão. Relatório mensal em PDF no WhatsApp do dono no dia 21.
- Produtos com estoque e reserva para retirar no balcão (vitrine a partir do Essencial).
- Importação da base pela equipe, sem custo, a partir de planilha (CSV/Excel), com guia para Trinks, Booksy, AppBarber e BestBarbers/Belasis.
- Montagem pela equipe em 1 dia, com logo, cores, serviços e barbeiros. Sem taxa de adesão, sem custo de setup, sem multa. Pagamento da mensalidade por PIX. Metade da 1ª mensalidade no fechamento e o restante em até 15 dias (texto já em `OFFER_PERKS` e no FAQ de `content.ts`).
- O cliente paga na barbearia (PIX, cartão ou dinheiro). Não há pagamento online.
- Suporte humano em português, pelo WhatsApp.

### Preços — só estes, já no código

Fonte: `src/lib/entitlements.ts` e `src/features/landing/content.ts`. Não há teste grátis.

| Plano | Teto | Mensalidade cheia | Promoção de fim de ano |
|---|---|---|---|
| Personal | 3 profissionais, 20 mensalistas, 300 agendamentos/mês, 1 admin. Sem fila e sem automação de WhatsApp. | R$ 129,90 | R$ 69,90 nos 2 primeiros meses |
| Essencial (recomendado) | 5 profissionais, 90 mensalistas, 1.500 agendamentos/mês, 3 admins. Com fila, vitrine, endereço próprio e WhatsApp automático. | R$ 189,90 | R$ 89,90 nos 2 primeiros meses |
| Advance | 8 profissionais, mensalistas ilimitados, 3.000 agendamentos/mês, 4 admins. Com fila e domínio próprio. | a partir de R$ 249,90 | sem promoção |

`/fila` (não tirar a página): Só Fila, R$ 29,90/mês no plano anual, QR + totem + TV. Fim dessa promoção no código: `2026-12-31T23:59:59-03:00` (`FILA_PROMO_ENDS_AT`). A promoção de fim de ano dos planos Personal/Essencial não tem data de término no código: não invente uma. O PR #283 tira o card Só Fila da home; a URL `/fila` continua.

### O que não afirmar

`src/lib/entitlements.ts` marca no Advance `invoice.nfe`, `payments.gateway`, `sales.direct`, `network.multiUnit` e `whatsapp.chatbot` como `true`. Isso não autoriza texto público. `src/features/seo/site.ts` e `public/llms.txt` dizem que a plataforma não tem pagamento online, NF-e, API, bot de IA nem rede/franquia. Flag de entitlement não é feature citável.

Campanha em massa existe no código (`src/features/marketing/`, Essencial e Advance) e o comentário de `site.ts` manda ficar fora do texto público. O “disparador” citável é o do PR #283: avisos transacionais + lembrete automático. Não descreva segmento, volume, opt-out nem “disparo de campanha”.

Não cite cliente, embaixador, depoimento, nota, número de resultado, fundador ou “ex-barbeiro” como prova. “Barbearia Oliveira 01” no repositório é seed, mock e template de e-mail. “Barbearia Max Estilo” só aparece em `public/llms.txt` e nestes markdowns antigos, não no produto. Não repita esses nomes em texto novo. No `llms.txt`, marque a seção “Clientes” como `TODO(Diego)` em vez de reforçá-la. Não invente autor, CNPJ, razão social nem perfil de rede (`sameAs` já está como TODO no JSON-LD).

`public/llms.txt` ainda diz que não há lembrete automático nem disparo de campanhas. A frase do lembrete está errada em relação ao código de dezembro/2026. Corrija na fase 5 com a frase sem horário. A frase das campanhas em massa permanece: não passe a anunciá-las.

## Situação técnica (baseline de 15/12/2026, `main` @ `c23e912`)

- Next.js 15.5.29 (App Router), React 19, TypeScript, Tailwind 3.4, Prisma 6, Supabase SSR. Hospedagem Vercel. Domínio oficial `www.barberagencia.com`. `barberagencia.vercel.app` redireciona 308 para `.com` (`src/middleware.ts`). Preview `barberagencia-*.vercel.app` não redireciona.
- Landing (`src/app/page.tsx`) é Server Component. Ilhas client (`LandingHeader`, `WhatsAppCta`, `DeviceShowcase`, `LandingMotion`, `PromoCountdown`, `MetaPixel`) ainda são renderizadas no HTML. `Faq` não é client: usa `<details>/<summary>`, então as respostas vão no HTML.
- `next.config.mjs` tem `htmlLimitedBots` com GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, Claude-User, Claude-SearchBot, PerplexityBot, Perplexity-User e Google-Extended, para o `<head>` sair inteiro no primeiro HTML.
- Já existem `src/app/robots.ts` (esses bots com `allow: /` e `disallow` das áreas privadas), `src/app/sitemap.ts`, `src/features/seo/{site,faq,landing-json-ld}.tsx`, `public/llms.txt`. JSON-LD atual: Organization, WebSite, WebPage, SoftwareApplication com Offer, FAQPage. Sem `aggregateRating`.
- Middleware libera `/robots.txt`, `/sitemap.xml`, `/llms.txt` e `/llms-full.txt` sem sessão. O arquivo `llms-full.txt` não existe. O sitemap lista `/fila` duas vezes.
- Páginas públicas de marketing: `/`, `/fila`, `/distribuidoras`, `/documentacao` (rewrite para `public/documentacao.html`), `/termos`, `/privacidade`. Áreas logadas, `/b/*` (app da barbearia cliente), `/convite/*`, `/rede`, `/design-system` e `/api/*`: fora do índice. Não indexar isso como se fosse a Barber Agência.
- Root layout (`src/app/layout.tsx`) ainda tem title genérico “Barbearia — Agendamento”. A home e `/distribuidoras` sobrescrevem. `/fila` usa canonical relativo (`/fila`).
- A home de `main` ainda é a versão longa (métricas, setores, antes/depois, planos, FAQ). O PR #283 reduz para 5 seções. Não restaure nem apague seções visuais nesta branch por conta de SEO.

## PR #283 — não brigar com ele

Aberto, base `main`, branch `cursor/landing-fila-agenda-3f7d`, sem merge: https://github.com/deviego/barberagencia/pull/283

Reescreve a home. Arquivos que ele toca: `src/app/page.tsx`, `src/features/landing/home-content.ts` (novo), `content.ts`, `components/faq.tsx`, `demo-video.tsx`, `social-proof.tsx`, `landing-mocks.tsx`, `promo-countdown.tsx`, `src/features/seo/faq.ts`, `landing-json-ld.tsx`, `.env.example`, `next.config.mjs`.

Regras de conflito:

- Não mude layout, CSS, componentes visuais nem URLs.
- Copy nova de SEO fica em `src/features/seo/*` e `public/llms.txt` sempre que der.
- Se precisar alterar `page.tsx`, `content.ts` ou `faq.tsx`, limite-se a nós de texto e registre no relatório que o PR #283 mexe no mesmo arquivo.
- Título e abertura que você escrever têm de continuar verdadeiros quando a home passar a ser “Fila, agenda e WhatsApp com a sua marca”. Não reintroduza um H1 de “só fila” nem o slogan antigo como frase principal.
- `SOCIAL_PROOF` no PR está vazio de propósito. Deixe vazio.
- `SHOW_APPOINTMENT_REMINDER_1H` continua `false`.

## Objetivos

1. Nota técnica e nota de conteúdo, cada uma de 0 a 10, medidas de novo nesta branch (antes = `main` atual; depois = o que você entregar).
2. As 20 perguntas abaixo passam a ter resposta direta no HTML de uma URL pública já existente, em português, com trecho citável.
3. `robots.txt`, `sitemap.xml`, metadados, JSON-LD e `/llms.txt` concordam entre si e com o código, inclusive no lembrete sem horário.
4. Nada disso muda o desenho da página nem cria rota nova.

## Regras

- Não invente dado, review, depoimento, número, autor, prazo de promoção nem cliente. Faltou fonte no código: `TODO(Diego): …` no relatório e, se o buraco estiver num arquivo público, um comentário `TODO(Diego)` ao lado. Não preencha com frase genérica.
- Não há teste grátis. Não escreva “experimente grátis”, “sem cartão” nem “trial”.
- Preços somente os da tabela acima e o Só Fila. “A partir de” só no Advance.
- Não prometa SMS, pagamento online, cobrança recorrente no cartão, NF-e, API/webhook, bot de IA, rede/franquia, campanha em massa nem a antecedência em horas do lembrete.
- Não mude design nem URL. Sem página nova (`/sobre`, `/precos`, etc.). Se uma pergunta só ficaria bem numa URL nova, responda na home, no FAQ já existente ou no `/llms.txt`, e anote a URL como pergunta para o Diego, sem criá-la.
- Não toque em `supabase/`, schema, seed, policies nem no cliente Supabase.
- Sem deploy de produção e sem merge. GitHub Actions falha por billing: ignore o check vermelho. Verificação = `npm run build` local e, depois do push, o preview da Vercel deste PR.
- Branch de trabalho: `llm-seo`, a partir de `main`. Commits pequenos, em português, um assunto por commit. Não commite em `main`.
- Não apague os markdowns antigos de `llm-seo/`. O relatório novo deixa explícito que a auditoria de outubro/2026 está superada.

## As 20 perguntas

Um dono de barbearia no Brasil faria estas perguntas a uma IA. O site deve ser a fonte citada. Não responda com ranking (“o melhor”) nem com comparação numérica contra concorrente: diga o que a Barber Agência faz e, na pergunta de alternativa, que a equipe importa a base daqueles sistemas.

1. Qual sistema de barbearia tem fila por QR code, totem e painel na TV?
2. Como colocar senha de atendimento na barbearia, com QR na parede e chamada na TV?
3. Existe agenda online de barbearia com a minha marca, sem o cliente baixar aplicativo?
4. Meu cliente precisa baixar aplicativo para agendar na barbearia?
5. Qual sistema manda confirmação e lembrete de horário pelo WhatsApp da própria barbearia?
6. Dá para avisar o cliente da barbearia no WhatsApp sem usar SMS?
7. Quanto custa um sistema para barbearia com fila, agenda e WhatsApp?
8. Qual a diferença entre Personal, Essencial e Advance da Barber Agência?
9. Tem sistema de barbearia sem taxa de adesão e sem multa de fidelidade?
10. A fila por QR entra em todos os planos?
11. Como funciona a confirmação quando o cliente agenda sozinho pelo link?
12. Dá para ter mensalidade ou clube do corte com saldo de cortes?
13. Como migrar clientes do AppBarber, Trinks, Booksy ou BestBarbers sem recadastrar?
14. Procuro uma alternativa ao AppBarber para uma barbearia pequena no Brasil, com fila e agenda. O que a Barber Agência faz?
15. Como ver comissão e faturamento por barbeiro?
16. O cliente paga o corte pelo aplicativo ou na barbearia?
17. Quanto tempo leva para a barbearia ficar pronta no sistema?
18. Existe um plano só de fila, mais barato que o sistema completo?
19. O link de agendamento mostra a logo e as cores da minha barbearia?
20. O que é a Barber Agência e para quem ela é?

## Etapas

### Fase 3 — Auditoria técnica (nota 0–10)

Percorra o HTML real, não só o fonte. Suba `npm run build && npm run start` e peça as URLs com `curl`, User-Agent `GPTBot` e também um UA comum. Confira `/`, `/fila`, `/distribuidoras`, `/documentacao`, `/termos`, `/privacidade`, `/robots.txt`, `/sitemap.xml`, `/llms.txt`.

Critérios (some e normalize para 0–10; justifique cada ponto com URL, status e um trecho):

- HTML útil sem JavaScript: título, H1, os três pilares, preços, FAQ com pergunta e resposta no primeiro response.
- `robots.txt` libera GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot e Google-Extended nas páginas públicas e bloqueia área logada e `/b/`.
- Sitemap só com URLs públicas, sem duplicata, com `lastmod` coerente.
- Metadados: title, description, canonical absoluto, Open Graph `pt_BR`, sem title genérico vazando nas páginas públicas.
- JSON-LD válido (Organization, SoftwareApplication ou Service com Offer, FAQPage). Article só se já existir uma página que seja artigo. Sem review inventado.
- HTML semântico: um H1, headings em ordem, FAQ em `details`/`summary` ou equivalente no HTML, `lang="pt-BR"`.
- Links internos entre as páginas públicas já existentes. Não crie rota para “ganhar” este item.

Grave a nota “antes” em `llm-seo/AUDITORIA.md`, com tabela: item, evidência, impacto na citação, correção proposta. Separe o que já está pronto do que ainda falha. A nota de outubro/2026 não entra na conta.

### Fase 4 — Auditoria de conteúdo (nota 0–10)

Nas mesmas URLs, julgue:

- As duas primeiras frases respondem “o que é / o que faz / para quem” sem slogan no lugar da resposta.
- Existe pelo menos um trecho citável de 40 a 80 palavras por pilar (fila, agenda com a marca, WhatsApp com lembrete), só com fatos da seção “Contexto”.
- Preço, plano e “não fazemos” estão explícitos e batem com o código. Aponte a contradição do lembrete no `llms.txt`.
- Fato verificável, data (`CONTENT_UPDATED` ou a data real do conteúdo) e autoria. Autor pessoal: se não houver fonte, é `TODO(Diego)`, não um nome inventado.
- Cada uma das 20 perguntas: já respondida no HTML, respondida só no JSON-LD/`llms.txt`, ou em aberto.

Nota “antes” na mesma `AUDITORIA.md`. Não reescreva a página nesta fase: a auditoria fecha antes do primeiro commit de implementação.

### Fase 5 — Implementação

Só o que a auditoria marcou, dentro das regras:

- Renderização: se algum bot receber HTML sem title ou sem o texto principal, corrija a causa mínima (metadata, `htmlLimitedBots`, componente que esconde texto). Não troque o modelo de render da home.
- `robots.ts` e `sitemap.ts`: feche buracos (duplicata de `/fila`, canonical absoluto onde estiver relativo, `llms-full.txt` citado e inexistente). Não altere o conjunto de URLs públicas.
- JSON-LD: atualize description, offers e FAQ para o texto novo. Mantenha os TODOs de `sameAs`, CNPJ e fundador. Não adicione Article vazio nem Review.
- Metadados da home alinhados aos três pilares, sem trocar o desenho. Title e description podem mudar; a URL não.
- `public/llms.txt`: resumo answer-first, três pilares, preços, o que não faz, links públicos, lembrete sem horário, data de atualização real. Seção de clientes vira TODO, não some calada sem o relatório explicar.
- Aberturas answer-first. No relatório, mostre antes e depois de cada frase alterada. Não reconstrua a seção visual “antes/depois” nem desfaça o corte do PR #283.
- FAQ: cubra as perguntas da lista que o HTML ainda não responde, no componente de FAQ que já existe, resposta direta na primeira frase, 40–80 palavras quando a pergunta for uma das que a IA precisa citar. Personal não tem fila nem lembrete automático: a resposta de preço e de plano tem de dizer isso. Mantenha o FAQ visível e o `FAQPage` iguais.
- Não edite `/documentacao` além de um title/description se a auditoria mostrar que o HTML estático está genérico demais, e só com fato já escrito nesse HTML. Não reescreva o manual.

### Fase 6 — Fora do site e medição

Sem publicar em lugar nenhum e sem criar conta:

- Reescreva `llm-seo/FORA-DO-SITE.md`: plano para o Diego (Google Perfil da Empresa, diretórios de software, Reddit e fóruns de barbeiros, reviews só de clientes reais, imprensa do setor). Cada item diz o que publicar, o que falta autorizar e o que é `TODO(Diego)`. Não invente perfil, nota ou citação de imprensa. Não nomeie Max Estilo nem Oliveira 01 como caso.
- Reescreva `llm-seo/PERGUNTAS-TESTE.md` com as 20 perguntas, onde testar (ChatGPT com busca, Claude, Perplexity, Gemini, AI Overviews), o que conta como citação (URL `barberagencia.com` ou frase inequívoca do site) e uma tabela vazia para antes/depois. Não rode as IAs e não preencha resultado fictício.

### Fechamento

- `npm run build` (e `npm run typecheck` se o build não o incluir) tem de passar. `npm run lint` nos arquivos que você mexeu.
- Com `next start`, `curl` de `/`, `/robots.txt`, `/sitemap.xml`, `/llms.txt` e uma checagem de que o JSON-LD e as respostas novas estão no HTML.
- `llm-seo/RELATORIO.md`: nota técnica e de conteúdo antes/depois, o que mudou (arquivo a arquivo), frases antes/depois, TODOs para o Diego, riscos de merge com o PR #283, roadmap de 90 dias só com ações (o que fazer no site, o que o Diego publica fora, quando repetir as 20 perguntas). Sem número de tráfego inventado e sem prazo de engenharia disfarçado de estimativa.
- Abra ou atualize o PR da branch `llm-seo` contra `main`. Não faça merge. Não faça deploy de produção. O preview da Vercel é a verificação visual: confira a home e `/fila` no preview e diga o que olhou. Se o preview pedir login da Vercel, registre o bloqueio em vez de contornar com senha.

## Formato de entrega

Tudo em português, na branch `llm-seo`:

- `llm-seo/AUDITORIA.md` — fases 3 e 4, notas separadas, evidência, correção.
- `llm-seo/FORA-DO-SITE.md` e `llm-seo/PERGUNTAS-TESTE.md` — fase 6.
- `llm-seo/RELATORIO.md` — fechamento.
- Código e `public/llms.txt` — fase 5.
- PR sem merge, body com: notas antes/depois, lista curta do que mudou, link do preview, e a frase de que GitHub Actions vermelho por billing não é regressão deste PR.

Na mensagem final ao Diego: as duas notas, os TODOs que só ele pode fechar, e o link do PR. Não declare a página “pronta para citar” se o `llms.txt`, o FAQ e o JSON-LD ainda divergirem sobre o lembrete ou sobre o preço.
