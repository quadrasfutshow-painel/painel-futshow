import "server-only";
import { cache } from "react";
import { criarClienteServidor } from "@/lib/supabase/server";
import { lerConfigFiscal, type ConfigFiscal } from "@/lib/fiscal";

export type CodigoServico = { codigo: string; descricao: string; ativo: boolean };

export const lerFiscal = cache(async (): Promise<ConfigFiscal> => {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.from("configuracoes").select("valor").eq("chave", "fiscal").maybeSingle();
  return lerConfigFiscal(data?.valor);
});

export const listarCodigos = cache(async (): Promise<CodigoServico[]> => {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.from("codigos_servico").select("codigo, descricao, ativo").order("codigo");
  return (data ?? []) as CodigoServico[];
});
