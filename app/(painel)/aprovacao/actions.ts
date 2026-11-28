"use server";

import { podeUsarAlguma } from "@/lib/acesso";

import { revalidatePath } from "next/cache";
import { criarClienteServidor } from "@/lib/supabase/server";
import { dataSP } from "@/lib/datas";
import type { Resultado } from "@/lib/tipos";

async function usuarioAtual() {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  return { supabase, usuarioId: data?.claims?.sub as string | undefined };
}

// Aprova a entrada: o veículo passa a "no pátio" e a diária vale desde o dia da entrada.
export async function aprovarEntrada(estadiaId: string, valor: number): Promise<Resultado> {
  if (!(await podeUsarAlguma(["aprovacao"]))) return { ok: false, erro: "Sem permissão para esta ação." };
  if (!Number.isFinite(valor) || valor <= 0 || valor > 100_000) {
    return { ok: false, erro: "Informe um valor de diária válido." };
  }
  const valorCentavos = Math.round(valor * 100) / 100;

  const { supabase, usuarioId } = await usuarioAtual();
  if (!usuarioId) return { ok: false, erro: "Sessão expirada. Entre novamente." };

  // Só aprova se ainda estiver aguardando (evita aprovação dupla por duas pessoas).
  const { data: aprovada, error } = await supabase
    .from("estadias")
    .update({ situacao: "no_patio", aprovado_por: usuarioId, aprovado_em: new Date().toISOString() })
    .eq("id", estadiaId)
    .eq("situacao", "aguardando_aprovacao")
    .select("id, entrada_em")
    .maybeSingle();

  if (error) return { ok: false, erro: "Não foi possível aprovar. Tente novamente." };
  if (!aprovada) return { ok: false, erro: "Esta entrada já foi aprovada ou cancelada por outra pessoa." };

  const diaria = await supabase.from("estadia_diarias").insert({
    estadia_id: estadiaId,
    valor: valorCentavos,
    vigente_desde: dataSP(new Date(aprovada.entrada_em)),
  });

  if (diaria.error) {
    // Desfaz a aprovação para não deixar veículo no pátio sem diária.
    await supabase
      .from("estadias")
      .update({ situacao: "aguardando_aprovacao", aprovado_por: null, aprovado_em: null })
      .eq("id", estadiaId);
    return { ok: false, erro: "Não foi possível gravar a diária. A entrada continua aguardando aprovação." };
  }

  revalidatePath("/aprovacao");
  revalidatePath("/entradas");
  return { ok: true, dados: undefined };
}

// Cancela uma entrada registrada por engano (nada é apagado; fica no histórico).
export async function cancelarEntrada(estadiaId: string, motivo: string): Promise<Resultado> {
  if (!(await podeUsarAlguma(["aprovacao"]))) return { ok: false, erro: "Sem permissão para esta ação." };
  const texto = motivo.trim();
  if (!texto) return { ok: false, erro: "Informe o motivo do cancelamento." };

  const { supabase, usuarioId } = await usuarioAtual();
  if (!usuarioId) return { ok: false, erro: "Sessão expirada. Entre novamente." };

  const { data: atual } = await supabase
    .from("estadias")
    .select("observacoes")
    .eq("id", estadiaId)
    .maybeSingle();

  const observacoes = [atual?.observacoes, `Entrada cancelada na aprovação: ${texto}`]
    .filter(Boolean)
    .join("\n");

  const { data, error } = await supabase
    .from("estadias")
    .update({ situacao: "cancelada", observacoes })
    .eq("id", estadiaId)
    .eq("situacao", "aguardando_aprovacao")
    .select("id")
    .maybeSingle();

  if (error) return { ok: false, erro: "Não foi possível cancelar. Tente novamente." };
  if (!data) return { ok: false, erro: "Esta entrada já foi aprovada ou cancelada por outra pessoa." };

  revalidatePath("/aprovacao");
  revalidatePath("/entradas");
  return { ok: true, dados: undefined };
}
