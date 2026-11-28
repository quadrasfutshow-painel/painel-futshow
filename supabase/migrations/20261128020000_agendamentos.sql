-- =====================================================================
-- Programações: agenda de retiradas (decidido em 28/11/2026)
-- Situações: agendado → retirado | nao_retirado (→ reagendado volta a "agendado") | cancelado
-- Reagendar e trocar a placa alteram o próprio agendamento; o histórico fica em "historico" e na auditoria.
-- Pode rodar de novo sem erro. SQL Editor > New query > colar > Run.
-- =====================================================================

create table if not exists public.agendamentos (
  id uuid primary key default gen_random_uuid(),
  estadia_id uuid not null references public.estadias (id),
  data date not null,
  hora time,
  retira text, -- quem retira: DRIVER, USECAR, empresa ou pessoa
  preparo boolean not null default false, -- precisa de lavagem/preparo antes
  preparo_feito_em timestamptz,
  preparo_feito_por uuid references auth.users (id),
  observacoes text,
  historico text, -- reagendamentos, trocas de placa, cancelamento (com motivo)
  situacao text not null default 'agendado'
    check (situacao in ('agendado', 'nao_retirado', 'retirado', 'cancelado')),
  retirado_em timestamptz,
  criado_por uuid default auth.uid() references auth.users (id),
  criado_em timestamptz not null default now()
);

-- Um agendamento em aberto por carro.
create unique index if not exists agendamento_aberto_por_estadia
  on public.agendamentos (estadia_id)
  where situacao in ('agendado', 'nao_retirado');
create index if not exists agendamentos_data on public.agendamentos (data);

alter table public.agendamentos enable row level security;
revoke all on public.agendamentos from anon, authenticated;
grant select, insert, update on public.agendamentos to authenticated;

drop policy if exists "usuarios logados" on public.agendamentos;
create policy "usuarios logados" on public.agendamentos
  for all to authenticated using (true) with check (true);

drop trigger if exists auditoria on public.agendamentos;
create trigger auditoria after insert or update or delete on public.agendamentos
  for each row execute function public.registrar_auditoria();
