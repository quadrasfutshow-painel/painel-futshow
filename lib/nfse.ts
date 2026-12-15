// NFS-e da Prefeitura de São Paulo (Nota Paulistana), layout 2 com IBS e CBS.
// Montagem e assinatura do pedido, seguindo o "Manual de Utilização Web Service" 3.3.6 e os esquemas v02-5.
// Aqui não há acesso a banco, rede nem certificado guardado: a chave chega por parâmetro (ver lib/nfse-servidor.ts).
// Só importa tipos e node:crypto, para rodar também nos testes (npm test).
import { createHash, createSign } from "node:crypto";
import type { ConfigFiscal, Pessoa } from "@/lib/fiscal";

export const SERIE_TESTE = "TESTE";
const SAO_PAULO = "3550308"; // código IBGE (local da prestação)
const NS = "http://www.prefeitura.sp.gov.br/nfe";
const DSIG = "http://www.w3.org/2000/09/xmldsig#";
const C14N = "http://www.w3.org/TR/2001/REC-xml-c14n-20010315";

export type DadosRps = {
  serie: string; // até 5 caracteres
  numero: number;
  data: string; // AAAA-MM-DD
  valor: number; // valor final cobrado
  codigoServico: string;
  discriminacao: string;
  tomador: Pessoa;
  destinatario: Pessoa | null; // null = igual ao tomador
};

const numeros = (v: string) => v.replace(/\D/g, "");

/** Texto para dentro do XML: sem espaços sobrando e com os caracteres especiais tratados. */
const txt = (v: string, max: number) =>
  v
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max)
    .trim()
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

const tag = (nome: string, conteudo: string) => `<${nome}>${conteudo}</${nome}>`;
/** Campos opcionais vazios não podem aparecer na mensagem. */
const opcional = (nome: string, conteudo: string) => (conteudo ? tag(nome, conteudo) : "");
const valorXml = (v: number) => (Math.round(v * 100) === 0 ? "0" : v.toFixed(2));
const documento = (doc: string) => {
  const d = numeros(doc);
  return tag(d.length === 11 ? "CPF" : "CNPJ", d);
};

/** Na discriminação, cada quebra de linha vira "|" (regra da Prefeitura). */
export function discriminacaoParaEnvio(texto: string): string {
  return txt(texto.replace(/\r\n?|\n/g, "|"), 2000);
}

/** Texto que é assinado em cada RPS (quadro "Campos para assinatura do RPS – versão 2.0" do manual). */
export function cadeiaAssinatura(r: {
  inscricao: string;
  serie: string;
  numero: number;
  data: string;
  valor: number;
  deducoes?: number;
  codigoServico: string;
  documentoTomador: string;
}): string {
  const doc = numeros(r.documentoTomador);
  const centavos = (v: number) => String(Math.round(v * 100)).padStart(15, "0");
  return [
    numeros(r.inscricao).padStart(12, "0"),
    r.serie.padEnd(5, " "),
    String(r.numero).padStart(12, "0"),
    numeros(r.data),
    "T", // tributado em São Paulo
    "N", // RPS normal
    "N", // ISS não retido
    centavos(r.valor),
    centavos(r.deducoes ?? 0),
    numeros(r.codigoServico).padStart(5, "0"),
    doc.length === 11 ? "1" : doc.length === 14 ? "2" : "3",
    doc.padStart(14, "0"),
  ].join("");
}

const assinar = (texto: string, chavePem: string) => createSign("RSA-SHA1").update(texto, "utf8").sign(chavePem, "base64");

/** Tipo do endereço no formato da Prefeitura (TipoLogradouro, até 3 letras). */
const TIPOS_LOGRADOURO: Record<string, string> = {
  RUA: "R", R: "R",
  AVENIDA: "AV", AV: "AV",
  ALAMEDA: "AL", AL: "AL",
  TRAVESSA: "TV", TV: "TV",
  PRACA: "PC", PC: "PC",
  RODOVIA: "ROD", ROD: "ROD",
  ESTRADA: "EST", EST: "EST",
  LARGO: "LGO", LGO: "LGO",
  VIA: "VIA",
  VIELA: "VLA",
};

