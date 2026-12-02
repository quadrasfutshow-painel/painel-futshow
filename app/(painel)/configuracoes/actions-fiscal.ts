"use server";

import { revalidatePath } from "next/cache";
import { podeUsarAlguma } from "@/lib/acesso";
import { criarClienteServidor } from "@/lib/supabase/server";
import { FISCAL_PADRAO, documentoValido, soNumeros, type ConfigFiscal } from "@/lib/fiscal";
import type { Resultado } from "@/lib/tipos";

const aliquotaValida = (n: unknown) =>
  typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 100 && Math.abs(n * 100 - Math.round(n * 100)) < 1e-6;

export async function salvarFiscal(c: ConfigFiscal): Promise<Resultado> {
  if (!(await podeUsarAlguma(["configuracoes"]))) return { ok: false, erro: "Sem permissão para esta ação." };
  if (!documentoValido(c.prestadorDocumento)) return { ok: false, erro: "CNPJ do prestador inválido." };
  if (!c.prestadorRazao.trim()) return { ok: false, erro: "Informe a razão social do prestador." };
  for (const [nome, v] of [["ISS", c.issAliquota], ["IBS", c.ibsAliquota], ["CBS", c.cbsAliquota]] as const) {
    if (!aliquotaValida(v)) return { ok: false, erro: `Alíquota de ${nome} inválida (0 a 100, até 2 casas).` };
  }
  if (!/^\d{9}$/.test(c.nbs)) return { ok: false, erro: "NBS deve ter 9 números." };
  if (!/^\d{6}$/.test(c.classificacaoTributaria)) return { ok: false, erro: "Classificação tributária deve ter 6 números." };
  if (!/^\d{6}$/.test(c.indicadorOperacao)) return { ok: false, erro: "Indicador de operação deve ter 6 números." };

  const valor: ConfigFiscal = {
    ...FISCAL_PADRAO,
    prestadorDocumento: soNumeros(c.prestadorDocumento),
    prestadorRazao: c.prestadorRazao.trim().toUpperCase().slice(0, 150),
    prestadorInscricaoMunicipal: soNumeros(c.prestadorInscricaoMunicipal).slice(0, 12),
    issAliquota: c.issAliquota,
    ibsAliquota: c.ibsAliquota,
    cbsAliquota: c.cbsAliquota,
    nbs: c.nbs,
    classificacaoTributaria: c.classificacaoTributaria,
    indicadorOperacao: c.indicadorOperacao,
    textoFinal: c.textoFinal.trim().slice(0, 1000),
  };

  const supabase = await criarClienteServidor();
  const { error } = await supabase
    .from("configuracoes")
    .upsert({ chave: "fiscal", valor, atualizado_em: new Date().toISOString() });
  if (error) return { ok: false, erro: "Não foi possível salvar. Tente novamente." };
  revalidatePath("/", "layout");
  return { ok: true, dados: undefined };
}

export async function salvarCodigo(codigo: string, descricao: string): Promise<Resultado> {
  if (!(await podeUsarAlguma(["configuracoes"]))) return { ok: false, erro: "Sem permissão para esta ação." };
  const cod = soNumeros(codigo);
  if (!/^\d{5}$/.test(cod)) return { ok: false, erro: "O código do serviço tem 5 números (ex.: 07471)." };
  const desc = descricao.trim();
  if (!desc) return { ok: false, erro: "Descreva o serviço." };

  const supabase = await criarClienteServidor();
  const { error } = await supabase
    .from("codigos_servico")
    .upsert({ codigo: cod, descricao: desc.slice(0, 200), ativo: true });
  if (error) return { ok: false, erro: "Não foi possível salvar o código. Tente novamente." };
  revalidatePath("/", "layout");
  return { ok: true, dados: undefined };
}

// Códigos não são apagados (podem estar em orçamentos antigos): só deixam de aparecer na lista.
export async function ativarCodigo(codigo: string, ativo: boolean): Promise<Resultado> {
  if (!(await podeUsarAlguma(["configuracoes"]))) return { ok: false, erro: "Sem permissão para esta ação." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("codigos_servico").update({ ativo }).eq("codigo", codigo);
  if (error) return { ok: false, erro: "Não foi possível salvar. Tente novamente." };
  revalidatePath("/", "layout");
  return { ok: true, dados: undefined };
}
