"use server";

import { revalidatePath } from "next/cache";
import { podeUsarAlguma } from "@/lib/acesso";
import { criarClienteServidor } from "@/lib/supabase/server";
import { CAMPOS, CHAVES, LIMITES, lerConfig, valorValido, type Config } from "@/lib/config";
import type { Resultado } from "@/lib/tipos";

export async function salvarConfig(novo: Config): Promise<Resultado> {
  if (!(await podeUsarAlguma(["configuracoes"]))) return { ok: false, erro: "Sem permissão para esta ação." };

  for (const campo of CAMPOS) {
    if (!valorValido(campo, novo[campo])) {
      const { min, max, dinheiro } = LIMITES[campo];
      return {
        ok: false,
        erro: dinheiro
          ? "Valor inválido: use um valor em reais, com no máximo 2 casas decimais."
          : `Valor inválido: use um número inteiro de ${min} a ${max}.`,
      };
    }
  }

  // Grava só o que mudou (assim o histórico mostra apenas mudanças reais).
  const atual = await lerConfig();
  const agora = new Date().toISOString();
  const linhas = CAMPOS.filter((campo) => novo[campo] !== atual[campo]).map((campo) => ({
    chave: CHAVES[campo],
    valor: novo[campo],
    atualizado_em: agora,
  }));
  if (linhas.length === 0) return { ok: true, dados: undefined };

  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("configuracoes").upsert(linhas);
  if (error) return { ok: false, erro: "Não foi possível salvar. Tente novamente." };

  revalidatePath("/", "layout");
  return { ok: true, dados: undefined };
}