/** "AVENIDA CONTORNO" → tipo "AV" e nome "CONTORNO". Sem tipo conhecido, devolve o nome inteiro. */
export function separarLogradouro(texto: string): { tipo: string; nome: string } {
  const limpo = texto.trim().replace(/\s+/g, " ");
  const [, primeira, nome] = /^(\S+) (.+)$/.exec(limpo) ?? [];
  const chave = (primeira ?? "").normalize("NFD").replace(/[\u0300-\u036f.]/g, "").toUpperCase();
  const tipo = Object.hasOwn(TIPOS_LOGRADOURO, chave) ? TIPOS_LOGRADOURO[chave] : "";
  return tipo ? { tipo, nome } : { tipo: "", nome: limpo };
}

function enderecoTomador(p: Pessoa, a: Ajustes): string {
  if (a.semEndereco) return "";
  const { tipo, nome } = separarLogradouro(p.logradouro);
  return tag(
    "EnderecoTomador",
    (a.tipoEndereco === "nao" ? "" : opcional("TipoLogradouro", tipo)) +
      opcional("Logradouro", txt(a.tipoEndereco ? p.logradouro : nome, 50)) +
      opcional("NumeroEndereco", txt(p.numero, 10)) +
      opcional("ComplementoEndereco", txt(p.complemento, 30)) +
      opcional("Bairro", txt(p.bairro, 30)) +
      opcional("Cidade", p.ibge) +
      opcional("UF", txt(p.uf, 2)) +
      opcional("CEP", numeros(p.cep)),
  );
}

function destinatarioXml(p: Pessoa): string {
  return tag(
    "dest",
    documento(p.documento) +
      tag("xNome", txt(p.razao, 75)) +
      tag(
        "end",
        tag("endNac", tag("cMun", p.ibge) + tag("CEP", numeros(p.cep))) +
          tag("xLgr", txt(p.logradouro, 50)) +
          tag("nro", txt(p.numero, 10)) +
          opcional("xCpl", txt(p.complemento, 30)) +
          tag("xBairro", txt(p.bairro, 30)),
      ) +
      opcional("email", txt(p.email, 75)),
  );
}

/**
 * Variações do pedido, só para o diagnóstico do erro 1999 (14/12/2026). Sem ajustes = o pedido normal.
 * camposNovos: false volta ao pedido de antes de 14/12 (sem doação, multa, juros e parcelado antecipado).
 */
export type Ajustes = {
  camposNovos?: boolean;
  paisResultado?: boolean;
  retencaoPisCofins?: boolean;
  valorTotalRecebido?: boolean;
  destinatarioExplicito?: boolean;
  /** "nao" = sem TipoLogradouro (como era até 14/12); "repetido" = com o tipo e o nome completo. */
  tipoEndereco?: "nao" | "repetido";
  semEndereco?: boolean;
};

