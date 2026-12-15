# Relatório LLM SEO/GEO — 15/12/2026

Branch `llm-seo`. Sem merge e sem deploy de produção. Build local: `npm run build` passou. HTML conferido com `next start` e `curl` (User-Agent GPTBot) em `/`, `/fila`, `/distribuidoras`, `/documentacao`, `/termos`, `/privacidade`, `/robots.txt`, `/sitemap.xml` e `/llms.txt`.

A auditoria de 27/10/2026 está superada. A nota de antes é a de `llm-seo/AUDITORIA.md`.

## Notas

| | Antes (produção = `main`) | Depois (build local desta branch) |
|---|---|---|
| Técnica | 7,4 | 9,0 |
| Conteúdo | 5,0 | 8,4 |

Depois, técnica: HTML 9, robots 10, sitemap 9, metadados 9, JSON-LD 9, semântica 9, links 8. Média (9+10+9+9+9+9+8) / 7 = 9,0.

Depois, conteúdo: abertura 9, trechos citáveis 9, preço e limites 9, autor/data 6, cobertura das 20 perguntas 9. Média (9+9+9+6+9) / 5 = 8,4. A nota de autor não sobe: não há nome de autor no código, e não foi inventado.

## O que mudou

| Arquivo | Mudança |
|---|---|
| `src/app/sitemap.ts` | Uma entrada de `/fila`. Home e `/llms.txt` com `lastmod` 15/12/2026. `/documentacao` permanece 27/10/2026. |
| `src/app/fila/page.tsx` | Canonical e `og:url` absolutos (`https://www.barberagencia.com/fila`). |
| `src/app/layout.tsx` | `metadataBase` no domínio oficial. Title default “Barber Agência — fila, agenda e WhatsApp para barbearias”. Template `%s`, para o título próprio de cada página continuar igual. |
| `src/features/seo/site.ts` | Abertura, meta, título e lista de recursos com lembrete automático, sem antecedência em horas. `CONTENT_UPDATED` = 2026-12-15. |
| `src/features/seo/faq.ts` | Respostas de preço e WhatsApp alinhadas ao lembrete. Seis perguntas novas, uma por lacuna da lista. `publicFaqs()` é a lista única. |
| `src/features/seo/landing-json-ld.tsx` | FAQPage com as mesmas 24 perguntas do HTML. Offer do Personal sem fila e sem lembrete; Essencial e Advance com os dois. |
| `src/features/landing/components/faq.tsx` | Usa `publicFaqs()`. Aceita `items` opcional, no mesmo formato que o PR #283 vai passar. |
| `src/app/page.tsx` | Metadados saem de `LANDING_SEO_METADATA`. H1 e o parágrafo de abertura, só o texto. |
| `src/features/landing/content.ts` | Card de WhatsApp e a pergunta da marca citam o lembrete e o link sem app. |
| `src/features/landing/components/landing-footer.tsx` | Resumo com os três pilares e a data 15/12/2026. |
| `public/llms.txt` | Tira a frase falsa de que não há lembrete. Mantém “não envia SMS”, sem campanha em massa, sem NF-e, sem gateway, sem bot, sem rede e sem teste grátis. |
| `src/middleware.ts` | Comentário: `/llms-full.txt` segue liberado para 404, sem arquivo novo. |
| `llm-seo/AUDITORIA.md`, `FORA-DO-SITE.md`, `PERGUNTAS-TESTE.md` | Fases 3, 4 e 6. |

`robots.ts` não mudou: os bots pedidos já estavam liberados.

## Frases — antes e depois

Abertura da home:

- Antes: “A barbearia inteira em uma plataforma.” / “A Barber Agência é o sistema da barbearia com a sua marca: agenda online, fila por QR code com painel na TV…”
- Depois: “Fila, agenda e WhatsApp.” / “A Barber Agência é uma plataforma para barbearias no Brasil. O cliente entra na fila pelo QR ou totem, agenda pelo link com a logo e as cores da barbearia, sem baixar aplicativo, e recebe aviso e lembrete automático no WhatsApp da própria barbearia.”

Title:

- Antes: “Barber Agência — a barbearia inteira em uma plataforma”. Root: “Barbearia — Agendamento”.
- Depois: “Fila, agenda e WhatsApp com a sua marca | Barber Agência”. Root, só onde a página não define título: “Barber Agência — fila, agenda e WhatsApp para barbearias”. `/termos`, `/privacidade`, `/fila` e `/distribuidoras` mantiveram o título que já tinham.

`llms.txt`:

