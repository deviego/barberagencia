-- schema-74: índices do caminho quente do balcão (agenda, pedidos, badge de pendências).
--
-- Depois de iniciar, salvar ou fechar, o painel relê a página. Essas leituras
-- filtram agendamentos da barbearia por dia (start_at) ou por status
-- (solicitações REQUESTED no layout). O índice antigo é só (tenant_id) ou
-- (barber_id, start_at) — o dia e o status varrem todas as linhas da unidade.
--
-- Não muda regra de negócio nem dado. Re-executável.
-- Não rode daqui contra produção: aplique este arquivo no banco.
--
-- Rollback:
--   drop index if exists public.appointments_tenant_start_idx;
--   drop index if exists public.appointments_tenant_status_idx;

create index if not exists appointments_tenant_start_idx
  on public.appointments (tenant_id, start_at);

create index if not exists appointments_tenant_status_idx
  on public.appointments (tenant_id, status);
