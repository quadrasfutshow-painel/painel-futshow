import "server-only";
import { criarClienteServidor } from "@/lib/supabase/server";
import { centavos } from "@/lib/valores";
import { lerPessoa, type Pessoa } from "@/lib/fiscal";
import type { ClienteOrcamento, ItemOrcamento, SituacaoOrcamento } from "@/lib/tipos";

export type OrcamentoCompleto = {
  id: string;
  numero: number;
  cliente: ClienteOrcamento;
  estadiaId: string | null;
  placa: string;
  modelo: string | null;
  data: string;
  situacao: SituacaoOrcamento;
  notaFiscal: string | null;
  aposDia25: boolean;
  os: string | null;
  codigoServico: string | null;
  tomador: Pessoa | null;
  destinatario: Pessoa | null;
  observacoes: string | null;
  itens: ItemOrcamento[];
  total: number;
  criadoEm: string;
  criadoPor: string;
  enviadoEm: string | null;
  enviadoPor: string;
  aprovadoEm: string | null;
  aprovadoPor: string;
  emServicoEm: string | null;
  emServicoPor: string;
  concluidoEm: string | null;
  concluidoPor: string;
  pagoEm: string | null;
  pagoPor: string;
};

// Carrega um orçamento com serviços, total e nomes de quem fez cada etapa.
export async function carregarOrcamento(id: string): Promise<OrcamentoCompleto | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await criarClienteServidor();

  const [{ data: o }, { data: perfis }] = await Promise.all([
    supabase
      .from("orcamentos")
      .select(
        "id, numero, cliente, estadia_id, placa, modelo, data, situacao, nota_fiscal, apos_dia_25, os, codigo_servico, tomador, destinatario, observacoes, criado_em, criado_por, enviado_em, enviado_por, aprovado_em, aprovado_por, em_servico_em, em_servico_por, concluido_em, concluido_por, pago_em, pago_por, orcamento_itens(ordem, quantidade, descricao, valor_unitario)",
      )
      .eq("id", id)
      .maybeSingle(),
    supabase.from("perfis").select("id, nome"),
  ]);
  if (!o) return null;

  const nomes = new Map((perfis ?? []).map((p) => [p.id as string, (p.nome as string) ?? "usuário"]));
  const quem = (uid: unknown) => (uid ? (nomes.get(uid as string) ?? "usuário") : "—");

  const itens = ((o.orcamento_itens ?? []) as { ordem: number; quantidade: number; descricao: string; valor_unitario: number }[])
    .sort((a, b) => a.ordem - b.ordem)
    .map((i) => ({
      quantidade: Number(i.quantidade),
      descricao: i.descricao,
      valor_unitario: Number(i.valor_unitario),
    }));

  return {
    id: o.id as string,
    numero: Number(o.numero),
    cliente: o.cliente as ClienteOrcamento,
    estadiaId: (o.estadia_id as string | null) ?? null,
    placa: o.placa as string,
    modelo: o.modelo as string | null,
    data: o.data as string,
    situacao: o.situacao as SituacaoOrcamento,
    notaFiscal: o.nota_fiscal as string | null,
    aposDia25: Boolean(o.apos_dia_25),
    os: o.os as string | null,
    codigoServico: (o.codigo_servico as string | null) ?? null,
    tomador: lerPessoa(o.tomador),
    destinatario: lerPessoa(o.destinatario),
    observacoes: o.observacoes as string | null,
    itens,
    total: centavos(itens.reduce((s, i) => s + i.quantidade * i.valor_unitario, 0)),
    criadoEm: o.criado_em as string,
    criadoPor: quem(o.criado_por),
    enviadoEm: o.enviado_em as string | null,
    enviadoPor: quem(o.enviado_por),
    aprovadoEm: o.aprovado_em as string | null,
    aprovadoPor: quem(o.aprovado_por),
    emServicoEm: o.em_servico_em as string | null,
    emServicoPor: quem(o.em_servico_por),
    concluidoEm: o.concluido_em as string | null,
    concluidoPor: quem(o.concluido_por),
    pagoEm: o.pago_em as string | null,
    pagoPor: quem(o.pago_por),
  };
}
