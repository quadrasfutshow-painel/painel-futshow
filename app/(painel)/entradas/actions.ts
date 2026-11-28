"use server";

import { podeUsarAlguma } from "@/lib/acesso";

import { revalidatePath } from "next/cache";
import { criarClienteServidor } from "@/lib/supabase/server";
import { normalizarPlaca, placaValida } from "@/lib/placa";
import { inputParaISO } from "@/lib/datas";
import type { Categoria, Resultado } from "@/lib/tipos";

export type DadosEntrada = {
  placa: string;
  categoria: Categoria | "";
  entrada: string; // "2026-11-27T15:30" (horário de São Paulo)
  avaria: boolean;
  avariaDescricao: string;
  observacoes: string;
};

export async function registrarEntrada(
  dados: DadosEntrada,
): Promise<Resultado<{ estadiaId: string; placa: string }>> {
  if (!(await podeUsarAlguma(["entradas"]))) return { ok: false, erro: "Sem permissão para esta ação." };
  const placa = normalizarPlaca(dados.placa);
  if (!placaValida(placa)) {
    return { ok: false, erro: "Placa inválida. Use o formato ABC1D23 (Mercosul) ou ABC-1234 (antiga)." };
  }
  if (dados.categoria !== "0KM" && dados.categoria !== "SEMINOVO") {
    return { ok: false, erro: "Escolha a categoria: 0 KM ou Seminovo." };
  }
  const entradaEm = inputParaISO(dados.entrada);
  if (!entradaEm) {
    return { ok: false, erro: "Data e hora de entrada inválidas." };
  }
  if (new Date(entradaEm).getTime() > Date.now() + 5 * 60_000) {
    return { ok: false, erro: "A data de entrada não pode estar no futuro." };
  }
  if (dados.avaria && !dados.avariaDescricao.trim()) {
    return { ok: false, erro: "Descreva a avaria." };
  }

  const supabase = await criarClienteServidor();
  const { data: sessao } = await supabase.auth.getClaims();
  if (!sessao?.claims) return { ok: false, erro: "Sessão expirada. Entre novamente." };

  // Veículo: usa o cadastro existente da placa ou cria um novo.
  let { data: veiculo } = await supabase
    .from("veiculos")
    .select("id")
    .eq("placa", placa)
    .maybeSingle();

  if (!veiculo) {
    const novo = await supabase.from("veiculos").insert({ placa }).select("id").single();
    if (novo.error && novo.error.code === "23505") {
      // Outra pessoa cadastrou a mesma placa no mesmo instante.
      ({ data: veiculo } = await supabase.from("veiculos").select("id").eq("placa", placa).single());
    } else if (novo.error) {
      return { ok: false, erro: "Não foi possível cadastrar o veículo. Tente novamente." };
    } else {
      veiculo = novo.data;
    }
  }
  if (!veiculo) return { ok: false, erro: "Não foi possível cadastrar o veículo." };

  const { data: estadia, error } = await supabase
    .from("estadias")
    .insert({
      veiculo_id: veiculo.id,
      categoria: dados.categoria,
      entrada_em: entradaEm,
      avaria: dados.avaria,
      avaria_descricao: dados.avaria ? dados.avariaDescricao.trim() : null,
      observacoes: dados.observacoes.trim() || null,
    })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505") {
      return {
        ok: false,
        erro: "Esta placa já está no pátio ou aguardando aprovação. Registre a saída antes de uma nova entrada.",
      };
    }
    return { ok: false, erro: "Não foi possível registrar a entrada. Tente novamente." };
  }

  revalidatePath("/entradas");
  revalidatePath("/aprovacao");
  return { ok: true, dados: { estadiaId: estadia.id, placa } };
}
