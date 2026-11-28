import "server-only";
import { criarClienteServidor } from "@/lib/supabase/server";
import { centavos } from "@/lib/valores";
import type { ItemOrcamento, SituacaoOrcamento } from "@/lib/tipos";

export type OrcamentoCompleto = {
  id: string;
  estadiaId: string;
  estadiaSituacao: string;
  placa: string;
  empresa: string;
  modelo: string | null;
  data: string;
  situacao: SituacaoOrcamento;
  observacoes: string | null;
  itens: ItemOrcamento[];
  total: number;
  criadoEm: string;
  criadoPor: string;
  aprovadoEm: string | null;
  aprovadoPor: string;
  concluidoEm: string | null;
  concluidoPor: string;
  pagoEm: string | null;
  pagoPor: string;
};

// Carrega um orçamento com placa, serviços, total e nomes de quem fez cada etapa.
export async function carregarOrcamento(id: string): Promise<OrcamentoCompleto | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await criarClienteServidor();

  const [{ data: o }, { data: perfis }] = await Promise.all([
    supabase
      .from("orcamentos")
      .select(
        "id, estadia_id, modelo, data, situacao, observacoes, criado_em, criado_por, aprovado_em, aprovado_por, concluido_em, concluido_por, pago_em, pago_por, estadias(situacao, veiculos(placa, empresa)), orcamento_itens(ordem, quantidade, descricao, valor_unitario)",
      )
      .eq("id", id)
      .maybeSingle(),
    supabase.from("perfis").select("id, nome"),
  ]);
  if (!o) return null;

  const nomes = new Map((perfis ?? []).map((p) => [p.id as string, (p.nome as string) ?? "usuário"]));
  const quem = (uid: unknown) => (uid ? (nomes.get(uid as string) ?? "usuário") : "—");
  const estadia = o.estadias as unknown as { situacao: string; veiculos: { placa: string; empresa: string } | null } | null;

  const itens = ((o.orcamento_itens ?? []) as { ordem: number; quantidade: number; descricao: string; valor_unitario: number }[])
    .sort((a, b) => a.ordem - b.ordem)
    .map((i) => ({
      quantidade: Number(i.quantidade),
      descricao: i.descricao,
      valor_unitario: Number(i.valor_unitario),
    }));

  return {
    id: o.id as string,
    estadiaId: o.estadia_id as string,
    estadiaSituacao: estadia?.situacao ?? "",
    placa: estadia?.veiculos?.placa ?? "",
    empresa: estadia?.veiculos?.empresa ?? "Stellantis",
    modelo: o.modelo as string | null,
    data: o.data as string,
    situacao: o.situacao as SituacaoOrcamento,
    observacoes: o.observacoes as string | null,
    itens,
    total: centavos(itens.reduce((s, i) => s + i.quantidade * i.valor_unitario, 0)),
    criadoEm: o.criado_em as string,
    criadoPor: quem(o.criado_por),
    aprovadoEm: o.aprovado_em as string | null,
    aprovadoPor: quem(o.aprovado_por),
    concluidoEm: o.concluido_em as string | null,
    concluidoPor: quem(o.concluido_por),
    pagoEm: o.pago_em as string | null,
    pagoPor: quem(o.pago_por),
  };
}
