"use server";

import { podeUsarAlguma } from "@/lib/acesso";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { criarClienteServidor } from "@/lib/supabase/server";
import { dataSP } from "@/lib/datas";
import { normalizarPlaca, placaValida } from "@/lib/placa";
import { centavos } from "@/lib/valores";
import {
  CLIENTES_ORCAMENTO,
  NOME_SITUACAO_ORCAMENTO,
  SITUACOES_ORCAMENTO,
  type ClienteOrcamento,
  type ItemOrcamento,
  type Resultado,
  type SituacaoOrcamento,
} from "@/lib/tipos";

async function usuarioAtual() {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  return { supabase, usuarioId: data?.claims?.sub as string | undefined };
}

function atualizarTelas(id?: string) {
  revalidatePath("/orcamentos");
  revalidatePath("/oficina");
  revalidatePath("/relatorios");
  if (id) revalidatePath(`/orcamentos/${id}`);
}

const texto = (v: string, max: number) => v.trim().toUpperCase().slice(0, max) || null;

export type DadosOrcamento = {
  id?: string; // vazio = novo
  cliente: ClienteOrcamento;
  placa: string;
  modelo: string;
  data: string; // "2026-11-28" — quando o orçamento foi criado para enviar ao cliente
  os: string;
  notaFiscal: string;
  aposDia25: boolean;
  observacoes: string;
  itens: ItemOrcamento[];
};

