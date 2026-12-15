import "server-only";
import { request } from "node:https";
import { ErroCertificado, abrirCertificado, type Certificado } from "@/lib/certificado";
import {
  acharOperacao,
  envelopeSoap,
  lerRetorno,
  montarPedidoCancelamento,
  montarPedidoConsulta,
  montarPedidoEnvio,
  montarPedidoLote,
  type Ajustes,
  type DadosRps,
  type RetornoLote,
} from "@/lib/nfse";
import type { ConfigFiscal } from "@/lib/fiscal";

// Certificado A1 da empresa: fica só nas variáveis do servidor (Vercel), nunca no código, no banco ou no navegador.
//   NFSE_CERTIFICADO       = arquivo .pfx convertido em texto (base64)
//   NFSE_CERTIFICADO_SENHA = senha do arquivo
// Emissão e cancelamento de verdade só funcionam com NFSE_EMISSAO = ligada (chave ligada no Vercel
// depois da autorização do dono). Sem ela, o painel só testa e consulta.
const SERVICO = "https://nfews.prefeitura.sp.gov.br/lotenfe.asmx";

export const SERIE_PAINEL = "PNL"; // série dos RPS emitidos pelo painel (a numeração é do banco: notas_servico_rps_seq)

export function emissaoLigada(): boolean {
  return process.env.NFSE_EMISSAO === "ligada";
}

export type SituacaoCertificado =
  | { estado: "ausente" }
  | { estado: "erro"; mensagem: string }
  | { estado: "ok"; nome: string; documento: string; ate: string; dias: number };

function carregar(): Certificado | null {
  const pfx = process.env.NFSE_CERTIFICADO;
  if (!pfx) return null;
  return abrirCertificado(pfx, process.env.NFSE_CERTIFICADO_SENHA ?? "");
}

/** Para as telas: só nome, documento e validade. A chave e a senha não saem daqui. */
export function situacaoCertificado(): SituacaoCertificado {
  try {
    const c = carregar();
    if (!c) return { estado: "ausente" };
    return {
      estado: "ok",
      nome: c.nome,
      documento: c.documento,
      ate: c.fim.toISOString(),
      dias: Math.floor((c.fim.getTime() - Date.now()) / 86_400_000),
    };
  } catch (e) {
    return { estado: "erro", mensagem: e instanceof ErroCertificado ? e.message : "Não foi possível abrir o certificado." };
  }
}

function chamar(c: Certificado, caminho: string, corpo?: string, tipo?: string): Promise<{ status: number; texto: string }> {
  return new Promise((resolve, reject) => {
    const req = request(
      SERVICO + caminho,
      {
        method: corpo ? "POST" : "GET",
        key: c.chavePem,
        cert: c.certificadoPem,
        // O servidor da Prefeitura pede o certificado no meio da conversa, o que só existe no TLS 1.2.
        minVersion: "TLSv1.2",
        maxVersion: "TLSv1.2",
        timeout: 25_000,
        headers: corpo ? { "Content-Type": tipo, "Content-Length": Buffer.byteLength(corpo) } : {},
      },
      (res) => {
        const partes: Buffer[] = [];
        res.on("data", (p: Buffer) => partes.push(p));
        res.on("end", () => resolve({ status: res.statusCode ?? 0, texto: Buffer.concat(partes).toString("utf8") }));
        res.on("error", reject);
      },
    );
    req.on("timeout", () => req.destroy(new Error("tempo esgotado")));
    req.on("error", reject);
    req.end(corpo);
  });
}

/**
 * Resultado de um pedido à Prefeitura.
 * semResposta = o pedido saiu, mas a resposta não chegou ou veio ilegível: não dá para saber se a Prefeitura fez ou não.
 */
export type ResultadoPrefeitura = { ok: true; retorno: RetornoLote } | { ok: false; erro: string; semResposta?: boolean };
/** Mantido para a tela de teste. */
export type ResultadoTeste = ResultadoPrefeitura;

/** Conexão pronta (certificado conferido e operação encontrada). Nada foi enviado ainda. */
export type Conexao = { certificado: Certificado; operacao: string; acao: string };

export async function conectar(operacao: string, fiscal: ConfigFiscal): Promise<{ ok: true; conexao: Conexao } | { ok: false; erro: string }> {
  let c: Certificado | null;
  try {
    c = carregar();
  } catch (e) {
    return { ok: false, erro: e instanceof ErroCertificado ? e.message : "Não foi possível abrir o certificado." };
  }
  if (!c) return { ok: false, erro: "O certificado A1 ainda não foi cadastrado no servidor." };
  const agora = new Date();
  if (agora > c.fim) return { ok: false, erro: "O certificado está vencido." };
  if (agora < c.inicio) return { ok: false, erro: "O certificado ainda não começou a valer." };
  // Matriz e filial têm os mesmos 8 primeiros números.
  if (c.documento.slice(0, 8) !== fiscal.prestadorDocumento.slice(0, 8)) {
    return { ok: false, erro: "O certificado cadastrado não é da empresa que emite a nota." };
  }
  if (!fiscal.prestadorInscricaoMunicipal) return { ok: false, erro: "Falta a inscrição municipal (CCM) em Configurações." };

  try {
    const descricao = await chamar(c, "?WSDL");
    if (descricao.status === 403) return { ok: false, erro: "A Prefeitura não aceitou o certificado (acesso negado)." };
    const acao = acharOperacao(descricao.texto, operacao);
    if (descricao.status !== 200 || !acao) return { ok: false, erro: "A Prefeitura não informou como usar o serviço. Tente mais tarde." };
    return { ok: true, conexao: { certificado: c, operacao, acao } };
  } catch (e) {
    console.error("NFS-e: falha ao conectar:", (e as NodeJS.ErrnoException)?.code ?? "sem código");
    return { ok: false, erro: "Não foi possível falar com a Prefeitura. Tente de novo em alguns minutos." };
  }
}

