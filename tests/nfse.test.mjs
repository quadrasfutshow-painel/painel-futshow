// Testes da emissão da NFS-e (lib/nfse.ts e lib/certificado.ts), com certificado fictício. Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, createVerify } from "node:crypto";
import forge from "node-forge";
import { FISCAL_PADRAO, PESSOA_VAZIA } from "../lib/fiscal.ts";
import { abrirCertificado } from "../lib/certificado.ts";
import {
  acharOperacao,
  cadeiaAssinatura,
  cadeiaCancelamento,
  discriminacaoParaEnvio,
  lerRetorno,
  montarPedidoCancelamento,
  montarPedidoConsulta,
  montarPedidoEnvio,
  montarPedidoLote,
  separarLogradouro,
} from "../lib/nfse.ts";

export function pfxFicticio(senha) {
  const par = forge.pki.rsa.generateKeyPair(2048);
  const cert = forge.pki.createCertificate();
  cert.publicKey = par.publicKey;
  cert.serialNumber = "01";
  cert.validity.notBefore = new Date(Date.now() - 86_400_000);
  cert.validity.notAfter = new Date(Date.now() + 300 * 86_400_000);
  const nome = [{ name: "commonName", value: "EMPRESA FICTICIA:28771680000166" }];
  cert.setSubject(nome);
  cert.setIssuer(nome);
  cert.sign(par.privateKey, forge.md.sha256.create());
  const p12 = forge.pkcs12.toPkcs12Asn1(par.privateKey, [cert], senha, { algorithm: "3des" });
  return forge.util.encode64(forge.asn1.toDer(p12).getBytes());
}

export const FISCAL = { ...FISCAL_PADRAO, prestadorInscricaoMunicipal: "58173714" };
const TOMADOR = {
  ...PESSOA_VAZIA,
  documento: "11222333000181",
  razao: "EMPRESA & FILHOS <TESTE> LTDA",
  email: "teste@exemplo.com.br",
  cep: "01001000",
  logradouro: "PRAÇA DA SÉ",
  numero: "100",
  bairro: "SÉ",
  cidade: "SÃO PAULO",
  uf: "SP",
  ibge: "3550308",
};
export const RPS = {
  serie: "TESTE",
  numero: 7,
  data: "2026-12-03",
  valor: 70,
  codigoServico: "07412",
  discriminacao: "Ordem de Serviço: 22011287\n\n\nPlaca:TST3B68\n\nLAVAGEM GERAL",
  tomador: TOMADOR,
  destinatario: null,
};

const pfx = pfxFicticio("segredo");

test("Texto da assinatura do RPS: exemplo do manual 3.3.6 (versão 2.0)", () => {
  assert.equal(
    cadeiaAssinatura({
      inscricao: "123456789012",
      serie: "RTNT",
      numero: 1,
      data: "2026-01-01",
      valor: 20500,
      deducoes: 5000,
      codigoServico: "2658",
      documentoTomador: "131.674.742-54",
    }),
    "123456789012RTNT 00000000000120260101TNN00000000205000000000000050000002658100013167474254",
  );
});

test("Certificado: abre com a senha certa e recusa a errada sem vazar nada", () => {
  const c = abrirCertificado(pfx, "segredo");
  assert.equal(c.nome, "EMPRESA FICTICIA");
  assert.equal(c.documento, "28771680000166");
  assert.throws(() => abrirCertificado(pfx, "errada"), /^Error: A senha do certificado está errada\.$/);
  assert.throws(() => abrirCertificado(pfx.slice(0, 400), "segredo"), /inválido ou foi copiado pela metade/);
});

test("Pedido assinado: resumo e as duas assinaturas conferem", () => {
  const c = abrirCertificado(pfx, "segredo");
  const xml = montarPedidoLote([RPS], FISCAL, c);
  const semAssinatura = xml.replace(/<Signature [\s\S]*<\/Signature>/, "");
  assert.equal(/<DigestValue>([^<]+)</.exec(xml)[1], createHash("sha1").update(semAssinatura, "utf8").digest("base64"));

  const confere = (texto, assinatura) => createVerify("RSA-SHA1").update(texto, "utf8").verify(c.certificadoPem, assinatura, "base64");
  const info = /<SignedInfo>([\s\S]*)<\/SignedInfo>/.exec(xml)[1];
  assert.ok(confere(`<SignedInfo xmlns="http://www.w3.org/2000/09/xmldsig#">${info}</SignedInfo>`, /<SignatureValue>([^<]+)</.exec(xml)[1]));
  const cadeia = "000058173714TESTE00000000000720261203TNN00000000000700000000000000000007412211222333000181";
  assert.ok(confere(cadeia, /<Assinatura>([^<]+)</.exec(xml)[1]));
  assert.match(xml, /EMPRESA &amp; FILHOS &lt;TESTE&gt; LTDA/);
  assert.match(xml, /<indDest>0<\/indDest><valores>/);
  assert.match(xml, /<\/valores><indDoacao>0<\/indDoacao><\/IBSCBS>/);
  assert.match(xml, /<ValorMulta>0<\/ValorMulta><ValorJuros>0<\/ValorJuros><ValorIPI>/);
  assert.match(xml, /<PagamentoParceladoAntecipado>0<\/PagamentoParceladoAntecipado><NBS>/);
});

