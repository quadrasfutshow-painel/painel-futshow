"use server";

import { podeUsarAlguma } from "@/lib/acesso";

import { revalidatePath } from "next/cache";
import { criarClienteServidor } from "@/lib/supabase/server";
import { calcularResumoDoMes, mesAtual, mesValido } from "@/lib/financeiro";
import type { Resultado } from "@/lib/tipos";

async function usuarioAtual() {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  return { supabase, usuarioId: data?.claims?.sub as string | undefined };
}

// Gera (ou refaz, se ainda não enviado) o fechamento do mês: grava uma "foto" dos valores calculados.
export async function gerarFechamento(mes: string): Promise<Resultado> {
  if (!(await podeUsarAlguma(["financeiro"]))) return { ok: false, erro: "Sem permissão para esta ação." };
  if (!mesValido(mes)) return { ok: false, erro: "Mês inválido." };
  if (mes >= mesAtual()) return { ok: false, erro: "Só é possível fechar um mês que já terminou." };

  const { supabase, usuarioId } = await usuarioAtual();
  if (!usuarioId) return { ok: false, erro: "Sessão expirada. Entre novamente." };

  const resumo = await calcularResumoDoMes(mes);
  const semValor = resumo.linhas.filter((l) => l.semValor > 0);
  if (semValor.length > 0) {
    return {
      ok: false,
      erro: `Há ${semValor.length} veículo(s) com dias sem valor de diária (ex.: ${semValor[0].placa}). Corrija antes de fechar.`,
    };
  }

  const { data: existente } = await supabase
    .from("fechamentos")
    .select("id, situacao")
    .eq("mes", `${mes}-01`)
    .maybeSingle();
  if (existente?.situacao === "enviado") return { ok: false, erro: "Este fechamento já foi enviado e não pode ser refeito." };

  let fechamentoId = existente?.id as string | undefined;
  const campos = { total: resumo.total, gerado_por: usuarioId, gerado_em: new Date().toISOString() };

  if (fechamentoId) {
    const del = await supabase.from("fechamento_itens").delete().eq("fechamento_id", fechamentoId);
    if (del.error) return { ok: false, erro: "Não foi possível refazer o fechamento. O script do banco desta etapa foi rodado?" };
    const up = await supabase.from("fechamentos").update(campos).eq("id", fechamentoId).eq("situacao", "gerado");
    if (up.error) return { ok: false, erro: "Não foi possível atualizar o fechamento." };
  } else {
    const ins = await supabase
      .from("fechamentos")
      .insert({ ...campos, mes: `${mes}-01` })
      .select("id")
      .single();
    if (ins.error) return { ok: false, erro: "Não foi possível criar o fechamento. Tente novamente." };
    fechamentoId = ins.data.id as string;
  }

  const itens = resumo.linhas.map((l) => ({
    fechamento_id: fechamentoId,
    estadia_id: l.estadiaId,
    placa: l.placa,
    categoria: l.categoria,
    entrada: l.entrada,
    saida: l.saida,
    dias_no_mes: l.diasNoMes,
    dias_carencia: l.diasCarencia,
    dias_cobrados: l.diasCobrados,
    valor_total: l.total,
    detalhe: { trechos: l.trechos, semValor: l.semValor },
  }));
  for (let i = 0; i < itens.length; i += 500) {
    const { error } = await supabase.from("fechamento_itens").insert(itens.slice(i, i + 500));
    if (error) return { ok: false, erro: "Não foi possível gravar todas as linhas. Clique em refazer o fechamento." };
  }

  revalidatePath("/financeiro");
  return { ok: true, dados: undefined };
}

// Marca o fechamento como enviado à empresa: a partir daí ele fica travado.
export async function marcarEnviado(mes: string): Promise<Resultado> {
  if (!(await podeUsarAlguma(["financeiro"]))) return { ok: false, erro: "Sem permissão para esta ação." };
  if (!mesValido(mes)) return { ok: false, erro: "Mês inválido." };
  const { supabase, usuarioId } = await usuarioAtual();
  if (!usuarioId) return { ok: false, erro: "Sessão expirada. Entre novamente." };

  const { data, error } = await supabase
    .from("fechamentos")
    .update({ situacao: "enviado", enviado_por: usuarioId, enviado_em: new Date().toISOString() })
    .eq("mes", `${mes}-01`)
    .eq("situacao", "gerado")
    .select("id")
    .maybeSingle();
  if (error) return { ok: false, erro: "Não foi possível marcar como enviado." };
  if (!data) return { ok: false, erro: "Gere o fechamento antes de marcar como enviado." };

  revalidatePath("/financeiro");
  return { ok: true, dados: undefined };
}
