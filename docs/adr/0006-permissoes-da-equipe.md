# 0006 — Permissões da equipe: papel STAFF e perfil Barbeiro (Fatia 1)

- Status: Proposto, revisão 2 (ajustes da revisão de segurança do Navalha em #228). Migration só depois do OK.
- Epic: #220. Fatia 1: #221 (convite), #222 (painel do barbeiro), #223 (desativar/reativar). Fatias 2/3: #224–#226.
- Decisão de produto: Diego/CTO, 2026-12-02
- Autor: Alicerce (Tech Lead)
- Entrega: código só na release seguinte à de 09/12.

## Contexto
Os papéis hoje são `CLIENT`, `UNIT_ADMIN`, `NETWORK_ADMIN` e `MASTER` (`src/lib/rbac.ts`, check em
`memberships.role`). O barbeiro é só um registro em `barbers`, sem login. Para a equipe usar o sistema,
o dono precisa entregar a senha de admin, o que abre financeiro, configurações e todos os clientes.

O que o código atual impõe:
1. `is_admin()` é a guarda da maior parte das policies e responde por papel de admin.
   `auth_tenant_id()` (`schema-actas.sql`) escolhe a barbearia da sessão pela membership de maior papel.
   As duas foram feitas para quem tem um papel só por conta.
2. `appointments.barber_id` já existe; `sales` não tem barbeiro. **Não existe comissão de barbeiro** no
   produto (só comissão de parceiro, `schema-24-partners.sql`).
3. Convites usam `client_invites` (token, 48h, `PENDING/ACCEPTED/EXPIRED`) e a página `/convite/[token]`.
4. A área do dono (`/admin`) usa o cookie de sessão próprio da equipe, separado do cliente.

## Decisão
1. **Papel `STAFF`** em `memberships.role` (check ampliado). Fica fora de `is_admin()` e abaixo de
   `UNIT_ADMIN` em toda hierarquia (SQL e `RANK` em `src/lib/rbac.ts`): `isUnitAdmin` e
   `hasRole(..., UNIT_ADMIN)` são falsos para STAFF.
   - **Levantamento de policies antes da migration.** Toda policy que hoje filtra só por barbearia, sem
     papel, também valeria para o STAFF. A migration revisa cada uma e decide, por tabela: exigir papel
     que não seja STAFF, ou dar ao STAFF uma view/função com colunas limitadas. A lista e a decisão por
     tabela ficam na nota reservada da revisão; o teste de RLS cobre todas.
   - Policies e RPCs de admin continuam fechadas ao STAFF; nada de afrouxar `is_admin()`.
2. **Uma membership por conta de equipe.** A conta convidada como STAFF é nova e dedicada: não pode ter
   outra membership (nem CLIENT, nem de outra barbearia). Isso é garantido no banco (trigger ou
   constraint) e no aceite do convite. Assim a barbearia da sessão do STAFF é sempre uma só. Mais de uma
   barbearia por pessoa fica para a Fatia 3.
3. **Vínculo com o barbeiro:** `memberships.barber_id` (nullable, FK `barbers`). Fica único por barbearia
   e o barbeiro tem de ser da mesma barbearia da membership. Na Fatia 1 é obrigatório para STAFF, porque
   o único perfil é Barbeiro. Na Fatia 2 fica nulo para Recepção/Funcionário.
4. **Perfil e matriz.** `memberships.staff_profile text` (Fatia 1 aceita só `barbeiro`). A matriz
   perfil × área × nível fica num lugar só no app (`src/lib/permissions.ts`) e numa função SQL
   `staff_can(area, nivel)` com o mesmo conteúdo. Um teste confere que as duas batem.
   - Áreas: `agenda`, `fila`, `clientes`, `caderno`, `producao`, `financeiro`, `produtos`, `configuracoes`,
     `exportacao`.
   - Níveis: `nenhum`, `proprio`, `ver`, `editar`.
   - Na Fatia 2 a matriz passa para uma tabela de perfis por barbearia, sem mudar as policies, que
     continuam chamando `staff_can`.

   | Área | Barbeiro (Fatia 1) |
   |---|---|
   | Agenda | `proprio`: vê e mexe só nos agendamentos com `barber_id` dele (chegou, faltou, concluir, remarcar dentro da própria agenda) |
   | Fila | `editar`: vê a fila da barbearia, chama e atende atribuindo a si mesmo (#208) |
   | Clientes | `proprio`: só nome e telefone de quem tem agendamento ou senha com ele, por consulta restrita (não lê a linha inteira de `clients`) |
   | Caderno (#210) | `proprio`: lê e cria nota nos clientes da própria agenda; edita/exclui só as notas dele |
   | Minha produção | `proprio`: atendimentos e valores dos próprios agendamentos/comandas (sem percentual de comissão, ver item 10) |
   | Financeiro geral, comanda/pagamento, produtos, configurações, exportação, convites | `nenhum` |

5. **Banco (RLS).** `auth_tenant_id()`, `auth_role()` e `is_admin()` (e `getSessionUser` no TS) passam
   a considerar só membership ativa. Helpers novos `security definer`, presos à barbearia da sessão:
   - `is_staff()`: membership STAFF ativa em `auth_tenant_id()`;
   - `my_barber_id()`: o `barber_id` dessa membership, com o barbeiro ativo (join em `barbers.active`);
   - `staff_can(area, nivel)`.

   **Leitura** só onde a matriz libera, por policy de select ou view com colunas limitadas:
   - `appointments`: os do próprio barbeiro;
   - fila: view só com senha, status, serviço, barbeiro e nome (sem identificadores do aparelho/cliente);
   - `client_notes`: dos clientes da própria agenda (ver item 12);
   - clientes: função de leitura restrita (item 12), nunca policy em `clients`.

   **Escrita: nenhuma policy de insert/update/delete para STAFF.** Cada ação (chegou, faltou, concluir,
   remarcar na própria agenda, chamar e atender na fila) é uma RPC `security definer` com guarda
   `is_staff() and staff_can(...)` que muda só as colunas daquela ação. O atendimento da fila pelo
   barbeiro tem RPC própria, **sem "Usar plano"** (débito de plano) na Fatia 1, salvo decisão do Diego.
   RPCs de admin existentes continuam fechadas ao STAFF. Service role só no aceite do convite e na
   revogação, justificado no PR.
6. **App.** O STAFF entra pelo mesmo login e área `/admin`. Um mapa rota → área no middleware nega por
   padrão: rota de `/admin` fora do mapa dá acesso negado ao STAFF. **As server actions também negam por
   padrão** (são chamadas direto, sem passar pela rota): as que usam `isUnitAdmin`/`requireAdminTenant`
   continuam negando STAFF, e as liberadas conferem `requirePermission(area, nivel)`. Um teste percorre
   todas. O menu só esconde; quem garante é o servidor e o banco.
7. **Convite.** Reaproveita `client_invites` com `kind` (`CLIENT` padrão | `STAFF`) e `barber_id`.
   - Só o dono convida, para um barbeiro ativo sem vínculo, e **informa o e-mail do barbeiro**. O aceite só
     vale com esse e-mail, confirmado antes do primeiro acesso.
   - Token de uso único, 48 h, guardado como hash (sha256) e comparado no banco; aceite com trava de linha;
     expirado ou cancelado é recusado no aceite. O dono pode cancelar convite pendente.
   - As funções do fluxo de convite de cliente (abertas a visitante) **recusam `kind = STAFF`** e não
     revelam nada dele. O convite de equipe tem fluxo próprio.
   - A conta STAFF é criada pelo servidor, sem os metadados que fazem o cadastro criar cliente, e o trigger
     de cadastro **não reconcilia cliente convidado** em conta de equipe. Convite de equipe nunca se liga a
     conta que já existe.
   - Fluxos que criariam membership de cliente para um usuário STAFF logado (ex.: agendar em `/b/<slug>`)
     falham com mensagem clara: "Esta conta é da equipe. Use outra conta para agendar como cliente."
   - O aceite nunca dá papel acima de STAFF.
8. **Desativar acesso.** `memberships.active boolean default true`, válido para STAFF (dono fica como
   hoje). Como os helpers do item 5 exigem `active`, o acesso aos dados cai na próxima chamada, mesmo com
   token ainda válido. Na mesma ação o servidor bane a conta no Auth (Admin API, `ban_duration`), apaga
   as sessões e grava em `audit_log`. Reativar é só do dono, com registro. Desativar o barbeiro em
   `barbers` também derruba o acesso, pelo próprio helper. Registro de auditoria que o dono não possa
   apagar fica na Fatia 3 (#226). A conta nunca é apagada (nada de apagar
   dado); as notas e o histórico continuam com o nome do autor.
9. **Migração:** uma `schema-NN-equipe-staff.sql` (número na hora do PR), aditiva e idempotente. Dono e
   cliente não mudam de comportamento. Navalha revisa este ADR antes de a migration ser escrita e revisa
   a migration de novo antes da staging.

10. **Comissão (decidido com a PO, #222).** Hoje não existe comissão de barbeiro, só a de parceiros
   (`schema-24`). Na Fatia 1 o barbeiro vê só **minha produção**. Comissão com regra (% por serviço/barbeiro)
   vira story nova da Fatia 2; a regra de dinheiro é decisão do Diego.
11. **Master "atuar como"** continua só para MASTER; nenhum caminho transforma o master em STAFF nem dá ao
   STAFF o cabeçalho de atuar.
12. **Clientes e LGPD.** O dado do cliente é da barbearia.
   - O barbeiro vê nome e histórico dos atendimentos com ele, só de quem tem atendimento num período
     (proposta: próximos 7 dias e últimos 30).
   - Sem lista completa, sem busca na base e sem exportação.
   - Cada leitura pela função restrita fica registrada (quem, quando, qual cliente).
   - Telefone inteiro ou só o botão de WhatsApp: decisão do Diego (pergunta 3).
   - Caderno: o barbeiro lê as notas de todos da equipe sobre os clientes da agenda dele. A tela orienta a
     não escrever dado sensível (ex.: saúde).
   - A política de privacidade passa a dizer que a equipe da barbearia acessa nome e telefone para o
     atendimento.

## Testes exigidos
Dois tenants e dois barbeiros no mesmo tenant, chamando banco e server actions direto (não só a tela):
barbeiro 1 não lê agenda nem clientes do barbeiro 2; STAFF não lê financeiro, configurações, custos nem
dados do plano do SaaS; STAFF de A não lê nada de B; STAFF desativado é recusado na próxima chamada;
convite de equipe recusado no fluxo de cliente; cliente final sem acesso a nada da equipe.

## Consequências
- O dono dá acesso sem entregar a senha. O STAFF só enxerga o que a matriz libera, garantido no banco.
- Toda policy nova do STAFF é explícita. O custo é escrever policy por tabela, em troca de nada vazar
  por omissão.
- A regra de uma membership por conta simplifica a sessão, mas um barbeiro que também é cliente usa
  duas contas. Fica registrado para a Fatia 3.
- `staff_can` e a tabela de perfis da Fatia 2 trocam a fonte da matriz sem reescrever as policies.

## Stories da Fatia 1 (tasks depois do OK do Navalha)
- **#221 Convite do barbeiro:** migration (papel STAFF, vínculo, helpers) + convite (criar, cancelar,
  aceitar). Engrenagem + Vitrine (tela Equipe).
- **#222 Painel do barbeiro:** policies e `/admin` filtrado (agenda própria, fila, minha produção), com os
  critérios negativos testados contra a RLS (STAFF A x barbearia B, sem vínculo, cliente final).
- **#223 Desativar/reativar:** `active` + revogação de sessão + `audit_log`.
- Navalha revisa o ADR, a migration e as actions de convite/revogação. Espelho faz o QA na staging.

## Perguntas abertas (PO/CTO)
1. **Comanda:** o barbeiro fecha a comanda e recebe o pagamento, ou isso fica com o dono na Fatia 1?
   Proposta: fica com o dono.
2. **Plano do SaaS:** login de equipe vale em todos os planos ou só a partir do Essencial?
3. **Telefone do cliente para o barbeiro:** número inteiro ou só o botão de WhatsApp? (Diego)
4. **Período de clientes visíveis:** 7 dias à frente e 30 para trás está bom?
