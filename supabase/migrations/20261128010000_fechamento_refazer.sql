-- =====================================================================
-- Financeiro: permite REFAZER um fechamento ainda não enviado
-- (o painel só apaga as linhas de um fechamento na situação "gerado";
--  depois de "enviado", nada é alterado).
-- Rodar no SQL Editor > New query > colar > Run (pode rodar de novo sem erro).
-- =====================================================================
grant delete on public.fechamento_itens to authenticated;

-- Garantia no próprio banco: linhas de fechamento já enviado não podem ser apagadas nem alteradas.
create or replace function public.proteger_fechamento_enviado()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  fid uuid := case when tg_op = 'INSERT' then new.fechamento_id else old.fechamento_id end;
begin
  if exists (select 1 from public.fechamentos where id = fid and situacao = 'enviado') then
    raise exception 'Fechamento já enviado: não pode ser alterado.';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

revoke execute on function public.proteger_fechamento_enviado() from public, anon, authenticated;

drop trigger if exists proteger_fechamento_enviado on public.fechamento_itens;
create trigger proteger_fechamento_enviado
  before insert or update or delete on public.fechamento_itens
  for each row execute function public.proteger_fechamento_enviado();
