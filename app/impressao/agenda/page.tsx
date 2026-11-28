import { exigirTela } from "@/lib/acesso";
import Image from "next/image";
import { criarClienteServidor } from "@/lib/supabase/server";
import { dataSP, formatarDia } from "@/lib/datas";
import { formatarPlaca } from "@/lib/placa";
import { NOME_CATEGORIA, type Categoria } from "@/lib/tipos";
import { BotaoImprimir } from "../orcamento/[id]/botao-imprimir";

export const metadata = { title: "Agenda de retiradas | Guinas Park" };

type Linha = {
  hora: string | null;
  retira: string | null;
  preparo: boolean;
  preparo_feito_em: string | null;
  observacoes: string | null;
  situacao: string;
  estadias: { categoria: Categoria; veiculos: { placa: string } | null } | null;
};

// Folha da agenda do dia para a portaria (retiradas em aberto, por horário).
export default async function ImprimirAgenda({ searchParams }: PageProps<"/impressao/agenda">) {
  const acesso = await exigirTela("programacoes");
  void acesso;
  const { data: pedida } = await searchParams;
  const dia = typeof pedida === "string" && /^\d{4}-\d{2}-\d{2}$/.test(pedida) ? pedida : dataSP();
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("agendamentos")
    .select("hora, retira, preparo, preparo_feito_em, observacoes, situacao, estadias(categoria, veiculos(placa))")
    .eq("data", dia)
    .in("situacao", ["agendado", "nao_retirado"])
    .order("hora", { nullsFirst: false });
  const linhas = (data ?? []) as unknown as Linha[];
  const celula = "border border-black px-2 py-1.5";

  return (
    <div className="min-h-screen bg-zinc-200 py-6 text-black print:bg-white print:py-0">
      <style>{`
        @page { size: A4; margin: 10mm; }
        @media print { body { background: #fff !important; } }
        .folha * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      `}</style>
      <div className="mx-auto mb-4 flex max-w-[800px] justify-end px-4 print:hidden">
        <BotaoImprimir />
      </div>
      <main className="folha mx-auto max-w-[800px] bg-white p-6 shadow print:max-w-none print:p-0 print:shadow-none">
        <div className="mb-3 flex items-center gap-3 bg-black p-3 text-white">
          <Image src="/logo.jpg" alt="Guinas Park" width={48} height={48} className="rounded-full" />
          <p className="flex-1 text-center text-lg font-bold">AGENDA DE RETIRADAS · {formatarDia(dia)}</p>
        </div>
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-zinc-300">
              <th className={`${celula} w-16`}>HORA</th>
              <th className={`${celula} w-28`}>PLACA</th>
              <th className={`${celula} w-24`}>CATEG.</th>
              <th className={celula}>QUEM RETIRA</th>
              <th className={`${celula} w-24`}>PREPARO</th>
              <th className={`${celula} w-24`}>OK</th>
            </tr>
          </thead>
          <tbody>
            {linhas.map((l, n) => (
              <tr key={n}>
                <td className={`${celula} text-center font-bold`}>{l.hora ? l.hora.slice(0, 5) : "—"}</td>
                <td className={`${celula} text-center font-bold tracking-wider`}>
                  {formatarPlaca(l.estadias?.veiculos?.placa ?? "")}
                </td>
                <td className={`${celula} text-center`}>{l.estadias ? NOME_CATEGORIA[l.estadias.categoria] : ""}</td>
                <td className={celula}>
                  {l.retira ?? ""}
                  {l.observacoes && <span className="block text-xs">{l.observacoes}</span>}
                </td>
                <td className={`${celula} text-center`}>{l.preparo ? (l.preparo_feito_em ? "FEITO" : "FAZER") : "—"}</td>
                <td className={celula} />
              </tr>
            ))}
            {linhas.length === 0 && (
              <tr>
                <td colSpan={6} className={`${celula} text-center`}>
                  Nenhuma retirada agendada.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <p className="mt-2 text-xs">Total: {linhas.length} retirada(s).</p>
      </main>
    </div>
  );
}
