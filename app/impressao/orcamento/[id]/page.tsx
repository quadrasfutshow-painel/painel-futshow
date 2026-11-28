import Image from "next/image";
import { notFound } from "next/navigation";
import { carregarOrcamento } from "@/lib/orcamento";
import { formatarDia, formatarDinheiro } from "@/lib/datas";
import { formatarPlaca } from "@/lib/placa";
import { BotaoImprimir } from "./botao-imprimir";

export const metadata = { title: "Orçamento | Guinas Park" };

// Folha no modelo da planilha de orçamentos da Guinas Park. "Salvar como PDF" na janela de impressão.
export default async function ImprimirOrcamento({ params }: PageProps<"/impressao/orcamento/[id]">) {
  const { id } = await params;
  const o = await carregarOrcamento(id);
  if (!o) notFound();

  const celula = "border border-black px-3 py-1.5";

  return (
    <div className="min-h-screen bg-zinc-200 py-6 text-black print:bg-white print:py-0">
      <style>{`
        @page { size: A4; margin: 12mm; }
        @media print { body { background: #fff !important; } }
        .folha * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      `}</style>

      <div className="mx-auto mb-4 flex max-w-[800px] justify-end gap-2 px-4 print:hidden">
        <BotaoImprimir />
      </div>

      <main className="folha mx-auto max-w-[800px] bg-white p-6 shadow print:max-w-none print:p-0 print:shadow-none">
        <table className="w-full border-collapse text-sm">
          <tbody>
            <tr>
              <td colSpan={3} className="border border-black bg-black p-3 text-white">
                <div className="flex items-center gap-4">
                  <Image src="/logo.jpg" alt="Guinas Park" width={70} height={70} className="rounded-full" />
                  <p className="flex-1 text-center text-base leading-snug font-bold">
                    GUINAS PARK ESTACIONAMENTO COM SERV LTDA RUA INOCENCIO TOBIAS,
                    <br />
                    75 BARRA FUNDA - SÃO PAULO - SP
                  </p>
                </div>
              </td>
            </tr>
            <tr>
              <td className={`${celula} w-32 font-bold`}>CLIENTE</td>
              <td colSpan={2} className={`${celula} text-center font-bold`}>
                {o.empresa.toUpperCase()}
              </td>
            </tr>
            <tr>
              <td className={`${celula} font-bold`}>DATA</td>
              <td colSpan={2} className={`${celula} text-center font-bold`}>
                {formatarDia(o.data)}
              </td>
            </tr>
            <tr>
              <td className={`${celula} font-bold`}>VEÍCULO</td>
              <td colSpan={2} className={`${celula} text-center text-base`}>
                {formatarPlaca(o.placa)}
                {o.modelo ? ` - ${o.modelo}` : ""}
              </td>
            </tr>
            <tr>
              <td colSpan={3} className="h-4" />
            </tr>
            <tr>
              <td colSpan={3} className={`${celula} bg-zinc-300 text-center font-bold`}>
                SERVIÇOS
              </td>
            </tr>
            {o.itens.map((i, n) => (
              <tr key={n}>
                <td className={`${celula} text-center font-bold`}>{String(i.quantidade).replace(".", ",")}</td>
                <td className={`${celula} text-center font-bold`}>
                  {i.descricao}
                  {i.quantidade !== 1 && (
                    <span className="block text-xs font-normal">
                      ({String(i.quantidade).replace(".", ",")} × {formatarDinheiro(i.valor_unitario)})
                    </span>
                  )}
                </td>
                <td className={`${celula} w-40 text-right text-base font-bold`}>
                  {formatarDinheiro(i.quantidade * i.valor_unitario)}
                </td>
              </tr>
            ))}
            <tr>
              <td colSpan={3} className="h-4" />
            </tr>
            <tr>
              <td className={`${celula} bg-zinc-300`} />
              <td className={`${celula} bg-zinc-300 text-center font-bold`}>TOTAL GERAL</td>
              <td className={`${celula} bg-zinc-300 text-right text-base font-bold`}>{formatarDinheiro(o.total)}</td>
            </tr>
          </tbody>
        </table>
        {o.situacao === "cancelado" && (
          <p className="mt-4 text-center text-lg font-bold text-red-600">ORÇAMENTO CANCELADO</p>
        )}
      </main>
    </div>
  );
}
