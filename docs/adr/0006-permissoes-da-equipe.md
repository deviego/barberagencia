# 0006 — Permissões da equipe: papel STAFF e perfil Barbeiro (Fatia 1)

- Status: Proposto. Revisão de segurança obrigatória (Navalha) antes de qualquer migration.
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
1. **Papel `STAFF`** em `memberships.role` (check ampliado). Fica fora de `is_admin()`: toda policy
   existente continua fechada para o STAFF. Nada é aberto por omissão. Cada acesso do STAFF é uma
   policy nova e explícita.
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

5. **Banco (RLS).** Helpers `security definer`, presos à barbearia da sessão:
   - `is_staff()`: membership STAFF ativa em `auth_tenant_id()`;
   - `my_barber_id()`: o `barber_id` dessa membership;
   - `staff_can(area, nivel)`.

   Policies novas só onde a matriz libera:
   - `appointments`: select/update com `tenant_id = auth_tenant_id() and barber_id = my_barber_id()`;
   - `queue_entries`: por tenant;
   - `client_notes`: por cliente da própria agenda.

   Clientes saem por uma função de leitura restrita (só os campos acima), não por policy em `clients`.
   RPCs `security definer` que hoje confiam em `is_admin_of_client` continuam fechadas para o STAFF;
   a RPC que o STAFF precisar ganha guarda própria. Service role só no aceite do convite e na revogação,
   justificado no PR.
6. **App.** O STAFF entra pelo mesmo login e área `/admin`. Um mapa rota → área no middleware nega por
   padrão: rota de `/admin` fora do mapa dá acesso negado ao STAFF. Cada página e action confere
   `requirePermission(area, nivel)` no servidor. O menu só esconde; quem garante é o servidor e o banco.
7. **Convite.** Reaproveita `client_invites` com `kind` (`CLIENT` padrão | `STAFF`) e `barber_id`. Só o
   dono convida, para um barbeiro ativo sem vínculo. O token é de uso único, vale 48h e o de equipe fica
   guardado como hash. O aceite em `/convite/[token]` cria a conta nova (e-mail + senha) já com a
   membership STAFF. Convite de equipe nunca se liga a uma conta que já existe. O dono pode cancelar
   convite pendente.
8. **Desativar acesso.** `memberships.active boolean default true`. Todos os helpers do item 5 exigem
   `active`, então o acesso aos dados cai na hora. Na mesma ação, o servidor encerra as sessões da conta
   (revoga os refresh tokens e bloqueia novo login) e grava em `audit_log`. Reativar é ação do dono.
   Desativar o barbeiro em `barbers` também desativa o acesso. A conta nunca é apagada (nada de apagar
   dado); as notas e o histórico continuam com o nome do autor.
9. **Migração:** uma `schema-NN-equipe-staff.sql` (número na hora do PR), aditiva e idempotente. Dono e
   cliente não mudam de comportamento. Navalha revisa este ADR antes de a migration ser escrita e revisa
   a migration de novo antes da staging.

10. **Comissão (decidido com a PO, #222).** Hoje não existe comissão de barbeiro, só a de parceiros
   (`schema-24`). Na Fatia 1 o barbeiro vê só **minha produção**. Comissão com regra (% por serviço/barbeiro)
   vira story nova da Fatia 2; a regra de dinheiro é decisão do Diego.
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
