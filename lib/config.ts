import "server-only";
import { cache } from "react";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { Servicos0km } from "@/lib/diarias";

// Parâmetros editáveis em Configurações (tabela "configuracoes": chave → valor).
export const CONFIG_PADRAO = {
  carencia: 3, // Seminovos: dias grátis no começo de cada estadia
  alertaDias: 30, // "há mais de X dias" no pátio
  // 0 KM (medição do cliente)
  km0Carencia: 3, // diárias de carência, só no mês da entrada
  km0Diaria: 8, // valor sugerido na aprovação de um 0 KM
  km0Checklist: 35,
  km0Lavagem: 50,
  km0Combustivel: 35,
  km0Abastecimento: 9.75,
  km0Movimentacao: 11.25,
};
export type Config = typeof CONFIG_PADRAO;
export type CampoConfig = keyof Config;
export const CAMPOS = Object.keys(CONFIG_PADRAO) as CampoConfig[];

export const CHAVES: Record<CampoConfig, string> = {
  carencia: "carencia_dias",
  alertaDias: "alerta_dias_patio",
  km0Carencia: "zerokm_carencia",
  km0Diaria: "zerokm_diaria",
  km0Checklist: "zerokm_checklist",
  km0Lavagem: "zerokm_lavagem",
  km0Combustivel: "zerokm_combustivel",
  km0Abastecimento: "zerokm_abastecimento",
  km0Movimentacao: "zerokm_movimentacao",
};

// "dinheiro" aceita centavos; os demais são números inteiros.
export const LIMITES: Record<CampoConfig, { min: number; max: number; dinheiro?: boolean }> = {
  carencia: { min: 0, max: 30 },
  alertaDias: { min: 1, max: 365 },
  km0Carencia: { min: 0, max: 30 },
  km0Diaria: { min: 0, max: 10000, dinheiro: true },
  km0Checklist: { min: 0, max: 10000, dinheiro: true },
  km0Lavagem: { min: 0, max: 10000, dinheiro: true },
  km0Combustivel: { min: 0, max: 10000, dinheiro: true },
  km0Abastecimento: { min: 0, max: 10000, dinheiro: true },
  km0Movimentacao: { min: 0, max: 10000, dinheiro: true },
};

export function valorValido(campo: CampoConfig, v: unknown): v is number {
  const { min, max, dinheiro } = LIMITES[campo];
  if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max) return false;
  return dinheiro ? Math.abs(v * 100 - Math.round(v * 100)) < 1e-6 : Number.isInteger(v);
}

export const lerConfig = cache(async (): Promise<Config> => {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.from("configuracoes").select("chave, valor").in("chave", Object.values(CHAVES));
  const config = { ...CONFIG_PADRAO };
  for (const campo of CAMPOS) {
    const salvo = data?.find((c) => c.chave === CHAVES[campo]);
    const n = Number(salvo?.valor);
    if (salvo && valorValido(campo, n)) config[campo] = n;
  }
  return config;
});

export function servicos0km(c: Config): Servicos0km {
  return {
    checklist: c.km0Checklist,
    lavagem: c.km0Lavagem,
    combustivel: c.km0Combustivel,
    abastecimento: c.km0Abastecimento,
    movimentacao: c.km0Movimentacao,
  };
}