async function mandar(cx: Conexao, mensagem: string): Promise<ResultadoPrefeitura> {
  try {
    const r = await chamar(
      cx.certificado,
      "",
      envelopeSoap(cx.operacao, mensagem),
      `application/soap+xml; charset=utf-8; action="${cx.acao}"`,
    );
    const retorno = lerRetorno(r.texto);
    if (!retorno) return { ok: false, semResposta: true, erro: `A Prefeitura respondeu de um jeito inesperado (código ${r.status}).` };
    return { ok: true, retorno };
  } catch (e) {
    console.error(`NFS-e (${cx.operacao}): falha de comunicação:`, (e as NodeJS.ErrnoException)?.code ?? "sem código");
    return { ok: false, semResposta: true, erro: "A resposta da Prefeitura não chegou." };
  }
}

/** Envia as notas para a operação de TESTE da Prefeitura. Nenhuma nota é gerada. */
export async function testarEnvio(lista: DadosRps[], fiscal: ConfigFiscal): Promise<ResultadoPrefeitura> {
  const cx = await conectar("TesteEnvioLoteRPS", fiscal);
  if (!cx.ok) return cx;
  return mandar(cx.conexao, montarPedidoLote(lista, fiscal, cx.conexao.certificado));
}

/** Versões do pedido testadas no diagnóstico do erro 1999 (14/12/2026). */
export const VARIANTES_DIAGNOSTICO: { nome: string; ajustes: Ajustes }[] = [
  { nome: "Pedido atual do painel (com o tipo do endereço)", ajustes: {} },
  { nome: "Tipo do endereço, sem os campos novos", ajustes: { camposNovos: false } },
  { nome: "Tipo do endereço, com o nome completo da rua", ajustes: { tipoEndereco: "repetido" } },
  { nome: "Sem o tipo do endereço (como era antes)", ajustes: { tipoEndereco: "nao" } },
  { nome: "Sem endereço nenhum", ajustes: { semEndereco: true } },
  { nome: "Tipo do endereço + destinatário informado", ajustes: { destinatarioExplicito: true } },
  {
    nome: "Todos os acréscimos juntos",
    ajustes: { paisResultado: true, retencaoPisCofins: true, valorTotalRecebido: true, destinatarioExplicito: true },
  },
];

export type ResultadoVariante = { nome: string; resultado: ResultadoPrefeitura };

/** Manda cada versão para a operação de TESTE (nenhuma nota é gerada) e devolve o que a Prefeitura disse de cada uma. */
export async function diagnosticarEnvio(dados: DadosRps, fiscal: ConfigFiscal): Promise<{ ok: true; variantes: ResultadoVariante[] } | { ok: false; erro: string }> {
  const cx = await conectar("TesteEnvioLoteRPS", fiscal);
  if (!cx.ok) return cx;
  const variantes = await Promise.all(
    VARIANTES_DIAGNOSTICO.map(async (v) => ({
      nome: v.nome,
      resultado: await mandar(cx.conexao, montarPedidoLote([dados], fiscal, cx.conexao.certificado, v.ajustes)),
    })),
  );
  return { ok: true, variantes };
}

/** Emissão DE VERDADE de um RPS (gera NFS-e). Use conectar("EnvioRPS") antes de reservar o número do RPS. */
export async function enviarRps(cx: Conexao, dados: DadosRps, fiscal: ConfigFiscal): Promise<ResultadoPrefeitura> {
  if (!emissaoLigada()) return { ok: false, erro: "A emissão automática está desligada." };
  return mandar(cx, montarPedidoEnvio(dados, fiscal, cx.certificado));
}

/** Cancelamento DE VERDADE de uma NFS-e. */
export async function cancelarNfse(numeroNfe: number, fiscal: ConfigFiscal): Promise<ResultadoPrefeitura> {
  if (!emissaoLigada()) return { ok: false, erro: "A emissão automática está desligada." };
  const cx = await conectar("CancelamentoNFe", fiscal);
  if (!cx.ok) return cx;
  return mandar(cx.conexao, montarPedidoCancelamento(numeroNfe, fiscal, cx.conexao.certificado));
}

/** Consulta a NFS-e gerada por um RPS. Só lê. */
export async function consultarRps(serie: string, numeroRps: number, fiscal: ConfigFiscal): Promise<ResultadoPrefeitura> {
  const cx = await conectar("ConsultaNFe", fiscal);
  if (!cx.ok) return cx;
  return mandar(cx.conexao, montarPedidoConsulta(serie, numeroRps, fiscal, cx.conexao.certificado));
}
