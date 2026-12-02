-- =====================================================================
-- Dados da nota fiscal conferidos na NFS-e 5853 (02/12/2026)
-- Prestador: FUTSHOW QUADRAS SOCIETY EIRELI, inscrição municipal (CCM) 5.817.371-4.
-- Novo código de serviço: 07412 (lavagem). Só atualiza/acrescenta; NÃO apaga nada.
-- =====================================================================
update public.configuracoes
   set valor = valor || jsonb_build_object(
         'prestadorRazao', 'FUTSHOW QUADRAS SOCIETY EIRELI',
         'prestadorInscricaoMunicipal', '58173714'
       ),
       atualizado_em = now()
 where chave = 'fiscal';

insert into public.codigos_servico (codigo, descricao)
values ('07412', 'Lubrificação, lavagem e limpeza automáticas de veículos (exceto em postos de gasolina)')
on conflict (codigo) do nothing;

-- Conferência
select valor ->> 'prestadorRazao' as prestador, valor ->> 'prestadorInscricaoMunicipal' as ccm,
       (select string_agg(codigo, ', ' order by codigo) from public.codigos_servico) as codigos
  from public.configuracoes where chave = 'fiscal';
