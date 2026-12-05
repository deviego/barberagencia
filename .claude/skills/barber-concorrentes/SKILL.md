---
name: barber-concorrentes
description: Comparativo e battle cards da Barber Agência contra os concorrentes que aparecem nas barbearias — AppBarber, WebBarber, Trinks, Booksy, BestBarbers, Belasis, Avec, CashBarber, Barbapp, Simples Agenda, Fresha e Minha Agenda Digital. Traz a pesquisa com fontes (21/10/2026), a matriz de recursos, um card por concorrente com respostas curtas de WhatsApp e o argumento de abertura por sistema detectado. Use quando o lead disser "já uso o X", "o X é mais barato" ou "o X tem app na loja", ao escrever copy comparativa, ao preparar uma demo para quem vem de outro sistema e quando a Captação detectar o sistema atual da barbearia.
---

# Concorrentes — Barber Agência

Leia antes: `../barber-agencia-base/SKILL.md` (regras de ouro), `../barber-agencia-base/references/produto.md`,
`planos-e-precos.md`, `provas.md`, `tom-de-voz.md` e `objecoes.md`.

## Arquivos

| Arquivo | Quando ler |
|---|---|
| `references/argumentos-por-sistema.md` | Já sabe o sistema do lead (campo `sistema-atual` ou detecção da Captação): abertura em 1 linha e qual card usar |
| `references/battle-cards.md` | Conversa com quem usa outro sistema, objeção "já uso o X", preparação de demo |
| `references/matriz.md` | Conferir se um recurso é ✅/❌/💰/? antes de comparar |
| `references/pesquisa.md` | Fonte completa com URLs e data (21/10/2026). Use para checar qualquer afirmação |

## Regras

1. **Só diferencial verificado.** Um diferencial entra na conversa se é ✅ nosso no `produto.md` e no plano
   que o lead vai contratar. Do lado deles, só afirme o que a pesquisa marcou ❌ ou 💰 **com URL**. Quando a
   pesquisa diz "?" ou "não encontrado", **não diga que eles não têm**: descreva o nosso mecanismo e pergunte
   como ele faz hoje ("Aí, quando enche no sábado, como vocês organizam a ordem?").
2. **Nunca falar mal do concorrente.** Nada de citar Reclame Aqui, nota de loja, "sistema instável" ou
   "suporte ruim" para o lead. As reclamações servem só para escolher a pergunta que abre a dor. Mostre o
   que o dono ganha com a troca, não o que o outro faz de errado. Fato público e neutro pode (ex.: "lá o
   aviso automático no WhatsApp é por crédito", "o app deles mostra outras barbearias").
3. **"Onde eles ganham" é interno.** Essa parte dos cards nunca vai para o lead, nem para copy pública.
   Serve para não ser pego de surpresa e responder sem mentir.
4. **Plano certo para cada argumento.**
   - Fila por QR, totem, painel na TV, endereço próprio e vitrine de produtos: **só Essencial e Advance**.
     Nunca diga que o Personal tem fila.
   - Logo e cor da barbearia no app do cliente, sem a marca Barber Agência: todos os planos.
   - Plano fixo, comanda, solicitação com timer, corte infantil, relatório em PDF: todos os planos.
   - Avisos automáticos no WhatsApp funcionam em todos os planos, mas **não use como argumento para fechar o
     Personal** até o Diego decidir (`pendencias.md`).
5. **O que não temos não vira promessa.** Lembrete antes do horário, cobrança recorrente no cartão,
   pagamento online, app nas lojas, SMS, NF-e, IA no WhatsApp, multiunidade, teste grátis: "Hoje não temos
   isso." Depois mostre o mecanismo que temos (ver "Como responder" em cada card).
6. **Migração da base é o gancho.** Quem migra é a nossa equipe, por planilha (CSV/Excel). O módulo está
   sendo reforçado. **Hoje importa clientes, produtos e serviços.** Não prometa importar planos,
   mensalistas, saldo de cortes ou agendamentos. Os planos a gente monta junto no setup (1 dia).
   Frase-base: "Você me manda a planilha que sai do seu sistema e a nossa equipe sobe seus clientes,
   serviços e produtos. Os planos a gente monta junto no setup."
7. **Exportação da nossa base = "?"**. Não use "seus dados são seus" nem "exporta quando quiser" até confirmar.
8. **Sem número inventado.** Preço deles só com a URL da pesquisa e com cuidado ("pelo site deles"). Nada
   de "% a menos de falta" ou "economiza X". Desconto, condição especial e preço para cobrir concorrente → Diego.
9. **Tom de WhatsApp** (`tom-de-voz.md`): uma pergunta por mensagem, 1 a 3 linhas, sem bullet, no máximo 1 emoji.
10. **Contrato ativo com outro sistema:** pergunte quando vence, grave em `vencimento-concorrente` e marque
    retorno 2 semanas antes (`objecoes.md`).

## Fluxo rápido

1. Descubra o sistema ("Hoje o agendamento é por onde?") e grave `sistema-atual`.
2. Abra com a linha de `argumentos-por-sistema.md` e faça **a pergunta que abre a dor** do card.
3. Responda a objeção com o texto curto do card. Um mecanismo por vez.
4. Feche com o gancho de migração e o próximo passo (demo de 20 min ou Personal, conforme `barber-vendedor`).

## Manutenção

A pesquisa é de 21/10/2026. Preço e recurso de concorrente mudam: antes de usar um número, abra a URL.
Quando um "?" for confirmado, atualize `matriz.md` e o card. Quem atualiza os cards é o agente
`barber-copy-objecoes`.
