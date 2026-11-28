"use server";

import { podeUsarAlguma } from "@/lib/acesso";

import { revalidatePath } from "next/cache";
import { criarClienteServidor } from "@/lib/supabase/server";
import { dataSP } from "@/lib/datas";
import { centavos } from "@/lib/valores";
import type { ItemOrcamento, Resultado } from "@/lib/tipos";

async function usuarioAtual() {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  return { supabase, usuarioId: data?.claims?.sub as string | undefined };
}

function atualizarTelas(id?: string) {
  revalidatePath("/orcamentos");
  revalidatePath("/oficina");
  if (id) revalidatePath(`/orcamentos/${id}`);
}

export type DadosOrcamento = {
  id?: string; // vazio = novo
  estadiaId: string;
  modelo: string;
  data: string; // "2026-11-28"
  observacoes: string;
  itens: ItemOrcamento[];
};

// Cria ou atualiza um orçamento (só enquanto estiver "aberto").
export async function salvarOrcamento(dados: DadosOrcamento): Promise<Resultado<{ id: string }>> {
  if (!(await podeUsarAlguma(["orcamentos"]))) return { ok: false, erro: "Sem permissão para esta ação." };
  if (!dados.estadiaId) return { ok: false, erro: "Escolha o veículo." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dados.data)) return { ok: false, erro: "Data inválida." };
  if (dados.data > dataSP()) return { ok: false, erro: "A data não pode estar no futuro." };

  const itens = dados.itens
    .map((i) => ({
      quantidade: Number(i.quantidade),
      descricao: i.descricao.trim().toUpperCase(),
      valor_unitario: centavos(Number(i.valor_unitario)),
    }))
    .filter((i) => i.descricao || i.valor_unitario);
  if (itens.length === 0) return { ok: false, erro: "Adicione pelo menos um serviço." };
  for (const [n, i] of itens.entries()) {
    if (!i.descricao) return { ok: false, erro: `Linha ${n + 1}: descreva o serviço.` };
    if (!Number.isFinite(i.quantidade) || i.quantidade <= 0) {
      return { ok: false, erro: `Linha ${n + 1}: quantidade inválida.` };
    }
    if (!Number.isFinite(i.valor_unitario) || i.valor_unitario < 0) {
      return { ok: false, erro: `Linha ${n + 1}: valor inválido.` };
    }
  }

  const { supabase, usuarioId } = await usuarioAtual();
  if (!usuarioId) return { ok: false, erro: "Sessão expirada. Entre novamente." };

  const campos = {
    estadia_id: dados.estadiaId,
    modelo: dados.modelo.trim().toUpperCase() || null,
    data: dados.data,
    observacoes: dados.observacoes.trim() || null,
  };

  let id = dados.id;
  let antigos: string[] = [];

  if (!id) {
    const { data, error } = await supabase.from("orcamentos").insert(campos).select("id").single();
    if (error) return { ok: false, erro: "Não foi possível criar o orçamento. Tente novamente." };
    id = data.id as string;
  } else {
    const { data, error } = await supabase
      .from("orcamentos")
      .update(campos)
      .eq("id", id)
      .eq("situacao", "aberto")
      .select("id, orcamento_itens(id)")
      .maybeSingle();
    if (error) return { ok: false, erro: "Não foi possível salvar. Tente novamente." };
    if (!data) return { ok: false, erro: "Só é possível editar orçamento aberto." };
    antigos = (data.orcamento_itens as { id: string }[]).map((i) => i.id);
  }

  // Grava as linhas novas primeiro; só depois remove as antigas (nada se perde se falhar no meio).
  const { error: erroItens } = await supabase
    .from("orcamento_itens")
    .insert(itens.map((i, ordem) => ({ ...i, ordem, orcamento_id: id })));
  if (erroItens) return { ok: false, erro: "Não foi possível gravar os serviços. Tente novamente." };
  if (antigos.length > 0) await supabase.from("orcamento_itens").delete().in("id", antigos);

  atualizarTelas(id);
  return { ok: true, dados: { id } };
}

