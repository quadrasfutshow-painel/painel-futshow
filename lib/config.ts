import "server-only";
import { cache } from "react";
import { criarClienteServidor } from "@/lib/supabase/server";

// Parâmetros editáveis em Configurações (tabela "configuracoes": chave → valor).
export const CONFIG_PADRAO = {
  carencia: 3, // dias grátis no começo de cada estadia
  alertaDias: 30, // "há mais de X dias" no pátio
};
export type Config = typeof CONFIG_PADRAO;

export const CHAVES = { carencia: "carencia_dias", alertaDias: "alerta_dias_patio" } as const;

export const LIMITES = {
  carencia: { min: 0, max: 30 },
  alertaDias: { min: 1, max: 365 },
};

export const lerConfig = cache(async (): Promise<Config> => {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.from("configuracoes").select("chave, valor").in("chave", Object.values(CHAVES));
  const valor = (chave: string, padrao: number) => {
    const n = Number(data?.find((c) => c.chave === chave)?.valor);
    return Number.isInteger(n) && n >= 0 ? n : padrao;
  };
  return {
    carencia: valor(CHAVES.carencia, CONFIG_PADRAO.carencia),
    alertaDias: valor(CHAVES.alertaDias, CONFIG_PADRAO.alertaDias),
  };
});
