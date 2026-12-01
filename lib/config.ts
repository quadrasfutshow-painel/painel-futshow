import "server-only";
import { cache } from "react";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { Servicos } from "@/lib/diarias";
import type { Categoria } from "@/lib/tipos";

// Parâmetros editáveis em Configurações (tabela "configuracoes": chave → valor).
export const CONFIG_PADRAO = {
  alertaDias: 30, // "há mais de X dias" no pátio
  // Seminovos (medição do cliente)
  carencia: 3, // diárias de carência no começo de cada passagem (atravessa a virada do mês)
  semiDiaria: 10, // valor sugerido na aprovação de um Seminovo
  semiChecklistEntrada: 35,
  semiRecebimento: 17.75, // recebimento/devolução: uma vez, quando o carro chega
  semiChecklistSaida: 35,
  semiMovimentacao: 11.25, // manobra no dia da saída
  // 0 KM (medição do cliente)
  km0Carencia: 3, // diárias de carência no começo de cada passagem (atravessa a virada do mês)
  km0Diaria: 8, // valor sugerido na aprovação de um 0 KM
  km0Checklist: 35,
  km0Lavagem: 50,
  km0Combustivel: 35,
  km0Abastecimento: 9.75,
  km0Movimentacao: 11.25,
  // Oficina
  oficinaAliquota: 11, // % de imposto da nota fiscal descontado no relatório da oficina
};
export type Config = typeof CONFIG_PADRAO;
export type CampoConfig = keyof Config;
export const CAMPOS = Object.keys(CONFIG_PADRAO) as CampoConfig[];

export const CHAVES: Record<CampoConfig, string> = {
  carencia: "carencia_dias",
  alertaDias: "alerta_dias_patio",
  semiDiaria: "seminovo_diaria",
  semiChecklistEntrada: "seminovo_checklist_entrada",
  semiRecebimento: "seminovo_recebimento",
  semiChecklistSaida: "seminovo_checklist_saida",
  semiMovimentacao: "seminovo_movimentacao",
  km0Carencia: "zerokm_carencia",
  km0Diaria: "zerokm_diaria",
  km0Checklist: "zerokm_checklist",
  km0Lavagem: "zerokm_lavagem",
  km0Combustivel: "zerokm_combustivel",
  km0Abastecimento: "zerokm_abastecimento",
  km0Movimentacao: "zerokm_movimentacao",
  oficinaAliquota: "oficina_aliquota_nf",
};

// "dinheiro" aceita centavos; os demais são números inteiros.
export const LIMITES: Record<CampoConfig, { min: number; max: number; dinheiro?: boolean }> = {
  carencia: { min: 0, max: 30 },
  alertaDias: { min: 1, max: 365 },
  semiDiaria: { min: 0, max: 10000, dinheiro: true },
  semiChecklistEntrada: { min: 0, max: 10000, dinheiro: true },
  semiRecebimento: { min: 0, max: 10000, dinheiro: true },
  semiChecklistSaida: { min: 0, max: 10000, dinheiro: true },
  semiMovimentacao: { min: 0, max: 10000, dinheiro: true },
  km0Carencia: { min: 0, max: 30 },
  km0Diaria: { min: 0, max: 10000, dinheiro: true },
  km0Checklist: { min: 0, max: 10000, dinheiro: true },
  km0Lavagem: { min: 0, max: 10000, dinheiro: true },
  km0Combustivel: { min: 0, max: 10000, dinheiro: true },
  km0Abastecimento: { min: 0, max: 10000, dinheiro: true },
  km0Movimentacao: { min: 0, max: 10000, dinheiro: true },
  oficinaAliquota: { min: 0, max: 100, dinheiro: true },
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

/** Serviços de cada categoria, com os nomes das colunas da medição do cliente. */
export type RegrasCategoria = { carencia: number; entrada?: Servicos; saida?: Servicos };

export function regrasDaCategoria(c: Config, categoria: Categoria): RegrasCategoria {
  if (categoria === "0KM") {
    return {
      carencia: c.km0Carencia,
      saida: {
        checklist: c.km0Checklist,
        lavagem: c.km0Lavagem,
        combustivel: c.km0Combustivel,
        abastecimento: c.km0Abastecimento,
        movimentacao: c.km0Movimentacao,
      },
    };
  }
  return {
    carencia: c.carencia,
    entrada: { checklistEntrada: c.semiChecklistEntrada, recebimento: c.semiRecebimento },
    saida: { checklistSaida: c.semiChecklistSaida, movimentacao: c.semiMovimentacao },
  };
}

export function diariaSugerida(c: Config, categoria: Categoria): number {
  return categoria === "0KM" ? c.km0Diaria : c.semiDiaria;
}