// Cria ou atualiza um orçamento (não muda depois de pago ou cancelado).
export async function salvarOrcamento(dados: DadosOrcamento): Promise<Resultado<{ id: string }>> {
  if (!(await podeUsarAlguma(["orcamentos"]))) return { ok: false, erro: "Sem permissão para esta ação." };
  if (!CLIENTES_ORCAMENTO.includes(dados.cliente)) return { ok: false, erro: "Escolha o cliente." };
  const placa = normalizarPlaca(dados.placa);
  if (!placaValida(placa)) return { ok: false, erro: "Placa inválida (ex.: ABC1D23)." };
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

  // Se a placa está no pátio, o orçamento fica ligado a essa passagem (aparece na ficha do veículo).
  const { data: noPatio } = await supabase
    .from("estadias")
    .select("id, veiculos!inner(placa)")
    .eq("situacao", "no_patio")
    .eq("veiculos.placa", placa)
    .limit(1)
    .maybeSingle();

  const campos = {
    cliente: dados.cliente,
    placa,
    estadia_id: (noPatio?.id as string | undefined) ?? null,
    modelo: texto(dados.modelo, 40),
    data: dados.data,
    os: texto(dados.os, 40),
    nota_fiscal: texto(dados.notaFiscal, 60),
    apos_dia_25: Boolean(dados.aposDia25),
    observacoes: dados.observacoes.trim() || null,
  };

  let id = dados.id;
  let antigos: string[] = [];

  if (!id) {
    const { data, error } = await supabase.from("orcamentos").insert(campos).select("id").single();
    if (error) return { ok: false, erro: "Não foi possível criar o orçamento. Tente novamente." };
    id = data.id as string;
  } else {
    // Ao editar, mantém a ligação com o pátio que já existia se a placa não mudou.
    const { data: atual } = await supabase.from("orcamentos").select("placa, estadia_id").eq("id", id).maybeSingle();
    if (atual && atual.placa === placa && atual.estadia_id) campos.estadia_id = atual.estadia_id as string;

    const { data, error } = await supabase
      .from("orcamentos")
      .update(campos)
      .eq("id", id)
      .not("situacao", "in", "(pago,cancelado)")
      .select("id, orcamento_itens(id)")
      .maybeSingle();
    if (error) return { ok: false, erro: "Não foi possível salvar. Tente novamente." };
    if (!data) return { ok: false, erro: "Orçamento pago ou cancelado não pode ser editado." };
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

// Nota fiscal, OS e "após dia 25" podem ser preenchidos a qualquer momento (a nota sai depois do serviço).
export async function salvarNota(
  id: string,
  dados: { notaFiscal: string; os: string; aposDia25: boolean },
): Promise<Resultado> {
  if (!(await podeUsarAlguma(["orcamentos", "oficina"]))) return { ok: false, erro: "Sem permissão para esta ação." };
  const { supabase, usuarioId } = await usuarioAtual();
  if (!usuarioId) return { ok: false, erro: "Sessão expirada. Entre novamente." };

  const { data, error } = await supabase
    .from("orcamentos")
    .update({ nota_fiscal: texto(dados.notaFiscal, 60), os: texto(dados.os, 40), apos_dia_25: Boolean(dados.aposDia25) })
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) return { ok: false, erro: "Não foi possível salvar. Tente novamente." };
  if (!data) return { ok: false, erro: "Orçamento não encontrado." };

  atualizarTelas(id);
  return { ok: true, dados: undefined };
}

// Campos de data/quem de cada etapa. Ao pular etapas, as anteriores ficam marcadas com a mesma data.
const ETAPAS: { situacao: SituacaoOrcamento; em: string; por: string }[] = [
  { situacao: "enviado", em: "enviado_em", por: "enviado_por" },
  { situacao: "aprovado", em: "aprovado_em", por: "aprovado_por" },
  { situacao: "em_servico", em: "em_servico_em", por: "em_servico_por" },
  { situacao: "concluido", em: "concluido_em", por: "concluido_por" },
  { situacao: "pago", em: "pago_em", por: "pago_por" },
];

// Muda a situação (qualquer uma das opções). Cancelar pede o motivo, que vai para as observações.
export async function mudarSituacao(id: string, nova: SituacaoOrcamento, motivo = ""): Promise<Resultado> {
  if (!(await podeUsarAlguma(["orcamentos", "oficina"]))) return { ok: false, erro: "Sem permissão para esta ação." };
  if (!SITUACOES_ORCAMENTO.includes(nova)) return { ok: false, erro: "Situação inválida." };
  if (nova === "cancelado" && !motivo.trim()) return { ok: false, erro: "Informe o motivo do cancelamento." };

  const { supabase, usuarioId } = await usuarioAtual();
  if (!usuarioId) return { ok: false, erro: "Sessão expirada. Entre novamente." };

  const { data: atual } = await supabase
    .from("orcamentos")
    .select("situacao, observacoes, enviado_em, aprovado_em, em_servico_em, concluido_em, pago_em")
    .eq("id", id)
    .maybeSingle();
  if (!atual) return { ok: false, erro: "Orçamento não encontrado." };
  if (atual.situacao === nova) return { ok: false, erro: `O orçamento já está como ${NOME_SITUACAO_ORCAMENTO[nova]}.` };

  const agora = new Date().toISOString();
  const mudancas: Record<string, string | null> = { situacao: nova };
  const posicao = ETAPAS.findIndex((e) => e.situacao === nova);
  for (const etapa of ETAPAS.slice(0, posicao + 1)) {
    if (!(atual as Record<string, unknown>)[etapa.em]) {
      mudancas[etapa.em] = agora;
      mudancas[etapa.por] = usuarioId;
    }
  }
  if (nova === "cancelado") {
    mudancas.observacoes = [atual.observacoes, `Cancelado: ${motivo.trim()}`].filter(Boolean).join("\n");
  }

  const { data, error } = await supabase
    .from("orcamentos")
    .update(mudancas)
    .eq("id", id)
    .eq("situacao", atual.situacao)
    .select("id")
    .maybeSingle();
  if (error) return { ok: false, erro: "Não foi possível mudar a situação. Tente novamente." };
  if (!data) return { ok: false, erro: "O orçamento mudou enquanto você editava. Atualize a página." };

  atualizarTelas(id);
  return { ok: true, dados: undefined };
}

// Exclui de vez (só administrador). As regras ficam no banco: pago ou com nota fiscal não pode.
// Dando certo, volta para a lista: a página do orçamento não existe mais.
export async function excluirOrcamento(id: string): Promise<{ ok: false; erro: string }> {
  if (!(await podeUsarAlguma(["orcamentos"]))) return { ok: false, erro: "Sem permissão para esta ação." };
  const { supabase } = await usuarioAtual();
  const { error } = await supabase.rpc("excluir_orcamento", { alvo: id });
  // P0001 = recusado por uma regra do banco, com a explicação em português.
  if (error) return { ok: false, erro: error.code === "P0001" ? error.message : "Não foi possível excluir. Tente novamente." };

  atualizarTelas();
  redirect("/orcamentos");
}