- Antes: “Não envia lembrete automático antes do horário nem SMS.”
- Depois: “Não envia SMS.” O lembrete automático está na lista do que a plataforma faz, no Essencial e no Advance, sem “1 hora”.

## Conferência do HTML local

- `/` 200. Um H1. 24 perguntas e 24 respostas no HTML. JSON-LD com 24 `Question` e `dateModified` 2026-12-15. A palavra “lembrete automático” está no HTML. “1 hora” não está.
- `/fila` 200. Canonical `https://www.barberagencia.com/fila`.
- `/robots.txt` 200, com GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot e Google-Extended.
- `/sitemap.xml` 200, `/fila` uma vez.
- `/llms.txt` 200, com as duas linhas de clientes que já existiam, sem nome novo.
- `/llms-full.txt` 404, página de não encontrado do Next, sem redirect para `/client/login`.
- `/distribuidoras`, `/termos` e `/privacidade` 200, títulos próprios preservados.
- `/documentacao` 200, título antigo de propósito.

## TODO(Diego)

1. **Clientes no `llms.txt`.** As duas linhas que já estavam foram mantidas, sem ampliação: “Barbearia Max Estilo: cliente e embaixadora da Barber Agência.” e “Barbearia Oliveira 01: usa a plataforma em produção.” No código, Oliveira 01 é seed, mock e template de e-mail. Max Estilo não aparece no produto, só nesse arquivo e nos markdowns antigos de `llm-seo/`. Confirmar ou mandar apagar. Não foram citadas no plano fora do site.
2. **Organization.** `sameAs` (Instagram, YouTube, LinkedIn, Google Perfil da Empresa), CNPJ/razão social e fundador continuam TODO no JSON-LD. Sem isso a nota de autoria fica em 6.
3. **Fim da promoção de Personal e Essencial.** Não há data no código. A Só Fila tem data: 31/12/2026. Quando a de fim de ano acabar, atualizar preços e o FAQ.
4. **Antecedência do lembrete.** O texto diz “lembrete automático” e não diz 1 h, 2 h ou 24 h. Quando o envio de cerca de 1 hora estiver confirmado em produção, `SHOW_APPOINTMENT_REMINDER_1H` (no PR #283) pode passar a `true`.
5. **`/documentacao`.** O manual não contém o nome Barber Agência. O título ficou “Documentação — Plataforma Barbearia”.

## Merge com o PR #283

Aberto, sem merge: https://github.com/deviego/barberagencia/pull/283

Arquivos que os dois PRs mexem: `src/app/page.tsx`, `src/features/landing/content.ts`, `src/features/landing/components/faq.tsx`, `src/features/seo/faq.ts`, `src/features/seo/landing-json-ld.tsx`.

O #283 reescreve a home inteira e acrescenta, na pergunta de WhatsApp, a frase “Horário confirmado também recebe um lembrete automático no WhatsApp da barbearia.” Essa frase agora já está na resposta base. No merge, ficar com uma das duas, não com as duas coladas. O `Faq` desta branch aceita `items` opcional, que é o que a home curta do #283 passa. Se essa home mostrar só 6 perguntas, as outras 18 precisam continuar em algum HTML público (o default de `publicFaqs()`), senão o JSON-LD e a página divergem de novo.

O H1 desta branch (“Fila, agenda / e WhatsApp”) usa as mesmas classes do H1 antigo. O #283 troca o bloco do hero. O conflito de `page.tsx` é esperado.

## Roadmap de 90 dias

Ações, não estimativa de engenharia.

- **Agora.** Revisar este PR. Decidir os TODOs 1 a 3 antes de ir para produção. Não fazer merge automático por cima do #283.
- **Quando o #283 entrar.** Resolver a frase duplicada do lembrete e manter as respostas das 20 perguntas no HTML, não só no JSON-LD.
- **Primeiros 30 dias.** Diego abre ou corrige o Google Perfil da Empresa com a descrição do `llms.txt`. Sem review inventado.
- **Dias 30 a 60.** Fichas em diretório de software com os mesmos preços e os mesmos “não faz”. Respostas pontuais em fórum onde o Diego já fala, com link para a página que responde.
- **Dias 60 a 90.** Preencher `llm-seo/PERGUNTAS-TESTE.md` nas cinco IAs. Se alguma citar teste grátis, SMS, NF-e ou “1 hora”, corrigir o texto que ela leu. Repetir a medição, sem publicar número de tráfego que não exista.

## Verificação

`npm run build` concluiu (Next.js 15.5.29). Os avisos de lint do build são de arquivos que este PR não mexe. `npx tsc --noEmit` passou. GitHub Actions deve falhar por billing, como em `main`; isso não é regressão deste PR.
