-- schema-68: caderno do cliente (#216, story #210). Aditiva e re-executável.
--
--   public.client_notes: anotações da equipe sobre um cliente da barbearia.
--     - body: 1 a 1.000 caracteres, não pode ser só espaços.
--     - note_date e tag opcionais; tag só em preferencia, estilo, alerta, data, conversa.
--     - author_id e author_name: gravados pelo banco na criação (quem está logado e o nome do
--       perfil), nunca aceitos do pedido. O nome fica copiado para a nota de quem saiu da equipe
--       continuar legível.
--   Acesso (RLS ligada; só a equipe, nunca o cliente final nem visitante):
--     - ler e criar: equipe da barbearia do cliente (is_admin_of_client) e tenant_id igual ao do
--       cliente;
--     - editar e excluir: só o autor, e só enquanto for equipe da barbearia do cliente;
--     - na edição, cliente, barbearia, autor e data de criação não mudam (gatilho).
--   O texto das notas nunca vai para log. Entra na futura exclusão/anonimização do cliente.
--
-- Rollback: drop table if exists public.client_notes; (apaga as anotações: só com OK do Diego.)
--   Para só tirar o acesso sem apagar: revoke all on public.client_notes from authenticated;

create table if not exists public.client_notes (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants(id) on delete cascade,
  client_id   uuid not null references public.clients(id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 1000 and btrim(body) <> ''),
  note_date   date,
  tag         text check (tag in ('preferencia', 'estilo', 'alerta', 'data', 'conversa')),
  author_id   uuid references auth.users(id) on delete set null,
  author_name text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists idx_client_notes_client on public.client_notes (tenant_id, client_id, created_at desc);

alter table public.client_notes enable row level security;
revoke all on public.client_notes from public, anon;
grant select, insert, update, delete on public.client_notes to authenticated;
grant select, insert, update, delete on public.client_notes to service_role;

-- Autor, nome do autor e datas vêm do banco; na edição, os campos de vínculo não mudam.
create or replace function public.client_notes_stamp()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.author_id   := auth.uid();
    new.author_name := coalesce(
      nullif((select p.full_name from public.profiles p where p.id = auth.uid()), ''),
      'Equipe'
    );
    new.created_at := now();
    new.updated_at := now();
  else
    new.tenant_id   := old.tenant_id;
    new.client_id   := old.client_id;
    new.author_id   := old.author_id;
    new.author_name := old.author_name;
    new.created_at  := old.created_at;
    new.updated_at  := now();
  end if;
  return new;
end $$;
revoke execute on function public.client_notes_stamp() from public, anon, authenticated;

drop trigger if exists client_notes_stamp on public.client_notes;
create trigger client_notes_stamp
  before insert or update on public.client_notes
  for each row execute function public.client_notes_stamp();

-- Equipe da barbearia do cliente lê.
drop policy if exists client_notes_staff_read on public.client_notes;
create policy client_notes_staff_read on public.client_notes
  for select to authenticated
  using (
    public.is_admin_of_client(client_id)
    and exists (select 1 from public.clients c where c.id = client_id and c.tenant_id = client_notes.tenant_id)
  );

-- Equipe da barbearia do cliente cria (como autora; o gatilho grava o autor).
drop policy if exists client_notes_staff_insert on public.client_notes;
create policy client_notes_staff_insert on public.client_notes
  for insert to authenticated
  with check (
    public.is_admin_of_client(client_id)
    and exists (select 1 from public.clients c where c.id = client_id and c.tenant_id = client_notes.tenant_id)
  );

-- Só o autor edita, e só enquanto for equipe da barbearia do cliente.
drop policy if exists client_notes_author_update on public.client_notes;
create policy client_notes_author_update on public.client_notes
  for update to authenticated
  using (author_id = auth.uid() and public.is_admin_of_client(client_id))
  with check (author_id = auth.uid() and public.is_admin_of_client(client_id));

-- Só o autor exclui, e só enquanto for equipe da barbearia do cliente.
drop policy if exists client_notes_author_delete on public.client_notes;
create policy client_notes_author_delete on public.client_notes
  for delete to authenticated
  using (author_id = auth.uid() and public.is_admin_of_client(client_id));