// Aprovado: o carro passa para a Oficina ("em oficina, aguardando terminar").
export async function aprovarOrcamento(id: string): Promise<Resultado> {
  if (!(await podeUsarAlguma(["orcamentos", "oficina"]))) return { ok: false, erro: "Sem permissão para esta ação." };
  const { supabase, usuarioId } = await usuarioAtual();
  if (!usuarioId) return { ok: false, erro: "Sessão expirada. Entre novamente." };

  const { data, error } = await supabase
    .from("orcamentos")
    .update({ situacao: "aprovado", aprovado_em: new Date().toISOString(), aprovado_por: usuarioId })
    .eq("id", id)
    .eq("situacao", "aberto")
    .select("id")
    .maybeSingle();
  if (error) return { ok: false, erro: "Não foi possível aprovar. Tente novamente." };
  if (!data) return { ok: false, erro: "Este orçamento não está mais aberto." };

  atualizarTelas(id);
  return { ok: true, dados: undefined };
}

// Cancelado (aberto ou em oficina). Nada é apagado; o motivo fica nas observações.
export async function cancelarOrcamento(id: string, motivo: string): Promise<Resultado> {
  if (!(await podeUsarAlguma(["orcamentos", "oficina"]))) return { ok: false, erro: "Sem permissão para esta ação." };
  const texto = motivo.trim();
  if (!texto) return { ok: false, erro: "Informe o motivo do cancelamento." };

  const { supabase, usuarioId } = await usuarioAtual();
  if (!usuarioId) return { ok: false, erro: "Sessão expirada. Entre novamente." };

  const { data: atual } = await supabase.from("orcamentos").select("observacoes").eq("id", id).maybeSingle();
  const observacoes = [atual?.observacoes, `Cancelado: ${texto}`].filter(Boolean).join("\n");

  const { data, error } = await supabase
    .from("orcamentos")
    .update({ situacao: "cancelado", observacoes })
    .eq("id", id)
    .in("situacao", ["aberto", "aprovado"])
    .select("id")
    .maybeSingle();
  if (error) return { ok: false, erro: "Não foi possível cancelar. Tente novamente." };
  if (!data) return { ok: false, erro: "Este orçamento não pode mais ser cancelado." };

  atualizarTelas(id);
  return { ok: true, dados: undefined };
}

// Oficina: serviço terminado → aguardando pagamento.
export async function concluirServico(id: string): Promise<Resultado> {
  if (!(await podeUsarAlguma(["orcamentos", "oficina"]))) return { ok: false, erro: "Sem permissão para esta ação." };
  const { supabase, usuarioId } = await usuarioAtual();
  if (!usuarioId) return { ok: false, erro: "Sessão expirada. Entre novamente." };

  const { data, error } = await supabase
    .from("orcamentos")
    .update({ situacao: "concluido", concluido_em: new Date().toISOString(), concluido_por: usuarioId })
    .eq("id", id)
    .eq("situacao", "aprovado")
    .select("id")
    .maybeSingle();
  if (error) return { ok: false, erro: "Não foi possível concluir. Tente novamente." };
  if (!data) return { ok: false, erro: "Este serviço não está mais em oficina." };

  atualizarTelas(id);
  return { ok: true, dados: undefined };
}

// Oficina: pagamento recebido.
export async function marcarPago(id: string): Promise<Resultado> {
  if (!(await podeUsarAlguma(["orcamentos", "oficina"]))) return { ok: false, erro: "Sem permissão para esta ação." };
  const { supabase, usuarioId } = await usuarioAtual();
  if (!usuarioId) return { ok: false, erro: "Sessão expirada. Entre novamente." };

  const { data, error } = await supabase
    .from("orcamentos")
    .update({ situacao: "pago", pago_em: new Date().toISOString(), pago_por: usuarioId })
    .eq("id", id)
    .eq("situacao", "concluido")
    .select("id")
    .maybeSingle();
  if (error) return { ok: false, erro: "Não foi possível marcar como pago. Tente novamente." };
  if (!data) return { ok: false, erro: "Este orçamento não está aguardando pagamento." };

  atualizarTelas(id);
  return { ok: true, dados: undefined };
}
