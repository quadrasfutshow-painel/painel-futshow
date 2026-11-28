-- =====================================================================
-- Orçamentos x Oficina (decidido em 28/11/2026)
-- Fluxo: aberto → aprovado (em oficina, aguardando terminar) → concluido → pago
--        aberto/aprovado → cancelado
-- Só acrescenta campos e troca a regra de situação. Não apaga nada.
-- Rodar UMA vez: SQL Editor > New query > colar > Run.
-- =====================================================================

alter table public.orcamentos drop constraint if exists orcamentos_situacao_check;
alter table public.orcamentos add constraint orcamentos_situacao_check
  check (situacao in ('aberto', 'aprovado', 'concluido', 'pago', 'cancelado'));

alter table public.orcamentos
  add column aprovado_em timestamptz,
  add column aprovado_por uuid references auth.users (id),
  add column concluido_em timestamptz,
  add column concluido_por uuid references auth.users (id),
  add column pago_em timestamptz,
  add column pago_por uuid references auth.users (id);

-- Cada etapa só existe com a data dela registrada.
alter table public.orcamentos add constraint orcamento_etapas_com_data check (
  (situacao not in ('aprovado', 'concluido', 'pago') or aprovado_em is not null)
  and (situacao not in ('concluido', 'pago') or concluido_em is not null)
  and (situacao <> 'pago' or pago_em is not null)
);

create index orcamentos_situacao on public.orcamentos (situacao);
create index orcamentos_estadia on public.orcamentos (estadia_id);