test("Endereço: o tipo (Av, Rua...) vai separado do nome", () => {
  assert.deepEqual(separarLogradouro("AVENIDA CONTORNO"), { tipo: "AV", nome: "CONTORNO" });
  assert.deepEqual(separarLogradouro("Av. Paulista"), { tipo: "AV", nome: "Paulista" });
  assert.deepEqual(separarLogradouro("RUA  DAS FLORES"), { tipo: "R", nome: "DAS FLORES" });
  assert.deepEqual(separarLogradouro("CONTORNO NORTE"), { tipo: "", nome: "CONTORNO NORTE" });
  assert.deepEqual(separarLogradouro("RUA"), { tipo: "", nome: "RUA" });
  const xml = montarPedidoLote([RPS], FISCAL, abrirCertificado(pfx, "segredo"));
  assert.match(xml, /<EnderecoTomador><TipoLogradouro>PC<\/TipoLogradouro><Logradouro>DA SÉ<\/Logradouro>/);
});

test("Discriminação: quebra de linha vira |", () => {
  assert.equal(discriminacaoParaEnvio(RPS.discriminacao), "Ordem de Serviço: 22011287|||Placa:TST3B68||LAVAGEM GERAL");
});

test("Resposta da Prefeitura e descrição do serviço", () => {
  const retorno =
    '<RetornoEnvioLoteRPS xmlns="http://www.prefeitura.sp.gov.br/nfe"><Cabecalho xmlns="" Versao="2"><Sucesso>false</Sucesso></Cabecalho>' +
    '<Alerta xmlns=""><Codigo>208</Codigo><Descricao>Alíquota difere</Descricao></Alerta>' +
    '<Erro xmlns=""><Codigo>1206</Codigo><Descricao>Assinatura Digital do RPS incorreta.</Descricao></Erro></RetornoEnvioLoteRPS>';
  const soap = `<s:Envelope><s:Body><TesteEnvioLoteRPSResponse><RetornoXML>${retorno.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</RetornoXML></TesteEnvioLoteRPSResponse></s:Body></s:Envelope>`;
  assert.deepEqual(lerRetorno(soap), {
    sucesso: false,
    erros: [{ codigo: "1206", descricao: "Assinatura Digital do RPS incorreta." }],
    alertas: [{ codigo: "208", descricao: "Alíquota difere" }],
    nfse: null,
  });
  assert.equal(lerRetorno("<html>erro</html>"), null);

  const op = (nome, acao) => `<wsdl:operation name="${nome}"><soap12:operation soapAction="${acao}" style="document" /></wsdl:operation>`;
  const wsdl = `<wsdl:portType><wsdl:operation name="TesteEnvioLoteRPS"><wsdl:input/></wsdl:operation></wsdl:portType>${op("EnvioLoteRPS", "real")}${op("TesteEnvioLoteRPS", "teste")}`;
  assert.equal(acharOperacao(wsdl, "TesteEnvioLoteRPS"), "teste");
  assert.equal(acharOperacao(wsdl, "NaoExiste"), null);
});

const confereCom = (c) => (texto, assinatura) => createVerify("RSA-SHA1").update(texto, "utf8").verify(c.certificadoPem, assinatura, "base64");
/** Confere o resumo e a assinatura da mensagem inteira. */
function mensagemAssinada(xml, c) {
  const semAssinatura = xml.replace(/<Signature [\s\S]*<\/Signature>/, "");
  assert.equal(/<DigestValue>([^<]+)</.exec(xml)[1], createHash("sha1").update(semAssinatura, "utf8").digest("base64"));
  const info = /<SignedInfo>([\s\S]*)<\/SignedInfo>/.exec(xml)[1];
  assert.ok(confereCom(c)(`<SignedInfo xmlns="http://www.w3.org/2000/09/xmldsig#">${info}</SignedInfo>`, /<SignatureValue>([^<]+)</.exec(xml)[1]));
}