function rpsXml(r: DadosRps, c: ConfigFiscal, chavePem: string, a: Ajustes = {}): string {
  const novos = a.camposNovos !== false;
  const destinatario = r.destinatario ?? (a.destinatarioExplicito ? r.tomador : null);
  const assinatura = assinar(
    cadeiaAssinatura({
      inscricao: c.prestadorInscricaoMunicipal,
      serie: r.serie,
      numero: r.numero,
      data: r.data,
      valor: r.valor,
      codigoServico: r.codigoServico,
      documentoTomador: r.tomador.documento,
    }),
    chavePem,
  );
  // A ordem dos campos é obrigatória (TiposNFe_v02.xsd, tpRPS).
  return (
    `<RPS xmlns="">` +
    tag("Assinatura", assinatura) +
    tag(
      "ChaveRPS",
      tag("InscricaoPrestador", numeros(c.prestadorInscricaoMunicipal)) + tag("SerieRPS", r.serie) + tag("NumeroRPS", String(r.numero)),
    ) +
    tag("TipoRPS", "RPS") +
    tag("DataEmissao", r.data) +
    tag("StatusRPS", "N") +
    tag("TributacaoRPS", "T") +
    ["ValorDeducoes", "ValorPIS", "ValorCOFINS", "ValorINSS", "ValorIR", "ValorCSLL"].map((n) => tag(n, "0")).join("") +
    tag("CodigoServico", numeros(r.codigoServico)) +
    tag("AliquotaServicos", String(Math.round(c.issAliquota * 100) / 10000)) +
    tag("ISSRetido", "false") +
    tag("CPFCNPJTomador", documento(r.tomador.documento)) +
    tag("RazaoSocialTomador", txt(r.tomador.razao, 75)) +
    enderecoTomador(r.tomador, a) +
    opcional("EmailTomador", txt(r.tomador.email, 75)) +
    tag("Discriminacao", discriminacaoParaEnvio(r.discriminacao)) +
    (a.valorTotalRecebido ? tag("ValorTotalRecebido", valorXml(r.valor)) : "") +
    (a.retencaoPisCofins ? tag("RetencaoPisCofins", "0") : "") + // 0 = PIS/COFINS/CSLL não retidos
    tag("ValorFinalCobrado", valorXml(r.valor)) +
    // Opcionais, colocados por causa do erro 1999 de 14/12/2026 (manual 3.4.2); multa e juros a Prefeitura ignora.
    (novos ? tag("ValorMulta", "0") + tag("ValorJuros", "0") : "") +
    tag("ValorIPI", "0") +
    tag("ExigibilidadeSuspensa", "0") +
    (novos ? tag("PagamentoParceladoAntecipado", "0") : "") +
    tag("NBS", c.nbs) +
    tag("cLocPrestacao", SAO_PAULO) +
    tag(
      "IBSCBS",
      tag("finNFSe", "0") +
        tag("indFinal", "0") +
        tag("cIndOp", c.indicadorOperacao) +
        tag("indDest", destinatario ? "1" : "0") +
        (destinatario ? destinatarioXml(destinatario) : "") +
        tag("valores", tag("trib", tag("gIBSCBS", tag("cClassTrib", c.classificacaoTributaria)))) +
        (novos ? tag("indDoacao", "0") : "") + // não é doação
        (a.paisResultado ? tag("cPaisResult", "BR") : ""),
    ) +
    `</RPS>`
  );
}

type CertificadoAssinatura = { chavePem: string; certificadoBase64: string };

/**
 * Pedido de envio de lote (PedidoEnvioLoteRPS), já assinado.
 * O XML é escrito na forma canônica (sem espaços entre as tags, sem tags vazias abreviadas),
 * então o resumo (digest) é calculado direto sobre o texto.
 */
export function montarPedidoLote(lista: DadosRps[], c: ConfigFiscal, certificado: CertificadoAssinatura, ajustes: Ajustes = {}): string {
  const datas = lista.map((r) => r.data).sort();
  const corpo =
    `<Cabecalho xmlns="" Versao="2">` +
    tag("CPFCNPJRemetente", documento(c.prestadorDocumento)) +
    tag("transacao", "true") +
    tag("dtInicio", datas[0]) +
    tag("dtFim", datas[datas.length - 1]) +
    tag("QtdRPS", String(lista.length)) +
    `</Cabecalho>` +
    lista.map((r) => rpsXml(r, c, certificado.chavePem, ajustes)).join("");
  return assinarMensagem("PedidoEnvioLoteRPS", corpo, certificado);
}

