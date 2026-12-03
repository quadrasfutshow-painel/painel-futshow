import { formatarDocumento } from "@/lib/fiscal";
import { formatarDia } from "@/lib/datas";
import type { SituacaoCertificado } from "@/lib/nfse-servidor";

// Situação do certificado A1 no servidor (nome e validade; a chave e a senha nunca saem de lá).
export function AvisoCertificado({ c }: { c: SituacaoCertificado }) {
  const caixa = "rounded-xl border p-3 text-sm";
  if (c.estado === "ausente") {
    return <p className={`${caixa} border-borda text-suave`}>Certificado A1: ainda não cadastrado no servidor.</p>;
  }
  if (c.estado === "erro") {
    return <p className={`${caixa} border-perigo/40 bg-perigo/10 text-perigo`}>Certificado A1: {c.mensagem}</p>;
  }
  const validade =
    c.dias < 0 ? "vencido" : c.dias <= 30 ? `vence em ${c.dias} dia(s): providencie o novo` : `válido até ${formatarDia(c.ate.slice(0, 10))}`;
  const cor =
    c.dias < 0
      ? "border-perigo/40 bg-perigo/10 text-perigo"
      : c.dias <= 30
        ? "border-yellow-500/40 bg-yellow-500/10 text-yellow-400"
        : "border-borda text-suave";
  return (
    <p className={`${caixa} ${cor}`}>
      Certificado A1: {c.nome} {c.documento && `(${formatarDocumento(c.documento)})`} · {validade}
    </p>
  );
}
