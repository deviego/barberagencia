# Auditoria LLM SEO/GEO — Barber Agência

Medição de 15/12/2026. A nota **antes** é o HTML de produção (`https://www.barberagencia.com`, User-Agent GPTBot), que batia com `main`. A nota **depois** está no `RELATORIO.md` e foi medida no build local desta branch. A auditoria de 27/10/2026 não entra na conta.

Cada critério vale de 0 a 10. A nota da fase é a média, com uma casa.

## Fase 3 — Técnica — antes: 7,4

| Critério | Nota | Evidência | Impacto | Correção |
|---|---|---|---|---|
| HTML útil sem JavaScript | 8 | `/` 200, 316 KB. `<title>`, um H1, preços (R$ 69,90, R$ 89,90, R$ 129,90, R$ 189,90, R$ 249,90, R$ 29,90) e 18 perguntas com resposta no primeiro HTML. | O crawler lê a página. O lembrete automático não aparece em lugar nenhum do HTML (`lembrete` = 0). | Colocar o lembrete, sem horário, no texto que já sai no HTML. |
| robots.txt | 10 | 200. GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot e Google-Extended com `Allow: /`. `Disallow` de `/admin`, `/master`, `/distributor`, `/client`, `/rede`, `/b/`, `/convite/`, `/design-system`, `/api/`. Sitemap absoluto. | Os bots pedidos entram nas páginas públicas e ficam fora do app da barbearia. | Nenhuma. |
| Sitemap | 4 | 200. URLs públicas, mas `/fila` listada duas vezes (04/12 prioridade 0,8 e 05/12 prioridade 0,9). `lastmod` da home parado em 27/10/2026. | O mapa mente sobre qual ficha de `/fila` vale. | Uma só entrada de `/fila`. |
| Metadados | 6 | Home, `/distribuidoras`, `/termos` e `/privacidade` com title, description e canonical absoluto. Open Graph `pt_BR` na home. `/fila`: canonical e `og:url` relativos (`/fila`). `/documentacao`: title “Documentação — Plataforma Barbearia”, sem canonical. O title do root (“Barbearia — Agendamento”) não vaza nessas URLs porque cada uma define o próprio. | `/fila` pode ser lida como URL relativa. O title genérico continua o fallback do resto do app. | Canonical absoluto em `/fila`. Title default do root com o nome do produto, sem template que altere os títulos já definidos. |
| JSON-LD | 7 | Um bloco, tipos Organization, WebSite, WebPage, SoftwareApplication com 3 Offer, FAQPage. Sem review. FAQPage tem 11 perguntas; o HTML tem 18. `dateModified` 2026-10-27. Description sem lembrete. | A IA que lê o schema vê um FAQ menor que a página e uma data velha. | O `FAQPage` tem de ser a mesma lista do HTML. |
| HTML semântico | 9 | `lang="pt-BR"`, um H1, H2 em sequência, FAQ em `<details>/<summary>` com `<h3>`. | Bom para extração. | Manter. |
| Links internos | 8 | A home liga `/fila`, `/distribuidoras`, `/documentacao`, `/termos`, `/privacidade` e `/admin/login`. `/distribuidoras` não liga `/fila`. | O crawler alcança as páginas públicas a partir da home. | Não criar rota para subir esta nota. |

Média: (8+10+4+6+7+9+8) / 7 = **7,4**.

## Fase 4 — Conteúdo — antes: 5,0

| Critério | Nota | Evidência |
|---|---|---|
| Duas primeiras frases | 5 | H1: “A barbearia inteira em uma plataforma”. O parágrafo seguinte diz o que é e cita agenda, fila e marca, em 46 palavras. Não diz “para barbearias no Brasil” na abertura e não cita o lembrete. |
| Trecho citável de 40–80 palavras por pilar | 5 | Fila e agenda têm respostas nesse tamanho no FAQ. O pilar de WhatsApp existe (“A barbearia manda mensagens…”), sem lembrete. |
| Preço, plano e o que não faz | 5 | Preços do código estão no HTML. `public/llms.txt` diz “Não envia lembrete automático antes do horário nem SMS.” O código de dezembro/2026 envia lembrete automático no Essencial e no Advance. Essa frase é falsa. |
| Fato, autor e data | 4 | `dateModified` 2026-10-27 no JSON-LD. Sem autor pessoal. Não inventar nome. |
| As 20 perguntas | 6 | A maioria já está no FAQ (preço, marca, app, migração, comissão, pagamento na barbearia, 1 dia, multa). Em aberto ou pela metade: lembrete, “sem SMS”, diferença explícita dos três planos, alternativa ao AppBarber como pergunta, e “para quem”. A Só Fila (R$ 29,90) já aparece na home de `main`. |

Média: (5+5+5+4+6) / 5 = **5,0**.

## O que esta auditoria não muda

- `/documentacao` não cita “Barber Agência” no HTML. O título não foi reescrito: não há fato dentro do arquivo para trocar o `<title>` sem acrescentar marca que o manual não usa.
- `/llms-full.txt` está liberado no middleware e o arquivo não existe. Continua liberado para o pedido responder 404, e não ir para `/client/login`. Não publicamos o arquivo: seria uma segunda URL sem conteúdo próprio.
- Flags de entitlement do Advance (`invoice.nfe`, `payments.gateway`, `sales.direct`, `network.multiUnit`, `whatsapp.chatbot`) não viram texto público.