/** Pedido de envio de UM RPS (PedidoEnvioRPS): a Prefeitura responde na hora com o número da NFS-e. */
export function montarPedidoEnvio(r: DadosRps, c: ConfigFiscal, certificado: CertificadoAssinatura): string {
  const corpo =
    `<Cabecalho xmlns="" Versao="2">` + tag("CPFCNPJRemetente", documento(c.prestadorDocumento)) + `</Cabecalho>` + rpsXml(r, c, certificado.chavePem);
  return assinarMensagem("PedidoEnvioRPS", corpo, certificado);
}

/** Texto assinado no cancelamento: inscrição municipal (8 números) + número da NFS-e (12 números). */
export function cadeiaCancelamento(inscricao: string, numeroNfe: number): string {
  return numeros(inscricao).padStart(8, "0") + String(numeroNfe).padStart(12, "0");
}

/** Pedido de cancelamento de UMA NFS-e (PedidoCancelamentoNFe). */
export function montarPedidoCancelamento(numeroNfe: number, c: ConfigFiscal, certificado: CertificadoAssinatura): string {
  const corpo =
    `<Cabecalho xmlns="" Versao="2">` +
    tag("CPFCNPJRemetente", documento(c.prestadorDocumento)) +
    tag("transacao", "true") +
    `</Cabecalho>` +
    `<Detalhe xmlns="">` +
    tag("ChaveNFe", tag("InscricaoPrestador", numeros(c.prestadorInscricaoMunicipal)) + tag("NumeroNFe", String(numeroNfe))) +
    tag("AssinaturaCancelamento", assinar(cadeiaCancelamento(c.prestadorInscricaoMunicipal, numeroNfe), certificado.chavePem)) +
    `</Detalhe>`;
  return assinarMensagem("PedidoCancelamentoNFe", corpo, certificado);
}

/** Pedido de consulta da NFS-e gerada por um RPS (PedidoConsultaNFe). Só lê, não muda nada. */
export function montarPedidoConsulta(serie: string, numeroRps: number, c: ConfigFiscal, certificado: CertificadoAssinatura): string {
  const corpo =
    `<Cabecalho xmlns="" Versao="2">` +
    tag("CPFCNPJRemetente", documento(c.prestadorDocumento)) +
    `</Cabecalho>` +
    `<Detalhe xmlns="">` +
    tag(
      "ChaveRPS",
      tag("InscricaoPrestador", numeros(c.prestadorInscricaoMunicipal)) + tag("SerieRPS", serie) + tag("NumeroRPS", String(numeroRps)),
    ) +
    `</Detalhe>`;
  return assinarMensagem("PedidoConsultaNFe", corpo, certificado);
}

/** Assina a mensagem inteira (assinatura "enveloped" exigida pela Prefeitura em todos os pedidos). */
function assinarMensagem(raiz: string, corpo: string, certificado: CertificadoAssinatura): string {
  const abre = `<${raiz} xmlns="${NS}">`;
  const fecha = `</${raiz}>`;

  const resumo = createHash("sha1").update(abre + corpo + fecha, "utf8").digest("base64");
  const miolo =
    `<CanonicalizationMethod Algorithm="${C14N}"></CanonicalizationMethod>` +
    `<SignatureMethod Algorithm="${DSIG}rsa-sha1"></SignatureMethod>` +
    `<Reference URI=""><Transforms><Transform Algorithm="${DSIG}enveloped-signature"></Transform>` +
    `<Transform Algorithm="${C14N}"></Transform></Transforms>` +
    `<DigestMethod Algorithm="${DSIG}sha1"></DigestMethod><DigestValue>${resumo}</DigestValue></Reference>`;
  const assinatura = assinar(`<SignedInfo xmlns="${DSIG}">${miolo}</SignedInfo>`, certificado.chavePem);

  return (
    abre +
    corpo +
    `<Signature xmlns="${DSIG}"><SignedInfo>${miolo}</SignedInfo><SignatureValue>${assinatura}</SignatureValue>` +
    `<KeyInfo><X509Data><X509Certificate>${certificado.certificadoBase64}</X509Certificate></X509Data></KeyInfo></Signature>` +
    fecha
  );
}

