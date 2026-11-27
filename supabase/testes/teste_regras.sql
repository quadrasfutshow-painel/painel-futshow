-- =====================================================================
-- Teste das regras de proteção do banco.
-- Pode rodar quantas vezes quiser: tudo o que ele cria é desfeito no fim.
-- SQL Editor > New query > colar > Run. Todas as linhas devem ter ok = true.
-- =====================================================================
drop table if exists pg_temp.resultado;
create temp table resultado (teste text, ok boolean, detalhe text);

do $$
declare
  res text[] := '{}';
  v uuid;
  p text;
  n int;
begin
  begin
    -- 1. Placa padronizada
    insert into public.veiculos (placa) values ('abc-1d23') returning id, placa into v, p;
    res := res || array['Placa padronizada (abc-1d23 -> ABC1D23)', (p = 'ABC1D23')::text, p];

    -- 2. Placa antiga aceita
    insert into public.veiculos (placa) values ('xyz-9876') returning placa into p;
    res := res || array['Placa antiga aceita', (p = 'XYZ9876')::text, p];

    -- 3. Placa inválida recusada
    begin
      insert into public.veiculos (placa) values ('AB12');
      res := res || array['Placa inválida recusada', 'false', 'aceitou'];
    exception when check_violation then
      res := res || array['Placa inválida recusada', 'true', 'recusada'];
    end;

    -- 4. Uma estadia aberta por placa
    insert into public.estadias (veiculo_id, categoria) values (v, '0KM');
    begin
      insert into public.estadias (veiculo_id, categoria) values (v, 'SEMINOVO');
      res := res || array['Uma estadia aberta por placa', 'false', 'aceitou a segunda'];
    exception when unique_violation then
      res := res || array['Uma estadia aberta por placa', 'true', 'segunda recusada'];
    end;

    -- 5. Saída sem aprovação recusada
    begin
      update public.estadias set situacao = 'saiu', saida_em = now(), saida_como = 'rodando'
        where veiculo_id = v;
      res := res || array['Saída sem aprovação recusada', 'false', 'saiu sem aprovação'];
    exception when check_violation then
      res := res || array['Saída sem aprovação recusada', 'true', 'recusada'];
    end;

    -- 6. Total do orçamento calculado pelo banco (150 + 250 + 250 = 650)
    with o as (
      insert into public.orcamentos (estadia_id, modelo)
      select id, 'FASTBACK' from public.estadias where veiculo_id = v returning id
    ), i as (
      insert into public.orcamento_itens (orcamento_id, descricao, valor_unitario)
      select o.id, d, val from o,
        (values ('POLIMENTO', 150), ('SCANNER', 250), ('FUNILARIA E PINTURA', 250)) x(d, val)
      returning orcamento_id
    )
    select count(*) into n from i;
    select total::text into p from public.orcamento_totais t
      join public.orcamentos o on o.id = t.orcamento_id
      join public.estadias e on e.id = o.estadia_id where e.veiculo_id = v;
    res := res || array['Total do orçamento = 650,00', (p = '650.00')::text, p];

    -- 7. Auditoria registrando
    select count(*) into n from public.auditoria
      where registro_id = v::text and tabela = 'veiculos';
    res := res || array['Auditoria registrou o veículo', (n >= 1)::text, n || ' registro(s)'];

    -- Desfaz tudo o que o teste criou.
    raise exception 'desfazer_teste';
  exception when raise_exception then
    if sqlerrm <> 'desfazer_teste' then raise; end if;
  end;

  -- 8 e 9. Dados permanentes
  select count(*) into n from public.perfis where papel = 'admin';
  res := res || array['Seu usuário é administrador', (n >= 1)::text, n || ' admin(s)'];
  select valor::text into p from public.configuracoes where chave = 'carencia_dias';
  res := res || array['Carência configurada = 3 dias', (p = '3')::text, p];

  for i in 1 .. array_length(res, 1) by 3 loop
    insert into resultado values (res[i], res[i + 1]::boolean, res[i + 2]);
  end loop;
end;
$$;

select * from resultado;
