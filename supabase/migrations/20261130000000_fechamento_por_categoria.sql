-- =====================================================================
-- Financeiro: fechamento SEPARADO por categoria (0 KM e Seminovos têm
-- regras de cobrança diferentes e são enviados em planilhas diferentes).
-- Cada mês passa a ter até 2 fechamentos: um "0KM" e um "SEMINOVO".
-- Rodar no SQL Editor > New query > colar > Run (pode rodar de novo sem erro).
-- =====================================================================
alter table public.fechamentos add column if not exists categoria text;

do $$
begin
  -- Fechamentos antigos misturavam as duas categorias: não dá para adivinhar a qual pertencem.
  if exists (select 1 from public.fechamentos where categoria is null) then
    raise exception 'Existem fechamentos antigos sem categoria. Fale com o desenvolvedor antes de continuar.';
  end if;
end;
$$;

alter table public.fechamentos alter column categoria set not null;

alter table public.fechamentos drop constraint if exists fechamentos_categoria_valida;
alter table public.fechamentos
  add constraint fechamentos_categoria_valida check (categoria in ('0KM', 'SEMINOVO'));

-- Antes: um fechamento por mês. Agora: um por mês e categoria.
alter table public.fechamentos drop constraint if exists fechamentos_mes_key;
create unique index if not exists fechamentos_mes_categoria on public.fechamentos (mes, categoria);

-- Conferência: deve mostrar a coluna "categoria" com is_nullable = NO.
select column_name, is_nullable from information_schema.columns
where table_schema = 'public' and table_name = 'fechamentos' and column_name = 'categoria';
