import "server-only";
import { request } from "node:https";
import { ErroCertificado, abrirCertificado, type Certificado } from "@/lib/certificado";
import { acharOperacao, envelopeSoap, lerRetorno, montarPedidoLote, type DadosRps, type RetornoLote } from "@/lib/nfse";
import type { ConfigFiscal } from "@/lib/fiscal";

// Certificado A1 da empresa: fica só nas variáveis do servidor (Vercel), nunca no código, no banco ou no navegador.
//   NFSE_CERTIFICADO       = arquivo .pfx convertido em texto (base64)
//   NFSE_CERTIFICADO_SENHA = senha do arquivo
const SERVICO = "https://nfews.prefeitura.sp.gov.br/lotenfe.asmx";

// Por enquanto o painel SÓ usa a operação de teste da Prefeitura, que faz todas as conferências e não gera nota.
const OPERACAO = "TesteEnvioLoteRPS";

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

export type ResultadoTeste = { ok: true; retorno: RetornoLote } | { ok: false; erro: string };

/** Envia as notas para a operação de TESTE da Prefeitura. Nenhuma nota é gerada. */
export async function testarEnvio(lista: DadosRps[], fiscal: ConfigFiscal): Promise<ResultadoTeste> {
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

  try {
    const descricao = await chamar(c, "?WSDL");
    if (descricao.status === 403) return { ok: false, erro: "A Prefeitura não aceitou o certificado (acesso negado)." };
    const acao = acharOperacao(descricao.texto, OPERACAO);
    if (descricao.status !== 200 || !acao) return { ok: false, erro: "A Prefeitura não informou como usar o serviço de teste. Tente mais tarde." };

    const mensagem = montarPedidoLote(lista, fiscal, c);
    const r = await chamar(c, "", envelopeSoap(OPERACAO, mensagem), `application/soap+xml; charset=utf-8; action="${acao}"`);
    const retorno = lerRetorno(r.texto);
    if (!retorno) return { ok: false, erro: `A Prefeitura respondeu de um jeito inesperado (código ${r.status}).` };
    return { ok: true, retorno };
  } catch (e) {
    console.error("NFS-e (teste): falha de comunicação:", (e as NodeJS.ErrnoException)?.code ?? "sem código");
    return { ok: false, erro: "Não foi possível falar com a Prefeitura. Tente de novo em alguns minutos." };
  }
}
