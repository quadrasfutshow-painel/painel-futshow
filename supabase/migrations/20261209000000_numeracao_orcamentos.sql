-- Numeração dos orçamentos sempre em ordem, sem buracos.
-- Ao excluir um orçamento, os que vieram depois sobem um número (ex.: exclui o 8, o 9 vira 8)
-- e o próximo orçamento novo continua a sequência.
-- Orçamento CANCELADO não é excluído: continua com o número dele.
-- Pode rodar mais de uma vez.

begin;

create or replace function public.excluir_orcamento(alvo uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orcamentos;
  seguinte record;
begin
  if not exists (select 1 from public.perfis p where p.id = auth.uid() and p.admin and p.ativo) then
    raise exception 'Só o administrador pode excluir orçamentos.';
  end if;
  -- Ninguém cria orçamento enquanto a numeração é refeita (leva uma fração de segundo).
  lock table public.orcamentos in share row exclusive mode;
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
  if exists (select 1 from public.notas_servico n where n.orcamento_id = alvo and n.situacao <> 'recusada') then
    raise exception 'Este orçamento tem nota fiscal emitida pelo painel. Cancele em vez de excluir.';
  end if;

  delete from public.notas_servico where orcamento_id = alvo; -- só tentativas recusadas (nenhuma nota gerada)
  delete from public.orcamentos where id = alvo;               -- os serviços dele vão junto

  -- Os seguintes sobem um número, do menor para o maior (o número não pode repetir no meio do caminho).
  for seguinte in select id from public.orcamentos where numero > o.numero order by numero loop
    update public.orcamentos set numero = numero - 1 where id = seguinte.id;
  end loop;

  perform setval('public.orcamentos_numero_seq', coalesce((select max(numero) from public.orcamentos), 0) + 1, false);
end;
$$;
revoke execute on function public.excluir_orcamento(uuid) from public, anon;
grant execute on function public.excluir_orcamento(uuid) to authenticated;

-- Fecha os buracos que já existem (orçamentos excluídos antes desta mudança).
create temporary table nova_ordem on commit drop as
  select id, numero as antigo, row_number() over (order by numero) as novo from public.orcamentos;
update public.orcamentos o set numero = -n.novo from nova_ordem n where n.id = o.id and n.antigo <> n.novo;
update public.orcamentos o set numero = n.novo  from nova_ordem n where n.id = o.id and n.antigo <> n.novo;
select setval('public.orcamentos_numero_seq', coalesce((select max(numero) from public.orcamentos), 0) + 1, false);

commit;

-- Conferência: "sem buracos" deve ser igual a "orcamentos".
select count(*) as orcamentos, max(numero) as sem_buracos, min(numero) as primeiro
  from public.orcamentos;