export type Evento = { codigo: string; descricao: string };
/** NFS-e devolvida pela Prefeitura. situacao: N = normal, C = cancelada, E = extraviada (só na consulta). */
export type NfseDevolvida = { numero: number; codigoVerificacao: string; situacao: string };
export type RetornoLote = { sucesso: boolean; erros: Evento[]; alertas: Evento[]; nfse: NfseDevolvida | null };

export const semEscape = (v: string) =>
  v
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, "&");

/** Lê a resposta da Prefeitura (RetornoEnvioLoteRPS). Devolve null se não for uma resposta reconhecida. */
export function lerRetorno(soap: string): RetornoLote | null {
  const dentro = /<(?:\w+:)?RetornoXML[^>]*>([\s\S]*?)<\/(?:\w+:)?RetornoXML>/.exec(soap);
  const xml = dentro ? semEscape(dentro[1]) : soap;
  const sucesso = /<Sucesso>\s*(true|false)\s*<\/Sucesso>/i.exec(xml);
  if (!sucesso) return null;
  const eventos = (nome: string): Evento[] =>
    [...xml.matchAll(new RegExp(`<${nome}(?:\\s[^>]*)?>([\\s\\S]*?)</${nome}>`, "g"))].map((m) => ({
      codigo: /<Codigo>([^<]*)</.exec(m[1])?.[1] ?? "",
      descricao: semEscape(/<Descricao>([^<]*)</.exec(m[1])?.[1] ?? ""),
    }));
  return { sucesso: sucesso[1].toLowerCase() === "true", erros: eventos("Erro"), alertas: eventos("Alerta"), nfse: lerNfse(xml) };
}

/** Número e código de verificação da NFS-e (na resposta do envio ou da consulta). */
function lerNfse(xml: string): NfseDevolvida | null {
  // Na consulta, cada nota vem dentro de <NFe>; no envio, só a <ChaveNFe>. Os erros também trazem ChaveNFe, então ignora os eventos.
  const semEventos = xml.replace(/<(Erro|Alerta)(?:\s[^>]*)?>[\s\S]*?<\/\1>/g, "");
  const chave = /<ChaveNFe(?:\s[^>]*)?>([\s\S]*?)<\/ChaveNFe>/.exec(semEventos);
  const numero = chave ? /<NumeroNFe>\s*(\d+)\s*</.exec(chave[1]) : null;
  if (!chave || !numero) return null;
  return {
    numero: Number(numero[1]),
    codigoVerificacao: /<CodigoVerificacao>\s*([^<\s]+)\s*</.exec(chave[1])?.[1] ?? "",
    situacao: /<StatusNFe>\s*([A-Z])\s*</.exec(semEventos)?.[1] ?? "N",
  };
}

/** Acha, na descrição oficial do serviço (WSDL), como chamar uma operação no padrão SOAP 1.2. */
export function acharOperacao(wsdl: string, nome: string): string | null {
  for (const m of wsdl.matchAll(new RegExp(`<(?:\\w+:)?operation name="${nome}"[^>]*>([\\s\\S]*?)</(?:\\w+:)?operation>`, "g"))) {
    const acao = /<soap12:operation[^>]*soapAction="([^"]+)"/.exec(m[1]);
    if (acao) return acao[1];
  }
  return null;
}

export function envelopeSoap(operacao: string, mensagem: string): string {
  return (
    `<?xml version="1.0" encoding="utf-8"?>` +
    `<soap12:Envelope xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"><soap12:Body>` +
    `<${operacao}Request xmlns="${NS}"><VersaoSchema>2</VersaoSchema>` +
    `<MensagemXML><![CDATA[${mensagem}]]></MensagemXML></${operacao}Request>` +
    `</soap12:Body></soap12:Envelope>`
  );
}
