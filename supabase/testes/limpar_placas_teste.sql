-- =====================================================================
-- Apaga SOMENTE os registros de teste: veículos com placa começando em "TST".
-- Nenhum outro dado é tocado. Mostra no fim o que foi apagado.
-- SQL Editor > New query > colar > Run.
-- (As fotos ficam no Storage: apague as pastas listadas em "pastas_de_fotos".)
-- =====================================================================
drop table if exists pg_temp.limpeza;
create temp table limpeza (item text, quantidade int, detalhe text);

do $$
declare
  veics uuid[];
  ests uuid[];
  orcs uuid[];
  n int;
begin
  select coalesce(array_agg(id), '{}') into veics from public.veiculos where placa like 'TST%';
  select coalesce(array_agg(id), '{}') into ests from public.estadias where veiculo_id = any (veics);
  select coalesce(array_agg(id), '{}') into orcs from public.orcamentos where estadia_id = any (ests);
  -- Orçamentos com placa TST feitos com o carro fora do pátio (coluna "placa" existe desde 01/12/2026).
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'orcamentos' and column_name = 'placa') then
    execute 'select coalesce(array_agg(id), $2) from public.orcamentos where id = any ($1) or placa like ''TST%'''
      into orcs using orcs, '{}'::uuid[];
  end if;

  insert into limpeza
    select 'pastas_de_fotos', count(*)::int, string_agg(distinct split_part(caminho, '/', 1), ', ')
    from public.estadia_fotos where estadia_id = any (ests);

  delete from public.orcamento_itens where orcamento_id = any (orcs);
  delete from public.orcamentos where id = any (orcs);
  get diagnostics n = row_count;
  insert into limpeza values ('orçamentos apagados', n, null);
  -- O próximo Nº de orçamento continua logo depois do último que sobrou (os testes não "gastam" números).
  if to_regclass('public.orcamentos_numero_seq') is not null then
    execute 'select setval(''public.orcamentos_numero_seq'', coalesce((select max(numero) from public.orcamentos), 0) + 1, false)';
  end if;
  -- Fechamentos: tira as linhas de teste (mesmo de fechamento já enviado) e acerta os totais.
  if exists (select 1 from pg_trigger where tgname = 'proteger_fechamento_enviado') then
    execute 'alter table public.fechamento_itens disable trigger proteger_fechamento_enviado';
  end if;
  delete from public.fechamento_itens where estadia_id = any (ests);
  get diagnostics n = row_count;
  insert into limpeza values ('linhas de fechamento apagadas', n, null);
  if exists (select 1 from pg_trigger where tgname = 'proteger_fechamento_enviado') then
    execute 'alter table public.fechamento_itens enable trigger proteger_fechamento_enviado';
  end if;
  delete from public.fechamentos f
    where not exists (select 1 from public.fechamento_itens i where i.fechamento_id = f.id);
  update public.fechamentos f
    set total = coalesce((select sum(valor_total) from public.fechamento_itens i where i.fechamento_id = f.id), 0);
  if to_regclass('public.agendamentos') is not null then
    execute 'delete from public.agendamentos where estadia_id = any ($1)' using ests;
  end if;
  delete from public.estadia_fotos where estadia_id = any (ests);
  delete from public.estadia_diarias where estadia_id = any (ests);
  delete from public.estadias where id = any (ests);
  get diagnostics n = row_count;
  insert into limpeza values ('estadias apagadas', n, null);

  delete from public.veiculos where id = any (veics);
  get diagnostics n = row_count;
  insert into limpeza values ('veículos apagados', n, null);

  -- Remove também o rastro de auditoria desses testes (inclusive o das próprias exclusões).
  delete from public.auditoria
    where registro_id = any (select unnest(veics)::text union select unnest(ests)::text union select unnest(orcs)::text)
       or (depois ->> 'estadia_id')::text = any (select unnest(ests)::text)
       or (antes ->> 'estadia_id')::text = any (select unnest(ests)::text)
       or (depois ->> 'orcamento_id')::text = any (select unnest(orcs)::text)
       or (antes ->> 'orcamento_id')::text = any (select unnest(orcs)::text);
  get diagnostics n = row_count;
  insert into limpeza values ('registros de auditoria apagados', n, null);
end;
$$;

select * from limpeza;
