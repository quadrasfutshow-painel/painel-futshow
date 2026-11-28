"use server";

import { podeUsarAlguma } from "@/lib/acesso";

import { revalidatePath } from "next/cache";
import { criarClienteServidor } from "@/lib/supabase/server";
import { dataSP, formatarDia } from "@/lib/datas";
import type { Resultado } from "@/lib/tipos";
import { registrarSaida, type DadosSaida } from "../veiculos/actions";

async function usuarioAtual() {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  return {
    supabase,
    usuarioId: data?.claims?.sub as string | undefined,
    email: (data?.claims?.email as string | undefined) ?? "usuário",
  };
}

function atualizarTelas() {
  revalidatePath("/programacoes");
  revalidatePath("/veiculos", "layout");
}

const DATA = /^\d{4}-\d{2}-\d{2}$/;
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const texto = (v: string) => v.trim() || null;
const quando = (data: string, hora: string | null) => `${formatarDia(data)}${hora ? ` às ${hora.slice(0, 5)}` : ""}`;

// Acrescenta uma linha ao histórico do agendamento: "28/11/2026 · fulano: texto".
async function anotar(
  supabase: Awaited<ReturnType<typeof criarClienteServidor>>,
  id: string,
  email: string,
  linha: string,
): Promise<string> {
  const { data } = await supabase.from("agendamentos").select("historico").eq("id", id).maybeSingle();
  return [data?.historico, `${formatarDia(dataSP())} · ${email}: ${linha}`].filter(Boolean).join("\n");
}

export type DadosAgendamento = {
  estadiaId: string;
  data: string;
  hora: string; // "" = sem hora marcada
  retira: string;
  preparo: boolean;
  observacoes: string;
};

export async function criarAgendamento(dados: DadosAgendamento): Promise<Resultado> {
  if (!(await podeUsarAlguma(["programacoes"]))) return { ok: false, erro: "Sem permissão para esta ação." };
  if (!dados.estadiaId) return { ok: false, erro: "Escolha o veículo." };
  if (!DATA.test(dados.data)) return { ok: false, erro: "Data inválida." };
  if (dados.hora && !HORA.test(dados.hora)) return { ok: false, erro: "Hora inválida." };
  if (dados.data < dataSP()) return { ok: false, erro: "A data não pode ser no passado." };

  const { supabase, usuarioId } = await usuarioAtual();
  if (!usuarioId) return { ok: false, erro: "Sessão expirada. Entre novamente." };

  const { error } = await supabase.from("agendamentos").insert({
    estadia_id: dados.estadiaId,
    data: dados.data,
    hora: dados.hora || null,
    retira: texto(dados.retira.toUpperCase()),
    preparo: dados.preparo,
    observacoes: texto(dados.observacoes),
  });
  if (error) {
    if (error.code === "23505") return { ok: false, erro: "Este carro já tem uma retirada agendada. Reagende a existente." };
    return { ok: false, erro: "Não foi possível agendar. O script do banco das Programações foi rodado?" };
  }
  atualizarTelas();
  return { ok: true, dados: undefined };
}

// Carro retirado: registra a saída do pátio (a saída marca o agendamento como "retirado").
export async function confirmarRetirada(id: string, dados: DadosSaida): Promise<Resultado> {
  if (!(await podeUsarAlguma(["programacoes"]))) return { ok: false, erro: "Sem permissão para esta ação." };
  const { supabase } = await usuarioAtual();
  const { data: ag } = await supabase
    .from("agendamentos")
    .select("estadia_id, situacao, estadias(veiculos(placa))")
    .eq("id", id)
    .maybeSingle();
  if (!ag || !["agendado", "nao_retirado"].includes(ag.situacao as string)) {
    return { ok: false, erro: "Este agendamento não está mais em aberto." };
  }
  const placa = (ag.estadias as unknown as { veiculos: { placa: string } | null } | null)?.veiculos?.placa ?? "";
  const r = await registrarSaida(ag.estadia_id as string, placa, dados);
  if (!r.ok) return r;
  atualizarTelas();
  return { ok: true, dados: undefined };
}

export async function naoRetirou(id: string, motivo: string): Promise<Resultado> {
  if (!(await podeUsarAlguma(["programacoes"]))) return { ok: false, erro: "Sem permissão para esta ação." };
  const { supabase, usuarioId, email } = await usuarioAtual();
  if (!usuarioId) return { ok: false, erro: "Sessão expirada. Entre novamente." };
  const historico = await anotar(supabase, id, email, `não retirou${motivo.trim() ? ` (${motivo.trim()})` : ""}`);
  const { data, error } = await supabase
    .from("agendamentos")
    .update({ situacao: "nao_retirado", historico })
    .eq("id", id)
    .eq("situacao", "agendado")
    .select("id")
    .maybeSingle();
  if (error || !data) return { ok: false, erro: "Não foi possível atualizar o agendamento." };
  atualizarTelas();
  return { ok: true, dados: undefined };
}

