import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Pencil, Printer } from "lucide-react";
import { carregarOrcamento } from "@/lib/orcamento";
import { formatarDataHora, formatarDia, formatarDinheiro } from "@/lib/datas";
import { formatarPlaca } from "@/lib/placa";
import { COR_SITUACAO_ORCAMENTO, NOME_SITUACAO_ORCAMENTO } from "@/lib/tipos";
import { AcoesOrcamento } from "./acoes-orcamento";

export default async function VerOrcamento({ params }: PageProps<"/orcamentos/[id]">) {
  const { id } = await params;
  const o = await carregarOrcamento(id);
  if (!o) notFound();

  const etapas = [
    { nome: "Criado", em: o.criadoEm, por: o.criadoPor },
    { nome: "Aprovado (foi para a oficina)", em: o.aprovadoEm, por: o.aprovadoPor },
    { nome: "Serviço concluído", em: o.concluidoEm, por: o.concluidoPor },
    { nome: "Pago", em: o.pagoEm, por: o.pagoPor },
  ].filter((e) => e.em);

  return (
    <div className="space-y-5">
      <Link href="/orcamentos" className="inline-flex items-center gap-1 text-sm text-suave hover:text-texto">
        <ArrowLeft size={16} /> Orçamentos
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-borda bg-painel p-5">
        <div>
          <Link
            href={`/veiculos/${o.placa}`}
            className="text-3xl font-bold tracking-widest hover:text-marca"
          >
            {formatarPlaca(o.placa)}
          </Link>
          <p className="text-sm text-suave">
            {o.modelo ? `${o.modelo} · ` : ""}
            {o.empresa} · {formatarDia(o.data)}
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
              <th className="px-4 py-2 font-medium">Qtd.</th>
              <th className="px-4 py-2 font-medium">Serviço</th>
              <th className="hidden px-4 py-2 text-right font-medium sm:table-cell">Valor unit.</th>
              <th className="px-4 py-2 text-right font-medium">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-borda">
            {o.itens.map((i, n) => (
              <tr key={n}>
                <td className="px-4 py-2.5">{String(i.quantidade).replace(".", ",")}</td>
                <td className="px-4 py-2.5">{i.descricao}</td>
                <td className="hidden px-4 py-2.5 text-right sm:table-cell">{formatarDinheiro(i.valor_unitario)}</td>
                <td className="px-4 py-2.5 text-right">{formatarDinheiro(i.quantidade * i.valor_unitario)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-fundo">
              <td colSpan={2} className="px-4 py-3 font-semibold">
                TOTAL GERAL
              </td>
              <td colSpan={2} className="px-4 py-3 text-right text-lg font-bold text-marca">
                {formatarDinheiro(o.total)}
              </td>
            </tr>
          </tfoot>
        </table>
      </section>

      {o.observacoes && (
        <p className="whitespace-pre-line rounded-2xl border border-borda bg-painel p-4 text-sm">{o.observacoes}</p>
      )}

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
        {o.situacao === "aberto" && (
          <Link
            href={`/orcamentos/${o.id}/editar`}
            className="inline-flex items-center gap-2 rounded-lg border border-borda px-4 py-2.5 text-sm hover:border-marca"
          >
            <Pencil size={16} /> Editar
          </Link>
        )}
      </div>

      <AcoesOrcamento id={o.id} situacao={o.situacao} />
    </div>
  );
}
