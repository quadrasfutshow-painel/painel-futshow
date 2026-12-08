-- =====================================================================
-- Nota fiscal de serviço — emissão de verdade pelo painel (08/12/2026)
-- Cada tentativa de emissão vira uma linha em "notas_servico", com o RPS exatamente como foi enviado
-- e a resposta da Prefeitura (número da NFS-e e código de verificação, ou os erros).
-- O número do RPS vem de uma sequência própria e NUNCA se repete: a Prefeitura troca a nota
-- de um RPS reenviado com dados diferentes (alerta 217), então reaproveitar número é proibido.
-- Só o administrador emite, confere e cancela. Só acrescenta; NÃO apaga nada.
-- Pode rodar de novo sem erro (rode de novo se um dia rodar outra vez as "travas por usuário").
-- SQL Editor > New query > colar > Run.
-- =====================================================================
begin;

create or replace function public.e_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.perfis p where p.id = auth.uid() and p.admin and p.ativo and not p.trocar_senha);
$$;
revoke execute on function public.e_admin() from public, anon;
grant execute on function public.e_admin() to authenticated;

create sequence if not exists public.notas_servico_rps_seq;

create table if not exists public.notas_servico (
  id uuid primary key default gen_random_uuid(),
  orcamento_id uuid not null references public.orcamentos (id),
  serie text not null check (length(serie) between 1 and 5),
  numero_rps bigint not null default nextval('public.notas_servico_rps_seq'),
  data_emissao date not null,
  valor numeric(12, 2) not null check (valor > 0),
  dados jsonb not null, -- o RPS como foi enviado (tomador, discriminação, código do serviço...)
  situacao text not null default 'enviando'
    check (situacao in ('enviando', 'emitida', 'recusada', 'cancelada')),
  numero_nfe bigint,
  codigo_verificacao text,
  mensagens jsonb not null default '[]'::jsonb, -- erros e avisos da Prefeitura
  criado_por uuid default auth.uid() references auth.users (id),
  criado_em timestamptz not null default now(),
  emitida_em timestamptz,
  cancelada_em timestamptz,
  cancelada_por uuid references auth.users (id),
  unique (serie, numero_rps),
  check (situacao not in ('emitida', 'cancelada') or numero_nfe is not null)
);
alter sequence public.notas_servico_rps_seq owned by public.notas_servico.numero_rps;

-- No máximo uma nota em andamento ou emitida por orçamento (evita emitir duas vezes).
create unique index if not exists notas_servico_uma_por_orcamento on public.notas_servico (orcamento_id)
  where situacao in ('enviando', 'emitida');
create index if not exists notas_servico_orcamento on public.notas_servico (orcamento_id);

alter table public.notas_servico enable row level security;
revoke all on public.notas_servico from anon, authenticated;
grant select, insert on public.notas_servico to authenticated;
-- Depois de criada, só muda a situação e a resposta da Prefeitura; o RPS enviado fica como estava.
grant update (situacao, numero_nfe, codigo_verificacao, mensagens, emitida_em, cancelada_em, cancelada_por)
  on public.notas_servico to authenticated;
grant usage on sequence public.notas_servico_rps_seq to authenticated;

drop policy if exists "ler" on public.notas_servico;
create policy "ler" on public.notas_servico for select to authenticated
  using ((select public.tem_tela('orcamentos', 'oficina', 'financeiro', 'relatorios')));
drop policy if exists "criar" on public.notas_servico;
create policy "criar" on public.notas_servico for insert to authenticated
  with check ((select public.e_admin()) and situacao = 'enviando');
drop policy if exists "mudar" on public.notas_servico;
create policy "mudar" on public.notas_servico for update to authenticated
  using ((select public.e_admin())) with check ((select public.e_admin()));

drop trigger if exists auditoria on public.notas_servico;
create trigger auditoria after insert or update or delete on public.notas_servico
  for each row execute function public.registrar_auditoria();

commit;

-- Conferência: deve aparecer "pronto" e o próximo RPS = 1.
select 'pronto' as notas_servico, (select last_value from public.notas_servico_rps_seq) as rps;
