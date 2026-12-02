-- =====================================================================
-- Nota fiscal de serviço — etapa 1: dados fiscais (02/12/2026)
-- 1) Lista de códigos de serviço (o usuário cadastra em Configurações)
-- 2) No orçamento: código do serviço, tomador e destinatário (para a Nota Paulistana)
-- 3) Configuração fiscal padrão (prestador, alíquotas, NBS, classificação, indicador de operação)
-- Só acrescenta. NÃO apaga nada. Rodar UMA vez: SQL Editor > New query > colar > Run.
-- =====================================================================

create table public.codigos_servico (
  codigo text primary key check (codigo ~ '^[0-9]{5}$'),
  descricao text not null check (length(trim(descricao)) > 0),
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

alter table public.codigos_servico enable row level security;
revoke all on public.codigos_servico from anon, authenticated;
grant select, insert, update on public.codigos_servico to authenticated;
create policy "usuarios logados" on public.codigos_servico
  for all to authenticated using (true) with check (true);
create trigger auditoria after insert or update or delete on public.codigos_servico
  for each row execute function public.registrar_auditoria();

insert into public.codigos_servico (codigo, descricao)
values ('07471', 'Conserto, manutenção e pintura de veículos');

-- Dados da nota em cada orçamento. Tomador/destinatário: documento, razão social, e-mail e endereço.
alter table public.orcamentos
  add column codigo_servico text references public.codigos_servico (codigo),
  add column tomador jsonb,
  add column destinatario jsonb;

-- Configuração fiscal (editável em Configurações > Nota fiscal).
insert into public.configuracoes (chave, valor) values (
  'fiscal',
  jsonb_build_object(
    'prestadorDocumento', '28771680000166',
    'prestadorRazao', 'FUTSHOW QUADRAS SOCIETY',
    'prestadorInscricaoMunicipal', '',
    'issAliquota', 5,
    'ibsAliquota', 0.1,
    'cbsAliquota', 0.9,
    'nbs', '106043000',
    'classificacaoTributaria', '000001',
    'indicadorOperacao', '030104',
    'textoFinal', ''
  )
) on conflict (chave) do nothing;

-- Conferência
select (select count(*) from public.codigos_servico) as codigos_de_servico,
       (select count(*) from public.configuracoes where chave = 'fiscal') as configuracao_fiscal;
