-- =====================================================================
-- Usuários: telas liberadas por pessoa (decidido em 28/11/2026)
-- O administrador cria os acessos pelo painel; senha provisória obriga troca no 1º acesso.
-- Pode rodar de novo sem erro. SQL Editor > New query > colar > Run.
-- =====================================================================

alter table public.perfis
  add column if not exists login text,
  add column if not exists telas text[] not null default '{}',
  add column if not exists ver_valores boolean not null default false,
  add column if not exists admin boolean not null default false,
  add column if not exists trocar_senha boolean not null default false;

create unique index if not exists perfis_login on public.perfis (lower(login)) where login is not null;

-- Quem já existe hoje (o dono do sistema) vira administrador com tudo liberado.
update public.perfis
  set admin = true,
      ver_valores = true,
      telas = array['dashboard', 'entradas', 'aprovacao', 'veiculos', 'programacoes', 'orcamentos',
                    'oficina', 'financeiro', 'relatorios', 'usuarios', 'configuracoes']
  where telas = '{}' and admin = false;

-- Nome do perfil vem do cadastro feito pelo administrador.
create or replace function public.criar_perfil()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.perfis (id, nome)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'nome', new.email))
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke execute on function public.criar_perfil() from public, anon, authenticated;

-- Segurança: ninguém altera permissões pelo navegador; só o servidor (chave secreta) mexe em perfis.
revoke insert, update, delete on public.perfis from authenticated;
grant select on public.perfis to authenticated;

-- O servidor do painel (chave secreta = papel "service_role") precisa ler e gravar perfis.
-- (O projeto foi criado sem liberar tabelas novas automaticamente, então a permissão é explícita.)
grant select, insert, update on public.perfis to service_role;
