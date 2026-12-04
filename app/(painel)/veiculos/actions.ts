"use server";

import { podeUsarAlguma } from "@/lib/acesso";

import { revalidatePath } from "next/cache";
import { criarClienteServidor } from "@/lib/supabase/server";
import { dataSP, inputParaISO } from "@/lib/datas";
import type { Resultado } from "@/lib/tipos";

async function usuarioAtual() {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  return { supabase, usuarioId: data?.claims?.sub as string | undefined };
}

function atualizarTelas(placa: string) {
  revalidatePath(`/veiculos/${placa}`);
  revalidatePath("/veiculos");
  revalidatePath("/entradas");
}

export type DadosSaida = {
  saida: string; // "2026-11-28T10:15" (horário de São Paulo)
  como: string;
  condutor: string;
};

// Registra a saída: o veículo deixa o pátio. Data, hora e responsável ficam gravados.
export async function registrarSaida(estadiaId: string, placa: string, dados: DadosSaida): Promise<Resultado> {
  if (!(await podeUsarAlguma(["veiculos", "saidas"]))) return { ok: false, erro: "Sem permissão para esta ação." };
  const como = dados.como.trim();
  if (!como) return { ok: false, erro: "Informe como o carro saiu." };
  const saidaEm = inputParaISO(dados.saida);
  if (!saidaEm) return { ok: false, erro: "Data e hora de saída inválidas." };
  if (new Date(saidaEm).getTime() > Date.now() + 5 * 60_000) {
    return { ok: false, erro: "A saída não pode estar no futuro." };
  }

  const { supabase, usuarioId } = await usuarioAtual();
  if (!usuarioId) return { ok: false, erro: "Sessão expirada. Entre novamente." };

  const { data, error } = await supabase
    .from("estadias")
    .update({
      situacao: "saiu",
      saida_em: saidaEm,
      saida_como: como,
      saida_condutor: dados.condutor.trim() || null,
      saida_por: usuarioId,
    })
    .eq("id", estadiaId)
    .eq("situacao", "no_patio")
    .select("id")
    .maybeSingle();

  if (error) {
    if (error.code === "23514") return { ok: false, erro: "A saída não pode ser antes da entrada." };
    return { ok: false, erro: "Não foi possível registrar a saída. Tente novamente." };
  }
  if (!data) return { ok: false, erro: "Este veículo já não está no pátio (saída registrada por outra pessoa?)." };

  // Se havia retirada agendada para este carro, ela fica como "retirado".
  await supabase
    .from("agendamentos")
    .update({ situacao: "retirado", retirado_em: saidaEm })
    .eq("estadia_id", estadiaId)
    .in("situacao", ["agendado", "nao_retirado"]);

  revalidatePath("/programacoes");
  revalidatePath("/saidas");
  atualizarTelas(placa);
  return { ok: true, dados: undefined };
}

// Novo valor de diária, valendo a partir do dia escolhido (os dias anteriores mantêm o valor antigo).
export async function alterarDiaria(
  estadiaId: string,
  placa: string,
  valor: number,
  aPartirDe: string, // "2026-11-28"
): Promise<Resultado> {
  if (!(await podeUsarAlguma(["veiculos", "aprovacao", "financeiro"], true))) return { ok: false, erro: "Sem permissão para esta ação." };
  if (!Number.isFinite(valor) || valor <= 0 || valor > 100_000) {
    return { ok: false, erro: "Informe um valor de diária válido." };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(aPartirDe)) return { ok: false, erro: "Data inválida." };
  if (aPartirDe > dataSP()) return { ok: false, erro: "A data não pode estar no futuro." };

  const { supabase, usuarioId } = await usuarioAtual();
  if (!usuarioId) return { ok: false, erro: "Sessão expirada. Entre novamente." };

  const { data: estadia } = await supabase
    .from("estadias")
    .select("entrada_em, situacao")
    .eq("id", estadiaId)
    .maybeSingle();
  if (!estadia || estadia.situacao !== "no_patio") {
    return { ok: false, erro: "Só é possível alterar a diária de veículo no pátio." };
  }
  if (aPartirDe < dataSP(new Date(estadia.entrada_em))) {
    return { ok: false, erro: "A data não pode ser antes da entrada do veículo." };
  }

  // Mesmo dia já tem valor? Substitui. Senão, cria um novo a partir dessa data.
  const { error } = await supabase.from("estadia_diarias").upsert(
    {
      estadia_id: estadiaId,
      valor: Math.round(valor * 100) / 100,
      vigente_desde: aPartirDe,
      definido_por: usuarioId,
      definido_em: new Date().toISOString(),
    },
    { onConflict: "estadia_id,vigente_desde" },
  );
  if (error) return { ok: false, erro: "Não foi possível alterar a diária. Tente novamente." };

  atualizarTelas(placa);
  return { ok: true, dados: undefined };
}
