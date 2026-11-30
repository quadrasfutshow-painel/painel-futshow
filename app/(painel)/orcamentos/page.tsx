import { exigirTela } from "@/lib/acesso";
import { FiltroPlaca } from "../filtro-placa";
import Link from "next/link";
import { Plus } from "lucide-react";
import { criarClienteServidor } from "@/lib/supabase/server";
import { formatarDia, formatarDinheiro } from "@/lib/datas";
import { formatarPlaca } from "@/lib/placa";
import {
  COR_SITUACAO_ORCAMENTO,
  NOME_SITUACAO_ORCAMENTO,
  type SituacaoOrcamento,
} from "@/lib/tipos";

type Linha = {
  id: string;
  data: string;
  situacao: SituacaoOrcamento;
  modelo: string | null;
  estadias: { veiculos: { placa: string } | null } | null;
};

const FILTROS: { valor: SituacaoOrcamento | "todos"; nome: string }[] = [
  { valor: "aberto", nome: "Abertos" },
  { valor: "aprovado", nome: "Em oficina" },
  { valor: "concluido", nome: "Concluídos" },
  { valor: "pago", nome: "Pagos" },
  { valor: "cancelado", nome: "Cancelados" },
  { valor: "todos", nome: "Todos" },
];

export default async function Orcamentos({ searchParams }: PageProps<"/orcamentos">) {
  const acesso = await exigirTela("orcamentos");
  void acesso;
  const { situacao } = await searchParams;
  const filtro = FILTROS.some((f) => f.valor === situacao) ? (situacao as string) : "aberto";
  const supabase = await criarClienteServidor();

  let consulta = supabase
    .from("orcamentos")
    .select("id, data, situacao, modelo, estadias(veiculos(placa))")
    .order("data", { ascending: false })
    .order("criado_em", { ascending: false })
    .limit(100);
  if (filtro !== "todos") consulta = consulta.eq("situacao", filtro);
  const { data } = await consulta;
  const lista = (data ?? []) as unknown as Linha[];

  const totais = new Map<string, number>();
  if (lista.length > 0) {
    const { data: t } = await supabase
      .from("orcamento_totais")
      .select("orcamento_id, total")
      .in("orcamento_id", lista.map((o) => o.id));
    t?.forEach((x) => totais.set(x.orcamento_id as string, Number(x.total)));
  }
  const soma = lista.reduce((s, o) => s + (totais.get(o.id) ?? 0), 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1 rounded-xl border border-borda bg-painel p-1">
          {FILTROS.map((f) => (
            <Link
              key={f.valor}
              href={`/orcamentos?situacao=${f.valor}`}
              className={`rounded-lg px-3 py-1.5 text-sm ${
                filtro === f.valor ? "bg-marca font-semibold text-black" : "text-zinc-300 hover:bg-painel-2"
              }`}
            >
              {f.nome}
            </Link>
          ))}
        </div>
        <Link
          href="/orcamentos/novo"
          className="ml-auto inline-flex items-center gap-2 rounded-lg bg-marca px-4 py-2.5 font-semibold text-black hover:bg-marca-forte"
        >
          <Plus size={18} /> Novo orçamento
        </Link>
      </div>

      {lista.length === 0 ? (
        <p className="rounded-2xl border border-borda bg-painel p-6 text-sm text-suave">
          Nenhum orçamento {filtro === "todos" ? "" : NOME_SITUACAO_ORCAMENTO[filtro as SituacaoOrcamento].toLowerCase()}.
        </p>
      ) : (
        <>
          <FiltroPlaca alvo="lista-orcamentos" total={lista.length} />
          <ul id="lista-orcamentos" className="divide-y divide-borda overflow-hidden rounded-2xl border border-borda bg-painel">
            {lista.map((o) => (
              <li key={o.id} data-placa={o.estadias?.veiculos?.placa ?? ""}>
                <Link
                  href={`/orcamentos/${o.id}`}
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 hover:bg-painel-2"
                >
                  <span className="w-20 text-sm text-suave">{formatarDia(o.data)}</span>
                  <span className="font-bold tracking-wider">
                    {o.estadias?.veiculos ? formatarPlaca(o.estadias.veiculos.placa) : "—"}
                  </span>
                  {o.modelo && <span className="text-sm text-suave">{o.modelo}</span>}
                  <span className="ml-auto flex items-center gap-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs ${COR_SITUACAO_ORCAMENTO[o.situacao]}`}>
                      {NOME_SITUACAO_ORCAMENTO[o.situacao]}
                    </span>
                    <span className="w-28 text-right font-semibold">{formatarDinheiro(totais.get(o.id) ?? 0)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="text-right text-sm text-suave">
            Total da lista: <span className="font-semibold text-texto">{formatarDinheiro(soma)}</span>
          </p>
        </>
      )}
    </div>
  );
}
