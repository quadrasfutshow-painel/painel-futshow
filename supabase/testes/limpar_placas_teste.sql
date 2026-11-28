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
  n int;
begin
  select coalesce(array_agg(id), '{}') into veics from public.veiculos where placa like 'TST%';
  select coalesce(array_agg(id), '{}') into ests from public.estadias where veiculo_id = any (veics);

  insert into limpeza
    select 'pastas_de_fotos', count(*)::int, string_agg(distinct split_part(caminho, '/', 1), ', ')
    from public.estadia_fotos where estadia_id = any (ests);

  delete from public.orcamento_itens where orcamento_id in
    (select id from public.orcamentos where estadia_id = any (ests));
  delete from public.orcamentos where estadia_id = any (ests);
  delete from public.fechamento_itens where estadia_id = any (ests);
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
    where registro_id = any (select unnest(veics)::text union select unnest(ests)::text)
       or (depois ->> 'estadia_id')::text = any (select unnest(ests)::text)
       or (antes ->> 'estadia_id')::text = any (select unnest(ests)::text);
  get diagnostics n = row_count;
  insert into limpeza values ('registros de auditoria apagados', n, null);
end;
$$;

select * from limpeza;
