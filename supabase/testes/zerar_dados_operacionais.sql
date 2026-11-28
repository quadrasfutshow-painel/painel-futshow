-- =====================================================================
-- ZERA os dados operacionais (usado antes do início do uso real).
-- Apaga: veículos, entradas/estadias, diárias, fotos (registros),
--        orçamentos, fechamentos e a auditoria dessas tabelas.
-- Mantém: usuários/perfis, configurações (carência), tarifas e a estrutura.
-- NÃO TEM VOLTA. As fotos em si ficam no Storage (esvaziar o bucket "avarias").
-- =====================================================================
drop table if exists pg_temp.limpeza;
create temp table limpeza (item text, quantidade int);

do $$
declare
  t text;
  n int;
begin
  if to_regclass('public.agendamentos') is not null then
    delete from public.agendamentos;
  end if;
  foreach t in array array[
    'orcamento_itens', 'orcamentos', 'fechamento_itens', 'fechamentos',
    'estadia_fotos', 'estadia_diarias', 'estadias', 'veiculos'
  ] loop
    execute format('delete from public.%I', t);
    get diagnostics n = row_count;
    insert into limpeza values (t, n);
  end loop;

  delete from public.auditoria
    where tabela in ('orcamento_itens', 'orcamentos', 'fechamento_itens', 'fechamentos',
                     'estadia_fotos', 'estadia_diarias', 'estadias', 'veiculos');
  get diagnostics n = row_count;
  insert into limpeza values ('auditoria', n);
end;
$$;

select * from limpeza;