export async function reagendar(id: string, novaData: string, novaHora: string, motivo: string): Promise<Resultado> {
  if (!(await podeUsarAlguma(["programacoes"]))) return { ok: false, erro: "Sem permissão para esta ação." };
  if (!DATA.test(novaData)) return { ok: false, erro: "Data inválida." };
  if (novaHora && !HORA.test(novaHora)) return { ok: false, erro: "Hora inválida." };
  if (novaData < dataSP()) return { ok: false, erro: "A nova data não pode ser no passado." };
  if (!motivo.trim()) return { ok: false, erro: "Informe o motivo." };

  const { supabase, usuarioId, email } = await usuarioAtual();
  if (!usuarioId) return { ok: false, erro: "Sessão expirada. Entre novamente." };
  const { data: atual } = await supabase.from("agendamentos").select("data, hora").eq("id", id).maybeSingle();
  if (!atual) return { ok: false, erro: "Agendamento não encontrado." };

  const historico = await anotar(
    supabase,
    id,
    email,
    `reagendado de ${quando(atual.data as string, atual.hora as string | null)} para ${quando(novaData, novaHora || null)} (${motivo.trim()})`,
  );
  const { data, error } = await supabase
    .from("agendamentos")
    .update({ data: novaData, hora: novaHora || null, situacao: "agendado", historico })
    .eq("id", id)
    .in("situacao", ["agendado", "nao_retirado"])
    .select("id")
    .maybeSingle();
  if (error || !data) return { ok: false, erro: "Não foi possível reagendar." };
  atualizarTelas();
  return { ok: true, dados: undefined };
}

// Troca o carro (placa) do agendamento, mantendo data, hora e quem retira.
export async function trocarVeiculo(id: string, novaEstadiaId: string, motivo: string): Promise<Resultado> {
  if (!(await podeUsarAlguma(["programacoes"]))) return { ok: false, erro: "Sem permissão para esta ação." };
  if (!novaEstadiaId) return { ok: false, erro: "Escolha o novo veículo." };
  if (!motivo.trim()) return { ok: false, erro: "Informe o motivo." };

  const { supabase, usuarioId, email } = await usuarioAtual();
  if (!usuarioId) return { ok: false, erro: "Sessão expirada. Entre novamente." };

  const [{ data: atual }, { data: nova }] = await Promise.all([
    supabase.from("agendamentos").select("estadias(veiculos(placa))").eq("id", id).maybeSingle(),
    supabase.from("estadias").select("situacao, veiculos(placa)").eq("id", novaEstadiaId).maybeSingle(),
  ]);
  if (!nova || nova.situacao !== "no_patio") return { ok: false, erro: "O novo veículo precisa estar no pátio." };
  const placaAntiga = (atual?.estadias as unknown as { veiculos: { placa: string } | null } | null)?.veiculos?.placa ?? "?";
  const placaNova = (nova.veiculos as unknown as { placa: string } | null)?.placa ?? "?";

  const historico = await anotar(supabase, id, email, `placa trocada de ${placaAntiga} para ${placaNova} (${motivo.trim()})`);
  const { data, error } = await supabase
    .from("agendamentos")
    .update({ estadia_id: novaEstadiaId, historico, preparo_feito_em: null, preparo_feito_por: null })
    .eq("id", id)
    .in("situacao", ["agendado", "nao_retirado"])
    .select("id")
    .maybeSingle();
  if (error?.code === "23505") return { ok: false, erro: `${placaNova} já tem outra retirada agendada.` };
  if (error || !data) return { ok: false, erro: "Não foi possível trocar o veículo." };
  atualizarTelas();
  return { ok: true, dados: undefined };
}

export async function cancelarAgendamento(id: string, motivo: string): Promise<Resultado> {
  if (!(await podeUsarAlguma(["programacoes"]))) return { ok: false, erro: "Sem permissão para esta ação." };
  if (!motivo.trim()) return { ok: false, erro: "Informe o motivo do cancelamento." };
  const { supabase, usuarioId, email } = await usuarioAtual();
  if (!usuarioId) return { ok: false, erro: "Sessão expirada. Entre novamente." };
  const historico = await anotar(supabase, id, email, `cancelado (${motivo.trim()})`);
  const { data, error } = await supabase
    .from("agendamentos")
    .update({ situacao: "cancelado", historico })
    .eq("id", id)
    .in("situacao", ["agendado", "nao_retirado"])
    .select("id")
    .maybeSingle();
  if (error || !data) return { ok: false, erro: "Não foi possível cancelar." };
  atualizarTelas();
  return { ok: true, dados: undefined };
}

export async function marcarPreparo(id: string, feito: boolean): Promise<Resultado> {
  if (!(await podeUsarAlguma(["programacoes"]))) return { ok: false, erro: "Sem permissão para esta ação." };
  const { supabase, usuarioId } = await usuarioAtual();
  if (!usuarioId) return { ok: false, erro: "Sessão expirada. Entre novamente." };
  const { error } = await supabase
    .from("agendamentos")
    .update(feito ? { preparo_feito_em: new Date().toISOString(), preparo_feito_por: usuarioId } : { preparo_feito_em: null, preparo_feito_por: null })
    .eq("id", id);
  if (error) return { ok: false, erro: "Não foi possível atualizar o preparo." };
  atualizarTelas();
  return { ok: true, dados: undefined };
}
