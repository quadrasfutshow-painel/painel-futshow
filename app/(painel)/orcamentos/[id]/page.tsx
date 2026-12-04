import { exigirTela } from "@/lib/acesso";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FileText, Pencil, Printer } from "lucide-react";
import { carregarOrcamento } from "@/lib/orcamento";
import { lerConfig } from "@/lib/config";
import { formatarDataHora, formatarDia, formatarDinheiro } from "@/lib/datas";
import { formatarPlaca } from "@/lib/placa";
import { centavos } from "@/lib/valores";
import { COR_SITUACAO_ORCAMENTO, NOME_CLIENTE, NOME_SITUACAO_ORCAMENTO } from "@/lib/tipos";
import { AcoesOrcamento, DadosNota } from "./acoes-orcamento";

export default async function VerOrcamento({ params }: PageProps<"/orcamentos/[id]">) {
  const acesso = await exigirTela("orcamentos");
  const { id } = await params;
  const [o, config] = await Promise.all([carregarOrcamento(id), lerConfig()]);
  if (!o) notFound();

  const imposto = centavos((o.total * config.oficinaAliquota) / 100);
  const etapas = [
    { nome: "Criado", em: o.criadoEm, por: o.criadoPor },
    { nome: "Enviado ao cliente", em: o.enviadoEm, por: o.enviadoPor },
    { nome: "Aprovado (pendente)", em: o.aprovadoEm, por: o.aprovadoPor },
    { nome: "Em serviço", em: o.emServicoEm, por: o.emServicoPor },
    { nome: "Finalizado", em: o.concluidoEm, por: o.concluidoPor },
    { nome: "Pago", em: o.pagoEm, por: o.pagoPor },
  ].filter((e) => e.em);
  const editavel = o.situacao !== "pago" && o.situacao !== "cancelado";

  return (
    <div className="space-y-5">
      <Link href="/orcamentos" className="inline-flex items-center gap-1 text-sm text-suave hover:text-texto">
        <ArrowLeft size={16} /> Orçamentos
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-borda bg-painel p-5">
        <div>
          <p className="text-sm font-semibold text-marca">
            Nº {o.numero} · {NOME_CLIENTE[o.cliente]}
          </p>
          {o.estadiaId ? (
            <Link href={`/veiculos/${o.placa}`} className="block text-3xl font-bold tracking-widest hover:text-marca">
              {formatarPlaca(o.placa)}
            </Link>
          ) : (
            <span className="block text-3xl font-bold tracking-widest">{formatarPlaca(o.placa)}</span>
          )}
          <p className="text-sm text-suave">
            {o.modelo ? `${o.modelo} · ` : ""}
            Entrada {formatarDia(o.data)}
            {o.os ? ` · OS ${o.os}` : ""}
            {o.notaFiscal ? ` · ${o.notaFiscal}` : ""}
            {o.aposDia25 ? " · após dia 25" : ""}
          </p>
        </div>
        <span className={`rounded-full px-3 py-1 text-sm font-medium ${COR_SITUACAO_ORCAMENTO[o.situacao]}`}>
          {NOME_SITUACAO_ORCAMENTO[o.situacao]}
        </span>
      </header>

      <section className="overflow-hidden rounded-2xl border border-borda bg-painel">
        <table className="w-full text-sm">
          <thead className="bg-painel-2 text-left text-xs text-suave">
            <tr>
              <th className="w-14 px-4 py-2 text-center font-medium">Item</th>
              <th className="px-4 py-2 font-medium">Peça / descrição</th>
              <th className="px-4 py-2 text-right font-medium">Valor</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-borda">
            {o.itens.map((i, n) => (
              <tr key={n}>
                <td className="px-4 py-2.5 text-center text-suave">{n + 1}</td>
                <td className="px-4 py-2.5">{i.descricao}</td>
                <td className="px-4 py-2.5 text-right">{formatarDinheiro(i.quantidade * i.valor_unitario)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="divide-y divide-borda">
            <tr className="bg-fundo">
              <td colSpan={2} className="px-4 py-3 font-semibold">
                VALOR DO ORÇAMENTO
              </td>
              <td className="px-4 py-3 text-right text-lg font-bold text-marca">{formatarDinheiro(o.total)}</td>
            </tr>
            <tr>
              <td colSpan={2} className="px-4 py-2 text-suave">
                Nota fiscal ({String(config.oficinaAliquota).replace(".", ",")}%)
              </td>
              <td className="px-4 py-2 text-right text-suave">− {formatarDinheiro(imposto)}</td>
            </tr>
            <tr>
              <td colSpan={2} className="px-4 py-2 font-medium">
                Valor líquido
              </td>
              <td className="px-4 py-2 text-right font-semibold">{formatarDinheiro(centavos(o.total - imposto))}</td>
            </tr>
          </tfoot>
        </table>
      </section>

      {o.observacoes && (
        <p className="whitespace-pre-line rounded-2xl border border-borda bg-painel p-4 text-sm">{o.observacoes}</p>
      )}

      <DadosNota id={o.id} notaFiscal={o.notaFiscal ?? ""} os={o.os ?? ""} aposDia25={o.aposDia25} />

      <AcoesOrcamento
        id={o.id}
        numero={o.numero}
        situacao={o.situacao}
        podeExcluir={acesso.admin && o.situacao !== "pago" && !o.notaFiscal}
      />

      <section className="rounded-2xl border border-borda bg-painel p-4 text-sm">
        <ul className="space-y-1">
          {etapas.map((e) => (
            <li key={e.nome} className="flex flex-wrap gap-x-2">
              <span className="font-medium">{e.nome}:</span>
              <span className="text-suave">
                {formatarDataHora(e.em as string)} · por {e.por}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <div className="flex flex-wrap gap-2">
        <a
          href={`/impressao/orcamento/${o.id}`}
          target="_blank"
          rel="noopener"
          className="inline-flex items-center gap-2 rounded-lg border border-borda px-4 py-2.5 text-sm hover:border-marca"
        >
          <Printer size={16} /> Imprimir / PDF
        </a>
        <Link
          href={`/orcamentos/${o.id}/nota`}
          className="inline-flex items-center gap-2 rounded-lg border border-borda px-4 py-2.5 text-sm hover:border-marca"
        >
          <FileText size={16} /> Nota fiscal (dados e prévia)
        </Link>
        {editavel && (
          <Link
            href={`/orcamentos/${o.id}/editar`}
            className="inline-flex items-center gap-2 rounded-lg border border-borda px-4 py-2.5 text-sm hover:border-marca"
          >
            <Pencil size={16} /> Editar
          </Link>
        )}
      </div>
    </div>
  );
}
