# 0007 — Plano Só Fila: plano que não é degrau, bloqueio por área e preço em uma variável

- Status: Proposto, revisão 2 (detalhamento do Diego, 04/12). Fora da release de 09/12; implementação
  só com confirmação do Diego.
- Epic: #233. Stories: #234 (plano e Master), #235 (abas bloqueadas), #236 (fila e clientes),
  #237 (link do cliente), #238 (landing), #249 (contratação própria), #250 (primeiro acesso).
- Autor: Alicerce (Tech Lead), 2026-12-04

## Contexto
Os planos estão em `src/lib/entitlements.ts` (`PLANS`, `SaasPlanKey` em `src/lib/tenant/types.ts`).
Quatro pontos do código atual impedem um plano "só fila":
1. **Plano desconhecido vira Advance.** `normalizeSaasPlan` devolve `advance` para qualquer valor fora
   dos três planos (#67). Uma barbearia gravada como Só Fila ganharia tudo.
2. **Teste libera tudo.** `getEffectivePlan` (`src/lib/plan/effective.ts`) dá `gated = false` quando não
   há `trial_ends_at` ou o teste ainda vale, e as páginas só bloqueiam com `gated && !hasEntitlement`.
   A fila rápida repete a mesma conta em `src/features/quick-queue/rules.ts`.
3. **Os planos são uma escada.** `PLAN_ORDER` (`personal → essencial → advance`) alimenta
   `minPlanForFeature`, a sugestão de upgrade (`UpgradeButton`, `requestPlanChange`) e o painel do
   Master. O Só Fila tem a fila e o Personal não, então "o próximo plano" pode tirar a fila.
4. **O menu esconde.** `ADMIN_NAV` (`src/features/admin/nav.ts`) só tem `feature` para esconder item.
   O Só Fila precisa mostrar com cadeado. O bloqueio no servidor existe só em algumas páginas
   (`fila`, `config`, `marketing-place`).

5. **Barbearia só nasce pelo Master.** `createTenant` (`src/features/platform/actions.ts`) exige MASTER e
   grava tenant, marca, configurações, contrato, usuário e membership em passos separados, com service
   role. Não serve para cadastro público.

Banco: `tenants.saas_plan` não tem mais check de valores desde a `schema-25` (validação em código).
**Não há migration** para criar o plano. A contratação própria (item 11) precisa de uma.

## Decisão
1. **Chave `so_fila`** em `SaasPlanKey` e em `PLANS`, com `label: "Só Fila"`, `queue: true` e os
   demais recursos `false`. Limites: os do Personal até a decisão 4 do Epic. A área **Clientes** fica
   como chave do plano: liberada ou com cadeado conforme a decisão 8 do Epic. O mecanismo é o mesmo nos
   dois casos; muda uma linha de configuração. Nos dois casos a fila continua gravando nome e telefone
   de quem pega senha.
2. **Falha fechada (resolve o #67 junto).** `normalizeSaasPlan` passa a devolver o plano mais restrito
   para valor desconhecido ou erro de leitura, e registra o caso em log sem dado pessoal. Nunca Advance.
   Distribuidor continua no caminho próprio (`isDistributorPlan`).
3. **Teste por plano.** `PLANS[p].trialUnlocks: boolean`. `false` no `so_fila`, `true` nos atuais (que
   não mudam). Uma função só, `isGated(plan, trialEndsAt)`, usada por `getEffectivePlan` e pela fila
   rápida. O Só Fila fica sempre bloqueado fora da fila e dos clientes.
4. **Upgrade por superconjunto, não por escada.** `PLAN_ORDER` vira só a ordem de exibição.
   `upgradeTargets(atual, recurso?)` devolve os planos que têm o recurso pedido **e** tudo o que o
   plano atual tem. Do Só Fila, isso dá Essencial e Advance, nunca o Personal. `minPlanForFeature`,
   `UpgradeButton`, `requestPlanChange` e o painel do Master passam a usar essa função. O servidor
   recusa pedido de troca que tire um recurso atual sem ser o Master.
5. **Áreas do painel.** Um mapa único rota → área (`src/lib/plan/areas.ts`) com as áreas do menu:
   dashboard, solicitações, agenda, fila, pedidos, clientes, serviços, produtos, barbeiros, financeiro,
   marketing place, fornecedores, suporte, configurações.
   - Cada plano diz quais áreas tem. Os atuais têm todas, menos a fila no Personal, como hoje.
   - **Servidor, negar por padrão:** toda server action do painel declara a sua área com
     `requireArea(area)`, inclusive as das áreas liberadas. Um teste percorre as actions do painel e
     falha se alguma não declarar. No Só Fila, qualquer escrita fora da fila (e de Clientes, se a decisão
     8 liberar) é recusada no servidor. URL digitada mostra `LockedFeature` sem carregar os dados.
   - **Menu:** `PLANS[p].lockedNav: "hide" | "lock"`. Os atuais seguem em `hide` (sem mudança).
     O Só Fila usa `lock`: todos os itens fora da Fila (Clientes e Produtos incluídos) aparecem com
     cadeado e abrem o modal com `LockedFeature` + `UpgradeButton`, sem trocar de tela.
   - O mesmo mapa rota → área serve ao ADR 0006 (permissões da equipe). Fica um só, não dois.
   - O login do Só Fila cai em `/admin/fila`.
   - Configurações no Só Fila: só WhatsApp, fila, totem, QR e dados da barbearia; o resto com cadeado.
     Suporte, contrato e Meu plano sempre liberados.
6. **WhatsApp por categoria de mensagem.** Cada modelo em `src/features/messages/` ganha categoria:
   `fila`, `acesso` (boas-vindas/acesso), `agenda`, `plano`, `marketing`. O Só Fila só envia `fila` e
   `acesso`. A conferência é feita no servidor, no envio. O resto do envio continua como hoje: opt-in,
   uma mensagem por vez, sem campanha.
7. **Link do cliente (#237).** O servidor confere o plano em `/b/<slug>` e na área do cliente.
   - No Só Fila, agendar, planos, produtos e pedidos não aparecem. URL ou action direta leva para a
     fila, sem oferta de plano da plataforma.
   - **Regra de descida para o Só Fila** (aceita pela PO em 04/12, com os dois acréscimos abaixo):
     - Nada é apagado.
     - Horários futuros e assinaturas ativas continuam valendo até acontecerem ou vencerem.
     - O cliente vê os horários já marcados e pode **cancelar**, sem marcar novos nem remarcar.
     - O dono vê e cancela os horários futuros restantes numa lista simples (área própria, fora da
       Agenda, que continua bloqueada). Sem isso ninguém na barbearia enxerga esses horários.
     - O Master vê o número de horários futuros e de assinaturas antes de confirmar a troca.
8. **Preço e oferta em configuração, sem valor no código.** Um módulo só, `src/lib/offers/so-fila.ts`.
   - `SO_FILA_PRICE_BRL`: sem valor quer dizer "Valor a confirmar" no painel e no Master; nunca 0.
   - `SO_FILA_OFFER=on` liga a venda. A seção da landing, o item do menu, o FAQ, o JSON-LD, o
     `llms.txt` **e a página de cadastro** (item 11) só funcionam com a oferta ligada **e** o preço
     definido. Desligar não mexe em quem já contratou. O botão da seção leva ao cadastro (#249), não ao
     WhatsApp.
   - `PLANS.priceBRL` passa a aceitar "sem preço". Cobrança do Master, relatório e comissão de parceiro
     (`partners/data.ts`) tratam isso sem somar 0 como receita.
   - Nenhum teste, texto, issue ou PR escreve o valor.
9. **Fila rápida** continua desligada para barbearia real até #128, #99 e #108. A landing não promete
   "entrar sem criar conta" antes disso.
10. **Segurança.** Plano e tenant conferidos sempre no servidor. A UI só mostra. Navalha revisa as tasks
    de plano efetivo, áreas, link do cliente e contratação própria.
11. **Contratação própria (#249).** Primeiro caminho público que cria barbearia. Regras:
    - **Plano fixo no servidor:** a rota de cadastro só cria `so_fila`; nada do navegador escolhe plano,
      status, parceiro ou limites.
    - **Uma transação:** uma função SQL nova (migration própria, revisada pelo Navalha) cria tenant,
      marca, configurações, contrato e membership de uma vez. A conta de acesso é criada antes pelo
      servidor (Admin API). Se a função falhar, o servidor remove só essa conta recém-criada, sem
      barbearia e sem dado, como no ADR 0005. Nunca fica barbearia pela metade.
    - **Endereço (slug)** gerado no servidor a partir do nome, com sufixo se já existir. O dono não
      escolhe, para não reservar nome de terceiros.
    - **Sem revelar terceiros:** e-mail ou telefone já usados dão a mesma mensagem neutra, com orientação
      para entrar ou recuperar a senha.
    - **Contra abuso:** limite por IP, por e-mail e por telefone, com `rate_limit_events` (já existe),
      e campo-isca contra robô. Captcha de terceiro só se houver abuso: seria serviço externo novo, que
      precisa de decisão.
    - **E-mail confirmado** antes do primeiro acesso.
    - **Aceite dos termos e da privacidade** gravado com versão e data.
    - **Liberação (decisão 9 do Epic).** Até a decisão, a proposta técnica é a barbearia nascer com status
      de ativação pendente. O painel abre só a Fila para configurar. O link `/b/<slug>`, o QR e o totem só
      atendem depois de o Master aprovar ou o PIX ser confirmado. Assim um cadastro falso não vira
      página pública com a marca de alguém.
12. **Primeiro acesso (#250).** A barbearia criada no Só Fila (pelo Master ou pelo cadastro) nasce com a
    fila ligada e `queue_mode = BOTH` (celular do cliente e totem). A fila rápida sem login segue
    desligada até #128, #99 e #108. A tela da Fila mostra os links e QRs da TV, do cliente e do totem
    (opcional), com copiar e erro com "tentar de novo". A chave do totem é gerada ao abrir, pelo fluxo
    atual de troca de chave. O que a fila exige de serviço e barbeiro segue a decisão 2.

## Consequências
- Um plano novo vira configuração, não condição espalhada. O próximo plano que não é degrau entra sem
  reescrever a sugestão de upgrade.
- A falha fechada muda o comportamento para valores inválidos que hoje viram Advance. Antes do merge,
  conferir em produção, pelo CTO (só leitura), se algum tenant tem `saas_plan` fora da lista.
- Bloqueio por área no servidor também fecha brechas dos planos atuais que hoje só escondem o menu.
  Os planos atuais não perdem nada, porque têm todas as áreas.

## Tasks
Todas fora da release de 09/12. Não começam antes da confirmação do Diego.

| # | Task | Dono | Story |
|---|---|---|---|
| T1 | `so_fila`, falha fechada (#67), `trialUnlocks`/`isGated`, `upgradeTargets`; Master escolhe o plano | Engrenagem (+ Vitrine no Master) | #234 |
| T2 | Módulo de preço/oferta; Master, cobrança, relatório e parceiros sem preço | Engrenagem | #234, #238 |
| T3 | Mapa de áreas + `requireArea` no layout e nas actions | Engrenagem | #235 |
| T4 | Menu com cadeado, modal de upgrade, login na Fila, Configurações parciais | Vitrine | #235 |
| T5 | Categoria das mensagens e envio só `fila`/`acesso` no Só Fila | Engrenagem | #236 |
| T6 | Ficha do cliente com ações pagas bloqueadas e estados vazios | Vitrine | #236 (depende da decisão 2) |
| T7 | Link do cliente só com a fila, regra de descida, cancelar pelo cliente e lista de horários restantes do dono | Engrenagem + Vitrine | #237 |
| T8 | Seção Só Fila na landing, atrás da oferta, botão para o cadastro | Vitrine | #238 (junto com #249) |
| T10 | Cadastro próprio: função SQL atômica, rota com limites, conta, aceite | Engrenagem | #249 |
| T11 | Tela de cadastro e confirmação | Vitrine | #249 |
| T12 | Primeiro acesso: fila ligada, modo BOTH, links e QRs na tela da Fila | Engrenagem + Vitrine | #250 |
| T9 | QA na staging (planos atuais sem regressão, inclusive em teste) | Espelho | todas |

## Perguntas abertas
Decisões do Epic (Diego). As que travam a parte técnica:
- **2** (Serviços e Barbeiros): define o que a fila exige (#236, #250) e a T6.
- **8** (Clientes incluso ou bloqueado): muda uma chave do plano (item 1) e a T6.
- **9** (liberação do acesso no cadastro e contrato): trava a #249. Proposta técnica: liberar Serviços e Barbeiros só como
cadastro de apoio da fila (lista e edição, sem preço de plano nem agenda).
