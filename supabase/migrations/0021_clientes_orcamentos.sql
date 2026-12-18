-- =============================================================================
-- 0021 — Clientes, fotos, orçamentos aprovados (com prazo de entrega) e alertas de prazo
--   • clientes          → cadastro básico (CNPJ, razão social, responsável, telefone, e-mail, endereço)
--   • cliente_fotos     → pasta de fotos de cada cliente (bucket privado "clientes")
--   • orcamentos        → orçamentos aprovados: PDF, prazo de entrega, valor, situação e o texto lido do PDF
--   • alerta_config     → de quanto em quanto tempo cada pessoa quer ser avisada dos prazos
--   • perfil COMERCIAL   → vê SÓ Clientes e Prazos (nada de estoque). Administrador vê tudo.
-- Pode rodar de novo (idempotente).
-- =============================================================================

alter type public.user_role add value if not exists 'comercial';

/** Administrador ou Comercial ativos: acesso à área de Clientes. */
create or replace function public.pode_clientes() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role::text in ('admin', 'comercial') and ativo)
$$;
grant execute on function public.pode_clientes() to authenticated;

-- O perfil Comercial não enxerga nem mexe no estoque: deixa de contar como "usuário ativo do estoque"
-- (leitura de produtos/saldo e todas as funções de movimentação checam is_active_user()).
create or replace function public.is_active_user() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and ativo and role::text <> 'comercial')
$$;

create table if not exists public.clientes (
  id            uuid primary key default gen_random_uuid(),
  cnpj          text check (cnpj is null or cnpj ~ '^\d{14}$'),
  razao_social  text not null check (char_length(btrim(razao_social)) between 2 and 200),
  responsavel   text,
  telefone      text,
  email         text,
  endereco      text,
  observacoes   text,
  created_by    uuid references public.profiles (id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create unique index if not exists clientes_cnpj_uq on public.clientes (cnpj) where cnpj is not null;
create index if not exists clientes_razao_idx on public.clientes (lower(razao_social));

create table if not exists public.cliente_fotos (
  id            uuid primary key default gen_random_uuid(),
  cliente_id    uuid not null references public.clientes (id) on delete cascade,
  legenda       text,
  arquivo_path  text not null,
  arquivo_nome  text not null,
  mime          text,
  tamanho       integer,
  created_by    uuid references public.profiles (id),
  created_at    timestamptz not null default now()
);
create index if not exists cliente_fotos_cliente_idx on public.cliente_fotos (cliente_id, created_at desc);

create table if not exists public.orcamentos (
  id              uuid primary key default gen_random_uuid(),
  cliente_id      uuid not null references public.clientes (id) on delete cascade,
  numero          text,
  descricao       text,
  valor_total     numeric(14, 2),
  data_orcamento  date,
  data_aprovacao  date not null default current_date,
  prazo_entrega   date,
  status          text not null default 'aprovado'
                  check (status in ('aprovado', 'em_producao', 'pronto', 'entregue', 'cancelado')),
  entregue_em     date,
  observacoes     text,
  arquivo_path    text,
  arquivo_nome    text,
  tamanho         integer,
  texto_extraido  text,
  leitura         jsonb not null default '{}'::jsonb,
  created_by      uuid references public.profiles (id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists orcamentos_cliente_idx on public.orcamentos (cliente_id, data_aprovacao desc);
create index if not exists orcamentos_prazo_idx on public.orcamentos (status, prazo_entrega);

create table if not exists public.alerta_config (
  user_id            uuid primary key references public.profiles (id) on delete cascade,
  ativo              boolean not null default true,
  antecedencia_dias  integer not null default 7 check (antecedencia_dias between 0 and 365),
  urgente_dias       integer not null default 2 check (urgente_dias between 0 and 60),
  intervalo_horas    integer not null default 24 check (intervalo_horas between 0 and 8760),
  ultimo_aviso       timestamptz,
  updated_at         timestamptz not null default now()
);

drop trigger if exists clientes_updated_at on public.clientes;
create trigger clientes_updated_at before update on public.clientes
  for each row execute function public.set_updated_at();
drop trigger if exists orcamentos_updated_at on public.orcamentos;
create trigger orcamentos_updated_at before update on public.orcamentos
  for each row execute function public.set_updated_at();
drop trigger if exists alerta_config_updated_at on public.alerta_config;
create trigger alerta_config_updated_at before update on public.alerta_config
  for each row execute function public.set_updated_at();

alter table public.clientes enable row level security;
alter table public.cliente_fotos enable row level security;
alter table public.orcamentos enable row level security;
alter table public.alerta_config enable row level security;

do $$
declare t text;
begin
  foreach t in array array['clientes', 'cliente_fotos', 'orcamentos'] loop
    execute format('drop policy if exists %I on public.%I', t || '_admin', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.pode_clientes()) with check (public.pode_clientes())', t || '_admin', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- cada pessoa só vê e altera a própria configuração de alertas
drop policy if exists alerta_config_proprio on public.alerta_config;
create policy alerta_config_proprio on public.alerta_config
  for all to authenticated
  using (user_id = auth.uid() and public.pode_clientes())
  with check (user_id = auth.uid() and public.pode_clientes());
revoke all on public.alerta_config from public, anon, authenticated;
grant select, insert, update, delete on public.alerta_config to authenticated;

-- Storage: bucket privado, arquivos até 5 MB, só administrador e comercial leem/gravam
insert into storage.buckets (id, name, public, file_size_limit)
values ('clientes', 'clientes', false, 5242880)
on conflict (id) do update set public = false, file_size_limit = 5242880;

drop policy if exists clientes_storage_admin on storage.objects;
create policy clientes_storage_admin on storage.objects
  for all to authenticated
  using (bucket_id = 'clientes' and public.pode_clientes())
  with check (bucket_id = 'clientes' and public.pode_clientes());
