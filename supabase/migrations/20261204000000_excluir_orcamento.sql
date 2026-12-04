-- =====================================================================
-- Excluir orçamento (decidido em 04/12/2026)
-- Só o administrador exclui, e só se não estiver pago nem tiver nota fiscal.
-- O que foi excluído continua registrado na auditoria (quem, quando e os dados).
-- Este script só cria a regra. NÃO apaga nada. Pode rodar de novo sem erro.
-- SQL Editor > New query > colar > Run.
-- =====================================================================
create or replace function public.excluir_orcamento(alvo uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orcamentos;
begin
  if not exists (select 1 from public.perfis p where p.id = auth.uid() and p.admin and p.ativo) then
    raise exception 'Só o administrador pode excluir orçamentos.';
  end if;
  select * into o from public.orcamentos where id = alvo for update;
  if not found then
    raise exception 'Orçamento não encontrado.';
  end if;
  if o.situacao = 'pago' then
    raise exception 'Orçamento pago não pode ser excluído.';
  end if;
  if coalesce(trim(o.nota_fiscal), '') <> '' then
    raise exception 'Este orçamento tem nota fiscal. Cancele em vez de excluir.';
  end if;
  delete from public.orcamentos where id = alvo; -- os serviços dele vão junto
end;
$$;
revoke execute on function public.excluir_orcamento(uuid) from public, anon;
grant execute on function public.excluir_orcamento(uuid) to authenticated;

-- Conferência: deve aparecer "pronto".
select 'pronto' as excluir_orcamento;
