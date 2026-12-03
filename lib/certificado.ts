// Abre um certificado A1 (.pfx/.p12). Sem banco, rede ou variáveis de ambiente: roda também nos testes.
// O Node sozinho recusa muitos certificados A1 brasileiros (cifra antiga), por isso a leitura é feita pelo node-forge.
import forge from "node-forge";

export type Certificado = {
  chavePem: string;
  certificadoPem: string;
  certificadoBase64: string; // como vai na assinatura do XML
  nome: string;
  documento: string; // CNPJ ou CPF do dono ("" se não constar)
  inicio: Date;
  fim: Date;
};

export class ErroCertificado extends Error {}

export function abrirCertificado(pfxBase64: string, senha: string): Certificado {
  let p12: forge.pkcs12.Pkcs12Pfx;
  try {
    const der = forge.util.decode64(pfxBase64.replace(/\s/g, ""));
    p12 = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(der), senha);
  } catch (e) {
    // A mensagem original não é repassada, para nada do certificado parar em tela ou registro.
    const texto = e instanceof Error ? e.message : "";
    throw new ErroCertificado(/mac|password/i.test(texto) ? "A senha do certificado está errada." : "O arquivo do certificado é inválido ou foi copiado pela metade.");
  }

  const { pkcs8ShroudedKeyBag, keyBag, certBag } = forge.pki.oids;
  const chaves = [
    ...(p12.getBags({ bagType: pkcs8ShroudedKeyBag })[pkcs8ShroudedKeyBag] ?? []),
    ...(p12.getBags({ bagType: keyBag })[keyBag] ?? []),
  ];
  const chave = chaves.find((b) => b.key)?.key as forge.pki.rsa.PrivateKey | undefined;
  if (!chave) throw new ErroCertificado("O arquivo não tem a chave do certificado. Exporte de novo, marcando a opção de incluir a chave privada.");

  // O arquivo costuma trazer também os certificados da certificadora: fica o que combina com a chave.
  const cert = (p12.getBags({ bagType: certBag })[certBag] ?? [])
    .map((b) => b.cert)
    .find((c) => c && (c.publicKey as forge.pki.rsa.PublicKey).n?.equals(chave.n));
  if (!cert) throw new ErroCertificado("O arquivo não tem o certificado da empresa.");

  const cn = String(cert.subject.getField("CN")?.value ?? "");
  const certificadoPem = forge.pki.certificateToPem(cert);
  return {
    chavePem: forge.pki.privateKeyToPem(chave),
    certificadoPem,
    certificadoBase64: certificadoPem.replace(/-----[^-]+-----|\s/g, ""),
    nome: cn.replace(/:\d+$/, ""), // ICP-Brasil: "RAZAO SOCIAL:CNPJ"
    documento: /:(\d{11}|\d{14})$/.exec(cn)?.[1] ?? "",
    inicio: cert.validity.notBefore,
    fim: cert.validity.notAfter,
  };
}
