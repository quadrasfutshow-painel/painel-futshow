"use server";

import { revalidatePath } from "next/cache";
import { acessoAtual, podeUsarAlguma } from "@/lib/acesso";
import { carregarOrcamento } from "@/lib/orcamento";
import { lerFiscal } from "@/lib/fiscal-servidor";
import { dataSP } from "@/lib/datas";
import { SERIE_TESTE } from "@/lib/nfse";
import { testarEnvio, type ResultadoTeste } from "@/lib/nfse-servidor";
import { criarClienteServidor } from "@/lib/supabase/server";
import {
  PESSOA_VAZIA,
  documentoValido,
  faltasPessoa,
  formatoDoCliente,
  montarDiscriminacao,
  soNumeros,
  type Pessoa,
} from "@/lib/fiscal";
import type { Resultado } from "@/lib/tipos";

// Limpa e valida o que veio do formulário. Campos em branco são permitidos (a prévia avisa o que falta),
// mas o que foi digitado precisa estar certo.
function limparPessoa(p: Pessoa, quem: string): Pessoa | string {
  const t = (v: string, max: number) => String(v ?? "").trim().slice(0, max);
  const limpa: Pessoa = {
    ...PESSOA_VAZIA,
    documento: soNumeros(p.documento).slice(0, 14),
    razao: t(p.razao, 150).toUpperCase(),
    email: t(p.email, 120).toLowerCase(),
    cep: soNumeros(p.cep).slice(0, 8),
    logradouro: t(p.logradouro, 120).toUpperCase(),
    numero: t(p.numero, 20).toUpperCase(),
    complemento: t(p.complemento, 60).toUpperCase(),
    bairro: t(p.bairro, 60).toUpperCase(),
    cidade: t(p.cidade, 60).toUpperCase(),
    uf: t(p.uf, 2).toUpperCase(),
    ibge: /^\d{7}$/.test(p.ibge ?? "") ? p.ibge : "",
  };
  if (limpa.documento && !documentoValido(limpa.documento)) return `${quem}: CPF/CNPJ inválido.`;
  if (limpa.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(limpa.email)) return `${quem}: e-mail inválido.`;
  if (limpa.cep && limpa.cep.length !== 8) return `${quem}: CEP deve ter 8 números.`;
  if (limpa.uf && !/^[A-Z]{2}$/.test(limpa.uf)) return `${quem}: UF com 2 letras (ex.: SP).`;
  return limpa;
}

const vazia = (p: Pessoa) => Object.values(p).every((v) => !v);

export async function salvarDadosNota(
  id: string,
  dados: { codigoServico: string; tomador: Pessoa; destinatario: Pessoa | null },
): Promise<Resultado> {
  if (!(await podeUsarAlguma(["orcamentos", "oficina"]))) return { ok: false, erro: "Sem permissão para esta ação." };

  const tomador = limparPessoa(dados.tomador, "Tomador");
  if (typeof tomador === "string") return { ok: false, erro: tomador };
  let destinatario: Pessoa | null = null;
  if (dados.destinatario) {
    const d = limparPessoa(dados.destinatario, "Destinatário");
    if (typeof d === "string") return { ok: false, erro: d };
    destinatario = vazia(d) ? null : d;
  }

  const supabase = await criarClienteServidor();
  if (dados.codigoServico) {
    const { data: cod } = await supabase.from("codigos_servico").select("codigo").eq("codigo", dados.codigoServico).maybeSingle();
    if (!cod) return { ok: false, erro: "Código de serviço não encontrado." };
  }

  const { data, error } = await supabase
    .from("orcamentos")
    .update({
      codigo_servico: dados.codigoServico || null,
      tomador: vazia(tomador) ? null : tomador,
      destinatario,
    })
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) return { ok: false, erro: "Não foi possível salvar. Tente novamente." };
  if (!data) return { ok: false, erro: "Orçamento não encontrado." };

  revalidatePath(`/orcamentos/${id}`);
  revalidatePath(`/orcamentos/${id}/nota`);
  return { ok: true, dados: undefined };
}

export type RespostaTeste = ResultadoTeste;

// Envia a nota para a operação de TESTE da Prefeitura (confere tudo e não gera nota). Só administrador.
export async function testarNota(id: string): Promise<RespostaTeste> {
  const acesso = await acessoAtual();
  if (!acesso?.admin || acesso.trocarSenha) return { ok: false, erro: "Só o administrador pode testar a emissão." };

  const [o, fiscal] = await Promise.all([carregarOrcamento(id), lerFiscal()]);
  if (!o) return { ok: false, erro: "Orçamento não encontrado." };
  const faltas = [
    ...(o.codigoServico ? [] : ["Código do serviço"]),
    ...faltasPessoa(o.tomador, "Tomador"),
    ...(o.destinatario ? faltasPessoa(o.destinatario, "Destinatário") : []),
    ...(o.destinatario && !o.destinatario.ibge ? ["Destinatário: clique em Buscar no CEP"] : []),
    ...(fiscal.prestadorInscricaoMunicipal ? [] : ["Inscrição municipal (CCM)"]),
    ...(o.total > 0 ? [] : ["Valor"]),
  ];
  if (faltas.length > 0 || !o.tomador || !o.codigoServico) return { ok: false, erro: `Falta preencher: ${faltas.join("; ")}.` };

  return testarEnvio(
    [
      {
        serie: SERIE_TESTE,
        numero: o.numero,
        data: dataSP(),
        valor: o.total,
        codigoServico: o.codigoServico,
        discriminacao: montarDiscriminacao(o, fiscal, formatoDoCliente(o.cliente)),
        tomador: o.tomador,
        destinatario: o.destinatario,
      },
    ],
    fiscal,
  );
}
