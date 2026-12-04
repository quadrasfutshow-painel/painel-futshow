-- =====================================================================
-- Travas por usuário: o BANCO passa a obedecer às telas liberadas para cada pessoa.
-- Antes, qualquer pessoa logada podia ler e alterar tudo fora das telas do painel.
-- Não altera nem apaga dados. Pode rodar de novo sem erro.
-- Para voltar atrás: supabase/testes/desfazer_travas.sql
-- SQL Editor > New query > colar > Run.
-- =====================================================================
begin;

-- Segurança: sem um administrador ativo, ninguém conseguiria usar o painel.
do $$ begin
  if not exists (select 1 from public.perfis where admin and ativo and not trocar_senha) then
    raise exception 'Nenhum administrador ativo. Nada foi alterado.';
  end if;
end $$;

-- A pessoa logada está ativa e tem pelo menos uma destas telas? (administrador tem todas)
create or replace function public.tem_tela(variadic pedidas text[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.perfis p
    where p.id = auth.uid() and p.ativo and not p.trocar_senha and (p.admin or p.telas && pedidas));
$$;

create or replace function public.usuario_ativo()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.perfis p where p.id = auth.uid() and p.ativo and not p.trocar_senha);
$$;

create or replace function public.ve_valores()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.perfis p
    where p.id = auth.uid() and p.ativo and not p.trocar_senha and (p.admin or p.ver_valores));
$$;

revoke execute on function public.tem_tela(text[]), public.usuario_ativo(), public.ve_valores() from public, anon;
grant execute on function public.tem_tela(text[]), public.usuario_ativo(), public.ve_valores() to authenticated;

-- Tira as regras antigas ("todo mundo logado pode tudo") e as desta versão, se já existirem.
do $$ declare r record; begin
  for r in select tablename, policyname from pg_policies where schemaname = 'public' loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- Usuários: cada um lê o próprio acesso; quem está ativo vê os nomes ("registrado por").
create policy "ler" on public.perfis for select to authenticated
  using (id = (select auth.uid()) or (select public.usuario_ativo()));

-- Veículos: todos leem; a Entrada cadastra; a Programação só muda o modelo.
revoke update on public.veiculos from authenticated;
grant update (modelo) on public.veiculos to authenticated;
create policy "ler" on public.veiculos for select to authenticated using ((select public.usuario_ativo()));
create policy "criar" on public.veiculos for insert to authenticated with check ((select public.tem_tela('entradas')));
create policy "mudar modelo" on public.veiculos for update to authenticated
  using ((select public.tem_tela('programacoes'))) with check ((select public.tem_tela('programacoes')));

-- Passagens pelo pátio: entra aguardando aprovação, só a Aprovação aprova, só quem libera dá saída.
create policy "ler" on public.estadias for select to authenticated using ((select public.usuario_ativo()));
create policy "entrada" on public.estadias for insert to authenticated
  with check ((select public.tem_tela('entradas')) and situacao = 'aguardando_aprovacao');
create policy "aprovacao" on public.estadias for update to authenticated
  using ((select public.tem_tela('aprovacao')) and situacao in ('aguardando_aprovacao', 'no_patio'))
  with check ((select public.tem_tela('aprovacao')) and situacao in ('aguardando_aprovacao', 'no_patio', 'cancelada'));
create policy "saida" on public.estadias for update to authenticated
  using ((select public.tem_tela('saidas', 'veiculos')) and situacao = 'no_patio')
  with check ((select public.tem_tela('saidas', 'veiculos')) and situacao = 'saiu');

-- Fotos de avaria.
create policy "ler" on public.estadia_fotos for select to authenticated
  using ((select public.tem_tela('entradas', 'aprovacao', 'veiculos')));
create policy "criar" on public.estadia_fotos for insert to authenticated with check ((select public.tem_tela('entradas')));

-- Valor da diária: só quem vê valores (ou a tela Financeiro).
create policy "ler" on public.estadia_diarias for select to authenticated
  using ((select public.ve_valores()) or (select public.tem_tela('financeiro')));
create policy "criar" on public.estadia_diarias for insert to authenticated
  with check ((select public.tem_tela('aprovacao'))
    or ((select public.ve_valores()) and (select public.tem_tela('veiculos', 'financeiro'))));
create policy "mudar" on public.estadia_diarias for update to authenticated
  using ((select public.ve_valores()) and (select public.tem_tela('veiculos', 'aprovacao', 'financeiro')))
  with check ((select public.ve_valores()) and (select public.tem_tela('veiculos', 'aprovacao', 'financeiro')));

