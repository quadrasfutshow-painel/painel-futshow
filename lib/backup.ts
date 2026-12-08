// Tabelas do backup, na ordem em que voltam (primeiro as que as outras usam), com a coluna que identifica cada linha.
// Tabela nova no banco precisa entrar aqui.
export const TABELAS_BACKUP: [tabela: string, chave: string][] = [
  ["perfis", "id"],
  ["configuracoes", "chave"],
  ["tarifas", "id"],
  ["codigos_servico", "codigo"],
  ["veiculos", "id"],
  ["estadias", "id"],
  ["estadia_fotos", "id"],
  ["estadia_diarias", "id"],
  ["agendamentos", "id"],
  ["orcamentos", "id"],
  ["orcamento_itens", "id"],
  ["notas_servico", "id"],
  ["fechamentos", "id"],
  ["fechamento_itens", "id"],
  ["auditoria", "id"],
];

type Linha = Record<string, unknown>;
export type Backup = { sistema: "guinas-park"; versao: 1; geradoEm: string; tabelas: Record<string, Linha[]> };

/** Transforma o backup no SQL que devolve o que estiver faltando. Não muda nem apaga o que já existe no banco. */
export function backupParaSQL(b: Backup): string {
  if (b?.sistema !== "guinas-park" || b.versao !== 1 || !b.tabelas) throw new Error("Este arquivo não é um backup do painel.");
  const partes = [
    `-- Restauração do backup de ${b.geradoEm}. Só devolve linhas que faltam.`,
    "begin;",
    "set local session_replication_role = replica;", // sem gatilhos: os dados voltam exatamente como eram
  ];
  for (const [tabela] of TABELAS_BACKUP) {
    const linhas = b.tabelas[tabela] ?? [];
    for (let i = 0; i < linhas.length; i += 500) {
      const lote = linhas.slice(i, i + 500);
      const colunas = Object.keys(lote[0]).map((c) => `"${c.replaceAll('"', '""')}"`).join(", ");
      partes.push(
        `insert into public.${tabela} (${colunas}) overriding system value select ${colunas} from jsonb_populate_recordset(null::public.${tabela}, '${JSON.stringify(lote).replaceAll("'", "''")}'::jsonb) on conflict do nothing;`,
      );
    }
  }
  partes.push(
    "select setval(pg_get_serial_sequence('public.auditoria', 'id'), greatest((select max(id) from public.auditoria), 1));",
    "select setval('public.orcamentos_numero_seq', greatest((select max(numero) from public.orcamentos), 1));",
    // O número do RPS NUNCA pode voltar para trás: a Prefeitura troca a nota de um RPS reenviado com outros dados.
    "select setval('public.notas_servico_rps_seq', greatest((select max(numero_rps) from public.notas_servico), (select last_value from public.notas_servico_rps_seq), 1));",
    "commit;",
    "select 'backup restaurado' as resultado;",
  );
  return partes.join("\n");
}
