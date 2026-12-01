-- Rode no SQL Editor do Supabase.
create table if not exists perfis (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text,
  papel text not null default 'analista' check (papel in ('admin','gestor','analista')),
  criado_em timestamptz default now()
);

create table if not exists clientes (
  id bigserial primary key,
  razao_social text not null,
  cnpj text unique,
  regime text check (regime in ('mei','simples','presumido','real')),
  responsavel uuid references perfis(id),
  honorario numeric(12,2),
  ativo boolean not null default true,
  criado_em timestamptz default now()
);

create table if not exists obrigacoes (
  id bigserial primary key,
  cliente_id bigint not null references clientes(id) on delete cascade,
  nome text not null,
  competencia date,
  vencimento date not null,
  status text not null default 'pendente' check (status in ('pendente','entregue','dispensada')),
  entregue_em timestamptz,
  criado_em timestamptz default now()
);
create index if not exists obrigacoes_venc_idx on obrigacoes(vencimento, status);

-- Cria o perfil automaticamente quando um usuário é criado
create or replace function public.novo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into perfis(id, nome) values (new.id, coalesce(new.raw_user_meta_data->>'nome', new.email));
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.novo_usuario();

-- Segurança: RLS ligado; só usuários autenticados com perfil acessam
alter table perfis enable row level security;
alter table clientes enable row level security;
alter table obrigacoes enable row level security;

create policy "ver proprio perfil" on perfis for select to authenticated using (id = auth.uid());
create policy "equipe le clientes" on clientes for select to authenticated using (exists (select 1 from perfis p where p.id = auth.uid()));
create policy "gestor altera clientes" on clientes for all to authenticated
  using (exists (select 1 from perfis p where p.id = auth.uid() and p.papel in ('admin','gestor')))
  with check (exists (select 1 from perfis p where p.id = auth.uid() and p.papel in ('admin','gestor')));
create policy "equipe le obrigacoes" on obrigacoes for select to authenticated using (exists (select 1 from perfis p where p.id = auth.uid()));
create policy "equipe altera obrigacoes" on obrigacoes for all to authenticated
  using (exists (select 1 from perfis p where p.id = auth.uid()))
  with check (exists (select 1 from perfis p where p.id = auth.uid()));
