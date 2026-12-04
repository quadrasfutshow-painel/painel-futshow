import { exigirTela } from "@/lib/acesso";
import { Fragment } from "react";
import { criarClienteServidor } from "@/lib/supabase/server";
import { dataSP, formatarDia } from "@/lib/datas";
import { BLOCOS } from "@/lib/programacao";
import { CAMPOS, paraProgramacoes } from "../../(painel)/programacoes/dados";
import { BotaoImprimir } from "../orcamento/[id]/botao-imprimir";

export const metadata = { title: "Programação do dia | Guinas Park" };

// Folha do dia com os 3 blocos juntos, no formato que a equipe já usava.
export default async function ImprimirAgenda({ searchParams }: PageProps<"/impressao/agenda">) {
  await exigirTela("programacoes");
  const { data: pedida } = await searchParams;
  const dia = typeof pedida === "string" && /^\d{4}-\d{2}-\d{2}$/.test(pedida) ? pedida : dataSP();
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase
    .from("agendamentos")
    .select(CAMPOS)
    .eq("data", dia)
    .neq("situacao", "cancelado")
    .order("hora", { nullsFirst: false })
    .order("criado_em");
  if (error) throw new Error("Não foi possível carregar a programação.");
  const linhas = paraProgramacoes(data);
  const celula = "border border-black px-2 py-1 text-center";

  return (
    <div className="min-h-screen bg-zinc-200 py-6 text-black print:bg-white print:py-0">
      <style>{`
        @page { size: A4; margin: 10mm; }
        @media print { body { background: #fff !important; } }
        .folha * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .folha tr { break-inside: avoid; }
      `}</style>
      <div className="mx-auto mb-4 flex max-w-[800px] justify-end px-4 print:hidden">
        <BotaoImprimir />
      </div>
      <main className="folha mx-auto max-w-[800px] bg-white p-6 shadow print:max-w-none print:p-0 print:shadow-none">
        <table className="w-full border-collapse text-[15px]">
          <colgroup>
            <col className="w-[15%]" />
            <col className="w-[18%]" />
            <col className="w-[13%]" />
            <col className="w-[15%]" />
            <col />
          </colgroup>
          <tbody>
            {BLOCOS.map((b) => {
              const doBloco = linhas.filter((l) => l.bloco === b.chave);
              return (
                <Fragment key={b.chave}>
                  <tr style={{ backgroundColor: b.cor }}>
                    <th colSpan={5} className="border border-black px-2 py-1 text-center font-bold uppercase">
                      {b.nome}
                    </th>
                  </tr>
                  {doBloco.map((l) => (
                    <tr key={l.id}>
                      <td className={celula}>{l.placa}</td>
                      <td className={celula}>{l.modelo}</td>
                      <td className={celula}>{l.horario}</td>
                      <td className={celula}>{formatarDia(l.data)}</td>
                      <td className={celula}>
                        {l.retira}
                        {l.observacoes && <span className="block text-xs">{l.observacoes}</span>}
                      </td>
                    </tr>
                  ))}
                  {doBloco.length === 0 && (
                    <tr>
                      <td colSpan={5} className={celula}>
                        —
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </main>
    </div>
  );
}