-- Programações.
create policy "ler" on public.agendamentos for select to authenticated
  using ((select public.tem_tela('programacoes', 'saidas', 'veiculos', 'relatorios')));
create policy "criar" on public.agendamentos for insert to authenticated with check ((select public.tem_tela('programacoes')));
create policy "mudar" on public.agendamentos for update to authenticated
  using ((select public.tem_tela('programacoes', 'saidas', 'veiculos')))
  with check ((select public.tem_tela('programacoes', 'saidas', 'veiculos')));

-- Orçamentos e serviços (os preços ficam nos serviços).
create policy "ler" on public.orcamentos for select to authenticated
  using ((select public.tem_tela('orcamentos', 'oficina', 'veiculos', 'saidas', 'relatorios', 'financeiro', 'configuracoes'))
    or (select public.ve_valores()));
create policy "criar" on public.orcamentos for insert to authenticated with check ((select public.tem_tela('orcamentos')));
create policy "mudar" on public.orcamentos for update to authenticated
  using ((select public.tem_tela('orcamentos', 'oficina'))) with check ((select public.tem_tela('orcamentos', 'oficina')));
create policy "ler" on public.orcamento_itens for select to authenticated
  using ((select public.tem_tela('orcamentos', 'oficina', 'financeiro')) or (select public.ve_valores()));
create policy "criar" on public.orcamento_itens for insert to authenticated with check ((select public.tem_tela('orcamentos')));
create policy "apagar" on public.orcamento_itens for delete to authenticated using ((select public.tem_tela('orcamentos')));

-- Fechamentos: só o Financeiro gera; depois de enviado, ninguém muda.
create policy "ler" on public.fechamentos for select to authenticated
  using ((select public.tem_tela('financeiro')) or (select public.ve_valores()));
create policy "criar" on public.fechamentos for insert to authenticated with check ((select public.tem_tela('financeiro')));
create policy "mudar" on public.fechamentos for update to authenticated
  using ((select public.tem_tela('financeiro')) and situacao = 'gerado') with check ((select public.tem_tela('financeiro')));
create policy "ler" on public.fechamento_itens for select to authenticated
  using ((select public.tem_tela('financeiro')) or (select public.ve_valores()));
create policy "criar" on public.fechamento_itens for insert to authenticated with check ((select public.tem_tela('financeiro')));
create policy "apagar" on public.fechamento_itens for delete to authenticated using ((select public.tem_tela('financeiro')));

-- Configurações, preços e códigos da nota.
create policy "ler" on public.configuracoes for select to authenticated
  using ((select public.ve_valores())
    or (select public.tem_tela('configuracoes', 'aprovacao', 'financeiro', 'orcamentos'))
    or (chave = 'alerta_dias_patio' and (select public.usuario_ativo())));
create policy "criar" on public.configuracoes for insert to authenticated with check ((select public.tem_tela('configuracoes')));
create policy "mudar" on public.configuracoes for update to authenticated
  using ((select public.tem_tela('configuracoes'))) with check ((select public.tem_tela('configuracoes')));
create policy "ler" on public.tarifas for select to authenticated using ((select public.tem_tela('aprovacao', 'configuracoes')));
create policy "ler" on public.codigos_servico for select to authenticated
  using ((select public.tem_tela('configuracoes', 'orcamentos', 'oficina')));
create policy "criar" on public.codigos_servico for insert to authenticated with check ((select public.tem_tela('configuracoes')));
create policy "mudar" on public.codigos_servico for update to authenticated
  using ((select public.tem_tela('configuracoes'))) with check ((select public.tem_tela('configuracoes')));

-- Histórico de alterações: aparece só em Configurações.
create policy "ler" on public.auditoria for select to authenticated using ((select public.tem_tela('configuracoes')));

-- Arquivos das fotos de avaria: ninguém apaga pelo painel.
drop policy if exists "avarias: logados leem" on storage.objects;
drop policy if exists "avarias: logados enviam" on storage.objects;
drop policy if exists "avarias: logados apagam" on storage.objects;
create policy "avarias: logados leem" on storage.objects for select to authenticated
  using (bucket_id = 'avarias' and (select public.tem_tela('entradas', 'aprovacao', 'veiculos')));
create policy "avarias: logados enviam" on storage.objects for insert to authenticated
  with check (bucket_id = 'avarias' and (select public.tem_tela('entradas')));

commit;

-- Conferência: deve aparecer "travas ligadas".
select 'travas ligadas' as resultado;
