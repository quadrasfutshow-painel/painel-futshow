-- =====================================================================
-- Orçamentos para todos os clientes (decidido em 01/12/2026)
-- Clientes: Stellantis, Stellantis Ticket, Usecar, Via Brasil, Desmob, Particular.
-- Campos da planilha: Nº, Pedido/Nota fiscal, Após dia 25, OS, placa digitada (pode não estar no pátio).
-- Situações: Aberto → Enviado → Pendente (aprovado) → Em serviço → Finalizado → Pago; ou Cancelado.
-- Só acrescenta campos e troca regras. NÃO apaga nada.
-- Rodar UMA vez: SQL Editor > New query > colar > Run.
-- =====================================================================

-- 1) O orçamento não precisa mais de um carro no pátio: a placa fica gravada no próprio orçamento.
alter table public.orcamentos alter column estadia_id drop not null;

alter table public.orcamentos
  add column numero bigint,
  add column cliente text not null default 'STELLANTIS',
  add column placa text,
  add column nota_fiscal text,
  add column apos_dia_25 boolean not null default false,
  add column os text,
  add column enviado_em timestamptz,
  add column enviado_por uuid references auth.users (id),
  add column em_servico_em timestamptz,
  add column em_servico_por uuid references auth.users (id);

alter table public.orcamentos add constraint orcamentos_cliente_check
  check (cliente in ('STELLANTIS', 'STELLANTIS_TICKET', 'USECAR', 'VIA_BRASIL', 'DESMOB', 'PARTICULAR'));

-- 2) Placa dos orçamentos que já existem (vem do carro do pátio).
update public.orcamentos o
   set placa = v.placa
  from public.estadias e
  join public.veiculos v on v.id = e.veiculo_id
 where e.id = o.estadia_id and o.placa is null;

-- Se um orçamento chegar sem placa (versão antiga do site), o banco pega a placa do carro do pátio.
create or replace function public.orcamento_placa_do_patio() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  if new.placa is null and new.estadia_id is not null then
    select v.placa into new.placa
      from public.estadias e join public.veiculos v on v.id = e.veiculo_id
     where e.id = new.estadia_id;
  end if;
  return new;
end;
$$;
create trigger orcamento_placa_do_patio before insert or update on public.orcamentos
  for each row execute function public.orcamento_placa_do_patio();

alter table public.orcamentos alter column placa set not null;
alter table public.orcamentos add constraint orcamentos_placa_check
  check (placa ~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$');
create index orcamentos_placa on public.orcamentos (placa);

-- 3) Nº em sequência única para todos os clientes (os que já existem, em ordem de data).
with ordem as (
  select id, row_number() over (order by data, criado_em, id) as n from public.orcamentos
)
update public.orcamentos o set numero = ordem.n from ordem where ordem.id = o.id;

create sequence public.orcamentos_numero_seq owned by public.orcamentos.numero;
select setval('public.orcamentos_numero_seq', coalesce((select max(numero) from public.orcamentos), 0) + 1, false);
alter table public.orcamentos alter column numero set default nextval('public.orcamentos_numero_seq');
alter table public.orcamentos alter column numero set not null;
create unique index orcamentos_numero on public.orcamentos (numero);
grant usage on sequence public.orcamentos_numero_seq to authenticated;

-- 4) Novas situações: enviado (aguardando aprovação) e em_servico.
alter table public.orcamentos drop constraint if exists orcamentos_situacao_check;
alter table public.orcamentos add constraint orcamentos_situacao_check
  check (situacao in ('aberto', 'enviado', 'aprovado', 'em_servico', 'concluido', 'pago', 'cancelado'));

alter table public.orcamentos drop constraint if exists orcamento_etapas_com_data;
alter table public.orcamentos add constraint orcamento_etapas_com_data check (
  (situacao <> 'enviado' or enviado_em is not null)
  and (situacao not in ('aprovado', 'em_servico', 'concluido', 'pago') or aprovado_em is not null)
  and (situacao not in ('em_servico', 'concluido', 'pago') or em_servico_em is not null or concluido_em is not null)
  and (situacao not in ('concluido', 'pago') or concluido_em is not null)
  and (situacao <> 'pago' or pago_em is not null)
);

-- Conferência: todos os orçamentos com placa e Nº
select count(*) as orcamentos, count(placa) as com_placa, min(numero) as primeiro_numero, max(numero) as ultimo_numero
from public.orcamentos;
