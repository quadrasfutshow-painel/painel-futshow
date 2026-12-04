-- =====================================================================
-- Programações em 3 blocos: 0 KM, Seminovos e Serviços/preparação (04/12/2026)
-- Igual à folha que a equipe já usa: placa, modelo, horário (ou "BOLSÃO"), data, quem retira/serviço.
-- Só acrescenta campos e troca regras. NÃO apaga nada. Pode rodar de novo sem erro.
-- SQL Editor > New query > colar > Run.
-- =====================================================================

-- Modelo do carro (FASTBACK, STRADA...): fica no cadastro da placa.
alter table public.veiculos add column if not exists modelo text;

-- "retirada" = carro sai do pátio · "servico" = lavagem, polimento etc. (o serviço fica no campo "retira").
alter table public.agendamentos
  add column if not exists tipo text not null default 'retirada',
  add column if not exists hora_texto text; -- quando não é um horário: BOLSÃO, MANHÃ...

alter table public.agendamentos drop constraint if exists agendamentos_tipo_check;
alter table public.agendamentos add constraint agendamentos_tipo_check check (tipo in ('retirada', 'servico'));

-- Nova situação: "feito" (serviço concluído).
alter table public.agendamentos drop constraint if exists agendamentos_situacao_check;
alter table public.agendamentos add constraint agendamentos_situacao_check
  check (situacao in ('agendado', 'nao_retirado', 'retirado', 'cancelado', 'feito'));

-- O mesmo carro pode ter uma retirada E um serviço em aberto.
drop index if exists public.agendamento_aberto_por_estadia;
create unique index if not exists agendamento_aberto_por_tipo
  on public.agendamentos (estadia_id, tipo)
  where situacao in ('agendado', 'nao_retirado');
