-- =====================================================================
-- Painel Guinas Park — estrutura inicial do banco
-- Aprovada pelo usuário em 27/11/2026 (ver PROJETO.md).
-- Rodar UMA vez no Supabase: SQL Editor > New query > colar > Run.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Perfis de usuário (todos admin por enquanto; perfis definidos depois)
-- ---------------------------------------------------------------------
create table public.perfis (
  id uuid primary key references auth.users (id) on delete cascade,
  nome text,
  papel text not null default 'admin'
    check (papel in ('admin', 'portaria', 'aprovador', 'oficina', 'financeiro')),
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

-- Cria o perfil automaticamente quando um usuário é criado no Supabase Auth.
create function public.criar_perfil()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.perfis (id, nome) values (new.id, new.email);
  return new;
end;
$$;

create trigger ao_criar_usuario
  after insert on auth.users
  for each row execute function public.criar_perfil();

-- Usuários que já existem.
insert into public.perfis (id, nome)
select id, email from auth.users
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- Veículos (um registro por placa)
-- ---------------------------------------------------------------------
create table public.veiculos (
  id uuid primary key default gen_random_uuid(),
  -- Gravada sem traço e em maiúsculas: ABC1234 (antiga) ou ABC1D23 (Mercosul).
  placa text not null unique
    check (placa ~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$'),
  empresa text not null default 'Stellantis',
  criado_por uuid default auth.uid() references auth.users (id),
  criado_em timestamptz not null default now()
);

-- Padroniza a placa antes de gravar ("abc-1d23" vira "ABC1D23").
create function public.padronizar_placa()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.placa := upper(regexp_replace(new.placa, '[^A-Za-z0-9]', '', 'g'));
  return new;
end;
$$;

create trigger padronizar_placa
  before insert or update of placa on public.veiculos
  for each row execute function public.padronizar_placa();

-- ---------------------------------------------------------------------
-- Estadias (cada passagem do veículo pelo pátio)
-- ---------------------------------------------------------------------
create table public.estadias (
  id uuid primary key default gen_random_uuid(),
  veiculo_id uuid not null references public.veiculos (id),
  -- Categoria fica na estadia: um carro pode voltar em outra categoria.
  categoria text not null check (categoria in ('0KM', 'SEMINOVO')),
  entrada_em timestamptz not null default now(),
  avaria boolean not null default false,
  avaria_descricao text,
  observacoes text,
  situacao text not null default 'aguardando_aprovacao'
    check (situacao in ('aguardando_aprovacao', 'no_patio', 'saiu', 'cancelada')),
  aprovado_por uuid references auth.users (id),
  aprovado_em timestamptz,
  saida_em timestamptz,
  saida_como text,
  saida_condutor text,
  saida_por uuid references auth.users (id),
  criado_por uuid default auth.uid() references auth.users (id),
  criado_em timestamptz not null default now(),

  constraint saida_depois_da_entrada
    check (saida_em is null or saida_em >= entrada_em),
  constraint saida_completa
    check (situacao <> 'saiu' or (saida_em is not null and saida_como is not null)),
  constraint so_sai_aprovado
    check (situacao not in ('no_patio', 'saiu') or aprovado_em is not null)
);

-- Uma estadia aberta por veículo: o banco recusa entrada de carro que já está no pátio.
create unique index estadia_aberta_por_veiculo
  on public.estadias (veiculo_id)
  where situacao in ('aguardando_aprovacao', 'no_patio');

create index estadias_situacao on public.estadias (situacao);
create index estadias_entrada on public.estadias (entrada_em);

-- Fotos de avaria (o arquivo fica no Storage, bucket "avarias").
create table public.estadia_fotos (
  id uuid primary key default gen_random_uuid(),
  estadia_id uuid not null references public.estadias (id),
  caminho text not null,
  criado_por uuid default auth.uid() references auth.users (id),
  criado_em timestamptz not null default now()
);

-- Histórico do valor da diária: cada valor vale a partir de "vigente_desde".
create table public.estadia_diarias (
  id uuid primary key default gen_random_uuid(),
  estadia_id uuid not null references public.estadias (id),
  valor numeric(10, 2) not null check (valor >= 0),
  vigente_desde date not null,
  definido_por uuid default auth.uid() references auth.users (id),
  definido_em timestamptz not null default now(),
  unique (estadia_id, vigente_desde)
);

-- ---------------------------------------------------------------------
-- Configurações e tarifas
-- ---------------------------------------------------------------------
create table public.tarifas (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  valor numeric(10, 2) not null check (valor >= 0),
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

create table public.configuracoes (
  chave text primary key,
  valor jsonb not null,
  atualizado_em timestamptz not null default now()
);

insert into public.configuracoes (chave, valor) values ('carencia_dias', '3');

-- ---------------------------------------------------------------------
-- Oficina: orçamentos
-- ---------------------------------------------------------------------
create table public.orcamentos (
  id uuid primary key default gen_random_uuid(),
  estadia_id uuid not null references public.estadias (id),
  modelo text,
  data date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  situacao text not null default 'aberto'
    check (situacao in ('aberto', 'aprovado', 'pago', 'cancelado')),
  observacoes text,
  criado_por uuid default auth.uid() references auth.users (id),
  criado_em timestamptz not null default now()
);

create table public.orcamento_itens (
  id uuid primary key default gen_random_uuid(),
  orcamento_id uuid not null references public.orcamentos (id) on delete cascade,
  ordem integer not null default 0,
  quantidade numeric(10, 2) not null default 1 check (quantidade > 0),
  descricao text not null,
  valor_unitario numeric(10, 2) not null check (valor_unitario >= 0)
);

-- Total de cada orçamento sempre calculado pelo banco (nunca digitado).
create view public.orcamento_totais
with (security_invoker = true) as
select
  o.id as orcamento_id,
  coalesce(sum(i.quantidade * i.valor_unitario), 0)::numeric(12, 2) as total
from public.orcamentos o
left join public.orcamento_itens i on i.orcamento_id = o.id
group by o.id;

-- ---------------------------------------------------------------------
-- Financeiro: fechamentos mensais (com "foto" dos valores calculados)
-- ---------------------------------------------------------------------
create table public.fechamentos (
  id uuid primary key default gen_random_uuid(),
  mes date not null unique check (extract(day from mes) = 1),
  situacao text not null default 'gerado' check (situacao in ('gerado', 'enviado')),
  total numeric(12, 2) not null default 0,
  gerado_por uuid default auth.uid() references auth.users (id),
  gerado_em timestamptz not null default now(),
  enviado_por uuid references auth.users (id),
  enviado_em timestamptz
);

create table public.fechamento_itens (
  id uuid primary key default gen_random_uuid(),
  fechamento_id uuid not null references public.fechamentos (id) on delete cascade,
  estadia_id uuid not null references public.estadias (id),
  placa text not null,
  categoria text not null,
  entrada date not null,
  saida date,
  dias_no_mes integer not null,
  dias_carencia integer not null,
  dias_cobrados integer not null,
  valor_total numeric(12, 2) not null,
  detalhe jsonb,
  unique (fechamento_id, estadia_id)
);

-- ---------------------------------------------------------------------
-- Auditoria: quem fez o quê e quando
-- ---------------------------------------------------------------------
create table public.auditoria (
  id bigint generated always as identity primary key,
  tabela text not null,
  registro_id text,
  acao text not null,
  usuario uuid,
  quando timestamptz not null default now(),
  antes jsonb,
  depois jsonb
);

create index auditoria_registro on public.auditoria (tabela, registro_id);

create function public.registrar_auditoria()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  linha jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
  insert into public.auditoria (tabela, registro_id, acao, usuario, antes, depois)
  values (
    tg_table_name,
    coalesce(linha ->> 'id', linha ->> 'chave'),
    tg_op,
    auth.uid(),
    case when tg_op <> 'INSERT' then to_jsonb(old) end,
    case when tg_op <> 'DELETE' then to_jsonb(new) end
  );
  return coalesce(new, old);
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'perfis', 'veiculos', 'estadias', 'estadia_fotos', 'estadia_diarias',
    'tarifas', 'configuracoes', 'orcamentos', 'orcamento_itens',
    'fechamentos', 'fechamento_itens'
  ] loop
    execute format(
      'create trigger auditoria after insert or update or delete on public.%I
         for each row execute function public.registrar_auditoria()', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- Segurança: RLS ligado em tudo; sem login não acessa nada.
-- Usuários logados: acesso total por enquanto (perfis virão depois).
-- Nada é apagado de verdade, exceto linhas de orçamento e fotos.
-- ---------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'perfis', 'veiculos', 'estadias', 'estadia_fotos', 'estadia_diarias',
    'tarifas', 'configuracoes', 'orcamentos', 'orcamento_itens',
    'fechamentos', 'fechamento_itens', 'auditoria'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;

  foreach t in array array[
    'perfis', 'veiculos', 'estadias', 'estadia_fotos', 'estadia_diarias',
    'tarifas', 'configuracoes', 'orcamentos', 'orcamento_itens',
    'fechamentos', 'fechamento_itens'
  ] loop
    execute format('grant select, insert, update on public.%I to authenticated', t);
    execute format(
      'create policy "usuarios logados" on public.%I
         for all to authenticated using (true) with check (true)', t);
  end loop;
end;
$$;

grant delete on public.orcamento_itens, public.estadia_fotos to authenticated;

-- Auditoria: só leitura (quem grava é o gatilho).
grant select on public.auditoria to authenticated;
create policy "usuarios logados leem" on public.auditoria
  for select to authenticated using (true);

revoke all on public.orcamento_totais from anon;
grant select on public.orcamento_totais to authenticated;

-- As funções internas não podem ser chamadas pela API.
revoke execute on function public.criar_perfil() from public, anon, authenticated;
revoke execute on function public.padronizar_placa() from public, anon, authenticated;
revoke execute on function public.registrar_auditoria() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Storage: fotos de avaria (bucket privado)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avarias', 'avarias', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']);

create policy "avarias: logados leem" on storage.objects
  for select to authenticated using (bucket_id = 'avarias');
create policy "avarias: logados enviam" on storage.objects
  for insert to authenticated with check (bucket_id = 'avarias');
create policy "avarias: logados apagam" on storage.objects
  for delete to authenticated using (bucket_id = 'avarias');
