"use server";

import { revalidatePath } from "next/cache";
import { acessoAtual, podeUsarAlguma } from "@/lib/acesso";
import { carregarOrcamento, type OrcamentoCompleto } from "@/lib/orcamento";
import { lerFiscal } from "@/lib/fiscal-servidor";
import { dataSP } from "@/lib/datas";
import { SERIE_TESTE, type Evento, type NfseDevolvida } from "@/lib/nfse";
import {
  SERIE_PAINEL,
  cancelarNfse,
  conectar,
  consultarRps,
  diagnosticarEnvio,
  emissaoLigada,
  enviarRps,
  testarEnvio,
  type ResultadoTeste,
} from "@/lib/nfse-servidor";
import { criarClienteServidor } from "@/lib/supabase/server";
import {
  PESSOA_VAZIA,
  documentoValido,
  faltasPessoa,
  formatoDoCliente,
  montarDiscriminacao,
  soNumeros,
  type ConfigFiscal,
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

/** O que falta para a nota poder ir para a Prefeitura (teste ou emissão). */
function faltasDaNota(o: OrcamentoCompleto, fiscal: ConfigFiscal): string[] {
  return [
    ...(o.codigoServico ? [] : ["Código do serviço"]),
    ...faltasPessoa(o.tomador, "Tomador"),
    ...(o.destinatario ? faltasPessoa(o.destinatario, "Destinatário") : []),
    ...(o.destinatario && !o.destinatario.ibge ? ["Destinatário: clique em Buscar no CEP"] : []),
    ...(fiscal.prestadorInscricaoMunicipal ? [] : ["Inscrição municipal (CCM)"]),
    ...(o.total > 0 ? [] : ["Valor"]),
  ];
}

/** Dados do RPS (sem a série e o número, que dependem de onde vai). */
function dadosDoRps(o: OrcamentoCompleto, fiscal: ConfigFiscal) {
  return {
    data: dataSP(),
    valor: o.total,
    codigoServico: o.codigoServico ?? "",
    discriminacao: montarDiscriminacao(o, fiscal, formatoDoCliente(o.cliente)),
    tomador: o.tomador as Pessoa,
    destinatario: o.destinatario,
  };
}

async function soAdministrador() {
  const acesso = await acessoAtual();
  return acesso?.admin && !acesso.trocarSenha ? acesso : null;
}

// Envia a nota para a operação de TESTE da Prefeitura (confere tudo e não gera nota). Só administrador.
export async function testarNota(id: string): Promise<RespostaTeste> {
  if (!(await soAdministrador())) return { ok: false, erro: "Só o administrador pode testar a emissão." };

  const [o, fiscal] = await Promise.all([carregarOrcamento(id), lerFiscal()]);
  if (!o) return { ok: false, erro: "Orçamento não encontrado." };
  const faltas = faltasDaNota(o, fiscal);
  if (faltas.length > 0) return { ok: false, erro: `Falta preencher: ${faltas.join("; ")}.` };

  return testarEnvio([{ serie: SERIE_TESTE, numero: o.numero, ...dadosDoRps(o, fiscal) }], fiscal);
}

export type RespostaDiagnostico = Awaited<ReturnType<typeof diagnosticarEnvio>>;

// Diagnóstico do erro 1999 (14/12/2026): testa várias versões da mesma nota na operação de TESTE. Não gera nota.
export async function diagnosticarNota(id: string): Promise<RespostaDiagnostico> {
  if (!(await soAdministrador())) return { ok: false, erro: "Só o administrador pode testar a emissão." };

  const [o, fiscal] = await Promise.all([carregarOrcamento(id), lerFiscal()]);
  if (!o) return { ok: false, erro: "Orçamento não encontrado." };
  const faltas = faltasDaNota(o, fiscal);
  if (faltas.length > 0) return { ok: false, erro: `Falta preencher: ${faltas.join("; ")}.` };

  return diagnosticarEnvio({ serie: SERIE_TESTE, numero: o.numero, ...dadosDoRps(o, fiscal) }, fiscal);
}

// ---------------------------------------------------------------------------------------------
// Emissão DE VERDADE. Só administrador e só com a chave NFSE_EMISSAO = ligada no Vercel.
// Cada envio fica registrado em notas_servico ANTES de sair, com um número de RPS que nunca se repete.
// ---------------------------------------------------------------------------------------------

export type RespostaNota = { ok: true; mensagem: string; avisos: Evento[] } | { ok: false; erro: string; eventos?: Evento[] };

const avisoDe = (descricao: string): Evento[] => [{ codigo: "", descricao }];

function atualizarTelas(id: string) {
  revalidatePath(`/orcamentos/${id}`);
  revalidatePath(`/orcamentos/${id}/nota`);
  revalidatePath("/orcamentos");
}

type Banco = Awaited<ReturnType<typeof criarClienteServidor>>;

/** Grava a NFS-e devolvida pela Prefeitura e anota o número no orçamento (campo "Nota fiscal"). */
async function registrarEmitida(supabase: Banco, linhaId: string, orcamentoId: string, nfse: NfseDevolvida, avisos: Evento[]) {
  const { error } = await supabase
    .from("notas_servico")
    .update({
      situacao: "emitida",
      numero_nfe: nfse.numero,
      codigo_verificacao: nfse.codigoVerificacao || null,
      mensagens: avisos,
      emitida_em: new Date().toISOString(),
    })
    .eq("id", linhaId);
  if (error) console.error("NFS-e: nota emitida, mas não foi gravada:", error.code);
  await supabase.from("orcamentos").update({ nota_fiscal: String(nfse.numero) }).eq("id", orcamentoId);
  return !error;
}

async function notaAtiva(supabase: Banco, orcamentoId: string) {
  const { data } = await supabase
    .from("notas_servico")
    .select("id, serie, numero_rps, situacao, numero_nfe")
    .eq("orcamento_id", orcamentoId)
    .in("situacao", ["enviando", "emitida"])
    .maybeSingle();
  return data as { id: string; serie: string; numero_rps: number; situacao: "enviando" | "emitida"; numero_nfe: number | null } | null;
}

export async function emitirNota(id: string): Promise<RespostaNota> {
  if (!(await soAdministrador())) return { ok: false, erro: "Só o administrador pode emitir a nota." };
  if (!emissaoLigada()) return { ok: false, erro: "A emissão automática ainda está desligada." };

  const [o, fiscal] = await Promise.all([carregarOrcamento(id), lerFiscal()]);
  if (!o) return { ok: false, erro: "Orçamento não encontrado." };
  if (o.situacao === "cancelado") return { ok: false, erro: "Orçamento cancelado não pode ter nota." };
  const faltas = faltasDaNota(o, fiscal);
  if (faltas.length > 0) return { ok: false, erro: `Falta preencher: ${faltas.join("; ")}.` };

  const supabase = await criarClienteServidor();
  const ativa = await notaAtiva(supabase, id);
  if (ativa?.situacao === "emitida") return { ok: false, erro: `Este orçamento já tem a nota ${ativa.numero_nfe}.` };
  if (ativa) return { ok: false, erro: "Já existe um envio sem confirmação. Clique em “Conferir na Prefeitura”." };
  if (o.notaFiscal?.trim()) {
    return {
      ok: false,
      erro: `Este orçamento já tem a nota ${o.notaFiscal.trim()} anotada (talvez emitida pelo site). Para não emitir duas vezes, o painel não envia. Se o número estiver errado, apague-o no orçamento primeiro.`,
    };
  }

  // Confere certificado e serviço ANTES de gastar um número de RPS.
  const cx = await conectar("EnvioRPS", fiscal);
  if (!cx.ok) return { ok: false, erro: cx.erro };

  const base = { serie: SERIE_PAINEL, ...dadosDoRps(o, fiscal) };
  const { data: linha, error } = await supabase
    .from("notas_servico")
    .insert({ orcamento_id: id, serie: base.serie, data_emissao: base.data, valor: base.valor, dados: base })
    .select("id, numero_rps")
    .single();
  if (error || !linha) {
    return { ok: false, erro: error?.code === "23505" ? "Já existe um envio para este orçamento." : "Não foi possível registrar o envio. Nada foi enviado." };
  }

  const r = await enviarRps(cx.conexao, { ...base, numero: Number(linha.numero_rps) }, fiscal);
  atualizarTelas(id);

  if (!r.ok) {
    if (r.semResposta) {
      await supabase.from("notas_servico").update({ mensagens: avisoDe(r.erro) }).eq("id", linha.id);
      return { ok: false, erro: "Não deu para confirmar se a nota foi emitida. Clique em “Conferir na Prefeitura” antes de tentar de novo." };
    }
    await supabase.from("notas_servico").update({ situacao: "recusada", mensagens: avisoDe(r.erro) }).eq("id", linha.id);
    return { ok: false, erro: r.erro };
  }

  const { sucesso, erros, alertas, nfse } = r.retorno;
  if (sucesso && nfse) {
    const gravou = await registrarEmitida(supabase, linha.id, id, nfse, alertas);
    return {
      ok: true,
      mensagem: gravou
        ? `Nota ${nfse.numero} emitida.`
        : `Nota ${nfse.numero} emitida, mas o painel não conseguiu guardar. Clique em “Conferir na Prefeitura”.`,
      avisos: alertas,
    };
  }
  if (!sucesso) {
    await supabase.from("notas_servico").update({ situacao: "recusada", mensagens: [...erros, ...alertas] }).eq("id", linha.id);
    return { ok: false, erro: "A Prefeitura recusou a nota. Nenhuma nota foi gerada.", eventos: [...erros, ...alertas] };
  }
  await supabase.from("notas_servico").update({ mensagens: alertas }).eq("id", linha.id);
  return { ok: false, erro: "A Prefeitura aceitou, mas não mandou o número da nota. Clique em “Conferir na Prefeitura”.", eventos: alertas };
}

// Pergunta à Prefeitura o que aconteceu com o último envio (só lê; serve também com a emissão desligada).
export async function conferirNota(id: string): Promise<RespostaNota> {
  if (!(await soAdministrador())) return { ok: false, erro: "Só o administrador pode conferir a nota." };
  const supabase = await criarClienteServidor();
  const ativa = await notaAtiva(supabase, id);
  if (!ativa) return { ok: false, erro: "Não há envio para conferir." };

  const fiscal = await lerFiscal();
  const r = await consultarRps(ativa.serie, Number(ativa.numero_rps), fiscal);
  if (!r.ok) return { ok: false, erro: r.erro };
  const { sucesso, erros, alertas, nfse } = r.retorno;
  atualizarTelas(id);

  if (nfse?.situacao === "C") {
    await supabase
      .from("notas_servico")
      .update({ situacao: "cancelada", numero_nfe: nfse.numero, codigo_verificacao: nfse.codigoVerificacao || null, cancelada_em: new Date().toISOString() })
      .eq("id", ativa.id);
    await supabase.from("orcamentos").update({ nota_fiscal: null }).eq("id", id).eq("nota_fiscal", String(nfse.numero));
    return { ok: true, mensagem: `A nota ${nfse.numero} consta como CANCELADA na Prefeitura.`, avisos: alertas };
  }
  if (nfse) {
    await registrarEmitida(supabase, ativa.id, id, nfse, alertas);
    return { ok: true, mensagem: `Conferido: a nota ${nfse.numero} foi emitida.`, avisos: alertas };
  }
  if (sucesso && ativa.situacao === "enviando") {
    await supabase
      .from("notas_servico")
      .update({ situacao: "recusada", mensagens: avisoDe("Conferido na Prefeitura: nenhuma nota foi gerada por este envio.") })
      .eq("id", ativa.id);
    return { ok: true, mensagem: "Conferido: nenhuma nota foi gerada. Pode emitir de novo.", avisos: alertas };
  }
  return { ok: false, erro: "A Prefeitura não confirmou. Nada foi mudado no painel.", eventos: [...erros, ...alertas] };
}

export async function cancelarNota(id: string): Promise<RespostaNota> {
  const acesso = await soAdministrador();
  if (!acesso) return { ok: false, erro: "Só o administrador pode cancelar a nota." };
  if (!emissaoLigada()) return { ok: false, erro: "A emissão automática está desligada. Cancele pelo site da Prefeitura." };

  const supabase = await criarClienteServidor();
  const ativa = await notaAtiva(supabase, id);
  if (ativa?.situacao !== "emitida" || !ativa.numero_nfe) return { ok: false, erro: "Não há nota emitida pelo painel para cancelar." };
  const numero = Number(ativa.numero_nfe);

  const fiscal = await lerFiscal();
  const r = await cancelarNfse(numero, fiscal);
  atualizarTelas(id);
  if (!r.ok) {
    return {
      ok: false,
      erro: r.semResposta ? "Não deu para confirmar o cancelamento. Clique em “Conferir na Prefeitura”." : r.erro,
    };
  }
  const { sucesso, erros, alertas } = r.retorno;
  if (!sucesso) return { ok: false, erro: "A Prefeitura não cancelou a nota.", eventos: [...erros, ...alertas] };

  await supabase
    .from("notas_servico")
    .update({ situacao: "cancelada", cancelada_em: new Date().toISOString(), cancelada_por: acesso.id, mensagens: alertas })
    .eq("id", ativa.id);
  await supabase.from("orcamentos").update({ nota_fiscal: null }).eq("id", id).eq("nota_fiscal", String(numero));
  return { ok: true, mensagem: `Nota ${numero} cancelada.`, avisos: alertas };
}