test("Envio de UM RPS (emissão de verdade): cabeçalho, RPS e assinaturas", () => {
  const c = abrirCertificado(pfx, "segredo");
  const xml = montarPedidoEnvio({ ...RPS, serie: "PNL", numero: 1 }, FISCAL, c);
  mensagemAssinada(xml, c);
  assert.ok(
    xml.startsWith(
      '<PedidoEnvioRPS xmlns="http://www.prefeitura.sp.gov.br/nfe"><Cabecalho xmlns="" Versao="2"><CPFCNPJRemetente><CNPJ>28771680000166</CNPJ></CPFCNPJRemetente></Cabecalho><RPS xmlns="">',
    ),
  );
  assert.ok(xml.includes("<ChaveRPS><InscricaoPrestador>58173714</InscricaoPrestador><SerieRPS>PNL</SerieRPS><NumeroRPS>1</NumeroRPS></ChaveRPS>"));
  assert.equal((xml.match(/<RPS /g) ?? []).length, 1);
  assert.ok(confereCom(c)("000058173714PNL  00000000000120261203TNN00000000000700000000000000000007412211222333000181", /<Assinatura>([^<]+)</.exec(xml)[1]));
});

test("Cancelamento: texto do manual e assinatura da nota", () => {
  assert.equal(cadeiaCancelamento("31000000", 9), "31000000000000000009"); // exemplo do manual 3.3.6
  const c = abrirCertificado(pfx, "segredo");
  const xml = montarPedidoCancelamento(5900, FISCAL, c);
  mensagemAssinada(xml, c);
  assert.ok(
    xml.includes('<Detalhe xmlns=""><ChaveNFe><InscricaoPrestador>58173714</InscricaoPrestador><NumeroNFe>5900</NumeroNFe></ChaveNFe><AssinaturaCancelamento>'),
  );
  assert.ok(confereCom(c)("58173714000000005900", /<AssinaturaCancelamento>([^<]+)</.exec(xml)[1]));
  assert.ok(xml.includes("<transacao>true</transacao>"));
});

test("Consulta pelo RPS", () => {
  const c = abrirCertificado(pfx, "segredo");
  const xml = montarPedidoConsulta("PNL", 12, FISCAL, c);
  mensagemAssinada(xml, c);
  assert.ok(
    xml.includes('<Detalhe xmlns=""><ChaveRPS><InscricaoPrestador>58173714</InscricaoPrestador><SerieRPS>PNL</SerieRPS><NumeroRPS>12</NumeroRPS></ChaveRPS></Detalhe>'),
  );
});

test("Resposta com a nota gerada, consulta e nota cancelada", () => {
  const envio =
    "<RetornoEnvioRPS><Cabecalho Versao=\"2\"><Sucesso>true</Sucesso></Cabecalho><Alerta><Codigo>1651</Codigo><Descricao>Atenção</Descricao></Alerta>" +
    "<ChaveNFeRPS><ChaveNFe><InscricaoPrestador>58173714</InscricaoPrestador><NumeroNFe>5901</NumeroNFe><CodigoVerificacao>AB12CD34</CodigoVerificacao></ChaveNFe>" +
    "<ChaveRPS><InscricaoPrestador>58173714</InscricaoPrestador><SerieRPS>PNL</SerieRPS><NumeroRPS>1</NumeroRPS></ChaveRPS></ChaveNFeRPS></RetornoEnvioRPS>";
  assert.deepEqual(lerRetorno(envio).nfse, { numero: 5901, codigoVerificacao: "AB12CD34", situacao: "N" });
  assert.equal(lerRetorno(envio).alertas.length, 1);

  const consulta = (status) =>
    "<RetornoConsulta><Cabecalho Versao=\"2\"><Sucesso>true</Sucesso></Cabecalho><NFe><ChaveNFe><InscricaoPrestador>58173714</InscricaoPrestador>" +
    `<NumeroNFe>5901</NumeroNFe><CodigoVerificacao>AB12CD34</CodigoVerificacao></ChaveNFe><StatusNFe>${status}</StatusNFe></NFe></RetornoConsulta>`;
  assert.equal(lerRetorno(consulta("N")).nfse.situacao, "N");
  assert.equal(lerRetorno(consulta("C")).nfse.situacao, "C");

  const nada = "<RetornoConsulta><Cabecalho Versao=\"2\"><Sucesso>true</Sucesso></Cabecalho></RetornoConsulta>";
  assert.equal(lerRetorno(nada).nfse, null);
  // Um erro que cita uma nota não pode ser lido como nota gerada.
  const erro =
    "<RetornoEnvioRPS><Cabecalho Versao=\"2\"><Sucesso>false</Sucesso></Cabecalho><Erro><Codigo>1</Codigo><Descricao>x</Descricao>" +
    "<ChaveNFe><NumeroNFe>77</NumeroNFe></ChaveNFe></Erro></RetornoEnvioRPS>";
  assert.equal(lerRetorno(erro).nfse, null);
});
