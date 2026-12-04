-- EMERGÊNCIA: desliga as travas por usuário e volta à regra antiga (todo logado acessa tudo).
-- Não altera dados. Para religar: rodar de novo 20261204020000_travas_por_usuario.sql
begin;
do $$ declare r record; begin
  for r in select tablename, policyname from pg_policies where schemaname = 'public' loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
  for r in select tablename from pg_tables where schemaname = 'public' and tablename <> 'auditoria' loop
    execute format('create policy "usuarios logados" on public.%I for all to authenticated using (true) with check (true)', r.tablename);
  end loop;
end $$;
create policy "usuarios logados leem" on public.auditoria for select to authenticated using (true);
grant update on public.veiculos to authenticated;
drop policy if exists "avarias: logados leem" on storage.objects;
drop policy if exists "avarias: logados enviam" on storage.objects;
create policy "avarias: logados leem" on storage.objects for select to authenticated using (bucket_id = 'avarias');
create policy "avarias: logados enviam" on storage.objects for insert to authenticated with check (bucket_id = 'avarias');
commit;
select 'travas desligadas' as resultado;
