// Só o que o painel usa do node-forge (ver lib/certificado.ts).
declare module "node-forge" {
  namespace forge {
    namespace util {
      function decode64(texto: string): string;
    }
    namespace asn1 {
      type Asn1 = object;
      function fromDer(der: string): Asn1;
    }
    namespace jsbn {
      interface BigInteger {
        equals(outro: BigInteger): boolean;
      }
    }
    namespace pki {
      namespace rsa {
        interface PrivateKey {
          n: jsbn.BigInteger;
        }
        interface PublicKey {
          n: jsbn.BigInteger;
        }
      }
      interface Certificate {
        publicKey: unknown;
        subject: { getField(nome: string): { value?: unknown } | null };
        validity: { notBefore: Date; notAfter: Date };
      }
      const oids: Record<"pkcs8ShroudedKeyBag" | "keyBag" | "certBag", string>;
      function certificateToPem(c: Certificate): string;
      function privateKeyToPem(k: rsa.PrivateKey): string;
    }
    namespace pkcs12 {
      interface Bag {
        key?: unknown;
        cert?: pki.Certificate;
      }
      interface Pkcs12Pfx {
        getBags(filtro: { bagType: string }): Record<string, Bag[] | undefined>;
      }
      function pkcs12FromAsn1(obj: asn1.Asn1, senha: string): Pkcs12Pfx;
    }
  }
  export default forge;
}
